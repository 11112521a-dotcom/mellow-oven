import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useStore } from '@/src/store';
import { Product, DailyProductionLog, Variant } from '@/types';
import { formatCurrency } from '@/src/lib/utils';
import {
    Calendar,
    Store,
    Save,
    Package,
    TrendingUp,
    AlertCircle,
    Check,
    X,
    Sparkles,
    Sun,
    Cloud,
    CloudRain,
    CloudLightning,
    ChevronDown,
    ChevronUp,
    Wind,
    ThermometerSnowflake
} from 'lucide-react';
import { getCategoryIcon } from '@/src/lib/menu/menuUtils';
import {
    computeSalesRowMetrics,
    filterMenuGroupsBySelection,
    partitionMenuGroups
} from '@/src/lib/pos/stockSalesLayoutUtils';
import { SalesItemCard, SalesLogEntry } from './SalesItemCard';

type WeatherCondition = 'sunny' | 'cloudy' | 'rain' | 'storm' | 'wind' | 'cold' | null;

// Confirmation Modal
const ConfirmModal: React.FC<{
    isOpen: boolean;
    onClose: () => void;
    onConfirm: () => void | Promise<void>;
    title: string;
    children: React.ReactNode;
}> = ({ isOpen, onClose, onConfirm, title, children }) => {
    const [isLoading, setIsLoading] = React.useState(false);
    const [saveError, setSaveError] = React.useState<string | null>(null);

    if (!isOpen) return null;

    const handleConfirm = async () => {
        setIsLoading(true);
        setSaveError(null);
        try {
            await onConfirm();
            onClose();
        } catch (error) {
            console.error('[DailySalesForm] Save error:', error);
            setSaveError(error instanceof Error ? error.message : String(error));
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/45 backdrop-blur-xs">
            <div className="bg-[#FFFBF5] border border-[#E7DDD1] rounded-3xl shadow-2xl max-w-lg w-full overflow-hidden">
                <div className="p-5 bg-[#F6EFE6] border-b border-[#E7DDD1] flex items-center gap-3">
                    <div className="w-10 h-10 bg-[#047857] text-white rounded-xl flex items-center justify-center">
                        <Save size={20} />
                    </div>
                    <h2 className="text-lg font-bold text-[#2C1E16]">{title}</h2>
                </div>
                <div className="p-5 space-y-3">
                    {saveError && (
                        <div className="bg-rose-50 border border-rose-200 text-[#BE123C] p-3 rounded-xl text-xs font-semibold flex items-center gap-2">
                            <AlertCircle size={15} className="shrink-0" />
                            <span>บันทึกยอดขายไม่สำเร็จ: {saveError}</span>
                        </div>
                    )}
                    {children}
                </div>
                <div className="flex gap-3 p-4 bg-[#F6EFE6] border-t border-[#E7DDD1]">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={isLoading}
                        className="flex-1 min-h-[44px] px-4 py-2.5 bg-white border border-[#E7DDD1] hover:bg-stone-50 rounded-xl font-bold text-stone-600 transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                        <X size={16} /> ยกเลิก
                    </button>
                    <button
                        type="button"
                        onClick={handleConfirm}
                        disabled={isLoading}
                        className="flex-1 min-h-[44px] px-4 py-2.5 bg-[#047857] hover:bg-emerald-800 text-white rounded-xl font-bold transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                        {isLoading ? (
                            <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        ) : (
                            <Check size={16} />
                        )}
                        {isLoading ? 'กำลังบันทึก...' : 'ยืนยันบันทึก'}
                    </button>
                </div>
            </div>
        </div>
    );
};

