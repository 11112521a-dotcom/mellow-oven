import React, { useMemo, useState } from 'react';
import {
    ArrowDown,
    ArrowUp,
    ArrowUpDown,
    BarChart3,
    Calendar,
    ChevronDown,
    ChevronUp,
    Edit2,
    Package,
    Search,
    TrendingDown,
    X,
} from 'lucide-react';
import { Market, ProductSaleLog } from '@/types';
import { formatCurrency } from '@/src/lib/utils';
import { ProductGroupStats, SalesSummary } from '@/src/lib/salesAnalytics';
import {
    DEFAULT_MENU_SORT,
    filterAndSortProductGroups,
    getNextMenuSortState,
    MenuSortColumn,
    MenuSortState,
    parseLocalDate,
} from '@/src/lib/salesReport/salesReportUtils';
import { getWeatherIcon } from '@/src/components/SalesReport/WeatherAnalysisCard';

interface BottomProductItem {
    productName: string;
    category: string;
    totalQuantity: number;
    totalRevenue: number;
    totalProfit: number;
}

interface MenuSalesTableProps {
    productGroups: ProductGroupStats[];
    bottomProducts: BottomProductItem[];
    summary: SalesSummary;
    totalWasteQty: number;
    markets: Market[];
    getMarketName: (id: string) => string;
    onEditSale: (sale: ProductSaleLog) => void;
}

const COLUMNS: Array<{
    key: MenuSortColumn;
    label: string;
    align: 'left' | 'center' | 'right';
}> = [
    { key: 'productName', label: 'สินค้า (เรียงตามหมวด)', align: 'left' },
    { key: 'totalQuantity', label: 'ขายได้', align: 'center' },
    { key: 'totalRevenue', label: 'รายรับ', align: 'right' },
    { key: 'totalCost', label: 'ต้นทุน', align: 'right' },
    { key: 'totalProfit', label: 'กำไร', align: 'right' },
    { key: 'margin', label: 'Margin', align: 'center' },
    { key: 'totalEatGiveaway', label: 'กิน/แจก', align: 'center' },
    { key: 'totalWaste', label: 'เสีย', align: 'center' },
];

const WEATHER_LABEL: Record<string, string> = {
    sunny: 'แดดออก',
    cloudy: 'มีเมฆ',
    rain: 'ฝนตก',
    storm: 'พายุ',
};

