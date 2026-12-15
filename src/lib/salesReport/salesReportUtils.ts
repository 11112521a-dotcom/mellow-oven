import { ExternalShop, ProductSaleLog } from '@/types';
import { ProductGroupStats } from '@/src/lib/salesAnalytics';

const THAI_COLLATOR = new Intl.Collator('th', { numeric: true, sensitivity: 'base' });
const MS_PER_DAY = 1000 * 60 * 60 * 24;

export type SaleTypeFilter = 'all' | 'market' | 'consignment';

export type MenuSortColumn =
    | 'productName'
    | 'totalQuantity'
    | 'totalRevenue'
    | 'totalCost'
    | 'totalProfit'
    | 'margin'
    | 'totalEatGiveaway'
    | 'totalWaste';

export interface MenuSortState {
    column: MenuSortColumn;
    direction: 'asc' | 'desc';
}

export const DEFAULT_MENU_SORT: MenuSortState = {
    column: 'totalRevenue',
    direction: 'desc',
};

export interface PeriodGrowthResult {
    revenueGrowth: number;
    profitGrowth: number;
    quantityGrowth: number;
    prevRevenue: number;
    prevProfit: number;
    prevQuantity: number;
    hasPreviousData: boolean;
    prevStartDate: string;
    prevEndDate: string;
}

