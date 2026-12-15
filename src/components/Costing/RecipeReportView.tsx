import React, { useMemo, useState } from 'react';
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
    Check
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
    const [targetYield, setTargetYield] = useState<number>(recipe.yieldQty);
    const [simPricingMode, setSimPricingMode] = useState<PricingMode>(recipe.pricingMode);
    const [simMargin, setSimMargin] = useState<number>(recipe.targetMarginPercent);
    const [simPrice, setSimPrice] = useState<number>(recipe.sellingPrice);
    const [isSavingSim, setIsSavingSim] = useState(false);
    const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
    const [copied, setCopied] = useState(false);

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
        () => scaleRecipeBreakdown(simulatedRecipe, breakdown, targetYield),
        [simulatedRecipe, breakdown, targetYield]
    );

    const hasPricingDiff =
        simPricingMode !== recipe.pricingMode ||
        Math.abs(simMargin - recipe.targetMarginPercent) > 0.01 ||
        Math.abs(simPrice - recipe.sellingPrice) > 0.01;

    const handleShareText = async () => {
        const text = formatRecipeShareText(simulatedRecipe, breakdown, targetYield);
        try {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
            onNotify('success', 'คัดลอกสรุปสูตรสำหรับแชร์ลงคลิปบอร์ดแล้ว');
        } catch {
            onNotify('error', 'ไม่สามารถคัดลอกข้อความได้');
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

    return (
        <div className="space-y-5">
            {/* Top Action Bar */}
            <div className="print:hidden flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-[#E7DDD1]">
                <button
                    type="button"
                    onClick={onBack}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F6EFE6] border border-[#E7DDD1] text-xs font-bold text-[#2C1E16] hover:bg-amber-100/70"
                >
                    <ArrowLeft size={15} />
                    กลับหน้ารายการสูตร
                </button>

                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={handleShareText}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#047857] text-white text-xs font-bold hover:bg-emerald-800"
                    >
                        {copied ? <Check size={14} /> : <Share2 size={14} />}
                        {copied ? 'คัดลอกแล้ว' : 'คัดลอกข้อความแชร์'}
                    </button>
                    <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#E7DDD1] text-xs font-bold text-[#2C1E16] hover:bg-stone-50"
                    >
                        <Printer size={14} />
                        พิมพ์ใบสูตร
                    </button>
                    <button
                        type="button"
                        onClick={onEdit}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#B45309] text-white text-xs font-bold hover:bg-amber-800"
                    >
                        <Edit3 size={14} />
                        แก้ไขสูตร
                    </button>
                    <button
                        type="button"
                        onClick={onDuplicate}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F6EFE6] border border-[#E7DDD1] text-xs font-bold text-[#2C1E16] hover:bg-amber-100/70"
                    >
                        <Copy size={14} />
                        คัดลอกสูตร
                    </button>
                    <button
                        type="button"
                        onClick={() => setConfirmDeleteOpen(true)}
                        aria-label="ลบสูตร"
                        className="p-2 rounded-xl bg-white border border-rose-200 text-[#BE123C] hover:bg-rose-50"
                    >
                        <Trash2 size={15} />
                    </button>
                </div>
            </div>

            {/* Recipe Header Card */}
            <div className="bg-white rounded-2xl border border-[#E7DDD1] p-5 md:p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-xl md:text-2xl font-bold text-[#2C1E16]">
                                {recipe.name}
                            </h2>
                            {category && (
                                <span className="px-2.5 py-0.5 rounded-full bg-[#F6EFE6] border border-[#E7DDD1] text-xs font-semibold text-[#B45309]">
                                    {category.name}
                                </span>
                            )}
                            {recipe.isSubRecipe && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-xs font-bold">
                                    <Layers size={12} />
                                    สูตรย่อย (Sub-Recipe)
                                </span>
                            )}
                        </div>
                        <p className="text-xs text-stone-500 mt-1 tabular-nums">
                            สูตรมาตรฐาน: ทำได้ {recipe.yieldQty} {recipe.yieldUnit} • กำลังคำนวณสำหรับ{' '}
                            <strong className="text-[#2C1E16]">
                                {scaled.targetYieldQty} {recipe.yieldUnit}
                            </strong>{' '}
                            (×{scaled.scaleFactor.toFixed(2).replace(/\.?0+$/, '')})
                        </p>
                    </div>
                </div>

                {(breakdown.hasCycleError || breakdown.hasMissingItems) && (
                    <div className="bg-rose-50 border border-rose-200 text-[#BE123C] p-3.5 rounded-xl text-xs font-semibold flex items-center gap-2">
                        <AlertTriangle size={16} className="shrink-0" />
                        <span>
                            {breakdown.hasCycleError
                                ? 'ตรวจพบสูตรย่อยวนซ้ำในสูตรนี้ กรุณาแก้ไขสูตร'
                                : 'มีวัตถุดิบหรือสูตรย่อยบางรายการถูกลบออกจากคลัง กรุณาตรวจสอบ'}
                        </span>
                    </div>
                )}

                {/* KPI Strip */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
                    <div className="p-3.5 rounded-2xl bg-[#FFFBF5] border border-[#E7DDD1]">
                        <p className="text-[11px] font-semibold text-stone-500">ต้นทุนต่อ{recipe.yieldUnit}</p>
                        <p className="text-xl font-extrabold text-[#B45309] mt-1">
                            ฿{breakdown.costPerUnit.toFixed(2)}
                        </p>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-[#FFFBF5] border border-[#E7DDD1]">
                        <p className="text-[11px] font-semibold text-stone-500">
                            {simPricingMode === 'target_margin' ? 'ราคาขายแนะนำ' : 'ราคาขายจริง'}
                        </p>
                        <p className="text-xl font-extrabold text-[#2C1E16] mt-1">
                            ฿{breakdown.activePrice.toFixed(2)}
                        </p>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-[#FFFBF5] border border-[#E7DDD1]">
                        <p className="text-[11px] font-semibold text-stone-500">กำไรต่อ{recipe.yieldUnit}</p>
                        <p
                            className={`text-xl font-extrabold mt-1 ${
                                breakdown.profitPerUnit < 0 ? 'text-[#BE123C]' : 'text-[#047857]'
                            }`}
                        >
                            ฿{breakdown.profitPerUnit.toFixed(2)}
                        </p>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-[#FFFBF5] border border-[#E7DDD1]">
                        <p className="text-[11px] font-semibold text-stone-500">% กำไร (Margin / Markup)</p>
                        <p
                            className={`text-xl font-extrabold mt-1 ${
                                breakdown.grossMarginPercent < 0 ? 'text-[#BE123C]' : 'text-[#047857]'
                            }`}
                        >
                            {breakdown.grossMarginPercent.toFixed(1)}%
                            <span className="text-xs font-semibold text-stone-400 ml-1">
                                ({breakdown.markupPercent.toFixed(0)}%)
                            </span>
                        </p>
                    </div>
                </div>
            </div>

            {/* Interactive Controls: Batch Scaler & 2-Way Simulator */}
            <div className="print:hidden grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Batch Scaler */}
                <div className="bg-white rounded-2xl border border-[#E7DDD1] p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                        <h3 className="text-xs font-bold text-[#2C1E16] flex items-center gap-1.5">
                            <Scale size={15} className="text-[#B45309]" />
                            ปรับขนาดสูตรอัตโนมัติ (Batch Scaler)
                        </h3>
                        <span className="text-[11px] text-stone-500 tabular-nums">
                            เดิม {recipe.yieldQty} {recipe.yieldUnit}
                        </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {[0.5, 1, 2, 3].map((mult) => {
                            const qtyVal = Number((recipe.yieldQty * mult).toFixed(2));
                            const isCurrent = Math.abs(targetYield - qtyVal) < 0.001;
                            return (
                                <button
                                    key={mult}
                                    type="button"
                                    onClick={() => setTargetYield(qtyVal)}
                                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                                        isCurrent
                                            ? 'bg-[#B45309] text-white border-[#B45309]'
                                            : 'bg-[#FFFBF5] border-[#E7DDD1] text-[#2C1E16] hover:bg-[#F6EFE6]'
                                    }`}
                                >
                                    ×{mult}
                                </button>
                            );
                        })}
                        <div className="flex items-center gap-1.5 ml-auto">
                            <span className="text-xs text-stone-500">ต้องการทำ:</span>
                            <NumberInput
                                value={targetYield}
                                allowDecimals
                                min={0.1}
                                onChange={(v) => setTargetYield(v > 0 ? v : recipe.yieldQty)}
                                className="w-20 px-2.5 py-1.5 bg-[#FFFBF5] border border-[#E7DDD1] rounded-xl text-xs font-bold text-center tabular-nums outline-none focus:border-[#B45309]"
                            />
                            <span className="text-xs font-semibold text-[#2C1E16]">{recipe.yieldUnit}</span>
                        </div>
                    </div>
                </div>

                {/* Live 2-Way Pricing Simulator */}
                <div className="bg-white rounded-2xl border border-[#E7DDD1] p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                        <h3 className="text-xs font-bold text-[#2C1E16]">
                            จำลองตั้งราคาขาย (2-Way Pricing Simulator)
                        </h3>
                        {hasPricingDiff && (
                            <button
                                type="button"
                                onClick={handleSaveSimulatedPricing}
                                disabled={isSavingSim}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#047857] text-white text-[11px] font-bold hover:bg-emerald-800"
                            >
                                <Save size={12} />
                                บันทึกราคานี้ลงสูตร
                            </button>
                        )}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                        <div
                            className={`p-2.5 rounded-xl border transition-colors ${
                                simPricingMode === 'target_margin'
                                    ? 'bg-[#F6EFE6] border-[#B45309]'
                                    : 'bg-[#FFFBF5] border-[#E7DDD1]'
                            }`}
                        >
                            <button
                                type="button"
                                onClick={() => setSimPricingMode('target_margin')}
                                className="w-full text-left text-[11px] font-bold text-[#2C1E16] mb-1"
                            >
                                % กำไรเป้าหมาย
                            </button>
                            <div className="flex items-center gap-1.5">
                                <NumberInput
                                    value={simMargin}
                                    allowDecimals
                                    min={0}
                                    max={99}
                                    onFocus={() => setSimPricingMode('target_margin')}
                                    onChange={(v) => {
                                        setSimPricingMode('target_margin');
                                        setSimMargin(Math.min(v, 99));
                                    }}
                                    className="w-full px-2 py-1 bg-white border border-[#E7DDD1] rounded-lg text-xs font-bold tabular-nums outline-none"
                                />
                                <span className="text-xs font-bold text-stone-600">%</span>
                            </div>
                        </div>

                        <div
                            className={`p-2.5 rounded-xl border transition-colors ${
                                simPricingMode === 'selling_price'
                                    ? 'bg-[#F6EFE6] border-[#B45309]'
                                    : 'bg-[#FFFBF5] border-[#E7DDD1]'
                            }`}
                        >
                            <button
                                type="button"
                                onClick={() => setSimPricingMode('selling_price')}
                                className="w-full text-left text-[11px] font-bold text-[#2C1E16] mb-1"
                            >
                                ราคาขายจริง (บาท)
                            </button>
                            <div className="flex items-center gap-1.5">
                                <NumberInput
                                    value={simPrice}
                                    allowDecimals
                                    min={0}
                                    onFocus={() => setSimPricingMode('selling_price')}
                                    onChange={(v) => {
                                        setSimPricingMode('selling_price');
                                        setSimPrice(v);
                                    }}
                                    className="w-full px-2 py-1 bg-white border border-[#E7DDD1] rounded-lg text-xs font-bold tabular-nums outline-none"
                                />
                                <span className="text-xs font-bold text-stone-600">฿</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Top Cost Drivers Bar */}
            {breakdown.topCostDrivers.length > 0 && (
                <div className="bg-white rounded-2xl border border-[#E7DDD1] p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                        <h3 className="text-xs font-bold text-[#2C1E16]">
                            สัดส่วนต้นทุนวัตถุดิบหลัก (Top Cost Drivers)
                        </h3>
                        <span className="text-[11px] text-stone-500">วัตถุดิบที่กินต้นทุนสูงสุด</span>
                    </div>
                    <div className="h-3 w-full rounded-full overflow-hidden bg-stone-100 flex">
                        {breakdown.topCostDrivers.map((d, idx) => (
                            <div
                                key={d.id}
                                style={{ width: `${Math.max(d.sharePercent, 1)}%` }}
                                className={DRIVER_COLORS[idx % DRIVER_COLORS.length]}
                                title={`${d.name}: ${d.sharePercent.toFixed(1)}%`}
                            />
                        ))}
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs tabular-nums">
                        {breakdown.topCostDrivers.map((d, idx) => (
                            <span key={d.id} className="inline-flex items-center gap-1.5 text-stone-700">
                                <span
                                    className={`w-2.5 h-2.5 rounded-full ${
                                        DRIVER_COLORS[idx % DRIVER_COLORS.length]
                                    }`}
                                />
                                <span className="font-semibold text-[#2C1E16]">{d.name}</span>
                                <span className="text-stone-500">({d.sharePercent.toFixed(1)}%)</span>
                            </span>
                        ))}
                    </div>
                </div>
            )}

            {/* Ingredient Cost Breakdown Table */}
            <div className="bg-white rounded-2xl border border-[#E7DDD1] overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                        <thead className="bg-[#F6EFE6] border-b border-[#E7DDD1] text-[#2C1E16]">
                            <tr>
                                <th scope="col" className="px-4 py-3 text-left font-bold w-12">
                                    ลำดับ
                                </th>
                                <th scope="col" className="px-4 py-3 text-left font-bold">
                                    รายการส่วนผสม
                                </th>
                                <th scope="col" className="px-4 py-3 text-right font-bold">
                                    จำนวนที่ใช้
                                </th>
                                <th scope="col" className="px-4 py-3 text-right font-bold">
                                    ราคา/หน่วย
                                </th>
                                <th scope="col" className="px-4 py-3 text-right font-bold">
                                    ต้นทุน (฿)
                                </th>
                                <th scope="col" className="px-4 py-3 text-right font-bold">
                                    สัดส่วน
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E7DDD1]/60 tabular-nums">
                            {scaled.scaledItems.map((item, idx) => (
                                <tr key={item.id} className="hover:bg-[#FFFBF5]">
                                    <td className="px-4 py-2.5 text-stone-500">{idx + 1}</td>
                                    <td className="px-4 py-2.5 font-semibold text-[#2C1E16]">
                                        <div className="flex items-center gap-1.5">
                                            {item.isSubRecipe && (
                                                <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold">
                                                    สูตรย่อย
                                                </span>
                                            )}
                                            <span>{item.name}</span>
                                        </div>
                                    </td>
                                    <td className="px-4 py-2.5 text-right text-stone-700 font-medium">
                                        {Number(item.scaledQty.toFixed(2))} {item.unit}
                                    </td>
                                    <td className="px-4 py-2.5 text-right text-stone-500">
                                        {item.unitCost.toFixed(item.unitCost < 1 ? 4 : 2)}
                                    </td>
                                    <td className="px-4 py-2.5 text-right font-bold text-[#2C1E16]">
                                        ฿{item.scaledLineCost.toFixed(2)}
                                    </td>
                                    <td className="px-4 py-2.5 text-right text-stone-500">
                                        {item.sharePercent.toFixed(1)}%
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                        <tfoot className="bg-[#F6EFE6]/70 border-t border-[#E7DDD1] font-bold text-xs tabular-nums">
                            <tr>
                                <td colSpan={4} className="px-4 py-2.5 text-right text-stone-600">
                                    รวมต้นทุนวัตถุดิบ ({scaled.targetYieldQty} {recipe.yieldUnit})
                                </td>
                                <td className="px-4 py-2.5 text-right text-[#2C1E16]">
                                    ฿{scaled.scaledIngredientCost.toFixed(2)}
                                </td>
                                <td className="px-4 py-2.5 text-right text-stone-500">100%</td>
                            </tr>
                            <tr>
                                <td colSpan={4} className="px-4 py-2 text-right text-stone-600">
                                    ค่าแฝง / น้ำไฟ / บรรจุภัณฑ์ (
                                    {recipe.overheadMode === 'percent'
                                        ? `${recipe.overheadValue}%`
                                        : `฿${recipe.overheadValue}/สูตร`}
                                    )
                                </td>
                                <td className="px-4 py-2 text-right text-[#2C1E16]">
                                    ฿{scaled.scaledOverheadCost.toFixed(2)}
                                </td>
                                <td />
                            </tr>
                            <tr className="bg-[#F6EFE6] text-sm">
                                <td colSpan={4} className="px-4 py-3 text-right text-[#2C1E16]">
                                    ต้นทุนรวมทั้งหมด
                                </td>
                                <td className="px-4 py-3 text-right text-[#B45309]">
                                    ฿{scaled.scaledTotalCost.toFixed(2)}
                                </td>
                                <td />
                            </tr>
                            <tr>
                                <td colSpan={4} className="px-4 py-2.5 text-right text-stone-600">
                                    กำไรรวมทั้งสูตร ({scaled.targetYieldQty} {recipe.yieldUnit})
                                </td>
                                <td
                                    className={`px-4 py-2.5 text-right ${
                                        breakdown.profitPerUnit < 0 ? 'text-[#BE123C]' : 'text-[#047857]'
                                    }`}
                                >
                                    ฿{(breakdown.profitPerUnit * scaled.targetYieldQty).toFixed(2)}
                                </td>
                                <td />
                            </tr>
                        </tfoot>
                    </table>
                </div>
            </div>

            {/* Note / Preparation */}
            {recipe.note?.trim() && (
                <div className="bg-white rounded-2xl border border-[#E7DDD1] p-4 space-y-1.5">
                    <h3 className="text-xs font-bold text-[#2C1E16]">หมายเหตุ / วิธีทำ</h3>
                    <p className="text-xs text-stone-700 whitespace-pre-wrap leading-relaxed">
                        {recipe.note}
                    </p>
                </div>
            )}

            {/* Delete Confirm Modal */}
            {confirmDeleteOpen && (
                <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
                    <div
                        onClick={() => setConfirmDeleteOpen(false)}
                        className="fixed inset-0 bg-stone-900/40 backdrop-blur-xs"
                    />
                    <div
                        role="dialog"
                        aria-modal="true"
                        className="relative bg-[#FFFBF5] border border-[#E7DDD1] rounded-2xl max-w-sm w-full p-6 shadow-2xl z-10 space-y-4"
                    >
                        <h3 className="text-base font-bold text-[#2C1E16]">ยืนยันการลบสูตร?</h3>
                        <p className="text-xs text-stone-600">
                            ต้องการลบสูตร <span className="font-bold text-[#2C1E16]">"{recipe.name}"</span> ใช่หรือไม่? การกระทำนี้ไม่สามารถย้อนกลับได้
                        </p>
                        <div className="flex gap-2.5">
                            <button
                                type="button"
                                onClick={() => setConfirmDeleteOpen(false)}
                                className="flex-1 py-2.5 rounded-xl bg-white border border-[#E7DDD1] text-sm font-bold text-stone-600"
                            >
                                ยกเลิก
                            </button>
                            <button
                                type="button"
                                onClick={async () => {
                                    await onDelete();
                                    setConfirmDeleteOpen(false);
                                }}
                                className="flex-1 py-2.5 rounded-xl bg-[#BE123C] text-white text-sm font-bold hover:bg-rose-800"
                            >
                                ลบสูตรเลย
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};
