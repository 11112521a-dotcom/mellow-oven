import React, { useMemo, useState } from 'react';
import {
    ArrowDown,
    ArrowUp,
    ArrowUpDown,
    Calendar,
    ChevronDown,
    Package,
    RotateCcw,
    Store
} from 'lucide-react';
import { Product } from '@/types';
import { DailyBreakdown, DailyProductDetail } from '@/src/lib/dashboard/marketAnalysisUtils';
import { formatCurrency } from '@/src/lib/utils';
import { getCategoryIcon } from '@/src/lib/menu/menuUtils';
import {
    DAILY_BREAKDOWN_COLUMN_LABELS,
    DEFAULT_DAILY_BREAKDOWN_SORT,
    DailyBreakdownSortConfig,
    DailyBreakdownSortKey,
    getDailySortSummaryText,
    getSortAnnouncement,
    nextDailyBreakdownSort,
    resolveProductCategory,
    sortDailyProductDetails
} from '@/src/lib/salesReport/dailyBreakdownSort';

interface DailyBreakdownAccordionProps {
    dailyBreakdown: DailyBreakdown[];
    products: Product[];
}

interface SortableColumnDef {
    key: DailyBreakdownSortKey;
    align: 'left' | 'center' | 'right';
}

const COLUMNS: readonly SortableColumnDef[] = [
    { key: 'product', align: 'left' },
    { key: 'preparedQty', align: 'center' },
    { key: 'quantity', align: 'center' },
    { key: 'leftoverQty', align: 'center' },
    { key: 'eatGiveaway', align: 'center' },
    { key: 'wasteQty', align: 'center' },
    { key: 'revenue', align: 'right' },
    { key: 'profit', align: 'right' }
] as const;

