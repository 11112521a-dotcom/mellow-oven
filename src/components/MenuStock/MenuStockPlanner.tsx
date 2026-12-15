import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useStore } from '@/src/store';
import {
    Package,
    Save,
    Calendar,
    Flame,
    Truck,
    X,
    Check,
    ChevronDown,
    ChevronUp,
    Layers,
    Edit2,
    Target,
    Trash2,
    RefreshCw,
    UtensilsCrossed,
    Store,
    Sparkles
} from 'lucide-react';
import { Product } from '@/types';
import { useDraftStorage } from '@/src/hooks/useFormDraft';
import { NumberInput } from '@/src/components/ui/NumberInput';
import { getCategoryIcon } from '@/src/lib/menu/menuUtils';
import {
    computeStockGroupTotals,
    filterMenuGroupsBySelection,
    partitionMenuGroups
} from '@/src/lib/pos/stockSalesLayoutUtils';
import { StockInventoryItem, StockItemCard } from './StockItemCard';

// Confirmation Modal Component
const ConfirmModal: React.FC<{
    isOpen: boolean;
    onClose: () => void;
    onConfirm: () => void | Promise<void>;
    title: string;
    message: React.ReactNode;
    confirmText?: string;
    type?: 'production' | 'transfer';
}> = ({ isOpen, onClose, onConfirm, title, message, confirmText = 'ยืนยัน', type = 'production' }) => {
    const [isLoading, setIsLoading] = React.useState(false);

    if (!isOpen) return null;

    const accentBg = type === 'production' ? 'bg-sky-600' : 'bg-[#B45309]';
    const Icon = type === 'production' ? Flame : Truck;

    const handleConfirm = async () => {
        setIsLoading(true);
        try {
            await onConfirm();
            onClose();
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/45 backdrop-blur-xs">
            <div className="bg-[#FFFBF5] border border-[#E7DDD1] rounded-3xl shadow-2xl max-w-md w-full overflow-hidden">
                <div className="p-5 bg-[#F6EFE6] border-b border-[#E7DDD1] flex items-center gap-3">
                    <div className={`w-10 h-10 ${accentBg} text-white rounded-xl flex items-center justify-center`}>
                        <Icon size={20} />
                    </div>
                    <h2 className="text-lg font-bold text-[#2C1E16]">{title}</h2>
                </div>

                <div className="p-5 text-sm text-stone-700">{message}</div>

                <div className="flex gap-3 p-4 bg-[#F6EFE6] border-t border-[#E7DDD1]">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={isLoading}
                        className="flex-1 min-h-[44px] px-4 py-2.5 bg-white border border-[#E7DDD1] hover:bg-stone-50 rounded-xl font-bold text-stone-600 transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                        <X size={16} />
                        ยกเลิก
                    </button>
                    <button
                        type="button"
                        onClick={handleConfirm}
                        disabled={isLoading}
                        className={`flex-1 min-h-[44px] px-4 py-2.5 ${accentBg} text-white rounded-xl font-bold transition-all hover:opacity-90 flex items-center justify-center gap-2 disabled:opacity-50`}
                    >
                        {isLoading ? (
                            <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        ) : (
                            <Check size={16} />
                        )}
                        {isLoading ? 'กำลังทำ...' : confirmText}
                    </button>
                </div>
            </div>
        </div>
    );
};

// Bulk Action Modal Component (Target Production / Produce All / Send All)
const BulkActionModal: React.FC<{
    isOpen: boolean;
    onClose: () => void;
    onConfirm: () => void | Promise<void>;
    title: string;
    icon: React.ReactNode;
    accentClass: string;
    children: React.ReactNode;
    confirmText?: string;
}> = ({ isOpen, onClose, onConfirm, title, icon, accentClass, children, confirmText = 'ยืนยัน' }) => {
    const [isLoading, setIsLoading] = React.useState(false);

    if (!isOpen) return null;

    const handleConfirm = async () => {
        setIsLoading(true);
        try {
            await onConfirm();
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/45 backdrop-blur-xs">
            <div className="bg-[#FFFBF5] border border-[#E7DDD1] rounded-3xl shadow-2xl max-w-lg w-full max-h-[85vh] overflow-hidden flex flex-col">
                <div className="p-5 bg-[#F6EFE6] border-b border-[#E7DDD1] flex items-center gap-3">
                    <div className={`w-10 h-10 ${accentClass} text-white rounded-xl flex items-center justify-center shrink-0`}>
                        {icon}
                    </div>
                    <h2 className="text-lg font-bold text-[#2C1E16] truncate">{title}</h2>
                </div>

                <div className="p-5 overflow-y-auto flex-1">{children}</div>

                <div className="flex gap-3 p-4 bg-[#F6EFE6] border-t border-[#E7DDD1]">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={isLoading}
                        className="flex-1 min-h-[44px] px-4 py-2.5 bg-white border border-[#E7DDD1] hover:bg-stone-50 rounded-xl font-bold text-stone-600 transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                        <X size={16} />
                        ยกเลิก
                    </button>
                    <button
                        type="button"
                        onClick={handleConfirm}
                        disabled={isLoading}
                        className={`flex-1 min-h-[44px] px-4 py-2.5 ${accentClass} text-white rounded-xl font-bold transition-all hover:opacity-90 flex items-center justify-center gap-2 disabled:opacity-50`}
                    >
                        {isLoading ? (
                            <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        ) : (
                            <Check size={16} />
                        )}
                        {isLoading ? 'กำลังทำ...' : confirmText}
                    </button>
                </div>
            </div>
        </div>
    );
};

// Edit Inventory Modal Component (Zero Sticky Zero)
const EditInventoryModal: React.FC<{
    isOpen: boolean;
    onClose: () => void;
    onSave: (producedQty: number, toShopQty: number, freeQty: number, wasteQty: number) => void | Promise<void>;
    itemName: string;
    currentProduced: number;
    currentTransfer: number;
    currentFree: number;
    currentWaste: number;
    stockYesterday: number;
}> = ({ isOpen, onClose, onSave, itemName, currentProduced, currentTransfer, currentFree, currentWaste, stockYesterday }) => {
    const [produced, setProduced] = useState(currentProduced);
    const [transfer, setTransfer] = useState(currentTransfer);
    const [free, setFree] = useState(currentFree);
    const [waste, setWaste] = useState(currentWaste);
    const [isLoading, setIsLoading] = useState(false);

    useEffect(() => {
        setProduced(currentProduced);
        setTransfer(currentTransfer);
        setFree(currentFree);
        setWaste(currentWaste);
    }, [currentProduced, currentTransfer, currentFree, currentWaste, isOpen]);

    if (!isOpen) return null;

    const todayStock = stockYesterday + produced;
    const leftover = todayStock - transfer - free - waste;

    const handleSave = async () => {
        setIsLoading(true);
        try {
            await onSave(produced, transfer, free, waste);
            onClose();
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/45 backdrop-blur-xs">
            <div className="bg-[#FFFBF5] border border-[#E7DDD1] rounded-3xl shadow-2xl max-w-md w-full overflow-hidden">
                <div className="p-5 bg-[#F6EFE6] border-b border-[#E7DDD1] flex items-center gap-3">
                    <div className="w-10 h-10 bg-[#B45309] text-white rounded-xl flex items-center justify-center shrink-0">
                        <Edit2 size={18} />
                    </div>
                    <div className="min-w-0">
                        <h2 className="text-lg font-bold text-[#2C1E16]">แก้ไขตัวเลขสต็อก</h2>
                        <p className="text-xs text-stone-600 truncate">{itemName}</p>
                    </div>
                </div>

                <div className="p-5 space-y-4 max-h-[65vh] overflow-y-auto">
                    <div className="bg-white border border-[#E7DDD1] p-3 rounded-xl text-xs text-stone-600 tabular-nums flex items-center justify-between">
                        <span>📦 ของเก่า (เมื่อวาน)</span>
                        <strong className="text-sm text-[#2C1E16]">{stockYesterday} ชิ้น</strong>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div className="bg-sky-50/70 p-3 rounded-xl border border-sky-200">
                            <label className="flex items-center gap-1.5 text-xs font-bold text-sky-900 mb-1.5">
                                <Flame size={14} className="text-sky-600" /> ผลิตแล้ว
                            </label>
                            <NumberInput
                                value={produced}
                                min={0}
                                disabled={isLoading}
                                onChange={(val) => setProduced(Math.max(0, val))}
                                className="w-full p-2.5 text-base font-bold text-center bg-white border border-sky-200 rounded-xl tabular-nums outline-none focus:border-sky-500"
                            />
                        </div>

                        <div className="bg-amber-50/70 p-3 rounded-xl border border-amber-200">
                            <label className="flex items-center gap-1.5 text-xs font-bold text-amber-900 mb-1.5">
                                <Truck size={14} className="text-[#B45309]" /> ส่งไปร้าน
                            </label>
                            <NumberInput
                                value={transfer}
                                min={0}
                                disabled={isLoading}
                                onChange={(val) => setTransfer(Math.max(0, val))}
                                className="w-full p-2.5 text-base font-bold text-center bg-white border border-amber-200 rounded-xl tabular-nums outline-none focus:border-[#B45309]"
                            />
                        </div>

                        <div className="bg-violet-50/70 p-3 rounded-xl border border-violet-200">
                            <label className="flex items-center gap-1.5 text-xs font-bold text-violet-900 mb-1.5">
                                <UtensilsCrossed size={14} className="text-violet-600" /> กินแจก
                            </label>
                            <NumberInput
                                value={free}
                                min={0}
                                disabled={isLoading}
                                onChange={(val) => setFree(Math.max(0, val))}
                                className="w-full p-2.5 text-base font-bold text-center bg-white border border-violet-200 rounded-xl tabular-nums outline-none focus:border-violet-500"
                            />
                        </div>

                        <div className="bg-rose-50/70 p-3 rounded-xl border border-rose-200">
                            <label className="flex items-center gap-1.5 text-xs font-bold text-[#BE123C] mb-1.5">
                                <Trash2 size={14} /> เสีย
                            </label>
                            <NumberInput
                                value={waste}
                                min={0}
                                disabled={isLoading}
                                onChange={(val) => setWaste(Math.max(0, val))}
                                className="w-full p-2.5 text-base font-bold text-center bg-white border border-rose-200 rounded-xl tabular-nums outline-none focus:border-[#BE123C]"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 pt-1 tabular-nums">
                        <div className="bg-emerald-50 p-3 rounded-xl text-center border border-emerald-200">
                            <p className="text-xs text-[#047857] font-semibold">สต็อกรวมวันนี้</p>
                            <p className="text-2xl font-extrabold text-[#047857]">{todayStock}</p>
                        </div>
                        <div className={`p-3 rounded-xl text-center border ${leftover < 0 ? 'bg-rose-50 border-rose-200' : 'bg-amber-50 border-amber-200'}`}>
                            <p className={`text-xs font-semibold ${leftover < 0 ? 'text-[#BE123C]' : 'text-amber-800'}`}>
                                เหลือที่บ้าน
                            </p>
                            <p className={`text-2xl font-extrabold ${leftover < 0 ? 'text-[#BE123C]' : 'text-[#B45309]'}`}>
                                {leftover}
                            </p>
                        </div>
                    </div>
                </div>

                <div className="flex gap-3 p-4 bg-[#F6EFE6] border-t border-[#E7DDD1]">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={isLoading}
                        className="flex-1 min-h-[44px] px-4 py-2.5 bg-white border border-[#E7DDD1] hover:bg-stone-50 rounded-xl font-bold text-stone-600 transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                        <X size={16} />
                        ยกเลิก
                    </button>
                    <button
                        type="button"
                        onClick={handleSave}
                        disabled={isLoading}
                        className="flex-1 min-h-[44px] px-4 py-2.5 bg-[#B45309] hover:bg-amber-800 text-white rounded-xl font-bold transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                        {isLoading ? (
                            <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        ) : (
                            <Save size={16} />
                        )}
                        {isLoading ? 'กำลังบันทึก...' : 'บันทึก'}
                    </button>
                </div>
            </div>
        </div>
    );
};

export const MenuStockPlanner: React.FC = () => {
    const {
        products,
        markets,
        dailyInventory,
        fetchDailyInventory,
        upsertDailyInventory,
        bulkUpsertDailyInventory,
        getYesterdayStock
    } = useStore();

    const [businessDate, setBusinessDate] = useState(() => new Date().toISOString().split('T')[0]);
    const [selectedMarketId, setSelectedMarketId] = useState<string>('');
    const [, setIsSaving] = useState(false);
    const [draftRestored, setDraftRestored] = useState(false);
    const [selectedMenuFilter, setSelectedMenuFilter] = useState<string>('all');

    // Default expanded: store ONLY collapsed group IDs so all variant groups open by default!
    const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());

    // Draft storage for auto-save (market isolated)
    const draftKey = `menu-stock-${businessDate}${selectedMarketId ? `-${selectedMarketId}` : ''}`;
    const { saveDraft, loadDraft, clearDraft } = useDraftStorage<{
        pendingProduction: Record<string, number>;
        pendingTransfer: Record<string, number>;
        pendingWaste: Record<string, number>;
        pendingFree: Record<string, number>;
    }>(draftKey);

    const [pendingProduction, setPendingProduction] = useState<Record<string, number>>({});
    const [pendingTransfer, setPendingTransfer] = useState<Record<string, number>>({});
    const [pendingWaste, setPendingWaste] = useState<Record<string, number>>({});
    const [pendingFree, setPendingFree] = useState<Record<string, number>>({});

    // Modal States
    const [confirmModal, setConfirmModal] = useState<{
        isOpen: boolean;
        itemId: string;
        productId: string;
        variantId?: string;
        itemName: string;
        type: 'production' | 'transfer';
        value: number;
    } | null>(null);

    const [editModal, setEditModal] = useState<{
        isOpen: boolean;
        item: StockInventoryItem;
        currentProduced: number;
        currentTransfer: number;
        currentFree: number;
        currentWaste: number;
        stockYesterday: number;
    } | null>(null);

    const [bulkProduction, setBulkProduction] = useState<Record<string, number>>({});
    const [bulkTarget, setBulkTarget] = useState<Record<string, number>>({});

    const [targetModal, setTargetModal] = useState<{
        isOpen: boolean;
        productId: string;
        productName: string;
        targetValue: number;
        items: {
            item: StockInventoryItem;
            stockYesterday: number;
            confirmedProduction: number;
            neededProduction: number;
            wasteQty?: number;
        }[];
    } | null>(null);

    const [bulkActionModal, setBulkActionModal] = useState<{
        isOpen: boolean;
        type: 'produceAll' | 'sendAll';
        productId: string;
        productName: string;
        items: { item: StockInventoryItem; value: number; label: string }[];
    } | null>(null);

    // Auto-save draft when pending values change
    useEffect(() => {
        const hasPendingData =
            Object.keys(pendingProduction).length > 0 ||
            Object.keys(pendingTransfer).length > 0 ||
            Object.keys(pendingWaste).length > 0 ||
            Object.keys(pendingFree).length > 0;

        if (hasPendingData) {
            saveDraft({ pendingProduction, pendingTransfer, pendingWaste, pendingFree });
        }
    }, [pendingProduction, pendingTransfer, pendingWaste, pendingFree, saveDraft]);

    // Restore draft on mount, date change, or market change
    useEffect(() => {
        setPendingProduction({});
        setPendingTransfer({});
        setPendingWaste({});
        setPendingFree({});
        setSelectedMenuFilter('all');

        const draft = loadDraft();
        if (draft) {
            if (Object.keys(draft.pendingProduction || {}).length > 0) {
                setPendingProduction(draft.pendingProduction);
            }
            if (Object.keys(draft.pendingTransfer || {}).length > 0) {
                setPendingTransfer(draft.pendingTransfer);
            }
            if (Object.keys(draft.pendingWaste || {}).length > 0) {
                setPendingWaste(draft.pendingWaste);
            }
            if (Object.keys(draft.pendingFree || {}).length > 0) {
                setPendingFree(draft.pendingFree);
            }
            const hasData =
                Object.keys(draft.pendingProduction || {}).length > 0 ||
                Object.keys(draft.pendingTransfer || {}).length > 0 ||
                Object.keys(draft.pendingWaste || {}).length > 0 ||
                Object.keys(draft.pendingFree || {}).length > 0;
            if (hasData) {
                setDraftRestored(true);
                setTimeout(() => setDraftRestored(false), 5000);
            }
        }
    }, [businessDate, selectedMarketId, loadDraft]);

    const handleClearDraft = useCallback(() => {
        clearDraft();
        setPendingProduction({});
        setPendingTransfer({});
        setPendingWaste({});
        setPendingFree({});
        setDraftRestored(false);
    }, [clearDraft]);

    // Flatten products with variants into a single list
    const inventoryItems: StockInventoryItem[] = useMemo(() => {
        const items: StockInventoryItem[] = [];
        if (!selectedMarketId) return items;

        products.forEach((product) => {
            if (product.isActive === false) return;

            if (product.marketIds && product.marketIds.length > 0 && selectedMarketId) {
                if (!product.marketIds.includes(selectedMarketId)) return;
            }

            if (product.variants && product.variants.length > 0) {
                product.variants.forEach((variant) => {
                    if (variant.isActive === false) return;

                    items.push({
                        id: `${product.id}-${variant.id}`,
                        productId: product.id,
                        variantId: variant.id,
                        name: variant.name,
                        parentName: product.name,
                        category: product.category,
                        isVariant: true
                    });
                });
            } else {
                items.push({
                    id: product.id,
                    productId: product.id,
                    name: product.name,
                    category: product.category,
                    isVariant: false
                });
            }
        });
        return items;
    }, [products, selectedMarketId]);

    // Group items by parent product for display
    const allGroups = useMemo(() => {
        const list: Array<{ product: Product; items: StockInventoryItem[]; hasVariants: boolean }> = [];

        products.forEach((product) => {
            const items = inventoryItems.filter((item) => item.productId === product.id);
            if (items.length > 0) {
                list.push({
                    product,
                    items,
                    hasVariants: items.some((i) => i.isVariant)
                });
            }
        });

        return list;
    }, [products, inventoryItems]);

    const visibleGroups = useMemo(
        () => filterMenuGroupsBySelection(allGroups, selectedMenuFilter),
        [allGroups, selectedMenuFilter]
    );

    const { singleGroups, variantGroups } = useMemo(
        () => partitionMenuGroups(visibleGroups),
        [visibleGroups]
    );

    useEffect(() => {
        fetchDailyInventory(businessDate);
        const yesterday = new Date(businessDate);
        yesterday.setDate(yesterday.getDate() - 1);
        fetchDailyInventory(yesterday.toISOString().split('T')[0]);
    }, [businessDate, fetchDailyInventory]);

    const getYesterdayForItem = useCallback(
        (item: StockInventoryItem) =>
            getYesterdayStock(item.productId, businessDate, item.variantId),
        [getYesterdayStock, businessDate]
    );

    // O(1) Lookup Maps
    const inventoryMap = useMemo(() => {
        const map = new Map<string, (typeof dailyInventory)[0]>();
        dailyInventory.forEach((d) => {
            const key = `${d.businessDate}|${d.productId}|${d.variantId || ''}|${d.marketId || ''}`;
            map.set(key, d);
        });
        return map;
    }, [dailyInventory]);

    const totalToShopMap = useMemo(() => {
        const map = new Map<string, number>();
        dailyInventory.forEach((d) => {
            if (d.marketId) {
                const key = `${d.businessDate}|${d.productId}|${d.variantId || ''}`;
                map.set(key, (map.get(key) || 0) + (d.toShopQty || 0));
            }
        });
        return map;
    }, [dailyInventory]);

    const getHomeRecord = useCallback(
        (item: StockInventoryItem) => {
            const key = `${businessDate}|${item.productId}|${item.variantId || ''}|`;
            const saved = inventoryMap.get(key);
            return (
                saved || {
                    producedQty: 0,
                    wasteQty: 0,
                    eatQty: 0,
                    giveawayQty: 0,
                    stockYesterday: getYesterdayForItem(item)
                }
            );
        },
        [inventoryMap, businessDate, getYesterdayForItem]
    );

    const getSavedRecord = getHomeRecord;

    const getMarketRecord = useCallback(
        (item: StockInventoryItem, marketId: string) => {
            if (!marketId) {
                return { toShopQty: 0, soldQty: 0, unsoldShop: 0, wasteQty: 0, eatQty: 0, giveawayQty: 0 };
            }
            const key = `${businessDate}|${item.productId}|${item.variantId || ''}|${marketId}`;
            const saved = inventoryMap.get(key);
            return (
                saved || {
                    toShopQty: 0,
                    soldQty: 0,
                    unsoldShop: 0,
                    wasteQty: 0,
                    eatQty: 0,
                    giveawayQty: 0
                }
            );
        },
        [inventoryMap, businessDate]
    );

    const getTotalToShop = useCallback(
        (item: StockInventoryItem) => {
            const key = `${businessDate}|${item.productId}|${item.variantId || ''}`;
            return totalToShopMap.get(key) || 0;
        },
        [totalToShopMap, businessDate]
    );

    const getTodayStock = useCallback(
        (item: StockInventoryItem) => {
            const home = getHomeRecord(item);
            const stockYesterday = home.stockYesterday ?? getYesterdayForItem(item);
            const confirmedProduction = home.producedQty || 0;
            return stockYesterday + confirmedProduction;
        },
        [getHomeRecord, getYesterdayForItem]
    );

    const calculateLeftover = useCallback(
        (item: StockInventoryItem) => {
            const todayStock = getTodayStock(item);
            const home = getHomeRecord(item);
            const totalTransfer = getTotalToShop(item);
            const confirmedWaste = home.wasteQty || 0;
            const confirmedFree = (home.eatQty || 0) + (home.giveawayQty || 0);
            return todayStock - totalTransfer - confirmedWaste - confirmedFree;
        },
        [getTodayStock, getHomeRecord, getTotalToShop]
    );

    const getItemSnapshot = useCallback(
        (item: StockInventoryItem) => {
            const home = getHomeRecord(item);
            const stockYesterday = home.stockYesterday ?? getYesterdayForItem(item);
            const confirmedProduction = home.producedQty || 0;
            const confirmedTransfer = getMarketRecord(item, selectedMarketId).toShopQty || 0;
            const confirmedWaste = home.wasteQty || 0;
            const confirmedFree = (home.eatQty || 0) + (home.giveawayQty || 0);
            const todayStock = stockYesterday + confirmedProduction;
            const leftover = calculateLeftover(item);

            return {
                stockYesterday,
                confirmedProduction,
                confirmedTransfer,
                confirmedWaste,
                confirmedFree,
                todayStock,
                leftover
            };
        },
        [getHomeRecord, getYesterdayForItem, getMarketRecord, selectedMarketId, calculateLeftover]
    );

    const pageSummary = useMemo(
        () => computeStockGroupTotals(inventoryItems.map(getItemSnapshot)),
        [inventoryItems, getItemSnapshot]
    );

    const toggleGroup = useCallback((productId: string) => {
        setCollapsedGroups((prev) => {
            const next = new Set(prev);
            if (next.has(productId)) {
                next.delete(productId);
            } else {
                next.add(productId);
            }
            return next;
        });
    }, []);

    const areAnyVariantGroupsExpanded = useMemo(
        () => variantGroups.some((g) => !collapsedGroups.has(g.product.id)),
        [variantGroups, collapsedGroups]
    );

    const handleToggleAllVariantGroups = () => {
        if (areAnyVariantGroupsExpanded) {
            setCollapsedGroups(new Set(variantGroups.map((g) => g.product.id)));
        } else {
            setCollapsedGroups(new Set());
        }
    };

    const handleProductionConfirm = useCallback((item: StockInventoryItem, value: number) => {
        if (value <= 0) return;
        setConfirmModal({
            isOpen: true,
            itemId: item.id,
            productId: item.productId,
            variantId: item.variantId,
            itemName: item.parentName ? `${item.parentName} - ${item.name}` : item.name,
            type: 'production',
            value
        });
    }, []);

    const handleTransferConfirm = useCallback((item: StockInventoryItem, value: number) => {
        if (value <= 0) return;
        setConfirmModal({
            isOpen: true,
            itemId: item.id,
            productId: item.productId,
            variantId: item.variantId,
            itemName: item.parentName ? `${item.parentName} - ${item.name}` : item.name,
            type: 'transfer',
            value
        });
    }, []);

    const handleEditSave = async (
        producedQty: number,
        toShopQty: number,
        freeQty: number,
        wasteQty: number
    ) => {
        if (!editModal) return;

        const item = editModal.item;
        const stockYesterday = editModal.stockYesterday;

        setIsSaving(true);
        try {
            await upsertDailyInventory({
                businessDate,
                productId: item.productId,
                variantId: item.variantId || null,
                marketId: null,
                stockYesterday,
                producedQty,
                toShopQty: 0,
                wasteQty,
                soldQty: 0,
                eatQty: freeQty,
                giveawayQty: 0
            });

            if (selectedMarketId) {
                const marketRecord = getMarketRecord(item, selectedMarketId);
                await upsertDailyInventory({
                    businessDate,
                    productId: item.productId,
                    variantId: item.variantId || null,
                    marketId: selectedMarketId,
                    toShopQty,
                    producedQty: 0,
                    stockYesterday: 0,
                    soldQty: marketRecord.soldQty || 0,
                    wasteQty: marketRecord.wasteQty || 0,
                    eatQty: marketRecord.eatQty || 0,
                    giveawayQty: marketRecord.giveawayQty || 0
                });
            }

            await fetchDailyInventory(businessDate);
        } catch (error) {
            console.error('[handleEditSave] Error:', error);
        } finally {
            setIsSaving(false);
            setEditModal(null);
        }
    };

    const openTargetModal = (
        productId: string,
        productName: string,
        items: StockInventoryItem[],
        initialTarget?: number
    ) => {
        const targetValue = initialTarget || 15;

        const targetItems = items.map((item) => {
            const home = getHomeRecord(item);
            const stockYesterday = home.stockYesterday ?? getYesterdayForItem(item);
            const confirmedProduction = home.producedQty || 0;
            const wasteQty = home.wasteQty || 0;
            const totalStock = stockYesterday + confirmedProduction;
            const actualSellableStock = totalStock - wasteQty;
            const neededProduction = Math.max(0, targetValue - actualSellableStock);
            return {
                item,
                stockYesterday,
                confirmedProduction,
                wasteQty,
                neededProduction
            };
        });

        setTargetModal({
            isOpen: true,
            productId,
            productName,
            targetValue,
            items: targetItems
        });
    };

    const calculateTargetProduction = (targetValue: number) => {
        if (!targetModal) return;

        const updatedItems = targetModal.items.map((itemData) => {
            const totalStock = itemData.stockYesterday + itemData.confirmedProduction;
            const wasteQty = itemData.wasteQty || 0;
            const actualSellableStock = totalStock - wasteQty;
            const needed = Math.max(0, targetValue - actualSellableStock);
            return { ...itemData, neededProduction: needed };
        });

        setTargetModal({ ...targetModal, targetValue, items: updatedItems });
    };

    const confirmTargetProduction = () => {
        if (!targetModal) return;

        targetModal.items.forEach((itemData) => {
            if (itemData.neededProduction > 0) {
                setPendingProduction((prev) => ({
                    ...prev,
                    [itemData.item.id]: itemData.neededProduction
                }));
            }
        });

        setTargetModal(null);
    };

    const openSendAllModal = (
        productId: string,
        productName: string,
        items: StockInventoryItem[]
    ) => {
        const modalItems = items.map((item) => {
            const saved = getSavedRecord(item);
            const stockYesterday = saved.stockYesterday ?? getYesterdayForItem(item);
            const confirmedStock = stockYesterday + (saved.producedQty || 0);
            const alreadySent = getTotalToShop(item);
            const homeWaste = saved.wasteQty || 0;
            const homeFree = (saved.eatQty || 0) + (saved.giveawayQty || 0);
            const availableStock = Math.max(
                0,
                confirmedStock - alreadySent - homeWaste - homeFree
            );
            return {
                item,
                value: availableStock,
                label: `${item.name}: ส่ง ${availableStock} ชิ้น`
            };
        });

        setBulkActionModal({
            isOpen: true,
            type: 'sendAll',
            productId,
            productName,
            items: modalItems
        });
    };

    const confirmBulkAction = async () => {
        if (!bulkActionModal) return;

        setIsSaving(true);
        try {
            await fetchDailyInventory(businessDate);

            const freshState = useStore.getState();
            const freshDailyInventory = freshState.dailyInventory;
            const freshGetYesterdayStock = freshState.getYesterdayStock;

            const freshInventoryMap = new Map<string, (typeof freshDailyInventory)[0]>();
            freshDailyInventory.forEach((d) => {
                const key = `${d.businessDate}|${d.productId}|${d.variantId || ''}|${d.marketId || ''}`;
                freshInventoryMap.set(key, d);
            });

            const freshTotalToShopMap = new Map<string, number>();
            freshDailyInventory.forEach((d) => {
                if (d.marketId) {
                    const key = `${d.businessDate}|${d.productId}|${d.variantId || ''}`;
                    freshTotalToShopMap.set(
                        key,
                        (freshTotalToShopMap.get(key) || 0) + (d.toShopQty || 0)
                    );
                }
            });

            const getFreshHomeRecord = (item: StockInventoryItem) => {
                const key = `${businessDate}|${item.productId}|${item.variantId || ''}|`;
                const saved = freshInventoryMap.get(key);
                return (
                    saved || {
                        producedQty: 0,
                        wasteQty: 0,
                        eatQty: 0,
                        giveawayQty: 0,
                        stockYesterday: freshGetYesterdayStock(
                            item.productId,
                            businessDate,
                            item.variantId
                        )
                    }
                );
            };

            const getFreshMarketRecord = (item: StockInventoryItem, marketId: string) => {
                if (!marketId) {
                    return { toShopQty: 0, soldQty: 0, unsoldShop: 0, wasteQty: 0, eatQty: 0, giveawayQty: 0 };
                }
                const key = `${businessDate}|${item.productId}|${item.variantId || ''}|${marketId}`;
                const saved = freshInventoryMap.get(key);
                return (
                    saved || {
                        toShopQty: 0,
                        soldQty: 0,
                        unsoldShop: 0,
                        wasteQty: 0,
                        eatQty: 0,
                        giveawayQty: 0
                    }
                );
            };

            const getFreshTotalToShop = (item: StockInventoryItem) => {
                const key = `${businessDate}|${item.productId}|${item.variantId || ''}`;
                return freshTotalToShopMap.get(key) || 0;
            };

            const batchRecords: Array<{
                businessDate: string;
                productId: string;
                variantId: string | null;
                variantName: string | null;
                marketId?: string;
                producedQty: number;
                toShopQty: number;
                wasteQty: number;
                soldQty: number;
                eatQty: number;
                giveawayQty: number;
                stockYesterday: number;
            }> = [];

            for (const { item, value } of bulkActionModal.items) {
                if (value <= 0) continue;

                const productExists = products.find((p) => p.id === item.productId);
                if (!productExists) continue;

                const home = getFreshHomeRecord(item);
                const market = getFreshMarketRecord(item, selectedMarketId);
                const stockYesterday =
                    home.stockYesterday ??
                    freshGetYesterdayStock(item.productId, businessDate, item.variantId);

                if (bulkActionModal.type === 'produceAll') {
                    batchRecords.push({
                        businessDate,
                        productId: item.productId,
                        variantId: item.variantId || null,
                        variantName: item.isVariant ? item.name : null,
                        marketId: undefined,
                        producedQty: (home.producedQty || 0) + value,
                        toShopQty: 0,
                        wasteQty: home.wasteQty || 0,
                        soldQty: 0,
                        eatQty: home.eatQty || 0,
                        giveawayQty: home.giveawayQty || 0,
                        stockYesterday
                    });
                } else if (bulkActionModal.type === 'sendAll') {
                    const totalProduced = stockYesterday + (home.producedQty || 0);
                    const alreadySentToAllMarkets = getFreshTotalToShop(item);
                    const alreadySentToThisMarket = market.toShopQty || 0;
                    const wasteQty = home.wasteQty || 0;
                    const eatQty = home.eatQty || 0;
                    const giveawayQty = home.giveawayQty || 0;

                    const availableStock = Math.max(
                        0,
                        totalProduced - alreadySentToAllMarkets - wasteQty - eatQty - giveawayQty
                    );
                    const safeTransfer = Math.min(value, availableStock);

                    if (safeTransfer > 0) {
                        batchRecords.push({
                            businessDate,
                            productId: item.productId,
                            variantId: item.variantId || null,
                            variantName: item.isVariant ? item.name : null,
                            marketId: selectedMarketId || undefined,
                            producedQty: 0,
                            toShopQty: alreadySentToThisMarket + safeTransfer,
                            wasteQty: market.wasteQty || 0,
                            soldQty: market.soldQty || 0,
                            eatQty: market.eatQty || 0,
                            giveawayQty: market.giveawayQty || 0,
                            stockYesterday: 0
                        });
                    }
                }
            }

            if (batchRecords.length > 0) {
                await bulkUpsertDailyInventory(batchRecords);
            }

            await fetchDailyInventory(businessDate);
        } catch (error) {
            console.error('[confirmBulkAction] Error:', error);
            alert('เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง');
        } finally {
            setIsSaving(false);
            setBulkActionModal(null);
        }
    };

    const applyConfirmedAction = async () => {
        if (!confirmModal) return;

        const item = inventoryItems.find((i) => i.id === confirmModal.itemId);
        if (!item) return;

        const home = getHomeRecord(item);
        const market = getMarketRecord(item, selectedMarketId);
        const stockYesterday = home.stockYesterday ?? getYesterdayForItem(item);

        if (confirmModal.type === 'production') {
            const newProducedQty = (home.producedQty || 0) + confirmModal.value;
            setPendingProduction((prev) => {
                const updated = { ...prev };
                delete updated[item.id];
                return updated;
            });

            await upsertDailyInventory({
                businessDate,
                productId: item.productId,
                variantId: item.variantId,
                marketId: undefined,
                variantName: item.isVariant ? item.name : undefined,
                producedQty: newProducedQty,
                toShopQty: 0,
                wasteQty: home.wasteQty || 0,
                soldQty: 0,
                eatQty: home.eatQty || 0,
                giveawayQty: home.giveawayQty || 0,
                stockYesterday
            });
        } else {
            const newToShopQty = (market.toShopQty || 0) + confirmModal.value;
            setPendingTransfer((prev) => {
                const updated = { ...prev };
                delete updated[item.id];
                return updated;
            });

            await upsertDailyInventory({
                businessDate,
                productId: item.productId,
                variantId: item.variantId,
                marketId: selectedMarketId || undefined,
                variantName: item.isVariant ? item.name : undefined,
                producedQty: 0,
                toShopQty: newToShopQty,
                wasteQty: market.wasteQty || 0,
                soldQty: market.soldQty || 0,
                eatQty: market.eatQty || 0,
                giveawayQty: market.giveawayQty || 0,
                stockYesterday: 0
            });
        }

        await fetchDailyInventory(businessDate);
    };

    const handleFreeConfirm = async (item: StockInventoryItem, value: number) => {
        if (value <= 0) return;

        const home = getHomeRecord(item);
        const stockYesterday = home.stockYesterday ?? getYesterdayForItem(item);

        await upsertDailyInventory({
            businessDate,
            productId: item.productId,
            variantId: item.variantId,
            marketId: undefined,
            variantName: item.isVariant ? item.name : undefined,
            producedQty: home.producedQty || 0,
            toShopQty: 0,
            wasteQty: home.wasteQty || 0,
            soldQty: 0,
            eatQty: (home.eatQty || 0) + value,
            giveawayQty: home.giveawayQty || 0,
            stockYesterday
        });

        setPendingFree((prev) => {
            const updated = { ...prev };
            delete updated[item.id];
            return updated;
        });

        await fetchDailyInventory(businessDate);
    };

    const handleWasteConfirm = async (item: StockInventoryItem, value: number) => {
        if (value <= 0) return;

        const home = getHomeRecord(item);
        const stockYesterday = home.stockYesterday ?? getYesterdayForItem(item);

        await upsertDailyInventory({
            businessDate,
            productId: item.productId,
            variantId: item.variantId,
            marketId: undefined,
            variantName: item.isVariant ? item.name : undefined,
            producedQty: home.producedQty || 0,
            toShopQty: 0,
            wasteQty: (home.wasteQty || 0) + value,
            soldQty: 0,
            eatQty: home.eatQty || 0,
            giveawayQty: home.giveawayQty || 0,
            stockYesterday
        });

        setPendingWaste((prev) => {
            const updated = { ...prev };
            delete updated[item.id];
            return updated;
        });

        await fetchDailyInventory(businessDate);
    };

    const handleBulkProductionConfirm = async (
        productId: string,
        value: number,
        targetValue = 0
    ) => {
        if (value > 0) {
            const items = inventoryItems.filter((i) => i.productId === productId);
            const recordsToUpsert = [];
            for (const item of items) {
                const saved = getSavedRecord(item);
                const stockYesterday = saved.stockYesterday ?? getYesterdayForItem(item);

                recordsToUpsert.push({
                    businessDate,
                    productId: item.productId,
                    variantId: item.variantId || undefined,
                    variantName: item.isVariant ? item.name : undefined,
                    marketId: undefined,
                    producedQty: (saved.producedQty || 0) + value,
                    toShopQty: 0,
                    wasteQty: saved.wasteQty || 0,
                    soldQty: 0,
                    stockYesterday
                });
            }
            if (recordsToUpsert.length > 0) {
                await bulkUpsertDailyInventory(recordsToUpsert);
            }
            setBulkProduction((prev) => {
                const updated = { ...prev };
                delete updated[productId];
                return updated;
            });
        } else if (targetValue > 0) {
            const items = inventoryItems.filter((i) => i.productId === productId);
            const recordsToUpsert = [];
            for (const item of items) {
                const saved = getSavedRecord(item);
                const stockYesterday = saved.stockYesterday ?? getYesterdayForItem(item);
                const currentStock = stockYesterday + (saved.producedQty || 0);
                const waste =
                    (saved.wasteQty || 0) + (saved.eatQty || 0) + (saved.giveawayQty || 0);
                const actualStock = currentStock - waste;
                const needed = Math.max(0, targetValue - actualStock);

                if (needed > 0) {
                    recordsToUpsert.push({
                        businessDate,
                        productId: item.productId,
                        variantId: item.variantId || undefined,
                        variantName: item.isVariant ? item.name : undefined,
                        marketId: undefined,
                        producedQty: (saved.producedQty || 0) + needed,
                        toShopQty: 0,
                        wasteQty: saved.wasteQty || 0,
                        soldQty: 0,
                        stockYesterday
                    });
                }
            }
            if (recordsToUpsert.length > 0) {
                await bulkUpsertDailyInventory(recordsToUpsert);
            }
            setBulkTarget((prev) => {
                const updated = { ...prev };
                delete updated[productId];
                return updated;
            });
        }

        await fetchDailyInventory(businessDate);
    };

    const renderStockCardNode = (item: StockInventoryItem, isNested: boolean, product?: Product) => {
        const snap = getItemSnapshot(item);
        return (
            <StockItemCard
                key={item.id}
                item={item}
                isNested={isNested}
                stockYesterday={snap.stockYesterday}
                confirmedProduction={snap.confirmedProduction}
                confirmedTransfer={snap.confirmedTransfer}
                confirmedFree={snap.confirmedFree}
                confirmedWaste={snap.confirmedWaste}
                todayStock={snap.todayStock}
                leftover={snap.leftover}
                pendingProd={pendingProduction[item.id] || 0}
                pendingTrans={pendingTransfer[item.id] || 0}
                pendingFree={pendingFree[item.id] || 0}
                pendingWaste={pendingWaste[item.id] || 0}
                onPendingProdChange={(val) =>
                    setPendingProduction((prev) => ({ ...prev, [item.id]: val }))
                }
                onConfirmProd={(val) => handleProductionConfirm(item, val)}
                onPendingTransChange={(val) =>
                    setPendingTransfer((prev) => ({ ...prev, [item.id]: val }))
                }
                onConfirmTrans={(val) => handleTransferConfirm(item, val)}
                onSendAllSingle={
                    !isNested && product
                        ? () => openSendAllModal(product.id, product.name, [item])
                        : undefined
                }
                onPendingFreeChange={(val) =>
                    setPendingFree((prev) => ({ ...prev, [item.id]: val }))
                }
                onConfirmFree={(val) => handleFreeConfirm(item, val)}
                onPendingWasteChange={(val) =>
                    setPendingWaste((prev) => ({ ...prev, [item.id]: val }))
                }
                onConfirmWaste={(val) => handleWasteConfirm(item, val)}
                onEditClick={() =>
                    setEditModal({
                        isOpen: true,
                        item,
                        currentProduced: snap.confirmedProduction,
                        currentTransfer: snap.confirmedTransfer,
                        currentFree: snap.confirmedFree,
                        currentWaste: snap.confirmedWaste,
                        stockYesterday: snap.stockYesterday
                    })
                }
            />
        );
    };

    return (
        <div className="w-full pb-20 space-y-5">
            {/* Warm Bakery Header & Control Bar */}
            <header className="bg-white rounded-3xl border border-[#E7DDD1] p-5 md:p-6 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                        <div className="w-12 h-12 rounded-2xl bg-[#F6EFE6] border border-[#E7DDD1] flex items-center justify-center text-[#B45309] shrink-0">
                            <Package size={24} />
                        </div>
                        <div>
                            <h1 className="text-xl md:text-2xl font-bold text-[#2C1E16]">
                                สต็อกเมนูรายวัน
                            </h1>
                            <p className="text-xs md:text-sm text-stone-500 mt-0.5 tabular-nums">
                                จัดการยอดผลิตและส่งไปหน้าร้าน • {inventoryItems.length} รายการที่เปิดขาย
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                        {/* Market Selector */}
                        <div className="flex items-center gap-2 bg-[#FFFBF5] border border-[#E7DDD1] rounded-xl px-3.5 min-h-[44px]">
                            <Store size={17} className="text-[#B45309] shrink-0" />
                            <select
                                value={selectedMarketId}
                                onChange={(e) => setSelectedMarketId(e.target.value)}
                                aria-label="เลือกตลาดหรือสาขา"
                                className="bg-transparent border-none text-[#2C1E16] font-semibold text-sm outline-none cursor-pointer w-full py-2"
                            >
                                <option value="">-- เลือกตลาด/สาขา --</option>
                                {markets.map((m) => (
                                    <option key={m.id} value={m.id}>
                                        {m.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        {/* Date Selector */}
                        <div className="flex items-center gap-2 bg-[#FFFBF5] border border-[#E7DDD1] rounded-xl px-3.5 min-h-[44px]">
                            <Calendar size={17} className="text-[#B45309] shrink-0" />
                            <input
                                type="date"
                                value={businessDate}
                                onChange={(e) => setBusinessDate(e.target.value)}
                                aria-label="เลือกวันที่"
                                className="bg-transparent border-none text-[#2C1E16] font-semibold text-sm outline-none cursor-pointer w-full py-2"
                            />
                        </div>
                    </div>
                </div>

                {/* Day Summary Strip + Menu Quick Filter */}
                {selectedMarketId && inventoryItems.length > 0 && (
                    <div className="pt-4 border-t border-[#E7DDD1] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        {/* Menu Quick Filter Pills */}
                        <div className="flex flex-wrap items-center gap-1.5">
                            <button
                                type="button"
                                onClick={() => setSelectedMenuFilter('all')}
                                className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors ${
                                    selectedMenuFilter === 'all'
                                        ? 'bg-[#B45309] text-white border-[#B45309]'
                                        : 'bg-[#FFFBF5] border-[#E7DDD1] text-stone-600 hover:bg-[#F6EFE6]'
                                }`}
                            >
                                ทั้งหมด ({allGroups.length})
                            </button>
                            {allGroups.map((g) => (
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
                                    onClick={handleToggleAllVariantGroups}
                                    className="px-3 py-1.5 rounded-full text-xs font-semibold bg-[#F6EFE6] border border-[#E7DDD1] text-[#2C1E16] hover:bg-amber-100/70 transition-colors ml-auto sm:ml-2"
                                >
                                    {areAnyVariantGroupsExpanded ? 'ย่อกลุ่มทั้งหมด' : 'กางกลุ่มทั้งหมด'}
                                </button>
                            )}
                        </div>

                        {/* Day KPI Totals */}
                        <div className="flex flex-wrap items-center gap-2 text-xs font-bold tabular-nums shrink-0">
                            <span className="px-2.5 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-[#047857]">
                                สต็อกวันนี้ {pageSummary.totalStock} ชิ้น
                            </span>
                            <span className="px-2.5 py-1 rounded-xl bg-amber-50 border border-amber-200 text-[#B45309]">
                                ส่งร้านแล้ว {pageSummary.totalTransfer} ชิ้น
                            </span>
                            <span className="px-2.5 py-1 rounded-xl bg-[#F6EFE6] border border-[#E7DDD1] text-[#2C1E16]">
                                เหลือบ้าน {pageSummary.totalLeftover} ชิ้น
                            </span>
                        </div>
                    </div>
                )}
            </header>

            {/* Draft Restored Notification */}
            {draftRestored && (
                <div className="flex items-center justify-between bg-amber-50 border border-amber-200 rounded-2xl p-4">
                    <div className="flex items-center gap-3">
                        <div className="w-9 h-9 bg-white border border-amber-200 rounded-xl flex items-center justify-center text-[#B45309]">
                            <RefreshCw size={18} />
                        </div>
                        <div>
                            <p className="font-bold text-sm text-[#2C1E16]">กู้คืนตัวเลขที่กรอกค้างไว้แล้ว</p>
                            <p className="text-xs text-stone-600">สามารถตรวจสอบหรือกดยืนยันรายการต่อได้ทันที</p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={handleClearDraft}
                        className="flex items-center gap-1.5 px-3.5 py-2 bg-white border border-amber-200 hover:bg-rose-50 text-[#BE123C] rounded-xl transition-colors text-xs font-bold"
                    >
                        <Trash2 size={14} />
                        ล้างข้อมูลค้าง
                    </button>
                </div>
            )}

            {/* Empty States */}
            {!selectedMarketId ? (
                <div className="bg-white rounded-3xl p-12 text-center border border-[#E7DDD1] flex flex-col items-center justify-center gap-3">
                    <div className="w-14 h-14 bg-[#F6EFE6] border border-[#E7DDD1] rounded-2xl flex items-center justify-center text-[#B45309]">
                        <Store size={28} />
                    </div>
                    <div>
                        <h3 className="text-lg font-bold text-[#2C1E16]">กรุณาเลือกตลาด/สาขา</h3>
                        <p className="text-stone-500 text-sm mt-1">
                            เลือกตลาดหรือสาขาจากด้านบนเพื่อเริ่มกรอกยอดผลิตและส่งสินค้าไปหน้าร้าน
                        </p>
                    </div>
                </div>
            ) : inventoryItems.length === 0 ? (
                <div className="bg-white rounded-3xl p-12 text-center border border-[#E7DDD1]">
                    <Package className="mx-auto text-stone-300 mb-3" size={44} />
                    <p className="text-stone-500 font-semibold">ไม่มีรายการสินค้าที่วางขายในตลาดนี้</p>
                </div>
            ) : (
                <div className="space-y-6">
                    {/* Tier 1: Single Products Grid */}
                    {singleGroups.length > 0 && (
                        <section className="space-y-3">
                            <div className="flex items-center justify-between">
                                <h2 className="text-sm font-bold text-[#2C1E16] flex items-center gap-2">
                                    <span className="w-2 h-2 rounded-full bg-[#B45309]" />
                                    เมนูเดี่ยว ({singleGroups.length} เมนู)
                                </h2>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                                {singleGroups.map(({ product, items }) =>
                                    renderStockCardNode(items[0], false, product)
                                )}
                            </div>
                        </section>
                    )}

                    {/* Tier 2: Multi-Variant Product Sections */}
                    {variantGroups.map(({ product, items }) => {
                        const isExpanded = !collapsedGroups.has(product.id);
                        const groupTotals = computeStockGroupTotals(items.map(getItemSnapshot));

                        return (
                            <section
                                key={product.id}
                                className="bg-white rounded-3xl border border-[#E7DDD1] overflow-hidden shadow-xs"
                            >
                                {/* Section Header */}
                                <button
                                    type="button"
                                    onClick={() => toggleGroup(product.id)}
                                    aria-expanded={isExpanded}
                                    className="w-full px-5 py-4 bg-[#F6EFE6] border-b border-[#E7DDD1] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left hover:bg-amber-100/50 transition-colors"
                                >
                                    <div className="flex items-center gap-3 min-w-0">
                                        <span className="w-10 h-10 rounded-xl bg-white border border-[#E7DDD1] flex items-center justify-center text-xl shrink-0">
                                            {getCategoryIcon(product.category)}
                                        </span>
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <h2 className="font-bold text-base md:text-lg text-[#2C1E16]">
                                                    {product.name}
                                                </h2>
                                                <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#E7DDD1] text-xs font-bold text-[#B45309] tabular-nums">
                                                    {items.length} หน้า/รสชาติ
                                                </span>
                                            </div>
                                            <p className="text-xs text-stone-500 mt-0.5 tabular-nums">
                                                เก่า {groupTotals.totalYesterday} • รวม {groupTotals.totalStock} • ส่งแล้ว {groupTotals.totalTransfer} • เหลือบ้าน {groupTotals.totalLeftover}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-2 self-end sm:self-center">
                                        <span className="w-9 h-9 rounded-full bg-white border border-[#E7DDD1] flex items-center justify-center text-[#2C1E16]">
                                            {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                                        </span>
                                    </div>
                                </button>

                                {isExpanded && (
                                    <div className="p-4 md:p-5 space-y-4 bg-[#FFFBF5]/60">
                                        {/* Compact Warm Bakery Quick Fill Bar */}
                                        <div className="bg-white rounded-2xl p-3.5 border border-[#E7DDD1] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                                            <div className="flex items-center gap-2 text-xs font-bold text-[#2C1E16]">
                                                <Sparkles size={15} className="text-[#B45309]" />
                                                <span>กรอกทุกหน้าพร้อมกัน (Quick Fill)</span>
                                            </div>

                                            <div className="flex flex-wrap items-center gap-2.5">
                                                {/* Target Fill */}
                                                <div className="flex items-center gap-1.5 bg-emerald-50/70 rounded-xl px-2.5 py-1.5 border border-emerald-200">
                                                    <Target size={14} className="text-[#047857]" />
                                                    <span className="text-xs font-semibold text-[#047857]">เป้า</span>
                                                    <NumberInput
                                                        value={bulkTarget[product.id] || 0}
                                                        min={0}
                                                        placeholder="15"
                                                        onChange={(val) =>
                                                            setBulkTarget((prev) => ({
                                                                ...prev,
                                                                [product.id]: Math.max(0, val)
                                                            }))
                                                        }
                                                        className="w-12 text-center text-sm font-bold bg-white border border-emerald-200 rounded-lg py-1 tabular-nums outline-none"
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            openTargetModal(
                                                                product.id,
                                                                product.name,
                                                                items,
                                                                bulkTarget[product.id] || 15
                                                            )
                                                        }
                                                        className="px-2.5 py-1.5 bg-[#047857] hover:bg-emerald-800 text-white text-xs rounded-lg font-bold transition-colors"
                                                    >
                                                        ตั้งเป้า
                                                    </button>
                                                </div>

                                                {/* Bulk Produce */}
                                                <div className="flex items-center gap-1.5 bg-sky-50/70 rounded-xl px-2.5 py-1.5 border border-sky-200">
                                                    <Flame size={14} className="text-sky-600" />
                                                    <NumberInput
                                                        value={bulkProduction[product.id] || 0}
                                                        min={0}
                                                        placeholder="0"
                                                        onChange={(val) =>
                                                            setBulkProduction((prev) => ({
                                                                ...prev,
                                                                [product.id]: Math.max(0, val)
                                                            }))
                                                        }
                                                        className="w-12 text-center text-sm font-bold bg-white border border-sky-200 rounded-lg py-1 tabular-nums outline-none"
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            handleBulkProductionConfirm(
                                                                product.id,
                                                                bulkProduction[product.id] || 0,
                                                                bulkTarget[product.id] || 0
                                                            )
                                                        }
                                                        disabled={
                                                            !(
                                                                (bulkProduction[product.id] || 0) > 0 ||
                                                                ((bulkTarget[product.id] || 0) > 0 &&
                                                                    !(bulkProduction[product.id] > 0))
                                                            )
                                                        }
                                                        className="px-2.5 py-1.5 bg-sky-600 hover:bg-sky-700 text-white text-xs rounded-lg font-bold disabled:opacity-40 transition-colors"
                                                    >
                                                        ผลิตทั้งหมด
                                                    </button>
                                                </div>

                                                {/* Smart Send All */}
                                                <button
                                                    type="button"
                                                    onClick={() => openSendAllModal(product.id, product.name, items)}
                                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#B45309] hover:bg-amber-800 text-white text-xs rounded-xl font-bold transition-colors min-h-[38px]"
                                                >
                                                    <Truck size={14} />
                                                    ส่งทั้งหมด
                                                </button>
                                            </div>
                                        </div>

                                        {/* Responsive Variant Cards Grid */}
                                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                                            {items.map((item) => renderStockCardNode(item, true, product))}
                                        </div>
                                    </div>
                                )}
                            </section>
                        );
                    })}
                </div>
            )}

            {/* Confirmation Modal */}
            {confirmModal && (
                <ConfirmModal
                    isOpen={confirmModal.isOpen}
                    onClose={() => setConfirmModal(null)}
                    onConfirm={applyConfirmedAction}
                    type={confirmModal.type}
                    title={
                        confirmModal.type === 'production'
                            ? 'ยืนยันการผลิตเพิ่ม'
                            : 'ยืนยันการส่งไปหน้าร้าน'
                    }
                    message={
                        <div className="space-y-3">
                            <div className="flex justify-between items-center p-3 bg-white border border-[#E7DDD1] rounded-xl">
                                <span className="text-stone-500">สินค้า</span>
                                <span className="font-bold text-[#2C1E16]">{confirmModal.itemName}</span>
                            </div>
                            <div className="flex justify-between items-center p-3 bg-white border border-[#E7DDD1] rounded-xl tabular-nums">
                                <span className="text-stone-500">
                                    {confirmModal.type === 'production' ? 'จำนวนผลิต' : 'จำนวนส่ง'}
                                </span>
                                <span className="font-extrabold text-xl text-[#2C1E16]">
                                    {confirmModal.value} ชิ้น
                                </span>
                            </div>
                            <div className="p-3 bg-[#F6EFE6] border border-[#E7DDD1] rounded-xl text-xs text-stone-700">
                                {confirmModal.type === 'production'
                                    ? 'ตัวเลขจะถูกบวกเพิ่มเข้า "สต็อกวันนี้" ทันที'
                                    : 'จำนวนนี้จะถูกส่งไปยังหน้าบันทึกยอดขายของตลาดที่เลือก'}
                            </div>
                        </div>
                    }
                    confirmText={confirmModal.type === 'production' ? 'ยืนยันผลิต' : 'ยืนยันส่ง'}
                />
            )}

            {/* Edit Modal */}
            {editModal && (
                <EditInventoryModal
                    isOpen={editModal.isOpen}
                    onClose={() => setEditModal(null)}
                    onSave={handleEditSave}
                    itemName={
                        editModal.item.parentName
                            ? `${editModal.item.parentName} - ${editModal.item.name}`
                            : editModal.item.name
                    }
                    currentProduced={editModal.currentProduced}
                    currentTransfer={editModal.currentTransfer}
                    currentFree={editModal.currentFree}
                    currentWaste={editModal.currentWaste}
                    stockYesterday={editModal.stockYesterday}
                />
            )}

            {/* Target Production Modal */}
            {targetModal && (
                <BulkActionModal
                    isOpen={targetModal.isOpen}
                    onClose={() => setTargetModal(null)}
                    onConfirm={confirmTargetProduction}
                    title={`ตั้งเป้าผลิต - ${targetModal.productName}`}
                    icon={<Target size={20} />}
                    accentClass="bg-[#047857]"
                    confirmText="ยืนยันผลิตตามเป้า"
                >
                    <div className="space-y-3">
                        <div className="flex items-center gap-3 p-3 bg-emerald-50 rounded-xl border border-emerald-200">
                            <span className="text-[#047857] font-bold text-sm">ตั้งเป้า:</span>
                            <NumberInput
                                value={targetModal.targetValue}
                                min={0}
                                onChange={(val) => calculateTargetProduction(Math.max(0, val))}
                                className="w-20 text-center text-lg font-bold bg-white border border-emerald-300 rounded-xl px-2 py-1 tabular-nums"
                            />
                            <span className="text-[#047857] text-sm font-semibold">ชิ้น/หน้า</span>
                        </div>

                        <div className="text-xs font-bold text-[#2C1E16]">รายการที่จะเติมให้ถึงเป้า:</div>
                        <div className="max-h-60 overflow-y-auto space-y-1.5 tabular-nums">
                            {targetModal.items.map(
                                ({ item, stockYesterday, confirmedProduction, neededProduction }) => (
                                    <div
                                        key={item.id}
                                        className="flex items-center justify-between p-2.5 bg-white border border-[#E7DDD1] rounded-xl text-xs"
                                    >
                                        <span className="font-bold text-[#2C1E16]">{item.name}</span>
                                        <div className="flex items-center gap-2">
                                            <span className="text-stone-500">
                                                มีอยู่ {stockYesterday + confirmedProduction}
                                            </span>
                                            <span className="text-[#047857]">→</span>
                                            <span
                                                className={`font-bold ${
                                                    neededProduction > 0 ? 'text-sky-700' : 'text-stone-400'
                                                }`}
                                            >
                                                ผลิตเพิ่ม {neededProduction}
                                            </span>
                                        </div>
                                    </div>
                                )
                            )}
                        </div>
                    </div>
                </BulkActionModal>
            )}

            {/* Bulk Action Modal (Send All) */}
            {bulkActionModal && (
                <BulkActionModal
                    isOpen={bulkActionModal.isOpen}
                    onClose={() => setBulkActionModal(null)}
                    onConfirm={confirmBulkAction}
                    title={
                        bulkActionModal.type === 'sendAll'
                            ? `ส่งทั้งหมด - ${bulkActionModal.productName}`
                            : `ผลิตทั้งหมด - ${bulkActionModal.productName}`
                    }
                    icon={
                        bulkActionModal.type === 'sendAll' ? (
                            <Truck size={20} />
                        ) : (
                            <Flame size={20} />
                        )
                    }
                    accentClass={bulkActionModal.type === 'sendAll' ? 'bg-[#B45309]' : 'bg-sky-600'}
                    confirmText={
                        bulkActionModal.type === 'sendAll' ? 'ยืนยันส่งทั้งหมด' : 'ยืนยันผลิตทั้งหมด'
                    }
                >
                    <div className="space-y-3">
                        <div className="max-h-60 overflow-y-auto space-y-1.5 tabular-nums">
                            {bulkActionModal.items.map(({ item, value }) => (
                                <div
                                    key={item.id}
                                    className="flex items-center justify-between p-2.5 bg-white border border-[#E7DDD1] rounded-xl text-xs"
                                >
                                    <span className="font-bold text-[#2C1E16]">{item.name}</span>
                                    <span
                                        className={`font-bold ${
                                            bulkActionModal.type === 'sendAll'
                                                ? 'text-[#B45309]'
                                                : 'text-sky-700'
                                        }`}
                                    >
                                        {bulkActionModal.type === 'sendAll'
                                            ? `ส่ง ${value} ชิ้น`
                                            : `ผลิต ${value} ชิ้น`}
                                    </span>
                                </div>
                            ))}
                        </div>

                        <div className="p-3 rounded-xl text-xs bg-[#F6EFE6] border border-[#E7DDD1] text-stone-700">
                            {bulkActionModal.type === 'sendAll'
                                ? 'ระบบจะส่งสต็อกคงเหลือทั้งหมดของกลุ่มนี้ไปหน้าร้านทันที'
                                : 'กรอกจำนวนผลิตให้ทุกหน้าในกลุ่มนี้'}
                        </div>
                    </div>
                </BulkActionModal>
            )}
        </div>
    );
};