// Success Modal
const SuccessModal: React.FC<{
    isOpen: boolean;
    onClose: () => void;
    data: {
        revenue: number;
        wasteHome: number;
        wasteShop: number;
        cogsTotal: number;
        profit: number;
    } | null;
}> = ({ isOpen, onClose, data }) => {
    if (!isOpen || !data) return null;

    const formatMoney = (n: number) => `฿${n.toLocaleString()}`;
    const totalWaste = data.wasteHome + data.wasteShop;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/45 backdrop-blur-xs">
            <div className="bg-[#FFFBF5] border border-[#E7DDD1] rounded-3xl shadow-2xl max-w-md w-full overflow-hidden">
                <div className="p-6 bg-[#047857] text-white text-center space-y-2">
                    <div className="w-14 h-14 bg-white/20 rounded-full flex items-center justify-center mx-auto">
                        <Check size={28} />
                    </div>
                    <h2 className="text-xl font-bold">บันทึกยอดขายสำเร็จ! 🎉</h2>
                </div>

                <div className="p-5 space-y-3 tabular-nums">
                    <div className="bg-amber-50 rounded-2xl p-4 border border-amber-200 flex justify-between items-center">
                        <span className="text-amber-900 font-semibold text-sm">💰 รายได้วันนี้</span>
                        <span className="text-2xl font-extrabold text-[#B45309]">
                            {formatMoney(data.revenue)}
                        </span>
                    </div>

                    {totalWaste > 0 && (
                        <div className="bg-rose-50 rounded-2xl p-4 border border-rose-200 space-y-1">
                            <div className="flex justify-between items-center">
                                <span className="text-[#BE123C] font-semibold text-sm">🗑️ มูลค่าของเสีย</span>
                                <span className="text-lg font-bold text-[#BE123C]">
                                    {formatMoney(totalWaste)}
                                </span>
                            </div>
                            <div className="text-xs text-rose-700 space-y-0.5 pl-5">
                                {data.wasteHome > 0 && <div>• เสียที่บ้าน: {formatMoney(data.wasteHome)}</div>}
                                {data.wasteShop > 0 && <div>• เสียที่ร้าน: {formatMoney(data.wasteShop)}</div>}
                            </div>
                        </div>
                    )}

                    <div className="bg-white rounded-2xl p-3.5 border border-[#E7DDD1] flex justify-between items-center text-sm">
                        <span className="text-stone-600 font-medium">📦 ต้นทุนสินค้า + ของเสีย</span>
                        <span className="font-bold text-[#2C1E16]">{formatMoney(data.cogsTotal)}</span>
                    </div>

                    <div
                        className={`rounded-2xl p-4 border flex justify-between items-center ${
                            data.profit >= 0
                                ? 'bg-emerald-50 border-emerald-200'
                                : 'bg-rose-50 border-rose-200'
                        }`}
                    >
                        <span
                            className={`font-semibold text-sm ${
                                data.profit >= 0 ? 'text-[#047857]' : 'text-[#BE123C]'
                            }`}
                        >
                            ✨ กำไรสุทธิ
                        </span>
                        <span
                            className={`text-2xl font-extrabold ${
                                data.profit >= 0 ? 'text-[#047857]' : 'text-[#BE123C]'
                            }`}
                        >
                            {formatMoney(data.profit)}
                        </span>
                    </div>
                </div>

                <div className="p-4 bg-[#F6EFE6] border-t border-[#E7DDD1]">
                    <button
                        type="button"
                        onClick={onClose}
                        className="w-full min-h-[44px] px-6 py-3 bg-[#047857] hover:bg-emerald-800 text-white rounded-xl font-bold transition-all flex items-center justify-center gap-2"
                    >
                        <Sparkles size={17} />
                        เรียบร้อย
                    </button>
                </div>
            </div>
        </div>
    );
};

const WEATHER_OPTIONS = [
    { id: 'sunny', icon: <Sun size={18} />, label: 'แดด', activeClass: 'bg-amber-100 text-amber-800 border-amber-300' },
    { id: 'cloudy', icon: <Cloud size={18} />, label: 'เมฆ', activeClass: 'bg-stone-200 text-stone-800 border-stone-400' },
    { id: 'rain', icon: <CloudRain size={18} />, label: 'ฝน', activeClass: 'bg-sky-100 text-sky-800 border-sky-300' },
    { id: 'storm', icon: <CloudLightning size={18} />, label: 'พายุ', activeClass: 'bg-violet-100 text-violet-800 border-violet-300' },
    { id: 'wind', icon: <Wind size={18} />, label: 'ลมแรง', activeClass: 'bg-teal-100 text-teal-800 border-teal-300' },
    { id: 'cold', icon: <ThermometerSnowflake size={18} />, label: 'หนาว', activeClass: 'bg-cyan-100 text-cyan-800 border-cyan-300' }
];