/** Format a local Date object to YYYY-MM-DD without UTC conversion drift. */
export function formatDateLocal(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

/** Parse YYYY-MM-DD into a local midnight Date without UTC shift. */
export function parseLocalDate(dateStr: string): Date {
    const parts = dateStr.split('-').map(Number);
    if (parts.length === 3 && !parts.some(Number.isNaN)) {
        const [year, month, day] = parts;
        return new Date(year, month - 1, day);
    }
    const fallback = new Date(dateStr);
    return Number.isNaN(fallback.getTime()) ? new Date() : fallback;
}

/** Check whether a sale log belongs to consignment / external shop channels. */
export function isConsignmentSale(sale: ProductSaleLog, externalShops: ExternalShop[]): boolean {
    return (
        externalShops.some((s) => s.id === sale.marketId) ||
        Boolean(sale.marketName?.startsWith('ฝากขาย:'))
    );
}

/** Calculate growth percentages against the exact previous period of equal length in local time. */
export function calculatePeriodGrowth(params: {
    productSales: ProductSaleLog[];
    startDate: string;
    endDate: string;
    selectedMarket: string;
    saleTypeFilter: SaleTypeFilter;
    externalShops: ExternalShop[];
    currentSummary: {
        totalRevenue: number;
        totalProfit: number;
        totalQuantity: number;
    };
}): PeriodGrowthResult {
    const {
        productSales,
        startDate,
        endDate,
        selectedMarket,
        saleTypeFilter,
        externalShops,
        currentSummary,
    } = params;

    const start = parseLocalDate(startDate);
    const end = parseLocalDate(endDate);
    const rawDays = Math.round((end.getTime() - start.getTime()) / MS_PER_DAY) + 1;
    const periodLength = Math.max(1, rawDays);

    const prevEnd = new Date(start.getFullYear(), start.getMonth(), start.getDate() - 1);
    const prevStart = new Date(
        prevEnd.getFullYear(),
        prevEnd.getMonth(),
        prevEnd.getDate() - (periodLength - 1)
    );

    const prevStartDate = formatDateLocal(prevStart);
    const prevEndDate = formatDateLocal(prevEnd);

    const prevSales = productSales.filter((sale) => {
        const matchDate = sale.saleDate >= prevStartDate && sale.saleDate <= prevEndDate;
        const matchMarket = selectedMarket === 'all' || sale.marketId === selectedMarket;

        let matchType = true;
        if (saleTypeFilter !== 'all') {
            const consignment = isConsignmentSale(sale, externalShops);
            if (saleTypeFilter === 'market' && consignment) matchType = false;
            if (saleTypeFilter === 'consignment' && !consignment) matchType = false;
        }

        return matchDate && matchMarket && matchType;
    });

    const hasPreviousData = prevSales.length > 0;
    const prevRevenue = prevSales.reduce((sum, s) => sum + s.totalRevenue, 0);
    const prevProfit = prevSales.reduce((sum, s) => sum + s.grossProfit, 0);
    const prevQuantity = prevSales.reduce((sum, s) => sum + s.quantitySold, 0);

    const revenueGrowth =
        prevRevenue > 0 ? ((currentSummary.totalRevenue - prevRevenue) / prevRevenue) * 100 : 0;
    const profitGrowth =
        prevProfit > 0 ? ((currentSummary.totalProfit - prevProfit) / prevProfit) * 100 : 0;
    const quantityGrowth =
        prevQuantity > 0 ? ((currentSummary.totalQuantity - prevQuantity) / prevQuantity) * 100 : 0;

    return {
        revenueGrowth,
        profitGrowth,
        quantityGrowth,
        prevRevenue,
        prevProfit,
        prevQuantity,
        hasPreviousData,
        prevStartDate,
        prevEndDate,
    };
}

/** Toggle or switch active column sort state for the menu sales table. */
export function getNextMenuSortState(
    current: MenuSortState,
    column: MenuSortColumn
): MenuSortState {
    if (current.column === column) {
        return {
            column,
            direction: current.direction === 'asc' ? 'desc' : 'asc',
        };
    }
    return {
        column,
        direction: column === 'productName' ? 'asc' : 'desc',
    };
}

function getNumericColumnValue(group: ProductGroupStats, column: Exclude<MenuSortColumn, 'productName'>): number {
    switch (column) {
        case 'totalQuantity':
            return group.totalQuantity;
        case 'totalRevenue':
            return group.totalRevenue;
        case 'totalCost':
            return group.totalCost;
        case 'totalProfit':
            return group.totalProfit;
        case 'margin':
            return group.totalRevenue > 0 ? (group.totalProfit / group.totalRevenue) * 100 : 0;
        case 'totalEatGiveaway':
            return group.totalEatGiveaway;
        case 'totalWaste':
            return group.totalWaste;
    }
}

/** Filter product groups by Thai/English query and sort cleanly (grouping by category for name sorts). */
export function filterAndSortProductGroups(
    groups: ProductGroupStats[],
    query: string,
    sort: MenuSortState
): ProductGroupStats[] {
    const trimmed = query.trim().toLowerCase();
    const filtered = trimmed
        ? groups.filter(
              (item) =>
                  item.productName.toLowerCase().includes(trimmed) ||
                  (item.category || '').toLowerCase().includes(trimmed)
          )
        : [...groups];

    const dir = sort.direction === 'asc' ? 1 : -1;

    return filtered.sort((a, b) => {
        if (sort.column === 'productName') {
            const catCmp = THAI_COLLATOR.compare(a.category || '', b.category || '');
            if (catCmp !== 0) return catCmp * dir;

            const nameCmp = THAI_COLLATOR.compare(a.productName, b.productName);
            if (nameCmp !== 0) return nameCmp * dir;

            return b.totalRevenue - a.totalRevenue;
        }

        const valA = getNumericColumnValue(a, sort.column);
        const valB = getNumericColumnValue(b, sort.column);
        if (valA !== valB) return (valA - valB) * dir;

        if (b.totalRevenue !== a.totalRevenue) return b.totalRevenue - a.totalRevenue;
        return THAI_COLLATOR.compare(a.productName, b.productName);
    });
}

/** Escape a CSV cell according to RFC-4180. */
export function escapeCsvCell(value: string | number | null | undefined): string {
    if (value === null || value === undefined) return '';
    const str = String(value);
    if (/[",\r\n]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
}

const CSV_HEADERS = [
    'วันที่',
    'ตลาด/ช่องทาง',
    'หมวดหมู่',
    'สินค้า',
    'ตัวเลือก',
    'ขายได้ (ชิ้น)',
    'กินเอง (ชิ้น)',
    'แจกฟรี (ชิ้น)',
    'ของเสีย (ชิ้น)',
    'รายรับ (บาท)',
    'ต้นทุน (บาท)',
    'กำไรขั้นต้น (บาท)',
    'สภาพอากาศ',
];

/** Build a UTF-8 BOM CSV string for Microsoft Excel with full Thai character support. */
export function buildSalesCsv(
    sales: ProductSaleLog[],
    getMarketName: (id: string) => string
): string {
    const sorted = [...sales].sort((a, b) => {
        const dateCmp = b.saleDate.localeCompare(a.saleDate);
        if (dateCmp !== 0) return dateCmp;
        return THAI_COLLATOR.compare(a.productName, b.productName);
    });

    const lines: string[] = [CSV_HEADERS.map(escapeCsvCell).join(',')];

    for (const sale of sorted) {
        const row = [
            sale.saleDate,
            getMarketName(sale.marketId),
            sale.category || '',
            sale.productName,
            sale.variantName || '',
            sale.quantitySold,
            sale.eatQty || 0,
            sale.giveawayQty || 0,
            sale.wasteQty || 0,
            Number(sale.totalRevenue.toFixed(2)),
            Number(sale.totalCost.toFixed(2)),
            Number(sale.grossProfit.toFixed(2)),
            sale.weatherCondition || '',
        ];
        lines.push(row.map(escapeCsvCell).join(','));
    }

    return `\uFEFF${lines.join('\r\n')}`;
}

/** Trigger browser download of filtered sales logs as a CSV file. */
export function downloadSalesCsv(
    sales: ProductSaleLog[],
    getMarketName: (id: string) => string,
    startDate: string,
    endDate: string
): void {
    const csvContent = buildSalesCsv(sales, getMarketName);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `sales-report-${startDate}_to_${endDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}
