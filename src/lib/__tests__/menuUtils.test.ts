import { describe, it, expect } from 'vitest';
import { Ingredient, Product, ProductSaleLog } from '@/types';
import {
    CONSIGNMENT_ONLY_MARKET_ID,
    buildMarketIdsForMode,
    calculateProductPricingSummary,
    calculateRecipeTotals,
    countProductSalesHistory,
    filterProducts,
    getAvailableCategories,
    getProductDistributionMode,
    getSpecificMarketIds,
    isConsignmentOnlyProduct,
    summarizeMenuStats,
    validateProductDraft
} from '@/src/lib/menu/menuUtils';

const makeProduct = (overrides: Partial<Product> = {}): Product => ({
    id: 'prod-1',
    name: 'เค้กเล็ก',
    category: 'Cake',
    price: 10,
    cost: 4,
    isActive: true,
    marketIds: [],
    variants: [],
    ...overrides
});

describe('src/lib/menu/menuUtils', () => {
    describe('distribution mode helpers', () => {
        it('identifies all, specific, and consignment_only modes accurately', () => {
            expect(getProductDistributionMode([])).toBe('all');
            expect(getProductDistributionMode(undefined)).toBe('all');
            expect(getProductDistributionMode(['mkt-1', 'mkt-2'])).toBe('specific');
            expect(getProductDistributionMode([CONSIGNMENT_ONLY_MARKET_ID])).toBe('consignment_only');
            expect(isConsignmentOnlyProduct(makeProduct({ marketIds: [CONSIGNMENT_ONLY_MARKET_ID] }))).toBe(true);
            expect(isConsignmentOnlyProduct(makeProduct({ marketIds: ['mkt-1'] }))).toBe(false);
        });

        it('deduplicates and excludes consignment_only in getSpecificMarketIds & buildMarketIdsForMode', () => {
            expect(getSpecificMarketIds(['mkt-1', CONSIGNMENT_ONLY_MARKET_ID, 'mkt-1', ' ', 'mkt-2'])).toEqual([
                'mkt-1',
                'mkt-2'
            ]);
            expect(buildMarketIdsForMode('all', ['mkt-1'])).toEqual([]);
            expect(buildMarketIdsForMode('consignment_only', ['mkt-1'])).toEqual([CONSIGNMENT_ONLY_MARKET_ID]);
            expect(buildMarketIdsForMode('specific', ['mkt-a', 'mkt-a', CONSIGNMENT_ONLY_MARKET_ID, 'mkt-b'])).toEqual([
                'mkt-a',
                'mkt-b'
            ]);
        });
    });

    describe('filterProducts & summarizeMenuStats', () => {
        const sampleProducts: Product[] = [
            makeProduct({
                id: 'p1',
                name: 'เค้กเล็ก',
                category: 'Cake',
                isActive: true,
                marketIds: ['mkt-a'],
                variants: [
                    { id: 'v1', name: 'ฝอยทอง', price: 10, cost: 0, isActive: true },
                    { id: 'v2', name: 'ส้ม', price: 10, cost: 0, isActive: false }
                ]
            }),
            makeProduct({
                id: 'p2',
                name: 'เครปกล้วยหอม',
                category: 'Dessert',
                isActive: false,
                marketIds: []
            }),
            makeProduct({
                id: 'p3',
                name: 'บานอฟฟี่',
                category: 'Tart',
                isActive: true,
                marketIds: [CONSIGNMENT_ONLY_MARKET_ID]
            }),
            makeProduct({
                id: 'p4',
                name: 'ช็อคเค้ก',
                category: 'CustomPack',
                flavor: 'ดาร์กช็อกโกแลต',
                isActive: true,
                marketIds: []
            })
        ];

        it('matches product name, flavor, category, and variant names', () => {
            expect(filterProducts(sampleProducts, { query: 'ฝอยทอง', status: 'all', category: 'all', marketId: 'all' }).map((p) => p.id)).toEqual(['p1']);
            expect(filterProducts(sampleProducts, { query: 'ดาร์ก', status: 'all', category: 'all', marketId: 'all' }).map((p) => p.id)).toEqual(['p4']);
        });

        it('filters by status and category properly', () => {
            expect(filterProducts(sampleProducts, { query: '', status: 'active', category: 'all', marketId: 'all' }).map((p) => p.id)).toEqual(['p1', 'p3', 'p4']);
            expect(filterProducts(sampleProducts, { query: '', status: 'inactive', category: 'all', marketId: 'all' }).map((p) => p.id)).toEqual(['p2']);
            expect(filterProducts(sampleProducts, { query: '', status: 'consignment', category: 'all', marketId: 'all' }).map((p) => p.id)).toEqual(['p3']);
            expect(filterProducts(sampleProducts, { query: '', status: 'all', category: 'Tart', marketId: 'all' }).map((p) => p.id)).toEqual(['p3']);
        });

        it('includes sell-everywhere products and excludes consignment_only when filtering by regular marketId', () => {
            const mktAResults = filterProducts(sampleProducts, {
                query: '',
                status: 'all',
                category: 'all',
                marketId: 'mkt-a'
            }).map((p) => p.id);
            expect(mktAResults).toEqual(['p1', 'p2', 'p4']);

            const mktBResults = filterProducts(sampleProducts, {
                query: '',
                status: 'all',
                category: 'all',
                marketId: 'mkt-b'
            }).map((p) => p.id);
            expect(mktBResults).toEqual(['p2', 'p4']);
        });

        it('summarizes counts and merges custom categories', () => {
            expect(summarizeMenuStats(sampleProducts)).toEqual({
                total: 4,
                activeCount: 3,
                inactiveCount: 1,
                consignmentCount: 1,
                totalVariants: 2
            });
            expect(getAvailableCategories(sampleProducts)).toContain('CustomPack');
        });
    });

    describe('calculateProductPricingSummary', () => {
        it('handles single product, multi-variant fallback cost, zero-price guard, and negative margin', () => {
            const single = calculateProductPricingSummary(makeProduct({ price: 20, cost: 5 }));
            expect(single).toEqual({
                minPrice: 20,
                maxPrice: 20,
                effectiveCost: 5,
                profit: 15,
                profitMargin: 75,
                hasEstimatedCost: false,
                isNegativeMargin: false
            });

            const withVariants = calculateProductPricingSummary(
                makeProduct({
                    price: 10,
                    cost: 4,
                    variants: [
                        { id: 'v1', name: 'A', price: 10, cost: 0 },
                        { id: 'v2', name: 'B', price: 20, cost: 8 }
                    ]
                })
            );
            expect(withVariants.minPrice).toBe(10);
            expect(withVariants.maxPrice).toBe(20);
            expect(withVariants.effectiveCost).toBe(6);
            expect(withVariants.profit).toBe(4);
            expect(withVariants.profitMargin).toBe(40);
            expect(withVariants.hasEstimatedCost).toBe(true);
            expect(withVariants.isNegativeMargin).toBe(false);

            const zeroPrice = calculateProductPricingSummary(makeProduct({ price: 0, cost: 5 }));
            expect(zeroPrice.profitMargin).toBe(0);
            expect(zeroPrice.isNegativeMargin).toBe(true);
        });
    });

    describe('validateProductDraft', () => {
        const existing = [
            makeProduct({ id: 'p1', name: 'เค้กเล็ก' }),
            makeProduct({ id: 'p2', name: 'ทาร์ตไข่' })
        ];

        it('returns blocking errors for invalid name, price, cost, specific market selection, and invalid variants', () => {
            const result = validateProductDraft(
                {
                    name: '   ',
                    price: 0,
                    cost: -1,
                    distributionMode: 'specific',
                    selectedMarketIds: [],
                    variants: [
                        { id: 'v1', name: '', price: 0, cost: -2 }
                    ]
                },
                existing
            );

            expect(result.errors.length).toBeGreaterThanOrEqual(6);
        });

        it('returns non-blocking warnings for duplicate name, negative margin, and zero cost while ignoring self id', () => {
            const dupAndLoss = validateProductDraft(
                {
                    name: ' ทาร์ตไข่ ',
                    price: 10,
                    cost: 15,
                    distributionMode: 'all',
                    selectedMarketIds: []
                },
                existing,
                'p1'
            );
            expect(dupAndLoss.errors).toEqual([]);
            expect(dupAndLoss.warnings).toHaveLength(2);

            const selfEdit = validateProductDraft(
                {
                    name: 'ทาร์ตไข่',
                    price: 10,
                    cost: 0,
                    distributionMode: 'consignment_only',
                    selectedMarketIds: []
                },
                existing,
                'p2'
            );
            expect(selfEdit.errors).toEqual([]);
            expect(selfEdit.warnings).toHaveLength(1);
            expect(selfEdit.warnings[0]).toContain('ต้นทุนเป็น ฿0');
        });
    });

    describe('countProductSalesHistory & calculateRecipeTotals', () => {
        it('counts matching product sales rows and sold units', () => {
            const logs = [
                { id: '1', productId: 'p1', quantitySold: 12 },
                { id: '2', productId: 'p1', quantitySold: 8 },
                { id: '3', productId: 'p2', quantitySold: 5 }
            ] as ProductSaleLog[];

            expect(countProductSalesHistory('p1', logs)).toEqual({ rowCount: 2, totalUnitsSold: 20 });
            expect(countProductSalesHistory('missing', logs)).toEqual({ rowCount: 0, totalUnitsSold: 0 });
        });

        it('computes recipe batch and per-unit costs safely even with missing ingredients or zero yield', () => {
            const ingredients = [
                { id: 'ing-1', name: 'แป้ง', unit: 'g', currentStock: 1000, costPerUnit: 0.05, supplier: '', lastUpdated: '' },
                { id: 'ing-2', name: 'ไข่', unit: 'ฟอง', currentStock: 30, costPerUnit: 4, supplier: '', lastUpdated: '' }
            ] as Ingredient[];

            const valid = calculateRecipeTotals(
                [
                    { ingredientId: 'ing-1', quantity: 200, unit: 'g' },
                    { ingredientId: 'ing-2', quantity: 2, unit: 'ฟอง' },
                    { ingredientId: 'missing', quantity: 100, unit: 'g' },
                    { ingredientId: 'ing-1', quantity: -5, unit: 'g' }
                ],
                10,
                ingredients
            );
            expect(valid.totalBatchCost).toBeCloseTo(18, 5);
            expect(valid.costPerUnit).toBeCloseTo(1.8, 5);

            const zeroYield = calculateRecipeTotals(
                [{ ingredientId: 'ing-2', quantity: 2, unit: 'ฟอง' }],
                0,
                ingredients
            );
            expect(zeroYield.totalBatchCost).toBe(8);
            expect(zeroYield.costPerUnit).toBe(0);
        });
    });
});