export const DailyBreakdownAccordion: React.FC<DailyBreakdownAccordionProps> = ({
    dailyBreakdown,
    products
}) => {
    const [sortConfig, setSortConfig] = useState<DailyBreakdownSortConfig>(
        DEFAULT_DAILY_BREAKDOWN_SORT
    );
    const [sortAnnouncement, setSortAnnouncement] = useState('');

    const categoryByProductId = useMemo(
        () => new Map(products.map((product) => [product.id, product.category])),
        [products]
    );

    const totalRowCount = useMemo(
        () => dailyBreakdown.reduce((sum, day) => sum + day.products.length, 0),
        [dailyBreakdown]
    );

    const isDefaultSort =
        sortConfig.key === DEFAULT_DAILY_BREAKDOWN_SORT.key &&
        sortConfig.direction === DEFAULT_DAILY_BREAKDOWN_SORT.direction;

    const handleSortClick = (clickedKey: DailyBreakdownSortKey) => {
        const next = nextDailyBreakdownSort(sortConfig, clickedKey);
        setSortConfig(next);
        setSortAnnouncement(getSortAnnouncement(next, totalRowCount));
    };

    const handleResetSort = () => {
        setSortConfig(DEFAULT_DAILY_BREAKDOWN_SORT);
        setSortAnnouncement(getSortAnnouncement(DEFAULT_DAILY_BREAKDOWN_SORT, totalRowCount));
    };

    return (
        <section className="space-y-4 mb-6">
            {/* Global Header + Active Sort Controls */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <h3 className="text-lg font-bold text-cafe-900 flex items-center gap-2">
                    <Calendar className="text-orange-500" size={20} />
                    รายละเอียดสต็อกและยอดขายรายวัน (Daily Stock &amp; Sales Breakdown)
                </h3>

                {dailyBreakdown.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900">
                            <ArrowUpDown size={13} aria-hidden="true" className="text-amber-600" />
                            เรียงตาม: {getDailySortSummaryText(sortConfig)}
                        </span>
                        {!isDefaultSort && (
                            <button
                                type="button"
                                onClick={handleResetSort}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-cafe-200 text-xs font-semibold text-cafe-700 hover:bg-cafe-50 transition-colors"
                            >
                                <RotateCcw size={12} aria-hidden="true" />
                                กลับค่าเริ่มต้น
                            </button>
                        )}
                    </div>
                )}
            </div>

            {/* Single Live Status Announcement for Screen Readers */}
            <div role="status" aria-live="polite" className="sr-only">
                {sortAnnouncement}
            </div>

            {dailyBreakdown.length === 0 ? (
                <div className="bg-white rounded-2xl p-8 text-center border border-cafe-100">
                    <p className="text-cafe-500">ไม่มีข้อมูลรายวันในช่วงเวลานี้</p>
                </div>
            ) : (
                <div className="space-y-3">
                    {dailyBreakdown.map((day) => {
                        const totalEatQty = day.products.reduce((sum, p) => sum + (p.eatQty || 0), 0);
                        const totalGiveawayQty = day.products.reduce(
                            (sum, p) => sum + (p.giveawayQty || 0),
                            0
                        );
                        const totalWasteQty = day.products.reduce(
                            (sum, p) => sum + (p.wasteQty || 0),
                            0
                        );
                        const formattedDate = new Date(day.date).toLocaleDateString('th-TH', {
                            day: 'numeric',
                            month: 'long',
                            year: 'numeric',
                            weekday: 'long'
                        });

                        const rawMarketProducts = day.products.filter(
                            (p) => !p.marketName?.startsWith('ฝากขาย:')
                        );
                        const rawConsignmentProducts = day.products.filter((p) =>
                            p.marketName?.startsWith('ฝากขาย:')
                        );

                        const marketProducts = sortDailyProductDetails(
                            rawMarketProducts,
                            sortConfig,
                            categoryByProductId
                        );
                        const consignmentProducts = sortDailyProductDetails(
                            rawConsignmentProducts,
                            sortConfig,
                            categoryByProductId
                        );

                        const uniqueMarkets = Array.from(
                            new Set(day.products.map((p) => p.marketName).filter(Boolean))
                        );
                        const marketShops = uniqueMarkets.filter((m) => !m.startsWith('ฝากขาย:'));
                        const consignmentShops = uniqueMarkets
                            .filter((m) => m.startsWith('ฝากขาย:'))
                            .map((m) => m.replace('ฝากขาย:', '').trim());

                        const marketRevenue = rawMarketProducts.reduce((sum, p) => sum + p.revenue, 0);
                        const marketProfit = rawMarketProducts.reduce((sum, p) => sum + p.profit, 0);
                        const consignmentRevenue = rawConsignmentProducts.reduce(
                            (sum, p) => sum + p.revenue,
                            0
                        );
                        const consignmentProfit = rawConsignmentProducts.reduce(
                            (sum, p) => sum + p.profit,
                            0
                        );

                        const captionId = `daily-breakdown-caption-${day.date}`;

                        const renderRow = (
                            p: DailyProductDetail,
                            idx: number,
                            isConsignment: boolean
                        ) => {
                            const eatGiveaway = (p.eatQty || 0) + (p.giveawayQty || 0);
                            const displayMarketName =
                                isConsignment && p.marketName
                                    ? p.marketName.replace('ฝากขาย:', '').trim()
                                    : p.marketName;
                            const resolvedCategory = resolveProductCategory(p, categoryByProductId);
                            const rowKey = `${p.marketName || 'market'}-${p.productId}-${p.variantId || p.variantName || 'base'}-${idx}`;

                            return (
                                <tr key={rowKey} className="hover:bg-white transition-colors">
                                    <td className="px-5 py-3">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <span className="font-semibold text-cafe-900">
                                                {p.productName}
                                            </span>
                                            {sortConfig.key === 'product' && (
                                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-50/80 text-amber-800 border border-amber-200/70 text-[10px] font-medium">
                                                    <span aria-hidden="true">
                                                        {getCategoryIcon(resolvedCategory)}
                                                    </span>
                                                    {resolvedCategory}
                                                </span>
                                            )}
                                        </div>
                                        <div className="flex flex-wrap items-center gap-2 mt-0.5">
                                            {p.variantName ? (
                                                <span className="text-[11px] font-medium text-cafe-600">
                                                    {p.variantName}
                                                </span>
                                            ) : null}
                                            {p.marketName && (
                                                <span
                                                    className={`inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-medium border ${
                                                        isConsignment
                                                            ? 'bg-purple-50 text-purple-700 border-purple-200'
                                                            : 'bg-blue-50 text-blue-700 border-blue-200'
                                                    }`}
                                                >
                                                    {isConsignment
                                                        ? `📦 ฝากขาย: ${displayMarketName}`
                                                        : `🏪 ${displayMarketName}`}
                                                </span>
                                            )}
                                        </div>
                                    </td>
                                    <td className="px-4 py-3 text-center font-medium text-stone-600 tabular-nums">
                                        {p.preparedQty !== undefined ? `${p.preparedQty} ชิ้น` : '-'}
                                    </td>
                                    <td className="px-4 py-3 text-center font-bold text-cafe-800 tabular-nums">
                                        {p.quantity}
                                    </td>
                                    <td className="px-4 py-3 text-center font-medium text-stone-600 tabular-nums">
                                        {p.leftoverQty !== undefined ? `${p.leftoverQty} ชิ้น` : '-'}
                                    </td>
                                    <td
                                        className={`px-4 py-3 text-center font-medium tabular-nums ${
                                            eatGiveaway > 0 ? 'text-amber-600' : 'text-cafe-300'
                                        }`}
                                    >
                                        {eatGiveaway > 0 ? `${eatGiveaway} ชิ้น` : '-'}
                                    </td>
                                    <td
                                        className={`px-4 py-3 text-center font-medium tabular-nums ${
                                            p.wasteQty && p.wasteQty > 0
                                                ? 'text-red-600'
                                                : 'text-cafe-300'
                                        }`}
                                    >
                                        {p.wasteQty && p.wasteQty > 0 ? `${p.wasteQty} ชิ้น` : '-'}
                                    </td>
                                    <td className="px-4 py-3 text-right font-semibold text-cafe-900 tabular-nums">
                                        {formatCurrency(p.revenue)}
                                    </td>
                                    <td className="px-4 py-3 text-right font-bold text-green-600 tabular-nums">
                                        {formatCurrency(p.profit)}
                                    </td>
                                </tr>
                            );
                        };

                        return (
                            <details
                                key={day.date}
                                className="group bg-white rounded-2xl shadow-sm border border-cafe-100 overflow-hidden [&_summary::-webkit-details-marker]:hidden"
                            >
                                <summary className="flex flex-col md:flex-row md:items-center justify-between p-5 cursor-pointer bg-gradient-to-r hover:from-amber-50/50 hover:to-white transition-colors min-h-[44px] gap-4">
                                    <div className="flex items-center gap-4">
                                        <div className="w-10 h-10 bg-amber-100 rounded-xl flex items-center justify-center text-amber-600 shrink-0">
                                            <Calendar size={20} />
                                        </div>
                                        <div>
                                            <h4 className="font-bold text-cafe-900 text-base">
                                                {formattedDate}
                                            </h4>
                                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-cafe-500 mt-1">
                                                <span className="tabular-nums">
                                                    ขาย {day.soldQty} ชิ้น
                                                </span>
                                                {totalEatQty + totalGiveawayQty > 0 && (
                                                    <span className="text-amber-600 font-medium tabular-nums">
                                                        กิน/แจก {totalEatQty + totalGiveawayQty} ชิ้น
                                                    </span>
                                                )}
                                                {totalWasteQty > 0 && (
                                                    <span className="text-red-500 font-medium tabular-nums">
                                                        เสีย {totalWasteQty} ชิ้น
                                                    </span>
                                                )}
                                                {marketShops.length > 0 && (
                                                    <span className="inline-flex items-center gap-1 text-[11px] text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-100">
                                                        <Store size={12} className="text-blue-600" />
                                                        {marketShops.join(', ')}
                                                    </span>
                                                )}
                                                {consignmentShops.length > 0 && (
                                                    <span className="inline-flex items-center gap-1 text-[11px] text-purple-700 bg-purple-50 px-2 py-0.5 rounded-full border border-purple-100">
                                                        <Package size={12} className="text-purple-600" />
                                                        ฝากขาย: {consignmentShops.join(', ')}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-6 self-end md:self-center ml-14 md:ml-0">
                                        <div className="flex gap-4 md:gap-6 tabular-nums">
                                            {marketRevenue > 0 && (
                                                <div className="text-right border-r border-cafe-100 pr-4 md:pr-6">
                                                    <div className="text-[10px] text-blue-600 font-medium uppercase tracking-wider mb-0.5">
                                                        🏪 ตลาด
                                                    </div>
                                                    <div className="font-bold text-cafe-900">
                                                        {formatCurrency(marketRevenue)}
                                                    </div>
                                                    <div className="text-[11px] text-green-600 font-semibold">
                                                        กำไร {formatCurrency(marketProfit)}
                                                    </div>
                                                </div>
                                            )}
                                            {consignmentRevenue > 0 && (
                                                <div className="text-right border-r border-cafe-100 pr-4 md:pr-6">
                                                    <div className="text-[10px] text-purple-600 font-medium uppercase tracking-wider mb-0.5">
                                                        📦 ฝากขาย
                                                    </div>
                                                    <div className="font-bold text-cafe-900">
                                                        {formatCurrency(consignmentRevenue)}
                                                    </div>
                                                    <div className="text-[11px] text-green-600 font-semibold">
                                                        กำไร {formatCurrency(consignmentProfit)}
                                                    </div>
                                                </div>
                                            )}
                                            <div className="text-right">
                                                <div className="text-[10px] text-amber-600 font-medium uppercase tracking-wider mb-0.5">
                                                    รวมทั้งหมด
                                                </div>
                                                <div className="font-bold text-cafe-900 text-base">
                                                    {formatCurrency(day.revenue)}
                                                </div>
                                                <div className="text-[11px] text-green-600 font-semibold">
                                                    กำไร {formatCurrency(day.profit)}
                                                </div>
                                            </div>
                                        </div>
                                        <div className="w-8 h-8 rounded-full bg-cafe-50 flex items-center justify-center shrink-0 group-open:rotate-180 transition-transform text-cafe-500">
                                            <ChevronDown size={20} />
                                        </div>
                                    </div>
                                </summary>

                                <div
                                    role="region"
                                    aria-labelledby={captionId}
                                    tabIndex={0}
                                    className="p-0 border-t border-cafe-100 bg-cafe-50/30 overflow-x-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-600"
                                >
                                    <table className="w-full min-w-[680px] text-xs">
                                        <caption id={captionId} className="sr-only">
                                            รายละเอียดสต็อกและยอดขายประจำ{formattedDate}
                                        </caption>
                                        <thead className="bg-white border-b border-cafe-100">
                                            <tr>
                                                {COLUMNS.map((col) => {
                                                    const isActive = sortConfig.key === col.key;
                                                    const justifyClass =
                                                        col.align === 'left'
                                                            ? 'justify-start px-5'
                                                            : col.align === 'right'
                                                              ? 'justify-end px-4'
                                                              : 'justify-center px-4';

                                                    return (
                                                        <th
                                                            key={col.key}
                                                            scope="col"
                                                            aria-sort={
                                                                isActive
                                                                    ? sortConfig.direction === 'asc'
                                                                        ? 'ascending'
                                                                        : 'descending'
                                                                    : undefined
                                                            }
                                                            className={`p-0 transition-colors ${
                                                                isActive ? 'bg-amber-50/70' : ''
                                                            }`}
                                                        >
                                                            <button
                                                                type="button"
                                                                aria-description="Sortable"
                                                                onClick={() => handleSortClick(col.key)}
                                                                className={`w-full min-h-[40px] py-3 flex items-center gap-1 font-semibold whitespace-nowrap transition-colors focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-amber-600 ${justifyClass} ${
                                                                    isActive
                                                                        ? 'text-amber-800'
                                                                        : 'text-cafe-700 hover:text-amber-800 hover:bg-amber-50/40'
                                                                }`}
                                                            >
                                                                <span>
                                                                    {DAILY_BREAKDOWN_COLUMN_LABELS[col.key]}
                                                                </span>
                                                                {isActive ? (
                                                                    sortConfig.direction === 'asc' ? (
                                                                        <ArrowUp
                                                                            size={13}
                                                                            aria-hidden="true"
                                                                            className="text-amber-700 shrink-0"
                                                                        />
                                                                    ) : (
                                                                        <ArrowDown
                                                                            size={13}
                                                                            aria-hidden="true"
                                                                            className="text-amber-700 shrink-0"
                                                                        />
                                                                    )
                                                                ) : (
                                                                    <ArrowUpDown
                                                                        size={12}
                                                                        aria-hidden="true"
                                                                        className="text-cafe-400 opacity-50 shrink-0"
                                                                    />
                                                                )}
                                                            </button>
                                                        </th>
                                                    );
                                                })}
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-cafe-100">
                                            {marketProducts.length > 0 && (
                                                <>
                                                    <tr className="bg-blue-50/20 border-b border-blue-100/50">
                                                        <td
                                                            colSpan={8}
                                                            className="px-5 py-2.5 font-bold text-blue-900 text-[10px] uppercase tracking-wider"
                                                        >
                                                            🏪 ยอดขายตลาด / หน้าร้าน
                                                        </td>
                                                    </tr>
                                                    {marketProducts.map((p, idx) => renderRow(p, idx, false))}
                                                </>
                                            )}
                                            {consignmentProducts.length > 0 && (
                                                <>
                                                    <tr className="bg-purple-50/20 border-b border-purple-100/50">
                                                        <td
                                                            colSpan={8}
                                                            className="px-5 py-2.5 font-bold text-purple-900 text-[10px] uppercase tracking-wider"
                                                        >
                                                            📦 ยอดขายฝากร้าน (Consignment)
                                                        </td>
                                                    </tr>
                                                    {consignmentProducts.map((p, idx) =>
                                                        renderRow(p, idx, true)
                                                    )}
                                                </>
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            </details>
                        );
                    })}
                </div>
            )}
        </section>
    );
};
