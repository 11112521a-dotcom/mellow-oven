import { describe, it, expect } from 'vitest';
import { ExternalShop, ProductSaleLog } from '@/types';
import { ProductGroupStats } from '@/src/lib/salesAnalytics';
import {
    buildSalesCsv,
    calculatePeriodGrowth,
    DEFAULT_MENU_SORT,
    escapeCsvCell,
    filterAndSortProductGroups,
    formatDateLocal,
    getNextMenuSortState,
    parseLocalDate,
} from '@/src/lib/salesReport/salesReportUtils';

const makeSale = (overrides: Partial<ProductSaleLog> = {}): ProductSaleLog => ({
    id: 'sale-1',
    recordedAt: '2026-12-10T10:00:00Z',
    saleDate: '2026-12-10',
    marketId: 'mkt-1',
    marketName: 'ตลาดพยุห์',
    productId: 'prod-1',
    productName: 'ทาร์ตไข่',
    category: 'ทาร์ต',
    quantitySold: 10,
    pricePerUnit: 20,
    totalRevenue: 200,
    costPerUnit: 8,
    totalCost: 80,
    grossProfit: 120,
    eatQty: 0,
    giveawayQty: 0,
    wasteQty: 0,
    weatherCondition: 'sunny',
    ...overrides,
});

const makeGroup = (overrides: Partial<ProductGroupStats> = {}): ProductGroupStats => ({
    productId: 'prod-1',
    productName: 'ทาร์ตไข่',
    category: 'ทาร์ต',
    totalQuantity: 20,
    totalRevenue: 400,
    totalCost: 160,
    totalProfit: 240,
    totalWaste: 0,
    totalEatGiveaway: 0,
    dailySales: [],
    ...overrides,
});

const SHOP_LIST: ExternalShop[] = [
    {
        id: 'shop-1',
        name: 'คาเฟ่ใบไม้',
        contactName: 'คุณเอ',
        contactPhone: '0812345678',
        address: 'อ.เมือง',
        isActive: true,
        createdAt: '2026-01-01T00:00:00Z',
    },
];

