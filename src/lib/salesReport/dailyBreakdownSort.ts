import { DailyProductDetail } from '@/src/lib/dashboard/marketAnalysisUtils';

export type DailyBreakdownSortKey =
    | 'product'
    | 'preparedQty'
    | 'quantity'
    | 'leftoverQty'
    | 'eatGiveaway'
    | 'wasteQty'
    | 'revenue'
    | 'profit';

export type SortDirection = 'asc' | 'desc';

export interface DailyBreakdownSortConfig {
    key: DailyBreakdownSortKey;
    direction: SortDirection;
}

export const DEFAULT_DAILY_BREAKDOWN_SORT: DailyBreakdownSortConfig = {
    key: 'product',
    direction: 'asc'
};

export const DAILY_BREAKDOWN_COLUMN_LABELS: Record<DailyBreakdownSortKey, string> = {
    product: 'สินค้า',
    preparedQty: 'เอาไป (เตรียม)',
    quantity: 'ขายได้ (ชิ้น)',
    leftoverQty: 'เหลือ (หน้าร้าน)',
    eatGiveaway: 'กิน/แจก',
    wasteQty: 'เสีย',
    revenue: 'รายรับ',
    profit: 'กำไร'
};

const THAI_COLLATOR = new Intl.Collator('th', { numeric: true, sensitivity: 'base' });
const FALLBACK_CATEGORY = 'ไม่ระบุหมวดหมู่';

export function resolveProductCategory(
    item: DailyProductDetail,
    categoryByProductId?: ReadonlyMap<string, string>
): string {
    const raw = item.category?.trim() || categoryByProductId?.get(item.productId)?.trim();
    return raw || FALLBACK_CATEGORY;
}

export function nextDailyBreakdownSort(
    current: DailyBreakdownSortConfig,
    clickedKey: DailyBreakdownSortKey
): DailyBreakdownSortConfig {
    if (current.key === clickedKey) {
        return {
            key: clickedKey,
            direction: current.direction === 'asc' ? 'desc' : 'asc'
        };
    }

    return {
        key: clickedKey,
        direction: clickedKey === 'product' ? 'asc' : 'desc'
    };
}

export function getNumericSortValue(
    item: DailyProductDetail,
    key: Exclude<DailyBreakdownSortKey, 'product'>
): number | null {
    switch (key) {
        case 'preparedQty':
            return typeof item.preparedQty === 'number' && Number.isFinite(item.preparedQty)
                ? item.preparedQty
                : null;
        case 'leftoverQty':
            return typeof item.leftoverQty === 'number' && Number.isFinite(item.leftoverQty)
                ? item.leftoverQty
                : null;
        case 'quantity':
            return Number.isFinite(item.quantity) ? item.quantity : null;
        case 'eatGiveaway':
            return (item.eatQty || 0) + (item.giveawayQty || 0);
        case 'wasteQty':
            return item.wasteQty || 0;
        case 'revenue':
            return Number.isFinite(item.revenue) ? item.revenue : null;
        case 'profit':
            return Number.isFinite(item.profit) ? item.profit : null;
    }
}

function compareByProductHierarchy(
    a: DailyProductDetail,
    b: DailyProductDetail,
    categoryByProductId: ReadonlyMap<string, string> | undefined,
    direction: SortDirection
): number {
    const factor = direction === 'asc' ? 1 : -1;

    const catA = resolveProductCategory(a, categoryByProductId);
    const catB = resolveProductCategory(b, categoryByProductId);
    const catCmp = THAI_COLLATOR.compare(catA, catB);
    if (catCmp !== 0) return catCmp * factor;

    const nameCmp = THAI_COLLATOR.compare(a.productName.trim(), b.productName.trim());
    if (nameCmp !== 0) return nameCmp * factor;

    // Within the same menu, items with no variant always appear first
    const varA = a.variantName?.trim() || '';
    const varB = b.variantName?.trim() || '';
    const hasVarA = varA.length > 0 ? 1 : 0;
    const hasVarB = varB.length > 0 ? 1 : 0;
    if (hasVarA !== hasVarB) return hasVarA - hasVarB;

    if (varA !== varB) {
        const varCmp = THAI_COLLATOR.compare(varA, varB);
        if (varCmp !== 0) return varCmp * factor;
    }

    return THAI_COLLATOR.compare(a.marketName || '', b.marketName || '');
}

export function sortDailyProductDetails(
    items: readonly DailyProductDetail[],
    sort: DailyBreakdownSortConfig,
    categoryByProductId?: ReadonlyMap<string, string>
): DailyProductDetail[] {
    if (items.length <= 1) return [...items];

    return [...items].sort((a, b) => {
        if (sort.key === 'product') {
            return compareByProductHierarchy(a, b, categoryByProductId, sort.direction);
        }

        const valA = getNumericSortValue(a, sort.key);
        const valB = getNumericSortValue(b, sort.key);

        if (valA === null && valB === null) {
            return compareByProductHierarchy(a, b, categoryByProductId, 'asc');
        }
        // Push missing values ("-") to the bottom regardless of sort direction
        if (valA === null) return 1;
        if (valB === null) return -1;

        if (valA !== valB) {
            const factor = sort.direction === 'asc' ? 1 : -1;
            return (valA - valB) * factor;
        }

        return compareByProductHierarchy(a, b, categoryByProductId, 'asc');
    });
}

export function getDailySortSummaryText(sort: DailyBreakdownSortConfig): string {
    const label = DAILY_BREAKDOWN_COLUMN_LABELS[sort.key];
    if (sort.key === 'product') {
        return sort.direction === 'asc' ? `${label} (ก→ฮ)` : `${label} (ฮ→ก)`;
    }
    return sort.direction === 'desc' ? `${label} (มาก→น้อย)` : `${label} (น้อย→มาก)`;
}

export function getSortAnnouncement(
    sort: DailyBreakdownSortConfig,
    rowCount: number
): string {
    const dirLabel = sort.direction === 'asc' ? 'น้อยไปมาก' : 'มากไปน้อย';
    return `เรียงตาม ${DAILY_BREAKDOWN_COLUMN_LABELS[sort.key]} ${dirLabel} ทั้งหมด ${rowCount} รายการ`;
}