export const DailySalesForm: React.FC = () => {
    const {
        products,
        markets,
        dailyInventory,
        fetchDailyInventory,
        saveDailyMarketSales,
        productSales
    } = useStore();

    const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
    const [selectedMarketId, setSelectedMarketId] = useState<string>('');
    const [logs, setLogs] = useState<
        (DailyProductionLog & { product: Product; variant?: Variant })[]
    >([]);
    const [showConfirmModal, setShowConfirmModal] = useState(false);
    const [weather, setWeather] = useState<WeatherCondition>(null);
    const [selectedMenuFilter, setSelectedMenuFilter] = useState<string>('all');
    const [formWarning, setFormWarning] = useState<string | null>(null);

    // Default expanded: store ONLY collapsed group IDs!
    const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
    const [hasSaved, setHasSaved] = useState(false);

    const [showSuccessModal, setShowSuccessModal] = useState(false);
    const [successData, setSuccessData] = useState<{
        revenue: number;
        wasteHome: number;
        wasteShop: number;
        cogsTotal: number;
        profit: number;
    } | null>(null);

    useEffect(() => {
        fetchDailyInventory(date);
        setHasSaved(false);
    }, [date, fetchDailyInventory]);

    useEffect(() => {
        setHasSaved(false);
        setSelectedMenuFilter('all');
        setFormWarning(null);
    }, [selectedMarketId]);

    useEffect(() => {
        if (products.length > 0) {
            const initialLogs: (DailyProductionLog & { product: Product; variant?: Variant })[] = [];

            const filteredProducts = products.filter((p) => {
                if (p.isActive === false) return false;
                if (!selectedMarketId) return false;

                if (p.marketIds && p.marketIds.length > 0) {
                    if (!p.marketIds.includes(selectedMarketId)) return false;
                }
                return true;
            });

            const isSalesAlreadyLogged = productSales.some(
                (s) => s.saleDate === date && s.marketId === selectedMarketId
            );

            filteredProducts.forEach((p) => {
                if (p.variants && p.variants.length > 0) {
                    p.variants.forEach((v) => {
                        if (v.isActive === false) return;

                        const inventoryRecord = dailyInventory.find(
                            (d) =>
                                d.businessDate === date &&
                                d.productId === p.id &&
                                d.variantId === v.id &&
                                (selectedMarketId ? d.marketId === selectedMarketId : !d.marketId)
                        );

                        const preparedQty = inventoryRecord?.toShopQty || 0;
                        const soldQty =
                            isSalesAlreadyLogged && inventoryRecord
                                ? (inventoryRecord.soldQty ?? preparedQty)
                                : preparedQty;
                        const wasteQty =
                            isSalesAlreadyLogged && inventoryRecord ? (inventoryRecord.wasteQty ?? 0) : 0;
                        const freeQty =
                            isSalesAlreadyLogged && inventoryRecord ? (inventoryRecord.eatQty ?? 0) : 0;
                        const leftoverQty =
                            isSalesAlreadyLogged && inventoryRecord ? (inventoryRecord.unsoldShop ?? 0) : 0;

                        initialLogs.push({
                            date,
                            productId: p.id,
                            variantId: v.id,
                            product: p,
                            variant: v,
                            preparedQty,
                            soldQty,
                            wasteQty,
                            leftoverQty,
                            freeQty
                        });
                    });
                } else {
                    const inventoryRecord = dailyInventory.find(
                        (d) =>
                            d.businessDate === date &&
                            d.productId === p.id &&
                            !d.variantId &&
                            (selectedMarketId ? d.marketId === selectedMarketId : !d.marketId)
                    );

                    const preparedQty = inventoryRecord?.toShopQty || 0;
                    const soldQty =
                        isSalesAlreadyLogged && inventoryRecord
                            ? (inventoryRecord.soldQty ?? preparedQty)
                            : preparedQty;
                    const wasteQty =
                        isSalesAlreadyLogged && inventoryRecord ? (inventoryRecord.wasteQty ?? 0) : 0;
                    const freeQty =
                        isSalesAlreadyLogged && inventoryRecord ? (inventoryRecord.eatQty ?? 0) : 0;
                    const leftoverQty =
                        isSalesAlreadyLogged && inventoryRecord ? (inventoryRecord.unsoldShop ?? 0) : 0;

                    initialLogs.push({
                        date,
                        productId: p.id,
                        product: p,
                        preparedQty,
                        soldQty,
                        wasteQty,
                        leftoverQty,
                        freeQty
                    });
                }
            });
            setLogs(initialLogs);
        }
    }, [products, dailyInventory, date, selectedMarketId, productSales]);

    const handleLogChange = useCallback(
        <K extends keyof DailyProductionLog>(
            index: number,
            field: K,
            value: DailyProductionLog[K]
        ) => {
            setFormWarning(null);
            setLogs((prevLogs) => {
                const newLogs = [...prevLogs];
                const log = { ...newLogs[index], [field]: value };

                if (['wasteQty', 'leftoverQty', 'freeQty'].includes(field as string)) {
                    const available = Number(log.preparedQty) || 0;
                    const waste = Number(log.wasteQty) || 0;
                    const leftover = Number(log.leftoverQty) || 0;
                    const free = Number(log.freeQty) || 0;
                    log.soldQty = Math.max(0, available - waste - leftover - free);
                }

                newLogs[index] = log;
                return newLogs;
            });
        },
        []
    );

    const handleMarkSoldOut = useCallback((index: number) => {
        setFormWarning(null);
        setLogs((prevLogs) => {
            const newLogs = [...prevLogs];
            const log = newLogs[index];
            if (!log) return prevLogs;
            newLogs[index] = {
                ...log,
                wasteQty: 0,
                leftoverQty: 0,
                freeQty: 0,
                soldQty: Number(log.preparedQty) || 0
            };
            return newLogs;
        });
    }, []);

    // Group logs by product
    const groupedLogList = useMemo(() => {
        const groups = new Map<
            string,
            {
                product: Product;
                items: SalesLogEntry[];
                hasVariants: boolean;
                totalAvailable: number;
                totalSold: number;
            }
        >();

        logs.forEach((log, index) => {
            const productId = log.productId;
            if (!groups.has(productId)) {
                groups.set(productId, {
                    product: log.product,
                    items: [],
                    hasVariants: !!log.variant,
                    totalAvailable: 0,
                    totalSold: 0
                });
            }
            const group = groups.get(productId)!;
            group.items.push({ ...log, logIndex: index });
            group.totalAvailable += log.preparedQty || 0;
            group.totalSold += log.soldQty || 0;
        });

        return Array.from(groups.values());
    }, [logs]);

    const visibleGroups = useMemo(
        () => filterMenuGroupsBySelection(groupedLogList, selectedMenuFilter),
        [groupedLogList, selectedMenuFilter]
    );

    const { singleGroups, variantGroups } = useMemo(
        () => partitionMenuGroups(visibleGroups),
        [visibleGroups]
    );

    const toggleGroup = useCallback((productId: string) => {
        setCollapsedGroups((prev) => {
            const next = new Set(prev);
            if (next.has(productId)) next.delete(productId);
            else next.add(productId);
            return next;
        });
    }, []);

    const areAnyVariantGroupsExpanded = useMemo(
        () => variantGroups.some((g) => !collapsedGroups.has(g.product.id)),
        [variantGroups, collapsedGroups]
    );

    const handleToggleAllGroups = () => {
        if (areAnyVariantGroupsExpanded) {
            setCollapsedGroups(new Set(variantGroups.map((g) => g.product.id)));
        } else {
            setCollapsedGroups(new Set());
        }
    };

    const hasAnyOverflow = useMemo(
        () =>
            logs.some(
                (log) =>
                    computeSalesRowMetrics(
                        log.preparedQty || 0,
                        log.wasteQty || 0,
                        log.freeQty || 0,
                        log.leftoverQty || 0
                    ).isOverflow
            ),
        [logs]
    );

    // Calculations
    const {
        totalRevenue,
        totalSoldItems,
        totalCOGS,
        totalWasteCost,
        totalLeftover,
        totalFreeQty,
        totalFreeCost,
        trueProfit
    } = useMemo(() => {
        let revenue = 0,
            soldItems = 0,
            cogs = 0,
            wasteCost = 0,
            leftover = 0,
            freeQty = 0,
            freeCost = 0;

        logs.forEach((log) => {
            const cost = log.variant ? log.variant.cost || log.product.cost : log.product.cost;
            const price = log.variant ? log.variant.price : log.product.price;

            revenue += log.soldQty * price;
            soldItems += log.soldQty;
            cogs += log.soldQty * cost;
            wasteCost += (log.wasteQty || 0) * cost;
            leftover += log.leftoverQty || 0;
            freeQty += log.freeQty || 0;
            freeCost += (log.freeQty || 0) * cost;
        });

        return {
            totalRevenue: revenue,
            totalSoldItems: soldItems,
            totalCOGS: cogs,
            totalWasteCost: wasteCost,
            totalLeftover: leftover,
            totalFreeQty: freeQty,
            totalFreeCost: freeCost,
            trueProfit: revenue - cogs - wasteCost - freeCost
        };
    }, [logs]);

    const marketName = useMemo(
        () => markets.find((m) => m.id === selectedMarketId)?.name || 'Unknown Market',
        [markets, selectedMarketId]
    );

    const handleSaveClick = () => {
        if (!selectedMarketId) {
            setFormWarning('กรุณาเลือกตลาดก่อนบันทึกยอดขาย');
            return;
        }
        if (hasAnyOverflow) {
            setFormWarning('พบรายการที่กรอกยอด (เหลือ + กินแจก + เสีย) เกินจำนวนที่เอาไป กรุณาแก้ไขก่อนบันทึก');
            return;
        }
        setFormWarning(null);
        setShowConfirmModal(true);
    };

    const confirmSave = async () => {
        const logsToSave = logs
            .filter(
                (log) =>
                    log.preparedQty > 0 ||
                    log.soldQty > 0 ||
                    log.wasteQty > 0 ||
                    (log.freeQty || 0) > 0 ||
                    log.leftoverQty > 0
            )
            .map((log) => ({
                productId: log.productId,
                variantId: log.variantId,
                preparedQty: log.preparedQty,
                soldQty: log.soldQty,
                wasteQty: log.wasteQty || 0,
                freeQty: log.freeQty || 0,
                pricePerUnit: log.variant ? log.variant.price : log.product.price,
                costPerUnit: log.variant ? log.variant.cost || log.product.cost : log.product.cost,
                productName: log.product.name,
                category: log.product.category,
                variantName: log.variant?.name
            }));

        await saveDailyMarketSales({
            date,
            marketId: selectedMarketId,
            marketName,
            weatherCondition: weather,
            logs: logsToSave,
            totalRevenue,
            totalCOGS,
            totalWasteCost,
            trueProfit
        });

        setLogs(
            logs.map((log) => ({
                ...log,
                preparedQty: 0,
                soldQty: 0,
                wasteQty: 0,
                leftoverQty: 0,
                freeQty: 0
            }))
        );

        setHasSaved(true);

        const wasteHomeTotal = logs.reduce((sum, log) => {
            const invRecord = dailyInventory.find(
                (d) =>
                    d.businessDate === date &&
                    d.productId === log.productId &&
                    (d.variantId || '') === (log.variantId || '') &&
                    !d.marketId
            );
            if (invRecord?.wasteQty) {
                const unitCost = log.variant ? log.variant.cost || log.product.cost : log.product.cost;
                return sum + invRecord.wasteQty * unitCost;
            }
            return sum;
        }, 0);

        setSuccessData({
            revenue: totalRevenue,
            wasteHome: wasteHomeTotal,
            wasteShop: totalWasteCost,
            cogsTotal: totalCOGS + totalWasteCost + wasteHomeTotal,
            profit: trueProfit - wasteHomeTotal
        });
        setShowSuccessModal(true);
    };

    const totalAvailable = logs.reduce((sum, log) => sum + (log.preparedQty || 0), 0);
    const hasNoStock = totalAvailable === 0;

    return (
        <div className="space-y-5 pb-28">
            {/* Sleek Single-Layer Control Bar (Eliminates Double Header) */}
            <div className="bg-white rounded-3xl border border-[#E7DDD1] p-4 md:p-5 space-y-4">
                <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                    {/* Market + Date + Stock Status */}
                    <div className="flex flex-wrap items-center gap-2.5">
                        <div className="flex items-center gap-2 bg-[#FFFBF5] border border-[#E7DDD1] rounded-xl px-3.5 min-h-[44px] flex-1 sm:flex-none min-w-[190px]">
                            <Store size={17} className="text-[#B45309] shrink-0" />
                            <select
                                value={selectedMarketId}
                                onChange={(e) => setSelectedMarketId(e.target.value)}
                                aria-label="เลือกตลาด"
                                className="bg-transparent border-none text-[#2C1E16] font-semibold text-sm outline-none cursor-pointer w-full py-2"
                            >
                                <option value="">-- เลือกตลาด --</option>
                                {markets
                                    .filter((m) => m.isActive !== false && (m.type === 'market' || !m.type))
                                    .map((m) => (
                                        <option key={m.id} value={m.id}>
                                            {m.name}
                                        </option>
                                    ))}
                            </select>
                        </div>

                        <div className="flex items-center gap-2 bg-[#FFFBF5] border border-[#E7DDD1] rounded-xl px-3.5 min-h-[44px]">
                            <Calendar size={17} className="text-[#B45309] shrink-0" />
                            <input
                                type="date"
                                value={date}
                                onChange={(e) => setDate(e.target.value)}
                                aria-label="เลือกวันที่บันทึกยอดขาย"
                                className="bg-transparent border-none text-[#2C1E16] font-semibold text-sm outline-none cursor-pointer py-2"
                            />
                        </div>

                        {selectedMarketId && (
                            <span
                                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold tabular-nums min-h-[44px] ${
                                    hasNoStock
                                        ? 'bg-amber-50 border-amber-200 text-amber-800'
                                        : 'bg-emerald-50 border-emerald-200 text-[#047857]'
                                }`}
                            >
                                <Package size={15} />
                                {hasNoStock
                                    ? 'ยังไม่มีของส่งมาจากสต็อกเมนู'
                                    : `พร้อมขายทั้งหมด ${totalAvailable} ชิ้น`}
                            </span>
                        )}
                    </div>

                    {/* Weather Selector */}
                    <div className="flex flex-wrap items-center gap-1.5 bg-[#FFFBF5] border border-[#E7DDD1] rounded-2xl p-1.5 w-fit">
                        <span className="text-xs font-semibold text-stone-500 px-2">สภาพอากาศ:</span>
                        {WEATHER_OPTIONS.map((w) => {
                            const isSelected = weather === w.id;
                            return (
                                <button
                                    key={w.id}
                                    type="button"
                                    onClick={() =>
                                        setWeather(isSelected ? null : (w.id as WeatherCondition))
                                    }
                                    aria-pressed={isSelected}
                                    title={w.label}
                                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-xl text-xs font-semibold border transition-all ${
                                        isSelected
                                            ? w.activeClass
                                            : 'border-transparent text-stone-500 hover:bg-[#F6EFE6]'
                                    }`}
                                >
                                    {w.icon}
                                    <span className="hidden sm:inline">{w.label}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Quick Menu Filter Bar */}
                {!hasSaved && selectedMarketId && groupedLogList.length > 0 && (
                    <div className="pt-3 border-t border-[#E7DDD1] flex flex-wrap items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() => setSelectedMenuFilter('all')}
                            className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors ${
                                selectedMenuFilter === 'all'
                                    ? 'bg-[#B45309] text-white border-[#B45309]'
                                    : 'bg-[#FFFBF5] border-[#E7DDD1] text-stone-600 hover:bg-[#F6EFE6]'
                            }`}
                        >
                            ทั้งหมด ({groupedLogList.length})
                        </button>
                        {groupedLogList.map((g) => (
                            <button
                                key={g.product.id}
                                type="button"
                                onClick={() => setSelectedMenuFilter(g.product.id)}
                                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors inline-flex items-center gap-1 ${
                                    selectedMenuFilter === g.product.id
                                        ? 'bg-[#B45309] text-white border-[#B45309]'
                                        : 'bg-[#FFFBF5] border-[#E7DDD1] text-stone-700 hover:bg-[#F6EFE6]'
                                }`}
                            >
                                <span aria-hidden="true">{getCategoryIcon(g.product.category)}</span>
                                <span>{g.product.name}</span>
                            </button>
                        ))}
                        {variantGroups.length > 0 && (
                            <button
                                type="button"
                                onClick={handleToggleAllGroups}
                                className="px-3 py-1.5 rounded-full text-xs font-semibold bg-[#F6EFE6] border border-[#E7DDD1] text-[#2C1E16] hover:bg-amber-100/70 transition-colors ml-auto"
                            >
                                {areAnyVariantGroupsExpanded ? 'ย่อกลุ่มทั้งหมด' : 'กางกลุ่มทั้งหมด'}
                            </button>
                        )}
                    </div>
                )}
            </div>

            {formWarning && (
                <div className="bg-rose-50 border border-rose-200 text-[#BE123C] p-3.5 rounded-2xl text-xs font-bold flex items-center gap-2">
                    <AlertCircle size={16} className="shrink-0" />
                    <span>{formWarning}</span>
                </div>
            )}

            {/* Main Content Area */}
            {hasSaved ? (
                <div className="bg-white rounded-3xl p-12 text-center border border-emerald-200 flex flex-col items-center justify-center gap-3">
                    <div className="w-14 h-14 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center justify-center text-[#047857]">
                        <Check size={28} />
                    </div>
                    <div>
                        <h3 className="text-lg font-bold text-[#2C1E16]">บันทึกยอดขายสำเร็จแล้ว! 🎉</h3>
                        <p className="text-stone-500 text-sm mt-1">
                            ข้อมูลยอดขายและของเหลือของตลาดนี้ได้รับการบันทึกเรียบร้อยแล้วครับ
                        </p>
                    </div>
                </div>
            ) : !selectedMarketId ? (
                <div className="bg-white rounded-3xl p-12 text-center border border-[#E7DDD1] flex flex-col items-center justify-center gap-3">
                    <div className="w-14 h-14 bg-[#F6EFE6] border border-[#E7DDD1] rounded-2xl flex items-center justify-center text-[#B45309]">
                        <Store size={28} />
                    </div>
                    <div>
                        <h3 className="text-lg font-bold text-[#2C1E16]">กรุณาเลือกตลาด/สาขา</h3>
                        <p className="text-stone-500 text-sm mt-1">
                            เลือกตลาดหรือสาขาที่ต้องการบันทึกยอดขายจากด้านบนก่อนนะครับ
                        </p>
                    </div>
                </div>
            ) : logs.length === 0 ? (
                <div className="bg-white rounded-3xl p-12 text-center border border-[#E7DDD1] flex flex-col items-center justify-center gap-3">
                    <div className="w-14 h-14 bg-[#F6EFE6] border border-[#E7DDD1] rounded-2xl flex items-center justify-center text-stone-400">
                        <Package size={28} />
                    </div>
                    <div>
                        <h3 className="text-lg font-bold text-[#2C1E16]">ไม่พบเมนูที่วางขายในตลาดนี้</h3>
                        <p className="text-stone-500 text-sm mt-1">
                            กรุณาตรวจสอบเมนูหรือกรอกยอดส่งไปร้านที่หน้าสต็อกเมนูก่อน
                        </p>
                    </div>
                </div>
            ) : (
                <div className="space-y-6">
                    {/* Tier 1: Single Products Grid */}
                    {singleGroups.length > 0 && (
                        <section className="space-y-3">
                            <h2 className="text-sm font-bold text-[#2C1E16] flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-[#B45309]" />
                                เมนูเดี่ยว ({singleGroups.length} เมนู)
                            </h2>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                                {singleGroups.map((group) => (
                                    <SalesItemCard
                                        key={group.product.id}
                                        item={group.items[0]}
                                        isNested={false}
                                        onFieldChange={handleLogChange}
                                        onMarkSoldOut={handleMarkSoldOut}
                                    />
                                ))}
                            </div>
                        </section>
                    )}

                    {/* Tier 2: Multi-Variant Product Sections */}
                    {variantGroups.map((group) => {
                        const isExpanded = !collapsedGroups.has(group.product.id);
                        return (
                            <section
                                key={group.product.id}
                                className="bg-white rounded-3xl border border-[#E7DDD1] overflow-hidden shadow-xs"
                            >
                                <button
                                    type="button"
                                    onClick={() => toggleGroup(group.product.id)}
                                    aria-expanded={isExpanded}
                                    className="w-full px-5 py-4 bg-[#F6EFE6] border-b border-[#E7DDD1] flex items-center justify-between gap-3 text-left hover:bg-amber-100/50 transition-colors"
                                >
                                    <div className="flex items-center gap-3 min-w-0">
                                        <span className="w-10 h-10 rounded-xl bg-white border border-[#E7DDD1] flex items-center justify-center text-xl shrink-0">
                                            {getCategoryIcon(group.product.category)}
                                        </span>
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <h2 className="font-bold text-base md:text-lg text-[#2C1E16]">
                                                    {group.product.name}
                                                </h2>
                                                <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#E7DDD1] text-xs font-bold text-[#B45309] tabular-nums">
                                                    {group.items.length} หน้า/รสชาติ
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-2 mt-1 text-xs font-bold tabular-nums">
                                                <span className="text-sky-800">
                                                    เอาไป {group.totalAvailable}
                                                </span>
                                                <span className="text-stone-400">•</span>
                                                <span className="text-[#047857]">
                                                    ขายได้ {group.totalSold}
                                                </span>
                                            </div>
                                        </div>
                                    </div>

                                    <span className="w-9 h-9 rounded-full bg-white border border-[#E7DDD1] flex items-center justify-center text-[#2C1E16] shrink-0">
                                        {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                                    </span>
                                </button>

                                {isExpanded && (
                                    <div className="p-4 md:p-5 bg-[#FFFBF5]/60">
                                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                                            {group.items.map((item) => (
                                                <SalesItemCard
                                                    key={`${item.productId}-${item.variantId || ''}`}
                                                    item={item}
                                                    isNested={true}
                                                    onFieldChange={handleLogChange}
                                                    onMarkSoldOut={handleMarkSoldOut}
                                                />
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </section>
                        );
                    })}
                </div>
            )}

            {/* Sticky Bottom Summary & Save Bar */}
            {!hasSaved && logs.length > 0 && (
                <div className="sticky bottom-3 z-30 bg-[#2C1E16] text-white p-4 md:px-6 md:py-4 rounded-2xl border border-stone-700 shadow-2xl">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 tabular-nums">
                            <div>
                                <p className="text-[11px] text-stone-300">ยอดขายรวม</p>
                                <p className="text-xl md:text-2xl font-extrabold text-amber-300">
                                    {formatCurrency(totalRevenue)}
                                </p>
                            </div>
                            <div>
                                <p className="text-[11px] text-stone-300">กำไรสุทธิ</p>
                                <p className="text-base md:text-lg font-bold text-emerald-300 flex items-center gap-1">
                                    <TrendingUp size={14} />
                                    {formatCurrency(trueProfit)}
                                </p>
                            </div>
                            <div className="text-xs text-stone-300 space-x-3">
                                <span>ขาย {totalSoldItems} ชิ้น</span>
                                {totalFreeQty > 0 && <span>กินแจก {totalFreeQty}</span>}
                                <span className="text-amber-200">เหลือคืน {totalLeftover}</span>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={handleSaveClick}
                            disabled={totalAvailable === 0 || hasAnyOverflow}
                            className="min-h-[46px] px-6 py-2.5 bg-[#B45309] hover:bg-amber-600 text-white rounded-xl font-bold text-sm md:text-base flex items-center justify-center gap-2 transition-all active:scale-[0.99] disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
                        >
                            <Save size={18} />
                            บันทึกยอดขาย
                        </button>
                    </div>
                </div>
            )}

            {/* Confirmation Modal */}
            <ConfirmModal
                isOpen={showConfirmModal}
                onClose={() => setShowConfirmModal(false)}
                onConfirm={confirmSave}
                title="ยืนยันบันทึกยอดขาย"
            >
                <div className="space-y-4">
                    <div className="p-4 bg-white border border-[#E7DDD1] rounded-2xl space-y-2 tabular-nums text-sm">
                        <div className="flex justify-between text-stone-600">
                            <span>ยอดขายรวม</span>
                            <span className="font-extrabold text-lg text-[#2C1E16]">
                                {formatCurrency(totalRevenue)}
                            </span>
                        </div>
                        <div className="flex justify-between text-stone-600">
                            <span>ต้นทุนสินค้า</span>
                            <span className="text-[#BE123C]">-{formatCurrency(totalCOGS)}</span>
                        </div>
                        <div className="flex justify-between text-stone-600">
                            <span>ของเสีย</span>
                            <span className="text-[#BE123C]">-{formatCurrency(totalWasteCost)}</span>
                        </div>
                        {totalFreeCost > 0 && (
                            <div className="flex justify-between text-stone-600">
                                <span>🍽️ กินแจก ({totalFreeQty} ชิ้น)</span>
                                <span className="text-violet-700">-{formatCurrency(totalFreeCost)}</span>
                            </div>
                        )}
                        <hr className="border-[#E7DDD1]" />
                        <div className="flex justify-between font-bold text-base">
                            <span className="text-[#047857]">กำไรสุทธิ</span>
                            <span className="text-[#047857]">{formatCurrency(trueProfit)}</span>
                        </div>
                    </div>
                    <div className="text-xs text-amber-900 bg-amber-50 border border-amber-200 p-3 rounded-xl flex items-center gap-2">
                        <AlertCircle size={15} className="text-[#B45309] shrink-0" />
                        <span>ของเหลือ {totalLeftover} ชิ้น จะถูกบันทึกกลับเข้าสต็อกอัตโนมัติ</span>
                    </div>
                </div>
            </ConfirmModal>

            {/* Success Modal */}
            <SuccessModal
                isOpen={showSuccessModal}
                onClose={() => {
                    setShowSuccessModal(false);
                    setSelectedMarketId('');
                    setHasSaved(false);
                }}
                data={successData}
            />
        </div>
    );
};