describe('src/lib/salesReport/salesReportUtils', () => {
    describe('formatDateLocal & parseLocalDate', () => {
        it('round-trips YYYY-MM-DD cleanly without UTC timezone shift', () => {
            const dates = ['2026-01-01', '2026-03-01', '2026-12-31'];
            for (const dateStr of dates) {
                const parsed = parseLocalDate(dateStr);
                expect(formatDateLocal(parsed)).toBe(dateStr);
            }
        });
    });

    describe('calculatePeriodGrowth', () => {
        it('computes exact previous period dates without UTC drift and filters by saleTypeFilter', () => {
            const sales: ProductSaleLog[] = [
                // Previous period for 2026-12-08..2026-12-10 (3 days) => 2026-12-05..2026-12-07
                makeSale({
                    id: 'prev-mkt',
                    saleDate: '2026-12-05',
                    marketId: 'mkt-1',
                    marketName: 'ตลาดพยุห์',
                    totalRevenue: 500,
                    grossProfit: 250,
                    quantitySold: 25,
                }),
                makeSale({
                    id: 'prev-consign',
                    saleDate: '2026-12-06',
                    marketId: 'shop-1',
                    marketName: 'คาเฟ่ใบไม้',
                    totalRevenue: 1500,
                    grossProfit: 750,
                    quantitySold: 50,
                }),
                // Outside previous window (2026-12-04 should NOT be included)
                makeSale({
                    id: 'too-old',
                    saleDate: '2026-12-04',
                    marketId: 'mkt-1',
                    totalRevenue: 9999,
                    grossProfit: 5000,
                    quantitySold: 500,
                }),
            ];

            const marketOnly = calculatePeriodGrowth({
                productSales: sales,
                startDate: '2026-12-08',
                endDate: '2026-12-10',
                selectedMarket: 'all',
                saleTypeFilter: 'market',
                externalShops: SHOP_LIST,
                currentSummary: {
                    totalRevenue: 1000,
                    totalProfit: 500,
                    totalQuantity: 50,
                },
            });

            expect(marketOnly.prevStartDate).toBe('2026-12-05');
            expect(marketOnly.prevEndDate).toBe('2026-12-07');
            expect(marketOnly.hasPreviousData).toBe(true);
            expect(marketOnly.prevRevenue).toBe(500);
            expect(marketOnly.revenueGrowth).toBeCloseTo(100, 5);
            expect(marketOnly.profitGrowth).toBeCloseTo(100, 5);
            expect(marketOnly.quantityGrowth).toBeCloseTo(100, 5);

            const consignmentOnly = calculatePeriodGrowth({
                productSales: sales,
                startDate: '2026-12-08',
                endDate: '2026-12-10',
                selectedMarket: 'all',
                saleTypeFilter: 'consignment',
                externalShops: SHOP_LIST,
                currentSummary: {
                    totalRevenue: 750,
                    totalProfit: 375,
                    totalQuantity: 25,
                },
            });

            expect(consignmentOnly.prevRevenue).toBe(1500);
            expect(consignmentOnly.revenueGrowth).toBeCloseTo(-50, 5);
        });

        it('returns hasPreviousData = false when no previous sales exist', () => {
            const res = calculatePeriodGrowth({
                productSales: [makeSale({ saleDate: '2026-12-10' })],
                startDate: '2026-12-10',
                endDate: '2026-12-10',
                selectedMarket: 'all',
                saleTypeFilter: 'all',
                externalShops: [],
                currentSummary: {
                    totalRevenue: 200,
                    totalProfit: 120,
                    totalQuantity: 10,
                },
            });

            expect(res.prevStartDate).toBe('2026-12-09');
            expect(res.prevEndDate).toBe('2026-12-09');
            expect(res.hasPreviousData).toBe(false);
            expect(res.revenueGrowth).toBe(0);
        });
    });

    describe('filterAndSortProductGroups & getNextMenuSortState', () => {
        const groups: ProductGroupStats[] = [
            makeGroup({
                productId: 'p-crepe-b',
                productName: 'เครปใหญ่ (ฝอยทอง)',
                category: 'เครป',
                totalQuantity: 12,
                totalRevenue: 300,
                totalCost: 150,
                totalProfit: 150,
                totalWaste: 2,
            }),
            makeGroup({
                productId: 'p-tart',
                productName: 'ทาร์ตไข่',
                category: 'ทาร์ต',
                totalQuantity: 80,
                totalRevenue: 1600,
                totalCost: 640,
                totalProfit: 960,
                totalWaste: 0,
            }),
            makeGroup({
                productId: 'p-crepe-a',
                productName: 'เครปใหญ่ (วิปครีม)',
                category: 'เครป',
                totalQuantity: 25,
                totalRevenue: 625,
                totalCost: 250,
                totalProfit: 375,
                totalWaste: 5,
            }),
        ];

        it('filters by Thai productName or category substring', () => {
            const byName = filterAndSortProductGroups(groups, 'วิปครีม', DEFAULT_MENU_SORT);
            expect(byName.map((g) => g.productId)).toEqual(['p-crepe-a']);

            const byCat = filterAndSortProductGroups(groups, 'เครป', DEFAULT_MENU_SORT);
            expect(byCat.map((g) => g.productId)).toEqual(['p-crepe-a', 'p-crepe-b']);
        });

        it('groups by category then sorts Thai names when sorting by productName', () => {
            const next = getNextMenuSortState(DEFAULT_MENU_SORT, 'productName');
            expect(next).toEqual({ column: 'productName', direction: 'asc' });

            const sortedAsc = filterAndSortProductGroups(groups, '', next);
            // Category 'เครป' (ค) comes before 'ทาร์ต' (ท); inside 'เครป', 'ฝอยทอง' (ฝ) before 'วิปครีม' (ว)
            expect(sortedAsc.map((g) => g.productId)).toEqual([
                'p-crepe-b',
                'p-crepe-a',
                'p-tart',
            ]);

            const toggled = getNextMenuSortState(next, 'productName');
            expect(toggled.direction).toBe('desc');
            const sortedDesc = filterAndSortProductGroups(groups, '', toggled);
            expect(sortedDesc.map((g) => g.productId)).toEqual([
                'p-tart',
                'p-crepe-a',
                'p-crepe-b',
            ]);
        });

        it('sorts numeric columns like totalWaste descending then ascending', () => {
            const wasteDesc = getNextMenuSortState(DEFAULT_MENU_SORT, 'totalWaste');
            expect(wasteDesc).toEqual({ column: 'totalWaste', direction: 'desc' });
            const res = filterAndSortProductGroups(groups, '', wasteDesc);
            expect(res.map((g) => g.productId)).toEqual(['p-crepe-a', 'p-crepe-b', 'p-tart']);
        });
    });

    describe('buildSalesCsv & escapeCsvCell', () => {
        it('escapes commas, double quotes, and newlines per RFC-4180', () => {
            expect(escapeCsvCell('เค้ก "ส้ม", พิเศษ')).toBe('"เค้ก ""ส้ม"", พิเศษ"');
            expect(escapeCsvCell('line1\nline2')).toBe('"line1\nline2"');
            expect(escapeCsvCell(null)).toBe('');
            expect(escapeCsvCell(125.5)).toBe('125.5');
        });

        it('prepends UTF-8 BOM and preserves Thai text cleanly', () => {
            const sales: ProductSaleLog[] = [
                makeSale({
                    id: 's1',
                    saleDate: '2026-12-09',
                    productName: 'เค้กส้ม "สูตรพิเศษ"',
                    variantName: 'กล่อง, 2 ชิ้น',
                    quantitySold: 5,
                    eatQty: 1,
                    giveawayQty: 2,
                    wasteQty: 1,
                    totalRevenue: 250,
                    totalCost: 120,
                    grossProfit: 130,
                }),
                makeSale({
                    id: 's2',
                    saleDate: '2026-12-10',
                    productName: 'ทาร์ตไข่',
                    variantName: undefined,
                    quantitySold: 10,
                    totalRevenue: 200,
                    totalCost: 80,
                    grossProfit: 120,
                }),
            ];

            const csv = buildSalesCsv(sales, () => 'ตลาดพยุห์');
            expect(csv.startsWith('\uFEFF')).toBe(true);

            const lines = csv.slice(1).split('\r\n');
            expect(lines).toHaveLength(3);
            expect(lines[0]).toContain('วันที่,ตลาด/ช่องทาง,หมวดหมู่,สินค้า');
            // Sorted newest date first (2026-12-10 then 2026-12-09)
            expect(lines[1]).toContain('2026-12-10,ตลาดพยุห์,ทาร์ต,ทาร์ตไข่');
            expect(lines[2]).toContain('"เค้กส้ม ""สูตรพิเศษ""","กล่อง, 2 ชิ้น"');
        });
    });
});
