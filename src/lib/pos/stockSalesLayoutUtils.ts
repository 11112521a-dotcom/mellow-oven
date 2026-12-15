import { Product } from '@/types';

export function clampQuantity(value: number, min = 0, max?: number): number {
    if (!Number.isFinite(value)) return min;
    const floored = Math.max(min, Math.round(value));
    if (max !== undefined && Number.isFinite(max)) {
        return Math.min(floored, max);
    }
    return floored;
}

export function partitionMenuGroups<
    TGroup extends { product: Product; hasVariants: boolean }
>(
    groups: readonly TGroup[]
): { singleGroups: TGroup[]; variantGroups: TGroup[] } {
    const singleGroups: TGroup[] = [];
    const variantGroups: TGroup[] = [];

    for (const group of groups) {
        if (group.hasVariants) {
            variantGroups.push(group);
        } else {
            singleGroups.push(group);
        }
    }

    return { singleGroups, variantGroups };
}

export function filterMenuGroupsBySelection<TGroup extends { product: Product }>(
    groups: readonly TGroup[],
    selectedMenuId: string
): TGroup[] {
    if (!selectedMenuId || selectedMenuId === 'all') {
        return [...groups];
    }
    return groups.filter((g) => g.product.id === selectedMenuId);
}

export interface SalesRowMetrics {
    soldQty: number;
    nonSoldQty: number;
    isOverflow: boolean;
    sellThroughPercent: number;
}

export function computeSalesRowMetrics(
    preparedQty: number,
    wasteQty: number,
    freeQty: number,
    leftoverQty: number
): SalesRowMetrics {
    const safePrepared = Number.isFinite(preparedQty) && preparedQty > 0 ? preparedQty : 0;
    const safeWaste = Number.isFinite(wasteQty) && wasteQty > 0 ? wasteQty : 0;
    const safeFree = Number.isFinite(freeQty) && freeQty > 0 ? freeQty : 0;
    const safeLeftover = Number.isFinite(leftoverQty) && leftoverQty > 0 ? leftoverQty : 0;

    const nonSoldQty = safeWaste + safeFree + safeLeftover;
    const isOverflow = nonSoldQty > safePrepared;
    const soldQty = Math.max(0, safePrepared - nonSoldQty);
    const sellThroughPercent = safePrepared > 0 ? (soldQty / safePrepared) * 100 : 0;

    return {
        soldQty,
        nonSoldQty,
        isOverflow,
        sellThroughPercent
    };
}

export interface StockItemSummaryInput {
    stockYesterday: number;
    confirmedProduction: number;
    confirmedTransfer: number;
    leftover: number;
    confirmedFree: number;
    confirmedWaste: number;
}

export interface StockGroupTotals {
    totalYesterday: number;
    totalStock: number;
    totalTransfer: number;
    totalLeftover: number;
    totalFree: number;
    totalWaste: number;
}

export function computeStockGroupTotals(
    items: readonly StockItemSummaryInput[]
): StockGroupTotals {
    let totalYesterday = 0;
    let totalStock = 0;
    let totalTransfer = 0;
    let totalLeftover = 0;
    let totalFree = 0;
    let totalWaste = 0;

    for (const item of items) {
        const y = Number.isFinite(item.stockYesterday) ? item.stockYesterday : 0;
        const p = Number.isFinite(item.confirmedProduction) ? item.confirmedProduction : 0;
        const t = Number.isFinite(item.confirmedTransfer) ? item.confirmedTransfer : 0;
        const l = Number.isFinite(item.leftover) ? item.leftover : 0;
        const f = Number.isFinite(item.confirmedFree) ? item.confirmedFree : 0;
        const w = Number.isFinite(item.confirmedWaste) ? item.confirmedWaste : 0;

        totalYesterday += y;
        totalStock += y + p;
        totalTransfer += t;
        totalLeftover += l;
        totalFree += f;
        totalWaste += w;
    }

    return {
        totalYesterday,
        totalStock,
        totalTransfer,
        totalLeftover,
        totalFree,
        totalWaste
    };
}
