import { describe, it, expect } from 'vitest';
import { Product } from '@/types';
import {
    clampQuantity,
    computeSalesRowMetrics,
    computeStockGroupTotals,
    filterMenuGroupsBySelection,
    partitionMenuGroups
} from '@/src/lib/pos/stockSalesLayoutUtils';

const makeProd = (id: string, name: string): Product => ({
    id,
    name,
    category: 'Cake',
    price: 10,
    cost: 4
});

describe('src/lib/pos/stockSalesLayoutUtils', () => {
    it('clamps quantities safely within bounds', () => {
        expect(clampQuantity(-5)).toBe(0);
        expect(clampQuantity(12.6)).toBe(13);
        expect(clampQuantity(Number.NaN)).toBe(0);
        expect(clampQuantity(50, 0, 30)).toBe(30);
    });

    it('partitions single menus and multi-variant groups while preserving relative order', () => {
        const groups = [
            { product: makeProd('p1', 'เค้กเล็ก'), hasVariants: true },
            { product: makeProd('p2', 'ทาร์ตไข่'), hasVariants: false },
            { product: makeProd('p3', 'เครปเย็น'), hasVariants: true },
            { product: makeProd('p4', 'เครปใหญ่'), hasVariants: false }
        ];

        const { singleGroups, variantGroups } = partitionMenuGroups(groups);
        expect(singleGroups.map((g) => g.product.id)).toEqual(['p2', 'p4']);
        expect(variantGroups.map((g) => g.product.id)).toEqual(['p1', 'p3']);

        expect(filterMenuGroupsBySelection(groups, 'all')).toHaveLength(4);
        expect(filterMenuGroupsBySelection(groups, 'p2').map((g) => g.product.name)).toEqual([
            'ทาร์ตไข่'
        ]);
    });

    it('computes daily sales metrics and detects overflow accurately', () => {
        expect(computeSalesRowMetrics(100, 0, 0, 0)).toEqual({
            soldQty: 100,
            nonSoldQty: 0,
            isOverflow: false,
            sellThroughPercent: 100
        });

        expect(computeSalesRowMetrics(20, 2, 1, 5)).toEqual({
            soldQty: 12,
            nonSoldQty: 8,
            isOverflow: false,
            sellThroughPercent: 60
        });

        const overflow = computeSalesRowMetrics(10, 4, 3, 5);
        expect(overflow.soldQty).toBe(0);
        expect(overflow.isOverflow).toBe(true);

        expect(computeSalesRowMetrics(0, 0, 0, 0)).toEqual({
            soldQty: 0,
            nonSoldQty: 0,
            isOverflow: false,
            sellThroughPercent: 0
        });
    });

    it('aggregates stock group totals accurately', () => {
        const totals = computeStockGroupTotals([
            {
                stockYesterday: 5,
                confirmedProduction: 10,
                confirmedTransfer: 12,
                leftover: 2,
                confirmedFree: 1,
                confirmedWaste: 0
            },
            {
                stockYesterday: 0,
                confirmedProduction: 8,
                confirmedTransfer: 6,
                leftover: 1,
                confirmedFree: 0,
                confirmedWaste: 1
            }
        ]);

        expect(totals).toEqual({
            totalYesterday: 5,
            totalStock: 23,
            totalTransfer: 18,
            totalLeftover: 3,
            totalFree: 1,
            totalWaste: 1
        });
    });
});
