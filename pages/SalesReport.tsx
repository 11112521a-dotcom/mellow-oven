// ============================================================
// 📊 Sales Report - Warm Bakery Ledger Edition
// Clean 5-Tab Analytics Dashboard with Timezone-Safe Growth & CSV Export
// ============================================================

import React, { useState, useMemo, useEffect } from 'react';
import { useStore } from '@/src/store';
import { formatCurrency } from '@/src/lib/utils';
import {
    Activity,
    Calendar,
    RefreshCw,
    Save,
    Sparkles,
    Store,
    X,
} from 'lucide-react';
import { RevenueTrendChart } from '@/src/components/SalesReport/RevenueTrendChart';
import { TopProductsChart } from '@/src/components/SalesReport/TopProductsChart';
import { MarketComparisonChart } from '@/src/components/SalesReport/MarketComparisonChart';
import { DayOfWeekChart } from '@/src/components/SalesReport/DayOfWeekChart';
import { WasteSummaryCard } from '@/src/components/SalesReport/WasteSummaryCard';
import { WeatherAnalysisCard, getWeatherIcon } from '@/src/components/SalesReport/WeatherAnalysisCard';
import { DailyBreakdownAccordion } from '@/src/components/SalesReport/DailyBreakdownAccordion';
import { OracleInsightCard } from '@/src/components/SalesReport/OracleInsightCard';
import { DatePreset, SalesReportFilterBar } from '@/src/components/SalesReport/SalesReportFilterBar';
import { SalesReportTabId, SalesReportTabs } from '@/src/components/SalesReport/SalesReportTabs';
import { SalesKpiHeader } from '@/src/components/SalesReport/SalesKpiHeader';
import { MenuSalesTable } from '@/src/components/SalesReport/MenuSalesTable';
import { SpecialOrdersSummaryCard } from '@/src/components/SalesReport/SpecialOrdersSummaryCard';

import { Modal } from '@/src/components/ui/Modal';
import { NumberInput } from '@/src/components/ui/NumberInput';
import { MarketComparisonTable, EnhancedComparisonView, EnhancedMarketDetailView } from '@/src/components/Dashboard';
import { DetailedSalesReportModal } from '@/src/components/Reports/DetailedSalesReportModal';
import { DateRange } from '@/src/lib/dashboard/dashboardUtils';
import { calculateEnhancedMarketData, generateMarketPDFReport } from '@/src/lib/dashboard/marketAnalysisUtils';
import { runOracleSuite, type OraclePattern, type MarketTitan } from '@/src/lib/oracle/oracleEngine';
import {
    calculateSalesSummary,
    calculateProductGroups,
    calculateDailyBreakdown,
    calculateWasteSummary,
} from '@/src/lib/salesAnalytics';
import {
    calculatePeriodGrowth,
    downloadSalesCsv,
    formatDateLocal,
    isConsignmentSale,
    parseLocalDate,
    SaleTypeFilter,
} from '@/src/lib/salesReport/salesReportUtils';
import { ProductSaleLog, Market } from '@/types';

interface EditSalesModalProps {
    isOpen: boolean;
    onClose: () => void;
    saleData: ProductSaleLog | null;
    onSave: (id: string, newQuantity: number, eatQty: number, giveawayQty: number) => void;
}

const EditSalesModal: React.FC<EditSalesModalProps> = ({ isOpen, onClose, saleData, onSave }) => {
    const [quantity, setQuantity] = useState(0);
    const [eatQty, setEatQty] = useState(0);
    const [giveawayQty, setGiveawayQty] = useState(0);

    useEffect(() => {
        if (saleData) {
            setQuantity(saleData.quantitySold);
            setEatQty(saleData.eatQty || 0);
            setGiveawayQty(saleData.giveawayQty || 0);
        }
    }, [saleData]);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (saleData) onSave(saleData.id, quantity, eatQty, giveawayQty);
    };

    if (!saleData) return null;

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="แก้ไขยอดขาย">
            <form onSubmit={handleSubmit} className="space-y-4">
                <div className="bg-[#FFFBF5] p-4 rounded-xl border border-[#E7DDD1]">
                    <div className="text-xs text-[#7A6657] mb-0.5">วันที่</div>
                    <div className="font-bold text-[#2C1E16]">
                        {parseLocalDate(saleData.saleDate).toLocaleDateString('th-TH', {
                            day: 'numeric',
                            month: 'long',
                            year: 'numeric',
                        })}
                    </div>
                    <div className="text-xs text-[#7A6657] mt-2 mb-0.5">สินค้า</div>
                    <div className="font-bold text-[#2C1E16]">
                        {saleData.productName} {saleData.variantName ? `(${saleData.variantName})` : ''}
                    </div>
                </div>

                <div className="grid grid-cols-1 gap-4">
                    <div>
                        <label className="block text-sm font-medium text-[#2C1E16] mb-1.5">
                            จำนวนที่ขาย (ชิ้น)
                        </label>
                        <NumberInput
                            value={quantity}
                            onChange={setQuantity}
                            className="w-full p-3 border border-[#DFD2C3] rounded-xl focus:border-[#B45309] focus:ring-2 focus:ring-[#B45309]/20 bg-white"
                            min={0}
                        />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-[#B45309] mb-1.5">
                                กินเอง (ชิ้น)
                            </label>
                            <NumberInput
                                value={eatQty}
                                onChange={setEatQty}
                                className="w-full p-3 border border-[#FDE68A] rounded-xl focus:border-[#B45309] focus:ring-2 focus:ring-[#B45309]/20 bg-[#FFFBF5]"
                                min={0}
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-[#7A6657] mb-1.5">
                                แจกฟรี (ชิ้น)
                            </label>
                            <NumberInput
                                value={giveawayQty}
                                onChange={setGiveawayQty}
                                className="w-full p-3 border border-[#DFD2C3] rounded-xl focus:border-[#B45309] focus:ring-2 focus:ring-[#B45309]/20 bg-[#FFFBF5]"
                                min={0}
                            />
                        </div>
                    </div>
                </div>

                <div className="flex gap-3 pt-3">
                    <button
                        type="button"
                        onClick={onClose}
                        className="flex-1 min-h-[44px] px-4 py-2.5 bg-[#F6EFE6] hover:bg-[#EFE5D8] text-[#2C1E16] rounded-xl font-medium transition-colors flex items-center justify-center gap-2"
                    >
                        <X size={18} /> ยกเลิก
                    </button>
                    <button
                        type="submit"
                        className="flex-1 min-h-[44px] px-4 py-2.5 bg-[#B45309] hover:bg-[#92400E] text-white rounded-xl font-medium transition-colors flex items-center justify-center gap-2"
                    >
                        <Save size={18} /> บันทึก
                    </button>
                </div>
            </form>
        </Modal>
    );
};

