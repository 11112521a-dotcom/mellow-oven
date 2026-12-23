import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
    ArrowLeft,
    Copy,
    Edit3,
    Printer,
    Share2,
    Trash2,
    Scale,
    AlertTriangle,
    Layers,
    Save,
    Check,
    RotateCcw,
    Minus,
    Plus,
    Tag,
    ArrowUp,
    ArrowDown,
    ArrowUpDown,
    ClipboardCheck,
    Table2,
    BookOpen,
    TrendingDown,
    X
} from 'lucide-react';
import { NumberInput } from '@/src/components/ui/NumberInput';
import {
    CostCategory,
    CostIngredient,
    CostRecipe,
    PricingMode
} from '@/src/lib/costing/costingTypes';
import {
    calculateRecipeCost,
    formatRecipeShareText,
    scaleRecipeBreakdown
} from '@/src/lib/costing/costingEngine';
import { UpdateCostRecipeInput } from '@/src/lib/costing/costingStore';
import {
    buildPrintableRecipeHtml,
    computeTopDriverSegments,
    computeUnitPriceComposition,
    formatBaht,
    formatScaledQty,
    formatScaleMultiplier,
    formatUnitCost,
    getProfitHealth,
    PrintableRecipeMode,
    stepTargetYield,
    suggestRoundedPrices
} from '@/src/lib/costing/recipeReportHelpers';

interface RecipeReportViewProps {
    recipe: CostRecipe;
    category: CostCategory | null;
    ingredients: CostIngredient[];
    allRecipes: CostRecipe[];
    onBack: () => void;
    onEdit: () => void;
    onDuplicate: () => Promise<void>;
    onDelete: () => Promise<void>;
    onUpdatePricing: (id: string, updates: UpdateCostRecipeInput) => Promise<void>;
    onNotify: (type: 'success' | 'error', message: string) => void;
}

const DRIVER_COLORS = [
    'bg-[#B45309]',
    'bg-[#047857]',
    'bg-amber-500',
    'bg-stone-500',
    'bg-orange-400'
];

const SCALE_PRESETS = [0.5, 1, 2, 3, 4] as const;
const MARGIN_PRESETS = [40, 50, 60, 70] as const;

type TableViewMode = 'cost' | 'prep';
type SortKey = 'recipe' | 'name' | 'qty' | 'unitCost' | 'lineCost' | 'share';
type SortDirection = 'asc' | 'desc';

interface TableSortState {
    key: SortKey;
    direction: SortDirection;
}

const DEFAULT_TABLE_SORT: TableSortState = { key: 'recipe', direction: 'asc' };
const THAI_COLLATOR = new Intl.Collator('th', { numeric: true, sensitivity: 'base' });

