import { describe, it, expect } from 'vitest';
import {
    DailyProductDetail,
    calculateEnhancedMarketData
} from '@/src/lib/dashboard/marketAnalysisUtils';
import {
    DEFAULT_DAILY_BREAKDOWN_SORT,
    getDailySortSummaryText,
    getSortAnnouncement,
    nextDailyBreakdownSort,
    sortDailyProductDetails
} from '@/src/lib/salesReport/dailyBreakdownSort';
import { ProductSaleLog } from '@/types';

const makeDetail = (overrides: Partial<DailyProductDetail> = {}): DailyProductDetail => ({
    productId: 'p1',
    productName: 'เค้กเล็ก',
    category: 'Cake',
    quantity: 10,
    revenue: 100,
    profit: 60,
    marketName: 'พยุห์',
    ...overrides
});

describe('src/lib/salesReport/dailyBreakdownSort', () => {
    describe('product hierarchy sorting', () => {
        it('sorts by category -> productName -> no-variant first -> variantName and keeps input immutable', () => {
            const input: DailyProductDetail[] = [
                makeDetail({ productId: 'p-tart', productName: 'ทาร์ตไข่', category: 'Tart', revenue: 1860 }),
                makeDetail({ productId: 'p-crepe', productName: 'เครปใหญ่', category: 'Cake', variantName: 'ฝอยทอง' }),
                makeDetail({ productId: 'p-short', productName: 'ช๊อตเค้ก', category: 'Cake', variantName: 'สตอเบอร์รี่' }),
                makeDetail({ productId: 'p-short', productName: 'ช๊อตเค้ก', category: 'Cake', variantName: 'กล้วย' }),
                makeDetail({ productId: 'p-crepe', productName: 'เครปใหญ่', category: 'Cake', variantName: undefined })
            ];
            const snapshot = input.map((i) => ({ ...i }));

            const sortedAsc = sortDailyProductDetails(input, DEFAULT_DAILY_BREAKDOWN_SORT);

            // Original array unchanged
            expect(input).toEqual(snapshot);

            // All Cake before Tart; in Thai collator 'ค' (เครปใหญ่) precedes 'ช' (ช๊อตเค้ก), and no-variant stays first
            expect(sortedAsc.map((p) => `${p.category}:${p.productName}:${p.variantName || 'BASE'}`)).toEqual([
                'Cake:เครปใหญ่:BASE',
                'Cake:เครปใหญ่:ฝอยทอง',
                'Cake:ช๊อตเค้ก:กล้วย',
                'Cake:ช๊อตเค้ก:สตอเบอร์รี่',
                'Tart:ทาร์ตไข่:BASE'
            ]);

            const sortedDesc = sortDailyProductDetails(input, { key: 'product', direction: 'desc' });
            // Desc reverses category/productName/variantName while still keeping no-variant before variants of the same product
            expect(sortedDesc.map((p) => `${p.category}:${p.productName}:${p.variantName || 'BASE'}`)).toEqual([
                'Tart:ทาร์ตไข่:BASE',
                'Cake:ช๊อตเค้ก:สตอเบอร์รี่',
                'Cake:ช๊อตเค้ก:กล้วย',
                'Cake:เครปใหญ่:BASE',
                'Cake:เครปใหญ่:ฝอยทอง'
            ]);
        });

        it('falls back to categoryByProductId when item.category is missing', () => {
            const categoryMap = new Map<string, string>([
                ['id-tart', 'Tart'],
                ['id-cake', 'Cake']
            ]);
            const input: DailyProductDetail[] = [
                makeDetail({ productId: 'id-tart', productName: 'ทาร์ตไข่', category: undefined }),
                makeDetail({ productId: 'id-cake', productName: 'เค้กส้ม', category: undefined })
            ];

            const sorted = sortDailyProductDetails(input, DEFAULT_DAILY_BREAKDOWN_SORT, categoryMap);
            expect(sorted.map((p) => p.productId)).toEqual(['id-cake', 'id-tart']);
        });
    });

    describe('numeric column sorting & missing values handling', () => {
        const items: DailyProductDetail[] = [
            makeDetail({
                productId: 'a',
                productName: 'เค้ก',
                category: 'Cake',
                preparedQty: 20,
                quantity: 15,
                leftoverQty: 5,
                eatQty: 1,
                giveawayQty: 1,
                wasteQty: 0,
                revenue: 300,
                profit: 140
            }),
            makeDetail({
                productId: 'b',
                productName: 'ทาร์ตไข่',
                category: 'Tart',
                preparedQty: undefined,
                quantity: 50,
                leftoverQty: undefined,
                eatQty: 0,
                giveawayQty: 0,
                wasteQty: 3,
                revenue: 500,
                profit: 200
            }),
            makeDetail({
                productId: 'c',
                productName: 'มัฟฟิน',
                category: 'Cake',
                preparedQty: 10,
                quantity: 8,
                leftoverQty: 2,
                eatQty: 3,
                giveawayQty: 2,
                wasteQty: 1,
                revenue: 80,
                profit: 32
            })
        ];

        it('pushes undefined preparedQty and leftoverQty to the bottom in BOTH asc and desc', () => {
            const prepDesc = sortDailyProductDetails(items, { key: 'preparedQty', direction: 'desc' });
            expect(prepDesc.map((i) => i.productId)).toEqual(['a', 'c', 'b']);

            const prepAsc = sortDailyProductDetails(items, { key: 'preparedQty', direction: 'asc' });
            expect(prepAsc.map((i) => i.productId)).toEqual(['c', 'a', 'b']);

            const leftDesc = sortDailyProductDetails(items, { key: 'leftoverQty', direction: 'desc' });
            expect(leftDesc.map((i) => i.productId)).toEqual(['a', 'c', 'b']);

            const leftAsc = sortDailyProductDetails(items, { key: 'leftoverQty', direction: 'asc' });
            expect(leftAsc.map((i) => i.productId)).toEqual(['c', 'a', 'b']);
        });

        it('sorts quantity, eatGiveaway, wasteQty, revenue, and profit accurately', () => {
            expect(
                sortDailyProductDetails(items, { key: 'quantity', direction: 'desc' }).map((i) => i.productId)
            ).toEqual(['b', 'a', 'c']);
            expect(
                sortDailyProductDetails(items, { key: 'eatGiveaway', direction: 'desc' }).map((i) => i.productId)
            ).toEqual(['c', 'a', 'b']);
            expect(
                sortDailyProductDetails(items, { key: 'wasteQty', direction: 'desc' }).map((i) => i.productId)
            ).toEqual(['b', 'c', 'a']);
            expect(
                sortDailyProductDetails(items, { key: 'revenue', direction: 'asc' }).map((i) => i.productId)
            ).toEqual(['c', 'a', 'b']);
            expect(
                sortDailyProductDetails(items, { key: 'profit', direction: 'desc' }).map((i) => i.productId)
            ).toEqual(['b', 'a', 'c']);
        });

        it('uses product hierarchy ascending as tie-breaker when numeric values are equal', () => {
            const tied = [
                makeDetail({ productId: 't', productName: 'ทาร์ตไข่', category: 'Tart', revenue: 100 }),
                makeDetail({ productId: 'c2', productName: 'เครป', category: 'Cake', variantName: 'ส้ม', revenue: 100 }),
                makeDetail({ productId: 'c1', productName: 'เครป', category: 'Cake', variantName: undefined, revenue: 100 })
            ];

            const sorted = sortDailyProductDetails(tied, { key: 'revenue', direction: 'desc' });
            expect(sorted.map((i) => `${i.productName}:${i.variantName || 'BASE'}`)).toEqual([
                'เครป:BASE',
                'เครป:ส้ม',
                'ทาร์ตไข่:BASE'
            ]);
        });
    });

    describe('sort state transitions & labels', () => {
        it('toggles direction on repeat click and picks smart initial direction when switching columns', () => {
            const s1 = nextDailyBreakdownSort(DEFAULT_DAILY_BREAKDOWN_SORT, 'product');
            expect(s1).toEqual({ key: 'product', direction: 'desc' });

            const s2 = nextDailyBreakdownSort(s1, 'revenue');
            expect(s2).toEqual({ key: 'revenue', direction: 'desc' });

            const s3 = nextDailyBreakdownSort(s2, 'revenue');
            expect(s3).toEqual({ key: 'revenue', direction: 'asc' });

            const s4 = nextDailyBreakdownSort(s3, 'product');
            expect(s4).toEqual({ key: 'product', direction: 'asc' });

            expect(getDailySortSummaryText(s4)).toBe('สินค้า (ก→ฮ)');
            expect(getDailySortSummaryText(s2)).toBe('รายรับ (มาก→น้อย)');
            expect(getSortAnnouncement(s2, 12)).toContain('รายรับ');
        });
    });

    describe('calculateEnhancedMarketData category propagation', () => {
        it('populates category and variantId on dailyBreakdown products', () => {
            const sales: ProductSaleLog[] = [
                {
                    id: 'log-1',
                    recordedAt: '2026-12-01T10:00:00Z',
                    saleDate: '2026-12-01',
                    marketId: 'mkt-1',
                    marketName: 'พยุห์',
                    productId: 'prod-1',
                    productName: 'ทาร์ตไข่',
                    category: 'Tart',
                    quantitySold: 20,
                    pricePerUnit: 10,
                    totalRevenue: 200,
                    costPerUnit: 6,
                    totalCost: 120,
                    grossProfit: 80,
                    variantId: 'var-orig',
                    variantName: 'ดั้งเดิม'
                }
            ];

            const enhanced = calculateEnhancedMarketData(
                sales,
                'all',
                'ทุกตลาด',
                '2026-12-01',
                '2026-12-01',
                200
            );

            expect(enhanced.dailyBreakdown).toHaveLength(1);
            expect(enhanced.dailyBreakdown[0].products[0]).toMatchObject({
                productId: 'prod-1',
                productName: 'ทาร์ตไข่',
                category: 'Tart',
                variantId: 'var-orig',
                variantName: 'ดั้งเดิม'
            });
        });
    });
});