export const MenuSalesTable: React.FC<MenuSalesTableProps> = ({
    productGroups,
    bottomProducts,
    summary,
    totalWasteQty,
    markets,
    getMarketName,
    onEditSale,
}) => {
    const [searchQuery, setSearchQuery] = useState('');
    const [sortState, setSortState] = useState<MenuSortState>(DEFAULT_MENU_SORT);
    const [expandedKey, setExpandedKey] = useState<string | null>(null);

    const displayedProducts = useMemo(
        () => filterAndSortProductGroups(productGroups, searchQuery, sortState),
        [productGroups, searchQuery, sortState]
    );

    const filteredTotals = useMemo(() => {
        if (!searchQuery.trim()) {
            return {
                quantity: summary.totalQuantity,
                eatGiveaway: summary.totalEatGiveaway,
                waste: totalWasteQty,
                revenue: summary.totalRevenue,
                cost: summary.totalCost,
                profit: summary.totalProfit,
                margin: summary.profitMargin,
            };
        }
        const quantity = displayedProducts.reduce((s, p) => s + p.totalQuantity, 0);
        const eatGiveaway = displayedProducts.reduce((s, p) => s + p.totalEatGiveaway, 0);
        const waste = displayedProducts.reduce((s, p) => s + p.totalWaste, 0);
        const revenue = displayedProducts.reduce((s, p) => s + p.totalRevenue, 0);
        const cost = displayedProducts.reduce((s, p) => s + p.totalCost, 0);
        const profit = displayedProducts.reduce((s, p) => s + p.totalProfit, 0);
        const margin = revenue > 0 ? (profit / revenue) * 100 : 0;
        return { quantity, eatGiveaway, waste, revenue, cost, profit, margin };
    }, [displayedProducts, searchQuery, summary, totalWasteQty]);

    const handleSortClick = (column: MenuSortColumn) => {
        setSortState((prev) => getNextMenuSortState(prev, column));
    };

    const toggleExpand = (key: string) => {
        setExpandedKey((prev) => (prev === key ? null : key));
    };

    const renderSortIcon = (column: MenuSortColumn) => {
        if (sortState.column !== column) {
            return <ArrowUpDown size={14} className="text-[#B8A99A]" aria-hidden="true" />;
        }
        return sortState.direction === 'asc' ? (
            <ArrowUp size={14} className="text-[#B45309]" aria-hidden="true" />
        ) : (
            <ArrowDown size={14} className="text-[#B45309]" aria-hidden="true" />
        );
    };

    return (
        <div className="space-y-6">
            {/* Main Menu Sales Ledger Card */}
            <div className="bg-white rounded-2xl border border-[#E7DDD1] shadow-sm overflow-hidden">
                {/* Header & Search */}
                <div className="p-4 sm:p-5 bg-[#FFFBF5] border-b border-[#E7DDD1] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                        <h3 className="text-lg font-bold text-[#2C1E16] flex items-center gap-2">
                            <BarChart3 size={20} className="text-[#B45309]" aria-hidden="true" />
                            รายละเอียดการขายรายเมนู
                        </h3>
                        <p className="text-xs text-[#7A6657] mt-0.5">
                            คลิกหัวคอลัมน์เพื่อเรียงลำดับ หรือคลิกที่แถวเพื่อดูรายวันและแก้ไขยอดขาย ({displayedProducts.length} เมนู)
                        </p>
                    </div>

                    <div className="relative w-full sm:w-72">
                        <Search
                            size={16}
                            className="absolute left-3 top-1/2 -translate-y-1/2 text-[#7A6657] pointer-events-none"
                            aria-hidden="true"
                        />
                        <input
                            type="search"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="ค้นหาชื่อเมนู หรือหมวดหมู่..."
                            aria-label="ค้นหาชื่อเมนูหรือหมวดหมู่"
                            className="w-full min-h-[44px] pl-9 pr-9 py-2 rounded-xl border border-[#DFD2C3] bg-white text-sm text-[#2C1E16] placeholder:text-[#A39386] focus:outline-none focus:ring-2 focus:ring-[#B45309]/30 focus:border-[#B45309]"
                        />
                        {searchQuery && (
                            <button
                                type="button"
                                onClick={() => setSearchQuery('')}
                                aria-label="ล้างคำค้นหา"
                                className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#7A6657] hover:bg-[#F6EFE6]"
                            >
                                <X size={14} aria-hidden="true" />
                            </button>
                        )}
                    </div>
                </div>

                {displayedProducts.length === 0 ? (
                    <div className="p-14 text-center">
                        <Package className="mx-auto text-[#DFD2C3] mb-3" size={44} aria-hidden="true" />
                        <p className="text-sm font-medium text-[#2C1E16]">
                            {searchQuery.trim()
                                ? `ไม่พบเมนูที่ตรงกับ "${searchQuery.trim()}"`
                                : 'ไม่มีข้อมูลยอดขายในช่วงเวลาที่เลือก'}
                        </p>
                        <p className="text-xs text-[#7A6657] mt-1">
                            {searchQuery.trim()
                                ? 'ลองค้นหาด้วยคำอื่น หรือล้างคำค้นหา'
                                : 'ลองขยายช่วงเวลาหรือเลือกดูทุกตลาด'}
                        </p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="bg-[#F6EFE6] border-b border-[#E7DDD1]">
                                <tr>
                                    <th className="w-10 px-3 py-3 text-left" aria-label="กางรายละเอียด" />
                                    {COLUMNS.map((col) => {
                                        const isActive = sortState.column === col.key;
                                        const ariaSort: 'ascending' | 'descending' | 'none' = isActive
                                            ? sortState.direction === 'asc'
                                                ? 'ascending'
                                                : 'descending'
                                            : 'none';
                                        const justify =
                                            col.align === 'right'
                                                ? 'justify-end'
                                                : col.align === 'center'
                                                ? 'justify-center'
                                                : 'justify-start';
                                        return (
                                            <th
                                                key={col.key}
                                                aria-sort={ariaSort}
                                                className={`px-4 py-3 font-semibold text-[#2C1E16] whitespace-nowrap text-${col.align}`}
                                            >
                                                <button
                                                    type="button"
                                                    onClick={() => handleSortClick(col.key)}
                                                    className={`inline-flex items-center gap-1.5 min-h-[36px] px-1.5 py-1 rounded-lg hover:bg-[#EFE5D8]/70 transition-colors ${justify}`}
                                                >
                                                    <span className={isActive ? 'text-[#B45309]' : ''}>
                                                        {col.label}
                                                    </span>
                                                    {renderSortIcon(col.key)}
                                                </button>
                                            </th>
                                        );
                                    })}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#F0E8DE]">
                                {displayedProducts.map((product) => {
                                    const rowKey = product.variantId || product.productId;
                                    const isExpanded = expandedKey === rowKey;
                                    const margin =
                                        product.totalRevenue > 0
                                            ? (product.totalProfit / product.totalRevenue) * 100
                                            : 0;

                                    return (
                                        <React.Fragment key={rowKey}>
                                            <tr
                                                onClick={() => toggleExpand(rowKey)}
                                                className={`cursor-pointer transition-colors ${
                                                    isExpanded ? 'bg-[#FFFBF5]' : 'hover:bg-[#FFFBF5]/70'
                                                }`}
                                            >
                                                <td className="px-3 py-3.5">
                                                    <button
                                                        type="button"
                                                        aria-expanded={isExpanded}
                                                        aria-label={`${isExpanded ? 'ซ่อน' : 'ดู'}รายละเอียดรายวันของ ${product.productName}`}
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            toggleExpand(rowKey);
                                                        }}
                                                        className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#7A6657] hover:bg-[#F6EFE6]"
                                                    >
                                                        {isExpanded ? (
                                                            <ChevronUp size={16} aria-hidden="true" />
                                                        ) : (
                                                            <ChevronDown size={16} aria-hidden="true" />
                                                        )}
                                                    </button>
                                                </td>
                                                <td className="px-4 py-3.5">
                                                    <div className="font-semibold text-[#2C1E16]">
                                                        {product.productName}
                                                    </div>
                                                    <div className="text-xs text-[#7A6657]">
                                                        {product.category || 'ไม่ระบุหมวดหมู่'}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3.5 text-center font-semibold text-[#2C1E16] tabular-nums">
                                                    {product.totalQuantity.toLocaleString()}
                                                </td>
                                                <td className="px-4 py-3.5 text-right font-semibold text-[#2C1E16] tabular-nums">
                                                    {formatCurrency(product.totalRevenue)}
                                                </td>
                                                <td className="px-4 py-3.5 text-right text-[#7A6657] tabular-nums">
                                                    {formatCurrency(product.totalCost)}
                                                </td>
                                                <td className="px-4 py-3.5 text-right font-bold text-[#047857] tabular-nums">
                                                    {formatCurrency(product.totalProfit)}
                                                </td>
                                                <td className="px-4 py-3.5 text-center tabular-nums">
                                                    <span
                                                        className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                                                            margin >= 55
                                                                ? 'bg-[#ECFDF5] text-[#047857]'
                                                                : margin >= 35
                                                                ? 'bg-[#FEF3C7] text-[#B45309]'
                                                                : 'bg-[#FFF1F2] text-[#BE123C]'
                                                        }`}
                                                    >
                                                        {margin.toFixed(1)}%
                                                    </span>
                                                </td>
                                                <td
                                                    className={`px-4 py-3.5 text-center tabular-nums ${
                                                        product.totalEatGiveaway > 0
                                                            ? 'text-[#B45309] font-medium'
                                                            : 'text-[#C8BBAE]'
                                                    }`}
                                                >
                                                    {product.totalEatGiveaway > 0
                                                        ? product.totalEatGiveaway.toLocaleString()
                                                        : '-'}
                                                </td>
                                                <td
                                                    className={`px-4 py-3.5 text-center tabular-nums ${
                                                        product.totalWaste > 0
                                                            ? 'text-[#BE123C] font-semibold'
                                                            : 'text-[#C8BBAE]'
                                                    }`}
                                                >
                                                    {product.totalWaste > 0
                                                        ? product.totalWaste.toLocaleString()
                                                        : '-'}
                                                </td>
                                            </tr>

                                            {isExpanded && (
                                                <tr>
                                                    <td colSpan={9} className="p-0 bg-[#FAF6F0] border-t border-[#E7DDD1]">
                                                        <div className="p-4 sm:p-5 space-y-3">
                                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                                <h4 className="text-sm font-bold text-[#2C1E16] flex items-center gap-2">
                                                                    <Calendar size={15} className="text-[#B45309]" aria-hidden="true" />
                                                                    รายการบันทึกแต่ละวัน ({product.dailySales.length} รายการ)
                                                                </h4>
                                                                {product.totalWaste > 0 && (
                                                                    <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-[#FFF1F2] text-[#BE123C] border border-[#FECDD3]">
                                                                        ของเสียรวม {product.totalWaste.toLocaleString()} ชิ้น
                                                                    </span>
                                                                )}
                                                            </div>

                                                            <div className="grid gap-2.5">
                                                                {product.dailySales.map((sale) => {
                                                                    const saleDate = parseLocalDate(sale.saleDate);
                                                                    const marketLabel =
                                                                        markets.find((m) => m.id === sale.marketId)?.name ||
                                                                        getMarketName(sale.marketId);
                                                                    return (
                                                                        <div
                                                                            key={sale.id}
                                                                            className="bg-white rounded-xl p-3.5 border border-[#E7DDD1] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                                                                        >
                                                                            <div className="flex items-center gap-3 min-w-0">
                                                                                <div className="w-12 h-12 shrink-0 rounded-xl bg-[#F6EFE6] border border-[#E7DDD1] flex flex-col items-center justify-center">
                                                                                    <span className="text-sm font-bold text-[#2C1E16] leading-none tabular-nums">
                                                                                        {saleDate.toLocaleDateString('th-TH', { day: 'numeric' })}
                                                                                    </span>
                                                                                    <span className="text-[11px] text-[#7A6657] mt-0.5">
                                                                                        {saleDate.toLocaleDateString('th-TH', { month: 'short' })}
                                                                                    </span>
                                                                                </div>
                                                                                <div className="min-w-0">
                                                                                    <div className="text-sm font-semibold text-[#2C1E16] truncate">
                                                                                        {marketLabel}
                                                                                    </div>
                                                                                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#7A6657] mt-0.5">
                                                                                        {sale.weatherCondition && (
                                                                                            <span className="inline-flex items-center gap-1">
                                                                                                {getWeatherIcon(sale.weatherCondition)}
                                                                                                {WEATHER_LABEL[sale.weatherCondition] ||
                                                                                                    sale.weatherCondition}
                                                                                            </span>
                                                                                        )}
                                                                                        <span>ขาย {sale.quantitySold} ชิ้น</span>
                                                                                        {(sale.eatQty || 0) + (sale.giveawayQty || 0) > 0 && (
                                                                                            <span className="text-[#B45309]">
                                                                                                กิน/แจก {(sale.eatQty || 0) + (sale.giveawayQty || 0)}
                                                                                            </span>
                                                                                        )}
                                                                                        {(sale.wasteQty || 0) > 0 && (
                                                                                            <span className="text-[#BE123C]">
                                                                                                เสีย {sale.wasteQty}
                                                                                            </span>
                                                                                        )}
                                                                                    </div>
                                                                                </div>
                                                                            </div>

                                                                            <div className="flex items-center justify-between sm:justify-end gap-4">
                                                                                <div className="text-left sm:text-right tabular-nums">
                                                                                    <div className="text-sm font-bold text-[#2C1E16]">
                                                                                        {formatCurrency(sale.totalRevenue)}
                                                                                    </div>
                                                                                    <div className="text-xs font-medium text-[#047857]">
                                                                                        กำไร {formatCurrency(sale.grossProfit)}
                                                                                    </div>
                                                                                </div>

                                                                                <button
                                                                                    type="button"
                                                                                    onClick={() => onEditSale(sale)}
                                                                                    className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#DFD2C3] bg-[#FFFBF5] text-xs font-medium text-[#2C1E16] hover:bg-[#F6EFE6] inline-flex items-center gap-1.5 transition-colors"
                                                                                >
                                                                                    <Edit2 size={14} aria-hidden="true" />
                                                                                    แก้ไข
                                                                                </button>
                                                                            </div>
                                                                        </div>
                                                                    );
                                                                })}
                                                            </div>
                                                        </div>
                                                    </td>
                                                </tr>
                                            )}
                                        </React.Fragment>
                                    );
                                })}
                            </tbody>
                            <tfoot className="bg-[#F6EFE6] text-[#2C1E16] border-t-2 border-[#DFD2C3] font-bold">
                                <tr>
                                    <td className="px-3 py-4" />
                                    <td className="px-4 py-4">
                                        {searchQuery.trim() ? 'รวมตามผลการค้นหา' : 'รวมทั้งหมด'}
                                    </td>
                                    <td className="px-4 py-4 text-center tabular-nums">
                                        {filteredTotals.quantity.toLocaleString()}
                                    </td>
                                    <td className="px-4 py-4 text-right tabular-nums">
                                        {formatCurrency(filteredTotals.revenue)}
                                    </td>
                                    <td className="px-4 py-4 text-right tabular-nums text-[#7A6657]">
                                        {formatCurrency(filteredTotals.cost)}
                                    </td>
                                    <td className="px-4 py-4 text-right tabular-nums text-[#047857]">
                                        {formatCurrency(filteredTotals.profit)}
                                    </td>
                                    <td className="px-4 py-4 text-center tabular-nums">
                                        {filteredTotals.margin.toFixed(1)}%
                                    </td>
                                    <td className="px-4 py-4 text-center tabular-nums text-[#B45309]">
                                        {filteredTotals.eatGiveaway > 0
                                            ? filteredTotals.eatGiveaway.toLocaleString()
                                            : '-'}
                                    </td>
                                    <td className="px-4 py-4 text-center tabular-nums text-[#BE123C]">
                                        {filteredTotals.waste > 0 ? filteredTotals.waste.toLocaleString() : '-'}
                                    </td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                )}
            </div>

            {/* Bottom 5 Slow Movers (Warm Bakery Ledger Style) */}
            {bottomProducts.length > 0 && (
                <div className="bg-[#FFFBF5] rounded-2xl border border-[#E7DDD1] p-5 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <div>
                            <h3 className="text-base sm:text-lg font-bold text-[#2C1E16] flex items-center gap-2">
                                <TrendingDown size={18} className="text-[#B45309]" aria-hidden="true" />
                                Top 5 เมนูขายช้า
                            </h3>
                            <p className="text-xs text-[#7A6657] mt-0.5">
                                เมนูที่มียอดขายน้อยที่สุดในช่วงเวลาที่เลือก เพื่อพิจารณาปรับจำนวนผลิต
                            </p>
                        </div>
                        <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A]">
                            ควรทบทวนแผนผลิต
                        </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
                        {bottomProducts.map((item, idx) => (
                            <div
                                key={`${item.productName}-${idx}`}
                                className="bg-white rounded-xl border border-[#E7DDD1] p-3.5 flex items-center justify-between gap-3"
                            >
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <span className="w-7 h-7 shrink-0 rounded-full bg-[#F6EFE6] border border-[#DFD2C3] text-xs font-bold text-[#2C1E16] flex items-center justify-center tabular-nums">
                                        {idx + 1}
                                    </span>
                                    <div className="min-w-0">
                                        <p className="text-sm font-semibold text-[#2C1E16] truncate">
                                            {item.productName}
                                        </p>
                                        <p className="text-xs text-[#7A6657] truncate">
                                            {item.category || 'ทั่วไป'}
                                        </p>
                                    </div>
                                </div>
                                <div className="text-right shrink-0 tabular-nums">
                                    <p className="text-sm font-bold text-[#B45309]">
                                        {item.totalQuantity.toLocaleString()} ชิ้น
                                    </p>
                                    <p className="text-xs text-[#7A6657]">
                                        {formatCurrency(item.totalRevenue)}
                                    </p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
};