export const RecipeReportView: React.FC<RecipeReportViewProps> = ({
    recipe,
    category,
    ingredients,
    allRecipes,
    onBack,
    onEdit,
    onDuplicate,
    onDelete,
    onUpdatePricing,
    onNotify
}) => {
    const yieldInputId = useId();
    const marginInputId = useId();
    const marginSliderId = useId();
    const priceInputId = useId();
    const tableHeadingId = useId();
    const deleteDialogTitleId = useId();
    const printDialogTitleId = useId();

    const deleteDialogRef = useRef<HTMLDialogElement | null>(null);
    const printDialogRef = useRef<HTMLDialogElement | null>(null);
    const printIframeRef = useRef<HTMLIFrameElement | null>(null);
    const copiedTimerRef = useRef<number | null>(null);
    const isDeletingRef = useRef(false);

    const [targetYieldInput, setTargetYieldInput] = useState<number>(recipe.yieldQty);
    const [simPricingMode, setSimPricingMode] = useState<PricingMode>(recipe.pricingMode);
    const [simMargin, setSimMargin] = useState<number>(recipe.targetMarginPercent);
    const [simPrice, setSimPrice] = useState<number>(recipe.sellingPrice);
    const [isSavingSim, setIsSavingSim] = useState(false);
    const [isDuplicating, setIsDuplicating] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const [copied, setCopied] = useState(false);
    const [isPrintPreviewOpen, setIsPrintPreviewOpen] = useState(false);
    const [printMode, setPrintMode] = useState<PrintableRecipeMode>('cost');

    const [viewMode, setViewMode] = useState<TableViewMode>('cost');
    const [sortState, setSortState] = useState<TableSortState>(DEFAULT_TABLE_SORT);
    const [highlightedItemId, setHighlightedItemId] = useState<string | null>(null);
    const [checkedItemIds, setCheckedItemIds] = useState<Set<string>>(() => new Set());

    // Reset checklist, highlight, and sort only when switching recipes
    useEffect(() => {
        setCheckedItemIds(new Set());
        setHighlightedItemId(null);
        setSortState(DEFAULT_TABLE_SORT);
    }, [recipe.id]);

    // Sync target yield when recipe identity or base yield changes
    useEffect(() => {
        setTargetYieldInput(recipe.yieldQty);
    }, [recipe.id, recipe.yieldQty]);

    // Keep pricing simulator synchronized when saved recipe pricing changes
    useEffect(() => {
        setSimPricingMode(recipe.pricingMode);
        setSimMargin(recipe.targetMarginPercent);
        setSimPrice(recipe.sellingPrice);
    }, [recipe.id, recipe.pricingMode, recipe.targetMarginPercent, recipe.sellingPrice]);

    useEffect(() => {
        return () => {
            if (copiedTimerRef.current !== null) {
                window.clearTimeout(copiedTimerRef.current);
            }
        };
    }, []);

    // Fallback light-dismiss for native <dialog closedby="any"> on browsers without closedBy (e.g. Safari)
    useEffect(() => {
        const dialog = deleteDialogRef.current;
        if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

        let pressedOutside = false;
        const isOutside = (e: PointerEvent) => {
            const rect = dialog.getBoundingClientRect();
            return (
                e.clientX < rect.left ||
                e.clientX > rect.right ||
                e.clientY < rect.top ||
                e.clientY > rect.bottom
            );
        };

        const onPointerDown = (e: PointerEvent) => {
            pressedOutside = isOutside(e);
        };
        const onPointerUp = (e: PointerEvent) => {
            if (pressedOutside && isOutside(e) && dialog.open && !isDeletingRef.current) {
                dialog.close();
            }
            pressedOutside = false;
        };

        dialog.addEventListener('pointerdown', onPointerDown);
        dialog.addEventListener('pointerup', onPointerUp);
        return () => {
            dialog.removeEventListener('pointerdown', onPointerDown);
            dialog.removeEventListener('pointerup', onPointerUp);
        };
    }, []);

    // Fallback light-dismiss for native <dialog closedby="any"> on browsers without closedBy (e.g. Safari)
    useEffect(() => {
        const printDialog = printDialogRef.current;
        if (!printDialog || 'closedBy' in HTMLDialogElement.prototype) return;

        let pressedOutside = false;
        const isOutside = (e: PointerEvent) => {
            const rect = printDialog.getBoundingClientRect();
            return (
                e.clientX < rect.left ||
                e.clientX > rect.right ||
                e.clientY < rect.top ||
                e.clientY > rect.bottom
            );
        };

        const onPointerDown = (e: PointerEvent) => {
            pressedOutside = isOutside(e);
        };
        const onPointerUp = (e: PointerEvent) => {
            if (pressedOutside && isOutside(e) && printDialog.open) {
                printDialog.close();
            }
            pressedOutside = false;
        };

        printDialog.addEventListener('pointerdown', onPointerDown);
        printDialog.addEventListener('pointerup', onPointerUp);
        return () => {
            printDialog.removeEventListener('pointerdown', onPointerDown);
            printDialog.removeEventListener('pointerup', onPointerUp);
        };
    }, []);

    const effectiveTargetYield = targetYieldInput > 0 ? targetYieldInput : recipe.yieldQty;

    const ingredientsMap = useMemo(
        () => new Map(ingredients.map((i) => [i.id, i])),
        [ingredients]
    );
    const recipesMap = useMemo(
        () => new Map(allRecipes.map((r) => [r.id, r])),
        [allRecipes]
    );

    const simulatedRecipe: CostRecipe = useMemo(
        () => ({
            ...recipe,
            pricingMode: simPricingMode,
            targetMarginPercent: simMargin,
            sellingPrice: simPrice
        }),
        [recipe, simPricingMode, simMargin, simPrice]
    );

    const breakdown = useMemo(
        () => calculateRecipeCost(simulatedRecipe, ingredientsMap, recipesMap),
        [simulatedRecipe, ingredientsMap, recipesMap]
    );

    const scaled = useMemo(
        () => scaleRecipeBreakdown(simulatedRecipe, breakdown, effectiveTargetYield),
        [simulatedRecipe, breakdown, effectiveTargetYield]
    );

    const unitComposition = useMemo(
        () => computeUnitPriceComposition(breakdown, recipe.yieldQty),
        [breakdown, recipe.yieldQty]
    );

    const profitHealth = useMemo(() => getProfitHealth(breakdown), [breakdown]);

    const printPreviewHtml = useMemo(
        () =>
            isPrintPreviewOpen
                ? buildPrintableRecipeHtml(
                      simulatedRecipe,
                      category?.name ?? null,
                      breakdown,
                      scaled,
                      { mode: printMode }
                  )
                : '',
        [isPrintPreviewOpen, simulatedRecipe, category?.name, breakdown, scaled, printMode]
    );

    const driverSegments = useMemo(
        () => computeTopDriverSegments(breakdown),
        [breakdown]
    );

    const driverColorByItemId = useMemo(() => {
        const map = new Map<string, string>();
        driverSegments.forEach((seg, idx) => {
            if (!seg.isOther) {
                map.set(seg.id, DRIVER_COLORS[idx % DRIVER_COLORS.length]);
            }
        });
        return map;
    }, [driverSegments]);

    const roundedPriceOptions = useMemo(
        () => suggestRoundedPrices(breakdown.recommendedPrice, breakdown.costPerUnit),
        [breakdown.recommendedPrice, breakdown.costPerUnit]
    );

    const handleColumnSort = (key: SortKey) => {
        setSortState((prev) => {
            if (prev.key === key) {
                return {
                    key,
                    direction: prev.direction === 'asc' ? 'desc' : 'asc'
                };
            }
            const defaultDir: SortDirection = key === 'recipe' || key === 'name' ? 'asc' : 'desc';
            return { key, direction: defaultDir };
        });
    };

    const displayedItems = useMemo(() => {
        if (viewMode !== 'cost') {
            return scaled.scaledItems;
        }
        const indexed = scaled.scaledItems.map((item, originalIndex) => ({ item, originalIndex }));
        const dir = sortState.direction === 'asc' ? 1 : -1;

        indexed.sort((a, b) => {
            let cmp = 0;
            switch (sortState.key) {
                case 'recipe':
                    cmp = a.originalIndex - b.originalIndex;
                    break;
                case 'name':
                    cmp = THAI_COLLATOR.compare(a.item.name, b.item.name);
                    break;
                case 'qty':
                    cmp = a.item.scaledQty - b.item.scaledQty;
                    break;
                case 'unitCost':
                    cmp = a.item.unitCost - b.item.unitCost;
                    break;
                case 'lineCost':
                    cmp = a.item.scaledLineCost - b.item.scaledLineCost;
                    break;
                case 'share':
                    cmp = a.item.sharePercent - b.item.sharePercent;
                    break;
            }
            if (cmp !== 0) return cmp * dir;
            return a.originalIndex - b.originalIndex;
        });

        return indexed.map((entry) => entry.item);
    }, [scaled.scaledItems, sortState, viewMode]);

    const isDefaultSort = sortState.key === 'recipe' && sortState.direction === 'asc';
    const isCostDescSort = sortState.key === 'lineCost' && sortState.direction === 'desc';

    const renderSortIcon = (key: SortKey) => {
        if (sortState.key !== key) {
            return <ArrowUpDown size={13} className="text-stone-400 shrink-0" aria-hidden="true" />;
        }
        return sortState.direction === 'asc' ? (
            <ArrowUp size={13} className="text-[#B45309] shrink-0" aria-hidden="true" />
        ) : (
            <ArrowDown size={13} className="text-[#B45309] shrink-0" aria-hidden="true" />
        );
    };

    const getAriaSort = (key: SortKey): 'ascending' | 'descending' | 'none' => {
        if (sortState.key !== key) return 'none';
        return sortState.direction === 'asc' ? 'ascending' : 'descending';
    };

    const hasUnitMismatch = useMemo(
        () => breakdown.items.some((item) => item.unitMismatch),
        [breakdown.items]
    );

    const hasPricingDiff =
        simPricingMode !== recipe.pricingMode ||
        Math.abs(simMargin - recipe.targetMarginPercent) > 0.01 ||
        Math.abs(simPrice - recipe.sellingPrice) > 0.01;

    const isScaled = Math.abs(scaled.scaleFactor - 1) > 0.001;
    const hasActivePrice = Number.isFinite(breakdown.activePrice) && breakdown.activePrice > 0;
    const batchRevenue = hasActivePrice ? breakdown.activePrice * scaled.targetYieldQty : 0;
    const batchProfit = hasActivePrice ? breakdown.profitPerUnit * scaled.targetYieldQty : 0;
    const isLoss = hasActivePrice && breakdown.profitPerUnit < 0;
    const isBreakEven = hasActivePrice && Math.abs(breakdown.profitPerUnit) < 0.005;
    const formattedSimMargin = Number(simMargin.toFixed(1));

    const checkedCount = useMemo(
        () => scaled.scaledItems.filter((item) => checkedItemIds.has(item.id)).length,
        [scaled.scaledItems, checkedItemIds]
    );
    const prepProgressPercent =
        scaled.scaledItems.length > 0 ? (checkedCount / scaled.scaledItems.length) * 100 : 0;

    const highlightedSegmentName = useMemo(
        () => driverSegments.find((s) => s.id === highlightedItemId)?.name ?? null,
        [driverSegments, highlightedItemId]
    );

    const clampedSliderMargin = Math.min(Math.max(simMargin, 5), 85);
    const sliderProgressPercent = ((clampedSliderMargin - 5) / (85 - 5)) * 100;

    const handleShareText = async () => {
        const text = formatRecipeShareText(simulatedRecipe, breakdown, effectiveTargetYield);
        try {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            if (copiedTimerRef.current !== null) {
                window.clearTimeout(copiedTimerRef.current);
            }
            copiedTimerRef.current = window.setTimeout(() => {
                setCopied(false);
                copiedTimerRef.current = null;
            }, 2000);
            onNotify('success', 'คัดลอกสรุปสูตรสำหรับแชร์ลงคลิปบอร์ดแล้ว');
        } catch {
            onNotify('error', 'ไม่สามารถคัดลอกข้อความได้');
        }
    };

    const handlePrintSheet = () => {
        setPrintMode(viewMode);
        setIsPrintPreviewOpen(true);
        const dialog = printDialogRef.current;
        if (dialog && !dialog.open) {
            dialog.showModal();
        }
    };

    const handleTriggerPreviewPrint = () => {
        const win = printIframeRef.current?.contentWindow;
        if (!win) {
            onNotify('error', 'ไม่สามารถเปิดหน้าต่างพิมพ์ใบสูตรได้');
            return;
        }
        const fontsReady = win.document.fonts?.ready ?? Promise.resolve();
        Promise.race([
            fontsReady,
            new Promise((resolve) => window.setTimeout(resolve, 600))
        ]).finally(() => {
            try {
                win.focus();
                win.print();
            } catch {
                onNotify('error', 'ไม่สามารถสั่งพิมพ์ได้ กรุณาลองใหม่อีกครั้ง');
            }
        });
    };

    const handleSwitchToSellingPrice = () => {
        setSimPricingMode('selling_price');
        if (simPrice <= 0 && breakdown.recommendedPrice > 0) {
            setSimPrice(Number(breakdown.recommendedPrice.toFixed(2)));
        }
    };

    const handleDuplicate = async () => {
        if (isDuplicating) return;
        setIsDuplicating(true);
        try {
            await onDuplicate();
        } finally {
            setIsDuplicating(false);
        }
    };

    const handleSaveSimulatedPricing = async () => {
        setIsSavingSim(true);
        try {
            await onUpdatePricing(recipe.id, {
                pricingMode: simPricingMode,
                targetMarginPercent: Math.min(Math.max(simMargin, 0), 99.9),
                sellingPrice: simPrice
            });
            onNotify('success', 'บันทึกราคาขายและเป้าหมายกำไรลงสูตรแล้ว');
        } catch (err) {
            onNotify('error', err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ');
        } finally {
            setIsSavingSim(false);
        }
    };

    const handleResetPricing = () => {
        setSimPricingMode(recipe.pricingMode);
        setSimMargin(recipe.targetMarginPercent);
        setSimPrice(recipe.sellingPrice);
    };

    const handleOpenDeleteDialog = () => {
        const dialog = deleteDialogRef.current;
        if (dialog && !dialog.open) {
            dialog.returnValue = '';
            dialog.showModal();
        }
    };

    const handleConfirmDelete = async () => {
        if (isDeletingRef.current) return;
        isDeletingRef.current = true;
        setIsDeleting(true);
        try {
            await onDelete();
            deleteDialogRef.current?.close('deleted');
        } finally {
            isDeletingRef.current = false;
            setIsDeleting(false);
        }
    };

    const toggleCheckedItem = (id: string) => {
        setCheckedItemIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) {
                next.delete(id);
            } else {
                next.add(id);
            }
            return next;
        });
    };

    const healthBadgeStyle: Record<typeof profitHealth.status, string> = {
        high: 'bg-emerald-50 text-[#047857] border-emerald-200',
        healthy: 'bg-emerald-50 text-[#047857] border-emerald-200',
        thin: 'bg-amber-50 text-[#B45309] border-amber-200',
        loss: 'bg-rose-50 text-[#BE123C] border-rose-200',
        no_price: 'bg-[#F6EFE6] text-stone-600 border-[#E7DDD1]'
    };

    const healthDotStyle: Record<typeof profitHealth.status, string> = {
        high: 'bg-[#047857]',
        healthy: 'bg-[#047857]',
        thin: 'bg-[#B45309]',
        loss: 'bg-[#BE123C]',
        no_price: 'bg-stone-400'
    };

    return (
        <div className="space-y-5">
            {/* Top Navigation & Action Bar */}
            <nav
                aria-label="แถบเครื่องมือรายงานสูตร"
                className="print:hidden flex flex-wrap items-center justify-between gap-3 bg-white px-4 py-3 rounded-2xl border border-[#E7DDD1]"
            >
                <button
                    type="button"
                    onClick={onBack}
                    className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-xl bg-[#F6EFE6] border border-[#E7DDD1] text-xs font-bold text-[#2C1E16] hover:bg-amber-100/70 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309]"
                >
                    <ArrowLeft size={15} aria-hidden="true" />
                    กลับหน้ารายการสูตร
                </button>

                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={handleShareText}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-[#047857] text-white text-xs font-bold hover:bg-emerald-800 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#047857]"
                    >
                        {copied ? (
                            <Check size={14} aria-hidden="true" />
                        ) : (
                            <Share2 size={14} aria-hidden="true" />
                        )}
                        {copied ? 'คัดลอกแล้ว' : 'แชร์สูตร'}
                    </button>
                    <button
                        type="button"
                        onClick={handlePrintSheet}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-[#FFFBF5] border border-[#E7DDD1] text-xs font-bold text-[#2C1E16] hover:bg-[#F6EFE6] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309]"
                    >
                        <Printer size={14} className="text-[#B45309]" aria-hidden="true" />
                        พิมพ์ใบสูตร
                    </button>

                    <span
                        aria-hidden="true"
                        className="hidden sm:inline-block w-px h-6 bg-[#E7DDD1] mx-0.5"
                    />

                    <button
                        type="button"
                        onClick={onEdit}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-[#B45309] text-white text-xs font-bold hover:bg-amber-800 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309]"
                    >
                        <Edit3 size={14} aria-hidden="true" />
                        แก้ไขสูตร
                    </button>
                    <button
                        type="button"
                        onClick={handleDuplicate}
                        disabled={isDuplicating}
                        className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl bg-[#F6EFE6] border border-[#E7DDD1] text-xs font-bold text-[#2C1E16] hover:bg-amber-100/70 disabled:opacity-60 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309]"
                    >
                        <Copy size={14} aria-hidden="true" />
                        {isDuplicating ? 'กำลังคัดลอก...' : 'คัดลอก'}
                    </button>
                    <button
                        type="button"
                        onClick={handleOpenDeleteDialog}
                        aria-label="ลบสูตร"
                        title="ลบสูตรนี้"
                        className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] rounded-xl bg-white border border-rose-200 text-[#BE123C] hover:bg-rose-50 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#BE123C]"
                    >
                        <Trash2 size={15} aria-hidden="true" />
                    </button>
                </div>
            </nav>

            {/* Section 1: Recipe Identity & Unit Economics Hero Ledger */}
            <section className="bg-white rounded-3xl border border-[#E7DDD1] overflow-hidden">
                {/* Identity Band */}
                <div className="p-5 sm:p-6 pb-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-2 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                                <h2 className="text-2xl sm:text-[26px] font-bold text-[#2C1E16] tracking-tight leading-snug">
                                    {recipe.name}
                                </h2>
                                {category && (
                                    <span className="px-2.5 py-0.5 rounded-full bg-[#F6EFE6] border border-[#E7DDD1] text-xs font-semibold text-[#B45309]">
                                        {category.name}
                                    </span>
                                )}
                                {recipe.isSubRecipe && (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-xs font-bold">
                                        <Layers size={12} aria-hidden="true" />
                                        สูตรย่อย
                                    </span>
                                )}
                            </div>

                            {/* Batch Context Badges */}
                            <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FFFBF5] border border-[#E7DDD1] text-stone-600">
                                    สูตรมาตรฐาน
                                    <strong className="text-[#2C1E16]">
                                        {formatScaledQty(recipe.yieldQty)} {recipe.yieldUnit}
                                    </strong>
                                </span>

                                {isScaled && (
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#B45309]/10 border border-[#B45309]/30 text-[#B45309] font-bold">
                                        กำลังคำนวณ {formatScaledQty(scaled.targetYieldQty)}{' '}
                                        {recipe.yieldUnit} ({formatScaleMultiplier(scaled.scaleFactor)})
                                        <button
                                            type="button"
                                            onClick={() => setTargetYieldInput(recipe.yieldQty)}
                                            className="ml-1 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-white/80 hover:bg-white text-[11px] text-[#2C1E16] border border-[#E7DDD1] transition-colors"
                                            title="กลับไปขนาดสูตรมาตรฐาน"
                                        >
                                            <RotateCcw size={10} aria-hidden="true" />
                                            ×1
                                        </button>
                                    </span>
                                )}

                                <span className="text-stone-500">
                                    {recipe.items.length} รายการส่วนผสม
                                </span>
                            </div>
                        </div>

                        {/* Profitability Health Status Badge */}
                        <div className="shrink-0">
                            <span
                                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-bold ${healthBadgeStyle[profitHealth.status]}`}
                                title={profitHealth.hint}
                            >
                                {profitHealth.status === 'loss' ? (
                                    <TrendingDown size={14} aria-hidden="true" />
                                ) : (
                                    <span
                                        aria-hidden="true"
                                        className={`w-2 h-2 rounded-full ${healthDotStyle[profitHealth.status]}`}
                                    />
                                )}
                                {profitHealth.label}
                            </span>
                        </div>
                    </div>

                    {/* Data Integrity Warnings */}
                    {(breakdown.hasCycleError || breakdown.hasMissingItems || hasUnitMismatch) && (
                        <div
                            role="alert"
                            className="bg-rose-50 border border-rose-200 text-[#BE123C] px-4 py-3 rounded-2xl text-xs font-semibold flex items-start gap-2.5"
                        >
                            <AlertTriangle size={16} className="shrink-0 mt-0.5" aria-hidden="true" />
                            <span>
                                {breakdown.hasCycleError
                                    ? 'ตรวจพบสูตรย่อยวนซ้ำในสูตรนี้ กรุณากด "แก้ไขสูตร" เพื่อนำรายการที่วนซ้ำออก'
                                    : breakdown.hasMissingItems
                                      ? 'มีวัตถุดิบหรือสูตรย่อยบางรายการถูกลบออกจากคลัง ต้นทุนที่แสดงอาจต่ำกว่าความเป็นจริง'
                                      : 'มีส่วนผสมบางรายการที่หน่วยตวงไม่สอดคล้องกับคลังวัตถุดิบ กรุณาตรวจสอบในตารางด้านล่าง'}
                            </span>
                        </div>
                    )}
                </div>

                {/* Unified Unit Economics Equation + Composition Bar */}
                <div className="mx-5 sm:mx-6 mb-5 sm:mb-6 rounded-2xl bg-[#FFFBF5] border border-[#E7DDD1] p-4 sm:p-5 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-0 sm:divide-x sm:divide-[#E7DDD1] tabular-nums">
                        {/* 1. Unit Cost */}
                        <div className="sm:pr-5">
                            <p className="text-xs font-semibold text-stone-500">
                                ต้นทุนต่อ 1 {recipe.yieldUnit}
                            </p>
                            <p className="text-2xl sm:text-[28px] font-extrabold text-[#B45309] leading-tight mt-1">
                                ฿{formatBaht(breakdown.costPerUnit)}
                            </p>
                            <p className="text-[11px] text-stone-500 mt-1.5">
                                วัตถุดิบ ฿{formatBaht(unitComposition.ingredientCostPerUnit)}
                                {unitComposition.overheadCostPerUnit > 0 && (
                                    <> + ค่าแฝง ฿{formatBaht(unitComposition.overheadCostPerUnit)}</>
                                )}
                            </p>
                        </div>

                        {/* 2. Unit Selling Price */}
                        <div className="pt-3 border-t border-[#E7DDD1]/80 sm:pt-0 sm:border-t-0 sm:px-5">
                            <div className="flex items-center gap-1.5">
                                <p className="text-xs font-semibold text-stone-500">
                                    {simPricingMode === 'target_margin'
                                        ? `ราคาขายแนะนำต่อ 1 ${recipe.yieldUnit}`
                                        : `ราคาขายจริงต่อ 1 ${recipe.yieldUnit}`}
                                </p>
                                {hasPricingDiff && (
                                    <span className="px-1.5 py-0.5 rounded bg-amber-100 text-[#B45309] text-[10px] font-bold">
                                        จำลอง
                                    </span>
                                )}
                            </div>
                            <p
                                className={`text-2xl sm:text-[28px] font-extrabold leading-tight mt-1 ${
                                    hasActivePrice ? 'text-[#2C1E16]' : 'text-stone-400'
                                }`}
                            >
                                {hasActivePrice ? `฿${formatBaht(breakdown.activePrice)}` : '—'}
                            </p>
                            <p className="text-[11px] text-stone-500 mt-1.5">
                                {simPricingMode === 'target_margin'
                                    ? `คำนวณจากเป้ากำไร ${formattedSimMargin}%`
                                    : breakdown.recommendedPrice > 0
                                      ? `ราคาแนะนำ (${formattedSimMargin}%) ฿${formatBaht(breakdown.recommendedPrice)}`
                                      : 'กำหนดราคาขายเอง'}
                            </p>
                        </div>

                        {/* 3. Unit Profit & Margin */}
                        <div className="pt-3 border-t border-[#E7DDD1]/80 sm:pt-0 sm:border-t-0 sm:pl-5">
                            <p className="text-xs font-semibold text-stone-500">
                                กำไรต่อ 1 {recipe.yieldUnit}
                            </p>
                            {hasActivePrice ? (
                                <>
                                    <p
                                        className={`text-2xl sm:text-[28px] font-extrabold leading-tight mt-1 ${
                                            isLoss
                                                ? 'text-[#BE123C]'
                                                : isBreakEven
                                                  ? 'text-[#B45309]'
                                                  : 'text-[#047857]'
                                        }`}
                                    >
                                        {isBreakEven
                                            ? '฿0.00'
                                            : `${isLoss ? '-' : '+'}฿${formatBaht(Math.abs(breakdown.profitPerUnit))}`}
                                    </p>
                                    <div className="flex flex-wrap items-center gap-2 mt-1.5">
                                        <span
                                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                                isLoss
                                                    ? 'bg-rose-100 text-[#BE123C]'
                                                    : isBreakEven
                                                      ? 'bg-amber-100 text-[#B45309]'
                                                      : 'bg-emerald-100/80 text-[#047857]'
                                            }`}
                                        >
                                            Margin {breakdown.grossMarginPercent.toFixed(1)}%
                                        </span>
                                        <span className="text-[11px] text-stone-500">
                                            Markup {breakdown.markupPercent.toFixed(0)}%
                                        </span>
                                    </div>
                                </>
                            ) : (
                                <>
                                    <p className="text-2xl sm:text-[28px] font-extrabold leading-tight mt-1 text-stone-400">
                                        —
                                    </p>
                                    <p className="text-[11px] text-stone-500 mt-1.5">
                                        ยังไม่ตั้งราคาขาย
                                    </p>
                                </>
                            )}
                        </div>
                    </div>

                    {/* Visual Price Anatomy Bar — The Signature Glanceable Story */}
                    <div className="pt-3.5 border-t border-dashed border-[#E7DDD1] space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <span className="font-bold text-[#2C1E16]">
                                โครงสร้างราคาขาย 1 {recipe.yieldUnit}
                            </span>
                            <span className="text-stone-500">{profitHealth.hint}</span>
                        </div>

                        {unitComposition.mode === 'normal' ? (
                            <>
                                <div
                                    className="h-3.5 w-full rounded-full overflow-hidden bg-[#F6EFE6] flex"
                                    role="img"
                                    aria-label={`สัดส่วนต่อ 1 ${recipe.yieldUnit}: วัตถุดิบ ${unitComposition.ingredientPct.toFixed(1)}%, ค่าแฝง ${unitComposition.overheadPct.toFixed(1)}%, กำไร ${unitComposition.profitPct.toFixed(1)}%`}
                                >
                                    {unitComposition.ingredientPct > 0 && (
                                        <div
                                            style={{
                                                width: `${Math.max(unitComposition.ingredientPct, 1)}%`
                                            }}
                                            className="bg-[#B45309] h-full transition-all duration-300"
                                            title={`ต้นทุนวัตถุดิบ ${unitComposition.ingredientPct.toFixed(1)}%`}
                                        />
                                    )}
                                    {unitComposition.overheadPct > 0 && (
                                        <div
                                            style={{
                                                width: `${Math.max(unitComposition.overheadPct, 1)}%`
                                            }}
                                            className="bg-stone-500 h-full transition-all duration-300"
                                            title={`ค่าแฝง ${unitComposition.overheadPct.toFixed(1)}%`}
                                        />
                                    )}
                                    {unitComposition.profitPct > 0 && (
                                        <div
                                            style={{
                                                width: `${Math.max(unitComposition.profitPct, 1)}%`
                                            }}
                                            className="bg-[#047857] h-full transition-all duration-300"
                                            title={`กำไร ${unitComposition.profitPct.toFixed(1)}%`}
                                        />
                                    )}
                                </div>
                                <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs tabular-nums">
                                    <span className="inline-flex items-center gap-1.5 text-stone-700">
                                        <span
                                            aria-hidden="true"
                                            className="w-2.5 h-2.5 rounded-full bg-[#B45309]"
                                        />
                                        วัตถุดิบ{' '}
                                        <strong className="text-[#2C1E16]">
                                            {unitComposition.ingredientPct.toFixed(1)}%
                                        </strong>
                                    </span>
                                    {unitComposition.overheadPct > 0 && (
                                        <span className="inline-flex items-center gap-1.5 text-stone-700">
                                            <span
                                                aria-hidden="true"
                                                className="w-2.5 h-2.5 rounded-full bg-stone-500"
                                            />
                                            ค่าแฝง{' '}
                                            <strong className="text-[#2C1E16]">
                                                {unitComposition.overheadPct.toFixed(1)}%
                                            </strong>
                                        </span>
                                    )}
                                    <span className="inline-flex items-center gap-1.5 text-stone-700">
                                        <span
                                            aria-hidden="true"
                                            className="w-2.5 h-2.5 rounded-full bg-[#047857]"
                                        />
                                        กำไรสุทธิ{' '}
                                        <strong className="text-[#047857]">
                                            {unitComposition.profitPct.toFixed(1)}%
                                        </strong>
                                    </span>
                                </div>
                            </>
                        ) : unitComposition.mode === 'loss' ? (
                            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-[#BE123C] font-semibold tabular-nums flex flex-wrap items-center justify-between gap-2">
                                <span>
                                    ราคาขายต่ำกว่าต้นทุนอยู่ ฿{formatBaht(unitComposition.lossPerUnit)} ต่อ{' '}
                                    {recipe.yieldUnit}
                                </span>
                                <span className="text-[11px] bg-white px-2 py-0.5 rounded-lg border border-rose-200">
                                    จุดคุ้มทุนอย่างน้อย ฿{formatBaht(breakdown.costPerUnit)}
                                </span>
                            </div>
                        ) : (
                            <div className="rounded-xl bg-[#F6EFE6] border border-[#E7DDD1] px-3.5 py-2.5 text-xs text-stone-600">
                                กำหนดราคาขายหรือ % กำไรเป้าหมายด้านล่าง เพื่อดูสัดส่วนต้นทุนต่อกำไร
                            </div>
                        )}
                    </div>
                </div>
            </section>

            {/* Section 2: Interactive Workbench — Batch Scaler & 2-Way Pricing Simulator */}
            <div className="print:hidden grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Left Workbench: Batch Scaler + Whole-Batch Summary */}
                <section className="bg-white rounded-3xl border border-[#E7DDD1] p-5 flex flex-col justify-between gap-4">
                    <div className="space-y-4">
                        <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                                <div className="w-9 h-9 rounded-xl bg-[#F6EFE6] border border-[#E7DDD1] flex items-center justify-center text-[#B45309] shrink-0">
                                    <Scale size={18} aria-hidden="true" />
                                </div>
                                <div>
                                    <h3 className="text-sm font-bold text-[#2C1E16]">
                                        ปรับขนาดสูตรอัตโนมัติ
                                    </h3>
                                    <p className="text-[11px] text-stone-500">
                                        คำนวณปริมาณส่วนผสมและยอดรวมทั้งล็อตทันที
                                    </p>
                                </div>
                            </div>

                            {isScaled && (
                                <button
                                    type="button"
                                    onClick={() => setTargetYieldInput(recipe.yieldQty)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#F6EFE6] border border-[#E7DDD1] text-[11px] font-bold text-[#2C1E16] hover:bg-amber-100/70 transition-colors whitespace-nowrap shrink-0"
                                >
                                    <RotateCcw size={12} aria-hidden="true" />
                                    รีเซ็ต ({formatScaledQty(recipe.yieldQty)})
                                </button>
                            )}
                        </div>

                        {/* Quick Scale Multipliers */}
                        <div className="space-y-2">
                            <p className="text-[11px] font-semibold text-stone-500">
                                เลือกตัวคูณด่วน
                            </p>
                            <div className="grid grid-cols-5 gap-1.5">
                                {SCALE_PRESETS.map((mult) => {
                                    const qtyVal = Number((recipe.yieldQty * mult).toFixed(2));
                                    const isCurrent = Math.abs(effectiveTargetYield - qtyVal) < 0.001;
                                    return (
                                        <button
                                            key={mult}
                                            type="button"
                                            onClick={() => setTargetYieldInput(qtyVal)}
                                            aria-pressed={isCurrent}
                                            className={`py-2 min-h-[40px] rounded-xl text-xs font-bold border tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] ${
                                                isCurrent
                                                    ? 'bg-[#B45309] text-white border-[#B45309] shadow-xs'
                                                    : 'bg-[#FFFBF5] border-[#E7DDD1] text-[#2C1E16] hover:bg-[#F6EFE6]'
                                            }`}
                                        >
                                            ×{mult}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Custom Target Yield Stepper */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <label
                                htmlFor={yieldInputId}
                                className="text-xs font-bold text-[#2C1E16]"
                            >
                                จำนวนที่ต้องการทำจริง
                            </label>
                            <div className="inline-flex items-center gap-1.5 bg-[#FFFBF5] border border-[#E7DDD1] rounded-xl p-1">
                                <button
                                    type="button"
                                    onClick={() =>
                                        setTargetYieldInput((prev) =>
                                            stepTargetYield(prev, -1, recipe.yieldQty)
                                        )
                                    }
                                    aria-label="ลดจำนวนที่ต้องการทำ"
                                    className="w-8 h-8 rounded-lg bg-white border border-[#E7DDD1] flex items-center justify-center text-[#2C1E16] hover:bg-[#F6EFE6] transition-colors"
                                >
                                    <Minus size={14} aria-hidden="true" />
                                </button>
                                <NumberInput
                                    id={yieldInputId}
                                    value={targetYieldInput}
                                    allowDecimals
                                    min={0.1}
                                    onChange={(v) => setTargetYieldInput(v >= 0 ? v : 0)}
                                    onBlur={() => {
                                        if (targetYieldInput <= 0) {
                                            setTargetYieldInput(recipe.yieldQty);
                                        }
                                    }}
                                    className="w-20 px-2 py-1 bg-white border border-[#E7DDD1] rounded-lg text-sm font-extrabold text-[#2C1E16] text-center tabular-nums outline-none focus:border-[#B45309] [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                />
                                <button
                                    type="button"
                                    onClick={() =>
                                        setTargetYieldInput((prev) =>
                                            stepTargetYield(prev, 1, recipe.yieldQty)
                                        )
                                    }
                                    aria-label="เพิ่มจำนวนที่ต้องการทำ"
                                    className="w-8 h-8 rounded-lg bg-white border border-[#E7DDD1] flex items-center justify-center text-[#2C1E16] hover:bg-[#F6EFE6] transition-colors"
                                >
                                    <Plus size={14} aria-hidden="true" />
                                </button>
                                <span className="px-2 text-xs font-bold text-stone-600">
                                    {recipe.yieldUnit}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Whole-Batch Financial Summary */}
                    <div className="rounded-2xl bg-[#F6EFE6]/75 border border-[#E7DDD1] p-3.5 space-y-2 tabular-nums">
                        <div className="flex items-center justify-between text-[11px] font-bold text-stone-600">
                            <span>
                                สรุปยอดทั้งล็อต ({formatScaledQty(scaled.targetYieldQty)}{' '}
                                {recipe.yieldUnit})
                            </span>
                            <span className="text-[#B45309]">
                                {formatScaleMultiplier(scaled.scaleFactor)} จากสูตรมาตรฐาน
                            </span>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5 sm:gap-2 pt-1">
                            <div className="bg-white/90 rounded-xl border border-[#E7DDD1]/80 px-2 sm:px-2.5 py-2 min-w-0">
                                <p className="text-[10px] font-semibold text-stone-500">ต้นทุนรวม</p>
                                <p className="text-xs sm:text-sm font-extrabold text-[#B45309] mt-0.5 break-all">
                                    ฿{formatBaht(scaled.scaledTotalCost)}
                                </p>
                            </div>
                            <div className="bg-white/90 rounded-xl border border-[#E7DDD1]/80 px-2 sm:px-2.5 py-2 min-w-0">
                                <p className="text-[10px] font-semibold text-stone-500">ยอดขายรวม</p>
                                <p
                                    className={`text-xs sm:text-sm font-extrabold mt-0.5 break-all ${
                                        hasActivePrice ? 'text-[#2C1E16]' : 'text-stone-400'
                                    }`}
                                >
                                    {hasActivePrice ? `฿${formatBaht(batchRevenue)}` : '—'}
                                </p>
                            </div>
                            <div className="bg-white/90 rounded-xl border border-[#E7DDD1]/80 px-2 sm:px-2.5 py-2 min-w-0">
                                <p className="text-[10px] font-semibold text-stone-500">กำไรทั้งล็อต</p>
                                <p
                                    className={`text-xs sm:text-sm font-extrabold mt-0.5 break-all ${
                                        !hasActivePrice
                                            ? 'text-stone-400'
                                            : batchProfit < 0
                                              ? 'text-[#BE123C]'
                                              : isBreakEven
                                                ? 'text-[#B45309]'
                                                : 'text-[#047857]'
                                    }`}
                                >
                                    {!hasActivePrice
                                        ? '—'
                                        : isBreakEven
                                          ? '฿0.00'
                                          : `${batchProfit < 0 ? '-' : '+'}฿${formatBaht(Math.abs(batchProfit))}`}
                                </p>
                            </div>
                        </div>
                    </div>
                </section>

                {/* Right Workbench: Live 2-Way Pricing Simulator */}
                <section className="bg-white rounded-3xl border border-[#E7DDD1] p-5 flex flex-col justify-between gap-4">
                    <div className="space-y-4">
                        <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                                <div className="w-9 h-9 rounded-xl bg-[#F6EFE6] border border-[#E7DDD1] flex items-center justify-center text-[#047857] shrink-0">
                                    <Tag size={18} aria-hidden="true" />
                                </div>
                                <div>
                                    <h3 className="text-sm font-bold text-[#2C1E16]">
                                        จำลองตั้งราคาขาย
                                    </h3>
                                    <p className="text-[11px] text-stone-500">
                                        ลองปรับ % กำไร หรือราคาขายจริงได้ 2 ทาง
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* Segmented Mode Switcher */}
                        <div
                            role="group"
                            aria-label="วิธีคำนวณราคาขาย"
                            className="grid grid-cols-2 gap-1 bg-[#F6EFE6] p-1 rounded-xl border border-[#E7DDD1]"
                        >
                            <button
                                type="button"
                                onClick={() => setSimPricingMode('target_margin')}
                                aria-pressed={simPricingMode === 'target_margin'}
                                className={`py-2 px-3 rounded-lg text-xs font-bold transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] ${
                                    simPricingMode === 'target_margin'
                                        ? 'bg-white text-[#2C1E16] shadow-xs'
                                        : 'text-stone-600 hover:text-[#2C1E16]'
                                }`}
                            >
                                ตั้งจาก % กำไร
                            </button>
                            <button
                                type="button"
                                onClick={handleSwitchToSellingPrice}
                                aria-pressed={simPricingMode === 'selling_price'}
                                className={`py-2 px-3 rounded-lg text-xs font-bold transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] ${
                                    simPricingMode === 'selling_price'
                                        ? 'bg-white text-[#2C1E16] shadow-xs'
                                        : 'text-stone-600 hover:text-[#2C1E16]'
                                }`}
                            >
                                ตั้งราคาขายจริง (฿)
                            </button>
                        </div>

                        {/* Mode Content */}
                        {simPricingMode === 'target_margin' ? (
                            <div className="space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <label
                                        htmlFor={marginInputId}
                                        className="text-xs font-bold text-[#2C1E16]"
                                    >
                                        เป้าหมาย % กำไร (Margin)
                                    </label>
                                    <div className="flex items-center gap-1.5">
                                        {MARGIN_PRESETS.map((pct) => (
                                            <button
                                                key={pct}
                                                type="button"
                                                onClick={() => setSimMargin(pct)}
                                                className={`px-2 py-1 rounded-lg text-[11px] font-bold border tabular-nums transition-colors ${
                                                    Math.abs(simMargin - pct) < 0.01
                                                        ? 'bg-[#B45309] text-white border-[#B45309]'
                                                        : 'bg-[#FFFBF5] border-[#E7DDD1] text-stone-600 hover:bg-[#F6EFE6]'
                                                }`}
                                            >
                                                {pct}%
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="flex items-center gap-3">
                                    <div className="flex-1">
                                        <label htmlFor={marginSliderId} className="sr-only">
                                            เลื่อนปรับเปอร์เซ็นต์กำไรเป้าหมาย
                                        </label>
                                        <input
                                            id={marginSliderId}
                                            type="range"
                                            min={5}
                                            max={85}
                                            step={1}
                                            value={clampedSliderMargin}
                                            onChange={(e) => setSimMargin(Number(e.target.value))}
                                            style={
                                                {
                                                    '--slider-progress': `${sliderProgressPercent}%`
                                                } as React.CSSProperties
                                            }
                                            className="bakery-slider"
                                        />
                                    </div>
                                    <div className="inline-flex items-center gap-1 bg-[#FFFBF5] border border-[#E7DDD1] focus-within:border-[#B45309] rounded-xl px-2.5 py-1.5 shrink-0">
                                        <NumberInput
                                            id={marginInputId}
                                            value={simMargin}
                                            allowDecimals
                                            min={0}
                                            max={99}
                                            onChange={(v) => setSimMargin(Math.min(Math.max(v, 0), 99))}
                                            className="w-14 bg-transparent text-sm font-extrabold text-[#2C1E16] text-center tabular-nums outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                        />
                                        <span className="text-xs font-bold text-stone-500">%</span>
                                    </div>
                                </div>

                                {/* Smart Menu Price Rounding Suggestions */}
                                {roundedPriceOptions.length > 0 && (
                                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs tabular-nums">
                                        <span className="text-[11px] font-semibold text-stone-500">
                                            ปัดเป็นราคาขายหน้าร้าน:
                                        </span>
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            {roundedPriceOptions.map((rounded) => (
                                                <button
                                                    key={rounded}
                                                    type="button"
                                                    onClick={() => {
                                                        setSimPricingMode('selling_price');
                                                        setSimPrice(rounded);
                                                    }}
                                                    className="px-2.5 py-1 rounded-lg bg-[#FFFBF5] hover:bg-[#F6EFE6] border border-[#E7DDD1] text-xs font-bold text-[#2C1E16] transition-colors"
                                                >
                                                    ฿{rounded}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className="space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <label
                                        htmlFor={priceInputId}
                                        className="text-xs font-bold text-[#2C1E16]"
                                    >
                                        ราคาขายจริงต่อ 1 {recipe.yieldUnit}
                                    </label>
                                    <span className="text-[11px] text-stone-500 tabular-nums">
                                        จุดคุ้มทุน ฿{formatBaht(breakdown.costPerUnit)}
                                    </span>
                                </div>

                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setSimPrice((p) => Math.max(0, Number((p - 5).toFixed(2))))}
                                        aria-label="ลดราคาขาย 5 บาท"
                                        className="px-3 py-2.5 rounded-xl bg-[#FFFBF5] border border-[#E7DDD1] text-xs font-bold text-[#2C1E16] hover:bg-[#F6EFE6] tabular-nums"
                                    >
                                        -฿5
                                    </button>
                                    <div className="flex-1 flex items-center gap-2 bg-[#FFFBF5] border border-[#E7DDD1] focus-within:border-[#B45309] rounded-xl px-3.5 py-2">
                                        <span className="text-sm font-bold text-stone-500">฿</span>
                                        <NumberInput
                                            id={priceInputId}
                                            value={simPrice}
                                            allowDecimals
                                            min={0}
                                            placeholder="0"
                                            onChange={(v) => setSimPrice(Math.max(0, v))}
                                            className="w-full bg-transparent text-base font-extrabold text-[#2C1E16] tabular-nums outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                        />
                                        <span className="text-xs font-semibold text-stone-400 shrink-0">
                                            /{recipe.yieldUnit}
                                        </span>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setSimPrice((p) => Number((p + 5).toFixed(2)))}
                                        aria-label="เพิ่มราคาขาย 5 บาท"
                                        className="px-3 py-2.5 rounded-xl bg-[#FFFBF5] border border-[#E7DDD1] text-xs font-bold text-[#2C1E16] hover:bg-[#F6EFE6] tabular-nums"
                                    >
                                        +฿5
                                    </button>
                                </div>

                                {roundedPriceOptions.length > 0 && (
                                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                                        <span className="text-[11px] font-semibold text-stone-500">
                                            ราคาแนะนำที่คุ้มค่า:
                                        </span>
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            {roundedPriceOptions.map((rounded) => (
                                                <button
                                                    key={rounded}
                                                    type="button"
                                                    onClick={() => setSimPrice(rounded)}
                                                    className={`px-2.5 py-1 rounded-lg border text-xs font-bold transition-colors ${
                                                        Math.abs(simPrice - rounded) < 0.01
                                                            ? 'bg-[#B45309] text-white border-[#B45309]'
                                                            : 'bg-[#FFFBF5] hover:bg-[#F6EFE6] border-[#E7DDD1] text-[#2C1E16]'
                                                    }`}
                                                >
                                                    ฿{rounded}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Save / Reset Simulation Bar */}
                    {hasPricingDiff ? (
                        <div className="rounded-2xl bg-[#FFFBF5] border border-[#B45309]/35 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[#B45309]">
                                มีการปรับราคาจำลอง (ยังไม่บันทึก)
                            </span>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={handleResetPricing}
                                    disabled={isSavingSim}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-[#E7DDD1] text-xs font-bold text-stone-600 hover:bg-[#F6EFE6] transition-colors"
                                >
                                    <RotateCcw size={12} aria-hidden="true" />
                                    คืนค่าเดิม
                                </button>
                                <button
                                    type="button"
                                    onClick={handleSaveSimulatedPricing}
                                    disabled={isSavingSim}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#047857] text-white text-xs font-bold hover:bg-emerald-800 disabled:opacity-60 transition-colors"
                                >
                                    <Save size={13} aria-hidden="true" />
                                    {isSavingSim ? 'กำลังบันทึก...' : 'บันทึกลงสูตร'}
                                </button>
                            </div>
                        </div>
                    ) : (
                        <div className="rounded-2xl bg-[#F6EFE6]/55 border border-[#E7DDD1]/80 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-stone-600 tabular-nums">
                            <span>ใช้ค่าที่บันทึกไว้ในสูตรปัจจุบัน</span>
                            <span className="font-bold text-[#2C1E16]">
                                {hasActivePrice
                                    ? `฿${formatBaht(breakdown.activePrice)} / ${recipe.yieldUnit}`
                                    : 'ยังไม่ตั้งราคาขาย'}
                            </span>
                        </div>
                    )}
                </section>
            </div>

            {/* Section 3: Unified Ingredient & Cost Ledger */}
            <section className="bg-white rounded-3xl border border-[#E7DDD1] overflow-hidden">
                {/* Ledger Header */}
                <div className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                        <h3 id={tableHeadingId} className="text-base font-bold text-[#2C1E16]">
                            รายการส่วนผสม &amp; ต้นทุน
                        </h3>
                        <span className="px-2.5 py-0.5 rounded-full bg-[#F6EFE6] border border-[#E7DDD1] text-xs font-bold text-[#B45309] tabular-nums">
                            {formatScaledQty(scaled.targetYieldQty)} {recipe.yieldUnit}
                            {isScaled ? ` (${formatScaleMultiplier(scaled.scaleFactor)})` : ''}
                        </span>
                    </div>

                    <div className="print:hidden flex flex-wrap items-center gap-2">
                        {/* View Switcher: Cost Analysis vs Kitchen Weigh-Out Checklist */}
                        <div
                            role="group"
                            aria-label="รูปแบบการแสดงรายการส่วนผสม"
                            className="inline-flex items-center gap-1 bg-[#F6EFE6] p-1 rounded-xl border border-[#E7DDD1]"
                        >
                            <button
                                type="button"
                                onClick={() => setViewMode('cost')}
                                aria-pressed={viewMode === 'cost'}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                                    viewMode === 'cost'
                                        ? 'bg-white text-[#2C1E16] shadow-xs'
                                        : 'text-stone-600 hover:text-[#2C1E16]'
                                }`}
                            >
                                <Table2 size={14} aria-hidden="true" />
                                วิเคราะห์ต้นทุน
                            </button>
                            <button
                                type="button"
                                onClick={() => setViewMode('prep')}
                                aria-pressed={viewMode === 'prep'}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                                    viewMode === 'prep'
                                        ? 'bg-white text-[#2C1E16] shadow-xs'
                                        : 'text-stone-600 hover:text-[#2C1E16]'
                                }`}
                            >
                                <ClipboardCheck size={14} aria-hidden="true" />
                                โหมดชั่งตวง
                            </button>
                        </div>

                        {/* Sort toggle (Cost mode only) */}
                        {viewMode === 'cost' && scaled.scaledItems.length > 1 && (
                            <button
                                type="button"
                                onClick={() =>
                                    setSortState(
                                        isDefaultSort
                                            ? { key: 'lineCost', direction: 'desc' }
                                            : DEFAULT_TABLE_SORT
                                    )
                                }
                                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition-colors ${
                                    !isDefaultSort
                                        ? 'bg-[#FFFBF5] border-[#B45309] text-[#B45309]'
                                        : 'bg-[#FFFBF5] border-[#E7DDD1] text-stone-600 hover:bg-[#F6EFE6]'
                                }`}
                            >
                                <ArrowUpDown size={13} aria-hidden="true" />
                                {isDefaultSort
                                    ? 'เรียงตามสูตร'
                                    : isCostDescSort
                                      ? 'เรียงต้นทุนมาก → น้อย'
                                      : 'รีเซ็ตเรียงตามสูตร'}
                            </button>
                        )}
                    </div>
                </div>

                {/* Integrated Top Cost Drivers Strip (Cost Mode) */}
                {viewMode === 'cost' && driverSegments.length > 0 && (
                    <div className="bg-[#FFFBF5] border-y border-[#E7DDD1] px-5 py-3.5 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-xs font-bold text-[#2C1E16]">
                                วัตถุดิบที่กินต้นทุนหลัก
                            </p>
                            {highlightedSegmentName ? (
                                <button
                                    type="button"
                                    onClick={() => setHighlightedItemId(null)}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F6EFE6] border border-[#B45309]/40 text-[11px] font-bold text-[#B45309] hover:bg-amber-100/70 transition-colors"
                                >
                                    กำลังไฮไลต์: {highlightedSegmentName} (ล้าง)
                                </button>
                            ) : (
                                <p className="text-[11px] text-stone-500">
                                    แตะชื่อวัตถุดิบเพื่อไฮไลต์แถวในตาราง
                                </p>
                            )}
                        </div>

                        <div
                            className="h-2.5 w-full rounded-full overflow-hidden bg-[#F6EFE6] flex"
                            role="img"
                            aria-label="สัดส่วนต้นทุนวัตถุดิบหลัก"
                        >
                            {driverSegments.map((seg, idx) => (
                                <div
                                    key={seg.id}
                                    style={{ width: `${Math.max(seg.sharePercent, 1)}%` }}
                                    className={`${
                                        seg.isOther
                                            ? 'bg-stone-300'
                                            : DRIVER_COLORS[idx % DRIVER_COLORS.length]
                                    } transition-opacity ${
                                        highlightedItemId && highlightedItemId !== seg.id
                                            ? 'opacity-35'
                                            : 'opacity-100'
                                    }`}
                                    title={`${seg.name}: ${seg.sharePercent.toFixed(1)}%`}
                                />
                            ))}
                        </div>

                        <div className="flex flex-wrap gap-1.5 text-xs tabular-nums">
                            {driverSegments.map((seg, idx) => {
                                const isActive = highlightedItemId === seg.id;
                                const dotColor = seg.isOther
                                    ? 'bg-stone-300'
                                    : DRIVER_COLORS[idx % DRIVER_COLORS.length];

                                if (seg.isOther) {
                                    return (
                                        <span
                                            key={seg.id}
                                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-[#E7DDD1] text-stone-600"
                                        >
                                            <span
                                                aria-hidden="true"
                                                className={`w-2 h-2 rounded-full ${dotColor}`}
                                            />
                                            <span>{seg.name}</span>
                                            <span className="text-stone-400">
                                                {seg.sharePercent.toFixed(1)}%
                                            </span>
                                        </span>
                                    );
                                }

                                return (
                                    <button
                                        key={seg.id}
                                        type="button"
                                        onClick={() =>
                                            setHighlightedItemId((prev) =>
                                                prev === seg.id ? null : seg.id
                                            )
                                        }
                                        aria-pressed={isActive}
                                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border transition-colors ${
                                            isActive
                                                ? 'bg-[#F6EFE6] border-[#B45309] text-[#2C1E16]'
                                                : 'bg-white border-[#E7DDD1] text-stone-700 hover:bg-[#F6EFE6]/60'
                                        }`}
                                    >
                                        <span
                                            aria-hidden="true"
                                            className={`w-2 h-2 rounded-full ${dotColor}`}
                                        />
                                        <span className="font-semibold text-[#2C1E16]">
                                            {seg.name}
                                        </span>
                                        <span className="text-stone-500">
                                            {seg.sharePercent.toFixed(1)}%
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                )}

                {/* Empty Ingredient State */}
                {scaled.scaledItems.length === 0 ? (
                    <div className="p-10 text-center space-y-3 border-t border-[#E7DDD1]">
                        <p className="text-sm font-bold text-[#2C1E16]">
                            ยังไม่มีรายการส่วนผสมในสูตรนี้
                        </p>
                        <p className="text-xs text-stone-500">
                            เพิ่มวัตถุดิบหรือสูตรย่อยเพื่อเริ่มคำนวณต้นทุนและปริมาณชั่งตวง
                        </p>
                        <button
                            type="button"
                            onClick={onEdit}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#B45309] text-white text-xs font-bold hover:bg-amber-800 transition-colors"
                        >
                            <Edit3 size={14} aria-hidden="true" />
                            เพิ่มส่วนผสมในสูตร
                        </button>
                    </div>
                ) : viewMode === 'prep' ? (
                    /* Kitchen Weigh-Out Checklist Mode */
                    <div className="border-t border-[#E7DDD1]">
                        <div className="px-5 py-3 bg-[#FFFBF5] border-b border-[#E7DDD1] space-y-2 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-bold text-[#2C1E16] tabular-nums">
                                        ชั่งตวงแล้ว {checkedCount} / {scaled.scaledItems.length} รายการ
                                    </span>
                                    {checkedCount === scaled.scaledItems.length &&
                                        scaled.scaledItems.length > 0 && (
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[#047857] text-[11px] font-bold">
                                                <Check size={12} aria-hidden="true" />
                                                ครบทุกรายการแล้ว
                                            </span>
                                        )}
                                </div>
                                {checkedCount > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => setCheckedItemIds(new Set())}
                                        className="inline-flex items-center gap-1 text-xs font-bold text-[#B45309] hover:underline"
                                    >
                                        <RotateCcw size={12} aria-hidden="true" />
                                        ล้างเครื่องหมายทั้งหมด
                                    </button>
                                )}
                            </div>
                            <div
                                aria-hidden="true"
                                className="h-1.5 w-full rounded-full bg-[#F6EFE6] overflow-hidden"
                            >
                                <div
                                    style={{ width: `${prepProgressPercent}%` }}
                                    className="h-full rounded-full bg-[#047857] transition-all duration-300"
                                />
                            </div>
                        </div>

                        <ul className="divide-y divide-[#E7DDD1]/70">
                            {scaled.scaledItems.map((item, idx) => {
                                const isChecked = checkedItemIds.has(item.id);
                                return (
                                    <li key={item.id}>
                                        <button
                                            type="button"
                                            onClick={() => toggleCheckedItem(item.id)}
                                            aria-pressed={isChecked}
                                            className={`w-full px-5 py-3.5 text-left flex items-center justify-between gap-4 transition-colors ${
                                                isChecked
                                                    ? 'bg-[#F6EFE6]/50'
                                                    : 'hover:bg-[#FFFBF5]'
                                            }`}
                                        >
                                            <div className="flex items-center gap-3.5 min-w-0">
                                                <span
                                                    aria-hidden="true"
                                                    className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                                                        isChecked
                                                            ? 'bg-[#047857] border-[#047857] text-white'
                                                            : 'bg-white border-[#E7DDD1]'
                                                    }`}
                                                >
                                                    {isChecked && <Check size={14} strokeWidth={3} />}
                                                </span>
                                                <div className="min-w-0">
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        <span className="text-xs font-semibold text-stone-400 tabular-nums">
                                                            {idx + 1}.
                                                        </span>
                                                        {item.isSubRecipe && (
                                                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold">
                                                                สูตรย่อย
                                                            </span>
                                                        )}
                                                        <span
                                                            className={`text-sm font-bold break-words ${
                                                                isChecked
                                                                    ? 'line-through text-stone-400'
                                                                    : 'text-[#2C1E16]'
                                                            }`}
                                                        >
                                                            {item.name}
                                                        </span>
                                                        {item.isMissing && (
                                                            <span className="px-1.5 py-0.5 rounded bg-rose-100 text-[#BE123C] text-[10px] font-bold">
                                                                ไม่พบในคลัง
                                                            </span>
                                                        )}
                                                        {item.hasCycle && (
                                                            <span className="px-1.5 py-0.5 rounded bg-rose-100 text-[#BE123C] text-[10px] font-bold">
                                                                สูตรวนซ้ำ
                                                            </span>
                                                        )}
                                                        {item.unitMismatch && (
                                                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-[#B45309] text-[10px] font-bold">
                                                                หน่วยไม่ตรงกัน
                                                            </span>
                                                        )}
                                                    </div>
                                                    {isScaled && (
                                                        <p className="text-[11px] text-stone-400 mt-0.5 tabular-nums">
                                                            สูตรเดิม {formatScaledQty(item.qty)}{' '}
                                                            {item.unit}
                                                        </p>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="text-right shrink-0 tabular-nums">
                                                <span
                                                    className={`text-base sm:text-lg font-extrabold ${
                                                        isChecked
                                                            ? 'text-stone-400 line-through'
                                                            : 'text-[#B45309]'
                                                    }`}
                                                >
                                                    {formatScaledQty(item.scaledQty)} {item.unit}
                                                </span>
                                            </div>
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    </div>
                ) : (
                    /* Cost Breakdown Table (Desktop Table + Mobile Stacked Cards) */
                    <>
                        {/* Desktop & Tablet Accessible Table */}
                        <div
                            tabIndex={0}
                            role="region"
                            aria-labelledby={tableHeadingId}
                            className="hidden sm:block overflow-x-auto focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#B45309]"
                        >
                            <table className="w-full text-sm border-collapse">
                                <caption className="sr-only">
                                    ตารางส่วนผสมและต้นทุนของสูตร {recipe.name} สำหรับ{' '}
                                    {formatScaledQty(scaled.targetYieldQty)} {recipe.yieldUnit}
                                </caption>
                                <thead className="bg-[#F6EFE6] border-b border-[#E7DDD1] text-[#2C1E16] text-xs">
                                    <tr>
                                        <th scope="col" aria-sort={getAriaSort('recipe')} className="px-3 py-2.5 text-left font-bold w-14">
                                            <button
                                                type="button"
                                                onClick={() => handleColumnSort('recipe')}
                                                className={`inline-flex items-center gap-1 px-1.5 py-1 rounded-lg hover:bg-amber-100/60 transition-colors ${
                                                    sortState.key === 'recipe' ? 'text-[#B45309]' : 'text-[#2C1E16]'
                                                }`}
                                            >
                                                <span>#</span>
                                                {renderSortIcon('recipe')}
                                            </button>
                                        </th>
                                        <th scope="col" aria-sort={getAriaSort('name')} className="px-3 py-2.5 text-left font-bold">
                                            <button
                                                type="button"
                                                onClick={() => handleColumnSort('name')}
                                                className={`inline-flex items-center gap-1.5 px-1.5 py-1 rounded-lg hover:bg-amber-100/60 transition-colors ${
                                                    sortState.key === 'name' ? 'text-[#B45309]' : 'text-[#2C1E16]'
                                                }`}
                                            >
                                                <span>รายการส่วนผสม</span>
                                                {renderSortIcon('name')}
                                            </button>
                                        </th>
                                        <th scope="col" aria-sort={getAriaSort('qty')} className="px-3 py-2.5 text-right font-bold">
                                            <button
                                                type="button"
                                                onClick={() => handleColumnSort('qty')}
                                                className={`inline-flex items-center justify-end gap-1.5 px-1.5 py-1 rounded-lg hover:bg-amber-100/60 transition-colors ${
                                                    sortState.key === 'qty' ? 'text-[#B45309]' : 'text-[#2C1E16]'
                                                }`}
                                            >
                                                <span>จำนวนที่ใช้</span>
                                                {renderSortIcon('qty')}
                                            </button>
                                        </th>
                                        <th scope="col" aria-sort={getAriaSort('unitCost')} className="px-3 py-2.5 text-right font-bold">
                                            <button
                                                type="button"
                                                onClick={() => handleColumnSort('unitCost')}
                                                className={`inline-flex items-center justify-end gap-1.5 px-1.5 py-1 rounded-lg hover:bg-amber-100/60 transition-colors ${
                                                    sortState.key === 'unitCost' ? 'text-[#B45309]' : 'text-[#2C1E16]'
                                                }`}
                                            >
                                                <span>ราคา/หน่วย</span>
                                                {renderSortIcon('unitCost')}
                                            </button>
                                        </th>
                                        <th scope="col" aria-sort={getAriaSort('lineCost')} className="px-3 py-2.5 text-right font-bold">
                                            <button
                                                type="button"
                                                onClick={() => handleColumnSort('lineCost')}
                                                className={`inline-flex items-center justify-end gap-1.5 px-1.5 py-1 rounded-lg hover:bg-amber-100/60 transition-colors ${
                                                    sortState.key === 'lineCost' ? 'text-[#B45309]' : 'text-[#2C1E16]'
                                                }`}
                                            >
                                                <span>ต้นทุน (฿)</span>
                                                {renderSortIcon('lineCost')}
                                            </button>
                                        </th>
                                        <th scope="col" aria-sort={getAriaSort('share')} className="px-3 py-2.5 text-right font-bold w-40">
                                            <button
                                                type="button"
                                                onClick={() => handleColumnSort('share')}
                                                className={`inline-flex items-center justify-end gap-1.5 px-1.5 py-1 rounded-lg hover:bg-amber-100/60 transition-colors ${
                                                    sortState.key === 'share' ? 'text-[#B45309]' : 'text-[#2C1E16]'
                                                }`}
                                            >
                                                <span>สัดส่วนต้นทุน</span>
                                                {renderSortIcon('share')}
                                            </button>
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#E7DDD1]/65 tabular-nums">
                                    {displayedItems.map((item, idx) => {
                                        const isHighlighted = highlightedItemId === item.id;
                                        const driverDot = driverColorByItemId.get(item.id);
                                        return (
                                            <tr
                                                key={item.id}
                                                onClick={() => {
                                                    if (isHighlighted) setHighlightedItemId(null);
                                                }}
                                                className={`transition-colors ${
                                                    isHighlighted
                                                        ? 'bg-[#F6EFE6] shadow-[inset_3px_0_0_#B45309] cursor-pointer'
                                                        : 'hover:bg-[#FFFBF5]'
                                                }`}
                                            >
                                                <td className="px-4 py-3 text-xs text-stone-400 font-semibold">
                                                    {idx + 1}
                                                </td>
                                                <th
                                                    scope="row"
                                                    className="px-4 py-3 text-left font-semibold text-[#2C1E16]"
                                                >
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        {driverDot && (
                                                            <span
                                                                aria-hidden="true"
                                                                className={`w-2 h-2 rounded-full shrink-0 ${driverDot}`}
                                                            />
                                                        )}
                                                        {item.isSubRecipe && (
                                                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold">
                                                                สูตรย่อย
                                                            </span>
                                                        )}
                                                        <span>{item.name}</span>
                                                        {item.isMissing && (
                                                            <span className="px-1.5 py-0.5 rounded bg-rose-100 text-[#BE123C] text-[10px] font-bold">
                                                                ไม่พบในคลัง
                                                            </span>
                                                        )}
                                                        {item.hasCycle && (
                                                            <span className="px-1.5 py-0.5 rounded bg-rose-100 text-[#BE123C] text-[10px] font-bold">
                                                                สูตรวนซ้ำ
                                                            </span>
                                                        )}
                                                        {item.unitMismatch && (
                                                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-[#B45309] text-[10px] font-bold">
                                                                หน่วยไม่ตรงกัน
                                                            </span>
                                                        )}
                                                    </div>
                                                </th>
                                                <td className="px-4 py-3 text-right whitespace-nowrap">
                                                    <div className="font-bold text-[#2C1E16]">
                                                        {formatScaledQty(item.scaledQty)}{' '}
                                                        <span className="font-semibold text-stone-600">
                                                            {item.unit}
                                                        </span>
                                                    </div>
                                                    {isScaled && (
                                                        <div className="text-[11px] text-stone-400">
                                                            เดิม {formatScaledQty(item.qty)}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3 text-right text-xs text-stone-500 whitespace-nowrap">
                                                    ฿{formatUnitCost(item.unitCost)}
                                                    <span className="text-stone-400">/{item.unit}</span>
                                                </td>
                                                <td className="px-4 py-3 text-right font-bold text-[#2C1E16] whitespace-nowrap">
                                                    ฿{formatBaht(item.scaledLineCost)}
                                                </td>
                                                <td className="px-4 py-3 text-right whitespace-nowrap">
                                                    <div className="inline-flex items-center justify-end gap-2 w-full">
                                                        <div
                                                            aria-hidden="true"
                                                            className="w-14 h-1.5 rounded-full bg-[#F6EFE6] overflow-hidden shrink-0"
                                                        >
                                                            <div
                                                                style={{
                                                                    width: `${Math.min(Math.max(item.sharePercent, 0), 100)}%`
                                                                }}
                                                                className={`h-full rounded-full ${
                                                                    driverDot ?? 'bg-[#B45309]/55'
                                                                }`}
                                                            />
                                                        </div>
                                                        <span className="text-xs font-semibold text-stone-600 w-11 text-right">
                                                            {item.sharePercent.toFixed(1)}%
                                                        </span>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>

                        {/* Mobile Stacked Cards (< 640px) */}
                        <ul className="sm:hidden divide-y divide-[#E7DDD1]/75 tabular-nums">
                            {displayedItems.map((item, idx) => {
                                const isHighlighted = highlightedItemId === item.id;
                                const driverDot = driverColorByItemId.get(item.id);
                                return (
                                    <li
                                        key={item.id}
                                        onClick={() => {
                                            if (isHighlighted) setHighlightedItemId(null);
                                        }}
                                        className={`px-4 py-3.5 space-y-2 ${
                                            isHighlighted
                                                ? 'bg-[#F6EFE6] shadow-[inset_3px_0_0_#B45309]'
                                                : 'bg-white'
                                        }`}
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                                <span className="text-xs font-semibold text-stone-400">
                                                    {idx + 1}.
                                                </span>
                                                {driverDot && (
                                                    <span
                                                        aria-hidden="true"
                                                        className={`w-2 h-2 rounded-full ${driverDot}`}
                                                    />
                                                )}
                                                {item.isSubRecipe && (
                                                    <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold">
                                                        สูตรย่อย
                                                    </span>
                                                )}
                                                <span className="text-sm font-bold text-[#2C1E16]">
                                                    {item.name}
                                                </span>
                                                {item.isMissing && (
                                                    <span className="px-1.5 py-0.5 rounded bg-rose-100 text-[#BE123C] text-[10px] font-bold">
                                                        ไม่พบในคลัง
                                                    </span>
                                                )}
                                                {item.hasCycle && (
                                                    <span className="px-1.5 py-0.5 rounded bg-rose-100 text-[#BE123C] text-[10px] font-bold">
                                                        สูตรวนซ้ำ
                                                    </span>
                                                )}
                                                {item.unitMismatch && (
                                                    <span className="px-1.5 py-0.5 rounded bg-amber-100 text-[#B45309] text-[10px] font-bold">
                                                        หน่วยไม่ตรงกัน
                                                    </span>
                                                )}
                                            </div>
                                            <span className="text-sm font-extrabold text-[#2C1E16] shrink-0">
                                                ฿{formatBaht(item.scaledLineCost)}
                                            </span>
                                        </div>

                                        <div className="flex items-center justify-between gap-2 text-xs">
                                            <span className="font-bold text-[#B45309]">
                                                ใช้ {formatScaledQty(item.scaledQty)} {item.unit}
                                                {isScaled && (
                                                    <span className="font-normal text-stone-400 ml-1">
                                                        (เดิม {formatScaledQty(item.qty)})
                                                    </span>
                                                )}
                                            </span>
                                            <span className="text-stone-500">
                                                ฿{formatUnitCost(item.unitCost)}/{item.unit} •{' '}
                                                <strong className="text-[#2C1E16]">
                                                    {item.sharePercent.toFixed(1)}%
                                                </strong>
                                            </span>
                                        </div>

                                        <div
                                            aria-hidden="true"
                                            className="w-full h-1.5 rounded-full bg-[#F6EFE6] overflow-hidden"
                                        >
                                            <div
                                                style={{
                                                    width: `${Math.min(Math.max(item.sharePercent, 0), 100)}%`
                                                }}
                                                className={`h-full rounded-full ${
                                                    driverDot ?? 'bg-[#B45309]/55'
                                                }`}
                                            />
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>

                        {/* Structured Financial Summary Ledger Footer */}
                        <div className="bg-[#FFFBF5] border-t border-[#E7DDD1] p-4 sm:p-5 space-y-2.5 text-xs sm:text-sm tabular-nums">
                            <div className="flex items-center justify-between gap-3 text-stone-600">
                                <span>
                                    รวมต้นทุนวัตถุดิบ ({formatScaledQty(scaled.targetYieldQty)}{' '}
                                    {recipe.yieldUnit})
                                </span>
                                <span className="font-bold text-[#2C1E16]">
                                    ฿{formatBaht(scaled.scaledIngredientCost)}
                                </span>
                            </div>

                            <div className="flex items-center justify-between gap-3 text-stone-600">
                                <span>
                                    ค่าแฝง / น้ำไฟ / บรรจุภัณฑ์ (
                                    {recipe.overheadMode === 'percent'
                                        ? `${recipe.overheadValue}%`
                                        : `฿${formatBaht(recipe.overheadValue)}/สูตร`}
                                    )
                                </span>
                                <span className="font-bold text-[#2C1E16]">
                                    ฿{formatBaht(scaled.scaledOverheadCost)}
                                </span>
                            </div>

                            <div className="rounded-2xl bg-[#F6EFE6] border border-[#E7DDD1] px-4 py-3 flex items-center justify-between gap-3">
                                <span className="font-bold text-[#2C1E16]">ต้นทุนรวมทั้งหมด</span>
                                <span className="text-lg font-extrabold text-[#B45309]">
                                    ฿{formatBaht(scaled.scaledTotalCost)}
                                </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                                <div className="rounded-xl bg-white border border-[#E7DDD1] px-3.5 py-2.5 flex items-center justify-between gap-2">
                                    <span className="text-xs text-stone-500">
                                        ยอดขายรวมทั้งสูตร ({formatScaledQty(scaled.targetYieldQty)}{' '}
                                        {recipe.yieldUnit})
                                    </span>
                                    <span
                                        className={`font-bold ${
                                            hasActivePrice ? 'text-[#2C1E16]' : 'text-stone-400'
                                        }`}
                                    >
                                        {hasActivePrice ? `฿${formatBaht(batchRevenue)}` : '—'}
                                    </span>
                                </div>
                                <div className="rounded-xl bg-white border border-[#E7DDD1] px-3.5 py-2.5 flex items-center justify-between gap-2">
                                    <span className="text-xs text-stone-500">
                                        กำไรรวมทั้งสูตร ({formatScaledQty(scaled.targetYieldQty)}{' '}
                                        {recipe.yieldUnit})
                                    </span>
                                    <span
                                        className={`font-extrabold ${
                                            !hasActivePrice
                                                ? 'text-stone-400'
                                                : batchProfit < 0
                                                  ? 'text-[#BE123C]'
                                                  : isBreakEven
                                                    ? 'text-[#B45309]'
                                                    : 'text-[#047857]'
                                        }`}
                                    >
                                        {!hasActivePrice
                                            ? '—'
                                            : isBreakEven
                                              ? '฿0.00'
                                              : `${batchProfit < 0 ? '-' : '+'}฿${formatBaht(Math.abs(batchProfit))}`}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </>
                )}
            </section>

            {/* Section 4: Preparation Notes */}
            {recipe.note?.trim() && (
                <section className="bg-white rounded-3xl border border-[#E7DDD1] border-l-4 border-l-[#B45309] p-5 sm:p-6 space-y-2">
                    <h3 className="text-sm font-bold text-[#2C1E16] flex items-center gap-2">
                        <BookOpen size={16} className="text-[#B45309]" aria-hidden="true" />
                        หมายเหตุ / วิธีทำ
                    </h3>
                    <p className="text-sm text-[#2C1E16]/85 whitespace-pre-wrap leading-7 max-w-[72ch]">
                        {recipe.note}
                    </p>
                </section>
            )}

            {/* Native Top-Layer Modal Dialog for A4 Print Preview */}
            <dialog
                ref={printDialogRef}
                aria-labelledby={printDialogTitleId}
                onClose={() => setIsPrintPreviewOpen(false)}
                {...({ closedby: 'any' } as Record<string, string>)}
                className="bakery-dialog w-[calc(100vw-1.5rem)] max-w-4xl"
            >
                <div className="flex flex-col max-h-[90vh]">
                    {/* Preview Header Bar */}
                    <div className="px-4 sm:px-6 py-4 bg-[#FFFBF5] border-b border-[#E7DDD1] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-9 h-9 rounded-xl bg-[#F6EFE6] border border-[#E7DDD1] flex items-center justify-center text-[#B45309] shrink-0">
                                    <Printer size={18} aria-hidden="true" />
                                </div>
                                <div className="min-w-0">
                                    <h2
                                        id={printDialogTitleId}
                                        className="text-base font-bold text-[#2C1E16] truncate"
                                    >
                                        พิมพ์ใบสูตร (A4)
                                    </h2>
                                    <p className="text-[11px] text-stone-500 truncate">
                                        {recipe.name} • {formatScaledQty(scaled.targetYieldQty)}{' '}
                                        {recipe.yieldUnit} ({formatScaleMultiplier(scaled.scaleFactor)})
                                    </p>
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={() => printDialogRef.current?.close()}
                                aria-label="ปิดหน้าต่างตัวอย่างใบสูตร"
                                className="lg:hidden p-2 rounded-xl bg-white border border-[#E7DDD1] text-stone-500 hover:bg-[#F6EFE6] hover:text-[#2C1E16] transition-colors shrink-0"
                            >
                                <X size={18} aria-hidden="true" />
                            </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                            {/* Dual Mode Segmented Toggle */}
                            <div
                                role="group"
                                aria-label="เลือกรูปแบบใบสูตรสำหรับพิมพ์"
                                className="inline-flex rounded-xl bg-[#F6EFE6] p-1 border border-[#E7DDD1]"
                            >
                                <button
                                    type="button"
                                    onClick={() => setPrintMode('cost')}
                                    aria-pressed={printMode === 'cost'}
                                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                                        printMode === 'cost'
                                            ? 'bg-white text-[#2C1E16] border border-[#E7DDD1] shadow-xs'
                                            : 'text-stone-600 hover:text-[#2C1E16]'
                                    }`}
                                >
                                    <Table2 size={14} className={printMode === 'cost' ? 'text-[#B45309]' : ''} aria-hidden="true" />
                                    ใบต้นทุนเต็มรูปแบบ
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setPrintMode('prep')}
                                    aria-pressed={printMode === 'prep'}
                                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                                        printMode === 'prep'
                                            ? 'bg-white text-[#2C1E16] border border-[#E7DDD1] shadow-xs'
                                            : 'text-stone-600 hover:text-[#2C1E16]'
                                    }`}
                                >
                                    <ClipboardCheck size={14} className={printMode === 'prep' ? 'text-[#047857]' : ''} aria-hidden="true" />
                                    ใบชั่งตวงในครัว
                                </button>
                            </div>

                            <button
                                type="button"
                                onClick={handleTriggerPreviewPrint}
                                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl bg-[#B45309] text-white text-xs font-bold hover:bg-amber-800 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309]"
                            >
                                <Printer size={15} aria-hidden="true" />
                                พิมพ์ / บันทึก PDF
                            </button>

                            <button
                                type="button"
                                onClick={() => printDialogRef.current?.close()}
                                aria-label="ปิดหน้าต่างตัวอย่างใบสูตร"
                                className="hidden lg:inline-flex p-2 min-w-[40px] min-h-[40px] items-center justify-center rounded-xl bg-white border border-[#E7DDD1] text-stone-500 hover:bg-[#F6EFE6] hover:text-[#2C1E16] transition-colors"
                            >
                                <X size={18} aria-hidden="true" />
                            </button>
                        </div>
                    </div>

                    {/* Preview Canvas */}
                    <div className="bg-[#F6EFE6] p-3 sm:p-5 h-[70vh] min-h-[360px]">
                        <iframe
                            ref={printIframeRef}
                            title="ตัวอย่างใบสูตรสำหรับพิมพ์"
                            srcDoc={isPrintPreviewOpen ? printPreviewHtml : undefined}
                            className="w-full h-full bg-white rounded-xl border border-[#E7DDD1] shadow-sm"
                        />
                    </div>
                </div>
            </dialog>

            {/* Native Top-Layer Modal Dialog for Delete Confirmation */}
            <dialog
                ref={deleteDialogRef}
                aria-labelledby={deleteDialogTitleId}
                onCancel={(e) => {
                    if (isDeleting) e.preventDefault();
                }}
                {...({ closedby: 'any' } as Record<string, string>)}
                className="bakery-dialog w-[calc(100vw-1.5rem)] max-w-sm"
            >
                <div className="p-6 space-y-4">
                    <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center text-[#BE123C] shrink-0">
                            <Trash2 size={18} aria-hidden="true" />
                        </div>
                        <div className="space-y-1">
                            <h1
                                id={deleteDialogTitleId}
                                className="text-base font-bold text-[#2C1E16]"
                            >
                                ยืนยันการลบสูตร?
                            </h1>
                            <p className="text-xs text-stone-600 leading-relaxed">
                                ต้องการลบสูตร{' '}
                                <span className="font-bold text-[#2C1E16]">"{recipe.name}"</span>{' '}
                                ใช่หรือไม่? การกระทำนี้ไม่สามารถย้อนกลับได้
                            </p>
                        </div>
                    </div>

                    <div className="flex gap-2.5 pt-1">
                        <form method="dialog" className="flex-1">
                            <button
                                type="submit"
                                value="cancel"
                                autoFocus
                                disabled={isDeleting}
                                className="w-full py-2.5 rounded-xl bg-white border border-[#E7DDD1] text-sm font-bold text-stone-600 hover:bg-[#F6EFE6] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309]"
                            >
                                ยกเลิก
                            </button>
                        </form>
                        <button
                            type="button"
                            onClick={handleConfirmDelete}
                            disabled={isDeleting}
                            className="flex-1 py-2.5 rounded-xl bg-[#BE123C] text-white text-sm font-bold hover:bg-rose-800 disabled:opacity-60 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#BE123C]"
                        >
                            {isDeleting ? 'กำลังลบ...' : 'ลบสูตรเลย'}
                        </button>
                    </div>
                </div>
            </dialog>
        </div>
    );
};