export const SalesReport: React.FC = () => {
    const productSales = useStore((state) => state.productSales);
    const markets = useStore((state) => state.markets);
    const products = useStore((state) => state.products);
    const updateProductSaleLog = useStore((state) => state.updateProductSaleLog);
    const specialOrders = useStore((state) => state.specialOrders);
    const dailyInventory = useStore((state) => state.dailyInventory);
    const fetchInventoryByDateRange = useStore((state) => state.fetchInventoryByDateRange);
    const externalShops = useStore((state) => state.externalShops);

    const globalDateFilter = useStore((state) => state.globalDateFilter);
    const setGlobalDateFilter = useStore((state) => state.setGlobalDateFilter);

    const datePreset = globalDateFilter.preset as DatePreset;
    const startDate = globalDateFilter.fromDate;
    const endDate = globalDateFilter.toDate;

    const setStartDate = (date: string) => {
        setGlobalDateFilter({
            ...globalDateFilter,
            fromDate: date,
            preset: 'custom',
            label: 'กำหนดเอง',
        });
    };

    const setEndDate = (date: string) => {
        setGlobalDateFilter({
            ...globalDateFilter,
            toDate: date,
            preset: 'custom',
            label: 'กำหนดเอง',
        });
    };

    useEffect(() => {
        if (startDate && endDate) {
            fetchInventoryByDateRange(startDate, endDate);
        }
    }, [startDate, endDate, fetchInventoryByDateRange]);

    const [selectedMarket, setSelectedMarket] = useState<string>('all');
    const [saleTypeFilter, setSaleTypeFilter] = useState<SaleTypeFilter>('all');
    const [topProductsMode, setTopProductsMode] = useState<'quantity' | 'revenue' | 'profit'>('revenue');
    const [marketComparisonMode, setMarketComparisonMode] = useState<'revenue' | 'profit' | 'quantity'>('revenue');
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [isDetailedReportOpen, setIsDetailedReportOpen] = useState(false);
    const [editingSale, setEditingSale] = useState<ProductSaleLog | null>(null);

    const [activeTab, setActiveTab] = useState<SalesReportTabId>('overview');
    const [marketSubView, setMarketSubView] = useState<'summary' | 'comparison'>('summary');
    const [selectedMarketForDetail, setSelectedMarketForDetail] = useState<string | null>(null);

    // Oracle Core v3 State
    const [includeInactiveSkus, setIncludeInactiveSkus] = useState(false);
    const [oraclePatterns, setOraclePatterns] = useState<OraclePattern[]>([]);
    const [marketTitans, setMarketTitans] = useState<MarketTitan[]>([]);
    const [oracleMeta, setOracleMeta] = useState({
        analyzedSkuCount: 0,
        verifiedCount: 0,
        earlySignalCount: 0,
        excludedInactiveSkuCount: 0,
    });
    const [isOracleLoading, setIsOracleLoading] = useState(false);

    const getMarketName = (id: string) => {
        const foundPOS = markets.find((m) => m.id === id);
        if (foundPOS) return foundPOS.name;
        const foundShop = externalShops.find((s) => s.id === id);
        if (foundShop) return `ฝากขาย: ${foundShop.name}`;
        const saleLog = productSales.find((s) => s.marketId === id);
        if (saleLog && saleLog.marketName) return saleLog.marketName;
        return id === 'home' ? 'หน้าบ้าน' : 'Unknown Market';
    };

    // Lazy-trigger Oracle Core v3 only when the Patterns tab is active
    useEffect(() => {
        if (activeTab !== 'patterns' || productSales.length === 0 || products.length === 0) {
            return;
        }

        let cancelled = false;

        const runAnalysis = async () => {
            setIsOracleLoading(true);
            try {
                const res = await runOracleSuite({
                    allSales: productSales,
                    dailyInventory,
                    markets,
                    selectedMarketId: selectedMarket === 'all' ? undefined : selectedMarket,
                    products,
                    includeInactiveSkus,
                    maxInactiveDays: 60,
                    referenceDate: formatDateLocal(new Date()),
                });
                if (!cancelled) {
                    setOraclePatterns(res.patterns);
                    setMarketTitans(res.marketTitans);
                    setOracleMeta({
                        analyzedSkuCount: res.analyzedSkuCount,
                        verifiedCount: res.verifiedCount,
                        earlySignalCount: res.earlySignalCount,
                        excludedInactiveSkuCount: res.excludedInactiveSkuCount,
                    });
                }
            } catch (error) {
                if (!cancelled) {
                    console.error('Oracle Analysis Failed:', error);
                }
            } finally {
                if (!cancelled) {
                    setIsOracleLoading(false);
                }
            }
        };

        const timer = setTimeout(() => {
            void runAnalysis();
        }, 250);

        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [activeTab, productSales, products, dailyInventory, markets, selectedMarket, includeInactiveSkus]);

    const dateRangeObj = useMemo(
        (): DateRange => ({
            from: parseLocalDate(startDate),
            to: new Date(
                parseLocalDate(endDate).getFullYear(),
                parseLocalDate(endDate).getMonth(),
                parseLocalDate(endDate).getDate(),
                23,
                59,
                59
            ),
            label:
                datePreset === 'today'
                    ? 'วันนี้'
                    : datePreset === 'thisMonth'
                    ? 'เดือนนี้'
                    : 'กำหนดเอง',
        }),
        [startDate, endDate, datePreset]
    );

    const handleEditClick = (sale: ProductSaleLog) => {
        setEditingSale(sale);
        setIsEditModalOpen(true);
    };

    const handleSaveEdit = async (
        id: string,
        newQuantity: number,
        eatQty: number,
        giveawayQty: number
    ) => {
        if (!editingSale) return;
        const product = products.find((p) => p.id === editingSale.productId);
        let defaultPrice = product?.price || 0;
        let defaultCost = product?.cost || 0;
        if (editingSale.variantId && product?.variants) {
            const variant = product.variants.find((v) => v.id === editingSale.variantId);
            if (variant) {
                defaultPrice = variant.price;
                defaultCost = variant.cost;
            }
        }
        const pricePerUnit =
            editingSale.quantitySold > 0
                ? editingSale.totalRevenue / editingSale.quantitySold
                : defaultPrice;
        const costPerUnit =
            editingSale.quantitySold > 0
                ? editingSale.totalCost / editingSale.quantitySold
                : defaultCost;

        const totalRevenue = newQuantity * pricePerUnit;
        const totalUsedQty = newQuantity + eatQty + giveawayQty;
        const totalCost = totalUsedQty * costPerUnit;
        const grossProfit = totalRevenue - totalCost;

        await updateProductSaleLog(id, {
            quantitySold: newQuantity,
            eatQty,
            giveawayQty,
            totalRevenue,
            totalCost,
            grossProfit,
        });
        setIsEditModalOpen(false);
        setEditingSale(null);
    };

    const applyDatePreset = (preset: DatePreset) => {
        const now = new Date();
        let start = new Date();
        let end = new Date();

        switch (preset) {
            case 'today':
                start = end = new Date();
                break;
            case 'yesterday':
                start = end = new Date(now.getTime() - 24 * 60 * 60 * 1000);
                break;
            case 'thisWeek': {
                const dayOfWeek = now.getDay();
                const diff = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
                start = new Date(now.getTime() - diff * 24 * 60 * 60 * 1000);
                end = new Date();
                break;
            }
            case 'lastWeek': {
                const dayOfWeek = now.getDay();
                const diff = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
                const thisMonday = new Date(now.getTime() - diff * 24 * 60 * 60 * 1000);
                start = new Date(thisMonday.getTime() - 7 * 24 * 60 * 60 * 1000);
                end = new Date(thisMonday.getTime() - 24 * 60 * 60 * 1000);
                break;
            }
            case 'thisMonth':
                start = new Date(now.getFullYear(), now.getMonth(), 1);
                end = new Date();
                break;
            case 'lastMonth':
                start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
                end = new Date(now.getFullYear(), now.getMonth(), 0);
                break;
            case '3months':
                start = new Date(now.getFullYear(), now.getMonth() - 2, 1);
                end = new Date();
                break;
            case '6months':
                start = new Date(now.getFullYear(), now.getMonth() - 5, 1);
                end = new Date();
                break;
            case 'thisYear':
                start = new Date(now.getFullYear(), 0, 1);
                end = new Date();
                break;
        }

        let label = 'กำหนดเอง';
        if (preset === 'today') label = 'วันนี้';
        else if (preset === 'yesterday') label = 'เมื่อวาน';
        else if (preset === 'thisWeek') label = 'สัปดาห์นี้';
        else if (preset === 'thisMonth') label = 'เดือนนี้';

        if (preset !== 'custom') {
            setGlobalDateFilter({
                preset,
                fromDate: formatDateLocal(start),
                toDate: formatDateLocal(end),
                label,
            });
        } else {
            setGlobalDateFilter({
                ...globalDateFilter,
                preset: 'custom',
                label: 'กำหนดเอง',
            });
        }
    };

    const handleSaleTypeChange = (type: SaleTypeFilter) => {
        setSaleTypeFilter(type);
        setSelectedMarket('all');
        setSelectedMarketForDetail(null);
    };

    const handleTabChange = (tabId: SalesReportTabId) => {
        setActiveTab(tabId);
        if (tabId !== 'markets') {
            setSelectedMarketForDetail(null);
        }
    };

    // Sales filtered by channel across all dates (for comparison view & market analysis)
    const comparisonSales = useMemo(() => {
        return productSales.filter((sale) => {
            if (saleTypeFilter === 'all') return true;
            const consignment = isConsignmentSale(sale, externalShops);
            return saleTypeFilter === 'consignment' ? consignment : !consignment;
        });
    }, [productSales, saleTypeFilter, externalShops]);

    const filteredSales = useMemo(() => {
        return comparisonSales.filter((sale) => {
            const matchDate = sale.saleDate >= startDate && sale.saleDate <= endDate;
            const matchMarket = selectedMarket === 'all' || sale.marketId === selectedMarket;
            return matchDate && matchMarket;
        });
    }, [comparisonSales, startDate, endDate, selectedMarket]);

    const summary = useMemo(() => calculateSalesSummary(filteredSales), [filteredSales]);
    const productGroups = useMemo(() => calculateProductGroups(filteredSales), [filteredSales]);
    const dailyBreakdownData = useMemo(
        () => calculateDailyBreakdown(filteredSales, externalShops),
        [filteredSales, externalShops]
    );
    const wasteSummary = useMemo(() => calculateWasteSummary(filteredSales), [filteredSales]);

    const revenueTrendData = useMemo(() => {
        const dateMap = new Map<string, { revenue: number; profit: number }>();
        filteredSales.forEach((sale) => {
            const existing = dateMap.get(sale.saleDate) || { revenue: 0, profit: 0 };
            dateMap.set(sale.saleDate, {
                revenue: existing.revenue + sale.totalRevenue,
                profit: existing.profit + sale.grossProfit,
            });
        });
        return Array.from(dateMap.entries())
            .sort(([dateA], [dateB]) => dateA.localeCompare(dateB))
            .map(([date, data]) => ({
                date: parseLocalDate(date).toLocaleDateString('th-TH', {
                    day: 'numeric',
                    month: 'short',
                }),
                revenue: data.revenue,
                profit: data.profit,
            }));
    }, [filteredSales]);

    const topProductsData = useMemo(
        () =>
            productGroups.slice(0, 10).map((product) => ({
                productName: product.productName,
                category: product.category,
                value:
                    topProductsMode === 'quantity'
                        ? product.totalQuantity
                        : topProductsMode === 'revenue'
                        ? product.totalRevenue
                        : product.totalProfit,
            })),
        [productGroups, topProductsMode]
    );

    const bottomProductsData = useMemo(() => {
        const sorted = [...productGroups].sort((a, b) => a.totalQuantity - b.totalQuantity);
        return sorted.slice(0, 5).map((product) => ({
            productName: product.productName,
            category: product.category,
            totalQuantity: product.totalQuantity,
            totalRevenue: product.totalRevenue,
            totalProfit: product.totalProfit,
        }));
    }, [productGroups]);

    const marketComparisonData = useMemo(() => {
        const marketMap = new Map<
            string,
            {
                marketName: string;
                revenue: number;
                profit: number;
                quantity: number;
                isConsignment: boolean;
            }
        >();
        filteredSales.forEach((sale) => {
            const consignment = isConsignmentSale(sale, externalShops);
            const existing = marketMap.get(sale.marketId) || {
                marketName: sale.marketName || sale.marketId,
                revenue: 0,
                profit: 0,
                quantity: 0,
                isConsignment: consignment,
            };
            marketMap.set(sale.marketId, {
                marketName: existing.marketName,
                revenue: existing.revenue + sale.totalRevenue,
                profit: existing.profit + sale.grossProfit,
                quantity: existing.quantity + sale.quantitySold,
                isConsignment: existing.isConsignment,
            });
        });
        return Array.from(marketMap.entries()).map(([marketId, data]) => ({
            marketName: markets.find((m) => m.id === marketId)?.name || data.marketName,
            revenue: data.revenue,
            profit: data.profit,
            quantity: data.quantity,
            isConsignment: data.isConsignment,
        }));
    }, [filteredSales, markets, externalShops]);

    const dayOfWeekData = useMemo(() => {
        const dayNames = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
        const dayMap: Record<number, { revenue: number; profit: number; quantity: number }> = {};

        filteredSales.forEach((sale) => {
            const dayIndex = parseLocalDate(sale.saleDate).getDay();
            if (!dayMap[dayIndex]) {
                dayMap[dayIndex] = { revenue: 0, profit: 0, quantity: 0 };
            }
            dayMap[dayIndex].revenue += sale.totalRevenue;
            dayMap[dayIndex].profit += sale.grossProfit;
            dayMap[dayIndex].quantity += sale.quantitySold;
        });

        return Object.entries(dayMap).map(([dayIndex, data]) => ({
            day: dayNames[parseInt(dayIndex, 10)],
            dayIndex: parseInt(dayIndex, 10),
            ...data,
        }));
    }, [filteredSales]);

    const weatherData = useMemo(() => {
        const weatherMap: Record<
            string,
            { revenue: number; profit: number; quantity: number; days: Set<string> }
        > = {};

        filteredSales.forEach((sale) => {
            const condition = sale.weatherCondition || 'unknown';
            if (condition === 'unknown') return;

            if (!weatherMap[condition]) {
                weatherMap[condition] = { revenue: 0, profit: 0, quantity: 0, days: new Set() };
            }
            weatherMap[condition].revenue += sale.totalRevenue;
            weatherMap[condition].profit += sale.grossProfit;
            weatherMap[condition].quantity += sale.quantitySold;
            weatherMap[condition].days.add(sale.saleDate);
        });

        return Object.entries(weatherMap).map(([condition, data]) => ({
            condition,
            revenue: data.revenue,
            profit: data.profit,
            quantity: data.quantity,
            days: data.days.size,
        }));
    }, [filteredSales]);

    const growthData = useMemo(
        () =>
            calculatePeriodGrowth({
                productSales,
                startDate,
                endDate,
                selectedMarket,
                saleTypeFilter,
                externalShops,
                currentSummary: {
                    totalRevenue: summary.totalRevenue,
                    totalProfit: summary.totalProfit,
                    totalQuantity: summary.totalQuantity,
                },
            }),
        [productSales, startDate, endDate, selectedMarket, saleTypeFilter, externalShops, summary]
    );

    const enhancedData = useMemo(() => {
        const marketName = selectedMarket === 'all' ? 'ทุกตลาด' : getMarketName(selectedMarket);
        const totalRev = productSales.reduce((sum, s) => sum + s.totalRevenue, 0);
        return calculateEnhancedMarketData(
            comparisonSales,
            selectedMarket,
            marketName,
            startDate,
            endDate,
            totalRev,
            dailyInventory
        );
    }, [comparisonSales, productSales, selectedMarket, startDate, endDate, dailyInventory]);

    const displayMarkets = useMemo(() => {
        if (saleTypeFilter === 'consignment') {
            return externalShops.map((s) => ({ ...s, name: `ฝากขาย: ${s.name}` }) as Market);
        }
        if (saleTypeFilter === 'market') {
            return [...markets];
        }
        return [
            ...markets,
            ...externalShops.map((s) => ({ ...s, name: `ฝากขาย: ${s.name}` }) as Market),
        ];
    }, [markets, externalShops, saleTypeFilter]);

    const handleExportPDF = () => {
        generateMarketPDFReport(enhancedData);
    };

    const handleExportCSV = () => {
        downloadSalesCsv(filteredSales, getMarketName, startDate, endDate);
    };

    return (
        <div className="space-y-5 animate-in fade-in duration-300 pb-20">
            {/* Unified Filter & Action Header */}
            <SalesReportFilterBar
                datePreset={datePreset}
                onApplyPreset={applyDatePreset}
                startDate={startDate}
                endDate={endDate}
                onStartDateChange={setStartDate}
                onEndDateChange={setEndDate}
                saleTypeFilter={saleTypeFilter}
                onSaleTypeChange={handleSaleTypeChange}
                selectedMarket={selectedMarket}
                onMarketChange={(id) => {
                    setSelectedMarket(id);
                    setSelectedMarketForDetail(null);
                }}
                markets={markets}
                externalShops={externalShops}
                recordCount={filteredSales.length}
                onExportCSV={handleExportCSV}
                onExportPDF={handleExportPDF}
                onOpenDetailedReport={() => setIsDetailedReportOpen(true)}
            />

            {/* Accessible Single-Row 5-Tab Navigation */}
            <SalesReportTabs
                activeTab={activeTab}
                onTabChange={handleTabChange}
                dailyCount={dailyBreakdownData.length}
                menuCount={productGroups.length}
            />

            {/* Active Tab Panel */}
            <div
                role="tabpanel"
                aria-labelledby={`sales-tab-${activeTab}`}
                tabIndex={0}
                className="focus:outline-none space-y-6"
            >
                {/* TAB 1: OVERVIEW & CHARTS */}
                {activeTab === 'overview' && (
                    <>
                        <SalesKpiHeader
                            summary={summary}
                            metrics={enhancedData.metrics}
                            wasteSummary={wasteSummary}
                            growthData={growthData}
                        />

                        {/* 2x2 Charts Ledger Card */}
                        <section
                            aria-label="กราฟวิเคราะห์ยอดขาย"
                            className="bg-white rounded-2xl border border-[#E7DDD1] shadow-sm overflow-hidden"
                        >
                            <div className="px-5 py-4 bg-[#FFFBF5] border-b border-[#E7DDD1] flex items-center gap-3">
                                <div className="w-9 h-9 rounded-xl bg-[#F6EFE6] border border-[#DFD2C3] flex items-center justify-center text-[#B45309]">
                                    <Activity size={18} aria-hidden="true" />
                                </div>
                                <div>
                                    <h2 className="text-base sm:text-lg font-bold text-[#2C1E16]">
                                        กราฟวิเคราะห์ยอดขายรวม
                                    </h2>
                                    <p className="text-xs text-[#7A6657]">
                                        แนวโน้มรายวัน, วันขายดีประจำสัปดาห์, Top 10 เมนูทำเงิน และเปรียบเทียบช่องทาง
                                    </p>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[#F0E8DE]">
                                <div className="p-5 sm:p-6">
                                    <RevenueTrendChart data={revenueTrendData} />
                                </div>
                                <div className="p-5 sm:p-6 bg-[#FFFBF5]/40">
                                    <DayOfWeekChart data={dayOfWeekData} />
                                </div>
                            </div>

                            <div className="h-px w-full bg-[#F0E8DE]" />

                            <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[#F0E8DE]">
                                <div className="p-5 sm:p-6 bg-[#FFFBF5]/40 flex flex-col">
                                    <div className="flex flex-wrap justify-between items-center gap-2 mb-5">
                                        <h3 className="text-base font-bold text-[#2C1E16]">
                                            Top 10 สินค้าขายดี
                                        </h3>
                                        <div className="flex gap-1 bg-[#F6EFE6] rounded-xl p-1 border border-[#E7DDD1]">
                                            {(['quantity', 'revenue', 'profit'] as const).map((mode) => (
                                                <button
                                                    key={mode}
                                                    type="button"
                                                    onClick={() => setTopProductsMode(mode)}
                                                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                                                        topProductsMode === mode
                                                            ? 'bg-white text-[#2C1E16] shadow-sm'
                                                            : 'text-[#7A6657] hover:text-[#2C1E16]'
                                                    }`}
                                                >
                                                    {mode === 'quantity'
                                                        ? 'จำนวน'
                                                        : mode === 'revenue'
                                                        ? 'รายรับ'
                                                        : 'กำไร'}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                    <TopProductsChart data={topProductsData} mode={topProductsMode} />
                                </div>

                                <div className="p-5 sm:p-6">
                                    <div className="flex flex-wrap justify-between items-center gap-2 mb-5">
                                        <h3 className="text-base font-bold text-[#2C1E16]">
                                            เปรียบเทียบตามตลาด / ฝากขาย
                                        </h3>
                                        <div className="flex gap-1 bg-[#F6EFE6] rounded-xl p-1 border border-[#E7DDD1]">
                                            {(['revenue', 'profit', 'quantity'] as const).map((mode) => (
                                                <button
                                                    key={mode}
                                                    type="button"
                                                    onClick={() => setMarketComparisonMode(mode)}
                                                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                                                        marketComparisonMode === mode
                                                            ? 'bg-white text-[#2C1E16] shadow-sm'
                                                            : 'text-[#7A6657] hover:text-[#2C1E16]'
                                                    }`}
                                                >
                                                    {mode === 'quantity'
                                                        ? 'จำนวน'
                                                        : mode === 'revenue'
                                                        ? 'รายรับ'
                                                        : 'กำไร'}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                    <div className="space-y-6">
                                        {marketComparisonData.filter((d) => !d.isConsignment).length > 0 && (
                                            <MarketComparisonChart
                                                data={marketComparisonData.filter((d) => !d.isConsignment)}
                                                mode={marketComparisonMode}
                                                customTitle={
                                                    marketComparisonMode === 'quantity'
                                                        ? 'จำนวนสินค้า (ตลาด)'
                                                        : marketComparisonMode === 'revenue'
                                                        ? 'รายรับ (ตลาด)'
                                                        : 'กำไร (ตลาด)'
                                                }
                                                customIcon="🏪"
                                            />
                                        )}

                                        {marketComparisonData.filter((d) => d.isConsignment).length > 0 && (
                                            <MarketComparisonChart
                                                data={marketComparisonData.filter((d) => d.isConsignment)}
                                                mode={marketComparisonMode}
                                                customTitle={
                                                    marketComparisonMode === 'quantity'
                                                        ? 'จำนวนสินค้า (ฝากขาย)'
                                                        : marketComparisonMode === 'revenue'
                                                        ? 'รายรับ (ฝากขาย)'
                                                        : 'กำไร (ฝากขาย)'
                                                }
                                                customIcon="📦"
                                            />
                                        )}

                                        {marketComparisonData.length === 0 && (
                                            <div className="h-64 flex flex-col items-center justify-center text-[#7A6657] bg-[#FFFBF5] rounded-2xl border border-dashed border-[#DFD2C3]">
                                                <p className="text-sm">ไม่มีข้อมูลยอดขายในช่วงเวลาที่เลือก</p>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </section>

                        {/* Side-by-side Weather & Waste Analysis (Both visible — no hiding!) */}
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
                            <WeatherAnalysisCard data={weatherData} />
                            <WasteSummaryCard
                                totalWasteQty={wasteSummary.totalWasteQty}
                                totalWasteCost={wasteSummary.totalWasteCost}
                                wasteByProduct={wasteSummary.byProduct}
                                totalRevenue={summary.totalRevenue}
                            />
                        </div>

                        {/* Clean Special Orders Summary (Filtered to active date range) */}
                        <SpecialOrdersSummaryCard
                            specialOrders={specialOrders}
                            startDate={startDate}
                            endDate={endDate}
                        />
                    </>
                )}

                {/* TAB 2: DAILY BREAKDOWN & SUMMARY */}
                {activeTab === 'daily' && (
                    <div className="space-y-6">
                        <DailyBreakdownAccordion
                            dailyBreakdown={enhancedData.dailyBreakdown}
                            products={products}
                        />

                        {/* Compact Daily Summary Ledger Table */}
                        <section
                            aria-label="ตารางสรุปรายวัน"
                            className="bg-white rounded-2xl border border-[#E7DDD1] shadow-sm overflow-hidden"
                        >
                            <div className="px-5 py-4 bg-[#FFFBF5] border-b border-[#E7DDD1] flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2.5">
                                    <Calendar size={18} className="text-[#B45309]" aria-hidden="true" />
                                    <div>
                                        <h3 className="text-base font-bold text-[#2C1E16]">
                                            ตารางสรุปยอดขายรายวัน
                                        </h3>
                                        <p className="text-xs text-[#7A6657]">
                                            ภาพรวมรายรับ กำไร จำนวนชิ้น และของเสียเรียงตามวันที่
                                        </p>
                                    </div>
                                </div>
                                <span className="text-xs font-medium text-[#7A6657] tabular-nums">
                                    {dailyBreakdownData.length} วัน
                                </span>
                            </div>

                            {dailyBreakdownData.length === 0 ? (
                                <div className="p-12 text-center text-sm text-[#7A6657]">
                                    ไม่มีข้อมูลรายวันในช่วงเวลาที่เลือก
                                </div>
                            ) : (
                                <div className="overflow-x-auto max-h-[520px]">
                                    <table className="w-full text-sm">
                                        <thead className="bg-[#F6EFE6] sticky top-0 z-10 border-b border-[#E7DDD1]">
                                            <tr>
                                                <th className="px-4 py-3 text-left font-semibold text-[#2C1E16]">
                                                    วันที่
                                                </th>
                                                <th className="px-4 py-3 text-left font-semibold text-[#2C1E16]">
                                                    ตลาด / ช่องทาง
                                                </th>
                                                <th className="px-4 py-3 text-center font-semibold text-[#2C1E16]">
                                                    อากาศ
                                                </th>
                                                <th className="px-4 py-3 text-right font-semibold text-[#2C1E16]">
                                                    รายรับ
                                                </th>
                                                <th className="px-4 py-3 text-right font-semibold text-[#2C1E16]">
                                                    กำไร
                                                </th>
                                                <th className="px-4 py-3 text-center font-semibold text-[#2C1E16]">
                                                    ขายได้
                                                </th>
                                                <th className="px-4 py-3 text-center font-semibold text-[#2C1E16]">
                                                    กิน/แจก
                                                </th>
                                                <th className="px-4 py-3 text-center font-semibold text-[#2C1E16]">
                                                    เสีย
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[#F0E8DE]">
                                            {(() => {
                                                const validDays = dailyBreakdownData.filter(
                                                    (d) => d.revenue > 0
                                                );
                                                const maxRev =
                                                    validDays.length > 0
                                                        ? Math.max(...validDays.map((d) => d.revenue))
                                                        : 0;
                                                const minRev =
                                                    validDays.length > 0
                                                        ? Math.min(...validDays.map((d) => d.revenue))
                                                        : -1;

                                                return dailyBreakdownData.map((day) => {
                                                    const isBest =
                                                        day.revenue === maxRev && maxRev > 0;
                                                    const isWorst =
                                                        day.revenue === minRev &&
                                                        minRev >= 0 &&
                                                        maxRev !== minRev;
                                                    const marketNamesStr =
                                                        day.marketNames?.join(', ') || '-';
                                                    return (
                                                        <tr
                                                            key={day.date}
                                                            className={`transition-colors hover:bg-[#FFFBF5] ${
                                                                isBest
                                                                    ? 'bg-[#ECFDF5]/40'
                                                                    : isWorst
                                                                    ? 'bg-[#FFF1F2]/40'
                                                                    : ''
                                                            }`}
                                                        >
                                                            <td className="px-4 py-3 whitespace-nowrap font-medium text-[#2C1E16]">
                                                                {parseLocalDate(day.date).toLocaleDateString(
                                                                    'th-TH',
                                                                    { day: 'numeric', month: 'short', year: '2-digit' }
                                                                )}
                                                            </td>
                                                            <td
                                                                className="px-4 py-3 text-left text-[#6B5548] max-w-[220px] truncate"
                                                                title={marketNamesStr}
                                                            >
                                                                {marketNamesStr}
                                                            </td>
                                                            <td className="px-4 py-3 text-center">
                                                                {getWeatherIcon(day.weather)}
                                                            </td>
                                                            <td className="px-4 py-3 text-right font-semibold text-[#2C1E16] tabular-nums">
                                                                {formatCurrency(day.revenue)}
                                                            </td>
                                                            <td className="px-4 py-3 text-right font-bold text-[#047857] tabular-nums">
                                                                {formatCurrency(day.profit)}
                                                            </td>
                                                            <td className="px-4 py-3 text-center text-[#2C1E16] tabular-nums">
                                                                {day.quantity.toLocaleString()}
                                                            </td>
                                                            <td
                                                                className={`px-4 py-3 text-center tabular-nums ${
                                                                    day.eatGiveaway > 0
                                                                        ? 'text-[#B45309] font-medium'
                                                                        : 'text-[#C8BBAE]'
                                                                }`}
                                                            >
                                                                {day.eatGiveaway > 0
                                                                    ? day.eatGiveaway
                                                                    : '-'}
                                                            </td>
                                                            <td
                                                                className={`px-4 py-3 text-center tabular-nums ${
                                                                    day.waste > 0
                                                                        ? 'text-[#BE123C] font-semibold'
                                                                        : 'text-[#C8BBAE]'
                                                                }`}
                                                            >
                                                                {day.waste > 0 ? day.waste : '-'}
                                                            </td>
                                                        </tr>
                                                    );
                                                });
                                            })()}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </section>
                    </div>
                )}

                {/* TAB 3: MENU SALES TABLE & SLOW MOVERS */}
                {activeTab === 'menu' && (
                    <MenuSalesTable
                        productGroups={productGroups}
                        bottomProducts={bottomProductsData}
                        summary={summary}
                        totalWasteQty={wasteSummary.totalWasteQty}
                        markets={markets}
                        getMarketName={getMarketName}
                        onEditSale={handleEditClick}
                    />
                )}

                {/* TAB 4: MARKETS & PERIOD COMPARISON */}
                {activeTab === 'markets' && (
                    <div className="space-y-4">
                        {/* Clean Sub-View Segmented Toggle */}
                        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#FFFBF5] border border-[#E7DDD1] rounded-2xl px-4 py-3">
                            <div
                                className="inline-flex rounded-xl bg-[#F6EFE6] p-1 border border-[#E7DDD1]"
                                role="group"
                                aria-label="เลือกมุมมองตลาดและการเปรียบเทียบ"
                            >
                                <button
                                    type="button"
                                    onClick={() => {
                                        setMarketSubView('summary');
                                    }}
                                    aria-pressed={marketSubView === 'summary'}
                                    className={`min-h-[40px] px-4 py-1.5 rounded-lg text-sm font-medium inline-flex items-center gap-2 transition-colors ${
                                        marketSubView === 'summary'
                                            ? 'bg-white text-[#2C1E16] shadow-sm border border-[#E7DDD1]'
                                            : 'text-[#7A6657] hover:text-[#2C1E16]'
                                    }`}
                                >
                                    <Store size={16} aria-hidden="true" />
                                    ภาพรวมแยกตลาด
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setMarketSubView('comparison');
                                        setSelectedMarketForDetail(null);
                                    }}
                                    aria-pressed={marketSubView === 'comparison'}
                                    className={`min-h-[40px] px-4 py-1.5 rounded-lg text-sm font-medium inline-flex items-center gap-2 transition-colors ${
                                        marketSubView === 'comparison'
                                            ? 'bg-white text-[#2C1E16] shadow-sm border border-[#E7DDD1]'
                                            : 'text-[#7A6657] hover:text-[#2C1E16]'
                                    }`}
                                >
                                    <RefreshCw size={16} aria-hidden="true" />
                                    เปรียบเทียบช่วงเวลา
                                </button>
                            </div>

                            <p className="text-xs text-[#7A6657]">
                                {marketSubView === 'summary'
                                    ? 'คลิกที่ตลาดเพื่อเจาะลึกผลงานและเมนูขายดีรายตลาด'
                                    : 'เทียบยอดขายและกำไรระหว่างสองช่วงเวลาหรือสองตลาด'}
                            </p>
                        </div>

                        {marketSubView === 'summary' ? (
                            selectedMarketForDetail ? (
                                <EnhancedMarketDetailView
                                    marketId={selectedMarketForDetail}
                                    marketName={getMarketName(selectedMarketForDetail)}
                                    sales={filteredSales}
                                    totalRevenue={filteredSales.reduce(
                                        (sum, s) => sum + s.totalRevenue,
                                        0
                                    )}
                                    fromDate={startDate}
                                    toDate={endDate}
                                    onClose={() => setSelectedMarketForDetail(null)}
                                    isModal={false}
                                    inventory={dailyInventory}
                                />
                            ) : (
                                <MarketComparisonTable
                                    sales={filteredSales}
                                    markets={displayMarkets}
                                    dateRange={dateRangeObj}
                                    onViewMarketDetail={(marketId) =>
                                        setSelectedMarketForDetail(marketId)
                                    }
                                />
                            )
                        ) : (
                            <EnhancedComparisonView
                                sales={comparisonSales}
                                markets={displayMarkets}
                                selectedMarketId={
                                    selectedMarket === 'all' ? undefined : selectedMarket
                                }
                            />
                        )}
                    </div>
                )}

                {/* TAB 5: ORACLE CORE v3 */}
                {activeTab === 'patterns' && (
                    <div className="space-y-6">
                        <div className="bg-[#FFFBF5] border border-[#E7DDD1] rounded-2xl p-6 text-[#2C1E16] space-y-4">
                            <div className="flex items-start gap-3">
                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#DFD2C3] bg-[#F6EFE6] text-[#B45309]">
                                    <Sparkles size={20} aria-hidden="true" />
                                </div>
                                <div className="min-w-0 flex-1">
                                    <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[#2C1E16]">
                                        The Oracle Core v3 — ค้นหาแพทเทิร์นรายรสชาติ &amp; สต็อก
                                    </h2>
                                    <p className="mt-1.5 text-sm text-[#6B5548] max-w-3xl leading-relaxed">
                                        วิเคราะห์ข้อมูลจริงระดับรสชาติจาก 8 มิติที่รู้ก่อนออกจากบ้าน (ตลาด, สภาพอากาศ, ช่วงเดือน, วันหยุด/เทศกาล, ระยะห่างรอบขาย, แรงส่งรอบก่อน, จำนวนเมนูที่นำไป, ฤดูกาล) โดยไม่มีการทำนายตัวเอง พร้อมจับสัญญาณขุมทองขายหมดเกลี้ยงและกับดักของเหลือทิ้ง
                                    </p>
                                </div>
                            </div>

                            <div className="pt-3 border-t border-[#E7DDD1] flex flex-wrap items-center justify-between gap-3">
                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                    <span className="inline-flex items-center px-3 py-1 rounded-full font-medium bg-[#F6EFE6] text-[#2C1E16] border border-[#E7DDD1]">
                                        {includeInactiveSkus
                                            ? 'กำลังแสดงรวมเมนูที่เลิกขาย/พักขายทั้งหมด'
                                            : 'กรองเฉพาะเมนูที่ยังขายอยู่ (ขายภายใน 60 วัน)'}
                                    </span>
                                    {!includeInactiveSkus && oracleMeta.excludedInactiveSkuCount > 0 && (
                                        <span className="inline-flex items-center px-3 py-1 rounded-full font-medium bg-white text-[#7A6657] border border-[#E7DDD1] tabular-nums">
                                            ซ่อนเมนูเก่า {oracleMeta.excludedInactiveSkuCount} รายการ
                                        </span>
                                    )}
                                </div>

                                <button
                                    type="button"
                                    aria-pressed={includeInactiveSkus}
                                    onClick={() => setIncludeInactiveSkus((prev) => !prev)}
                                    className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                                        includeInactiveSkus
                                            ? 'bg-[#2C1E16] text-[#FFFBF5] border-[#2C1E16]'
                                            : 'bg-white text-[#2C1E16] border-[#DFD2C3] hover:bg-[#F6EFE6]'
                                    }`}
                                >
                                    {includeInactiveSkus ? 'ซ่อนเมนูเก่า (>60 วัน / ปิดขาย)' : 'แสดงเมนูเก่าด้วย'}
                                </button>
                            </div>
                        </div>

                        <OracleInsightCard
                            patterns={oraclePatterns}
                            marketTitans={marketTitans}
                            isLoading={isOracleLoading}
                            analyzedSkuCount={oracleMeta.analyzedSkuCount}
                            verifiedCount={oracleMeta.verifiedCount}
                            earlySignalCount={oracleMeta.earlySignalCount}
                        />
                    </div>
                )}
            </div>

            {/* Modals kept at top level so they work from any tab */}
            <EditSalesModal
                isOpen={isEditModalOpen}
                onClose={() => setIsEditModalOpen(false)}
                saleData={editingSale}
                onSave={handleSaveEdit}
            />
            <DetailedSalesReportModal
                isOpen={isDetailedReportOpen}
                onClose={() => setIsDetailedReportOpen(false)}
                defaultMarketId={selectedMarket}
            />
        </div>
    );
};

export default SalesReport;
