import React, { useEffect, useMemo, useState } from 'react';
import {
    X,
    Star,
    Plus,
    Loader2,
    AlertCircle,
    TrendingUp,
    Calculator,
    Check
} from 'lucide-react';
import { NumberInput } from '@/src/components/ui/NumberInput';
import {
    CostCategory,
    CostIngredient,
    CostRecipe
} from '@/src/lib/costing/costingTypes';
import {
    PURCHASE_UNIT_OPTIONS,
    getIngredientBaseCostPerUnit,
    simulateIngredientPriceChange,
    suggestConversionPreset
} from '@/src/lib/costing/costingEngine';
import { NewCostIngredientInput, UpdateCostIngredientInput } from '@/src/lib/costing/costingStore';

interface IngredientFormModalProps {
    isOpen: boolean;
    editingIngredient: CostIngredient | null;
    categories: CostCategory[];
    allIngredients: CostIngredient[];
    allRecipes: CostRecipe[];
    onClose: () => void;
    onAddCategory: (name: string) => Promise<CostCategory>;
    onSave: (
        data: NewCostIngredientInput | { id: string; updates: UpdateCostIngredientInput }
    ) => Promise<void>;
}

export const IngredientFormModal: React.FC<IngredientFormModalProps> = ({
    isOpen,
    editingIngredient,
    categories,
    allIngredients,
    allRecipes,
    onClose,
    onAddCategory,
    onSave
}) => {
    const [name, setName] = useState('');
    const [categoryId, setCategoryId] = useState<string>('');
    const [purchaseQty, setPurchaseQty] = useState<number>(1);
    const [purchaseUnit, setPurchaseUnit] = useState<string>('กรัม');
    const [baseUnit, setBaseUnit] = useState<string>('กรัม');
    const [conversionFactor, setConversionFactor] = useState<number>(1);
    const [purchasePrice, setPurchasePrice] = useState<number>(0);
    const [isPinned, setIsPinned] = useState<boolean>(false);
    const [note, setNote] = useState<string>('');

    const [showNewCatInput, setShowNewCatInput] = useState(false);
    const [newCatName, setNewCatName] = useState('');
    const [isAddingCat, setIsAddingCat] = useState(false);

    const [isSaving, setIsSaving] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    useEffect(() => {
        if (!isOpen) return;
        if (editingIngredient) {
            setName(editingIngredient.name);
            setCategoryId(editingIngredient.categoryId ?? '');
            setPurchaseQty(editingIngredient.purchaseQty);
            setPurchaseUnit(editingIngredient.purchaseUnit);
            setBaseUnit(editingIngredient.baseUnit);
            setConversionFactor(editingIngredient.conversionFactor);
            setPurchasePrice(editingIngredient.purchasePrice);
            setIsPinned(editingIngredient.isPinned);
            setNote(editingIngredient.note ?? '');
        } else {
            setName('');
            setCategoryId('');
            setPurchaseQty(1000);
            setPurchaseUnit('กรัม');
            setBaseUnit('กรัม');
            setConversionFactor(1);
            setPurchasePrice(0);
            setIsPinned(false);
            setNote('');
        }
        setShowNewCatInput(false);
        setNewCatName('');
        setErrorMsg(null);
    }, [isOpen, editingIngredient]);

    useEffect(() => {
        if (!isOpen) return;
        const handleKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && !isSaving) onClose();
        };
        window.addEventListener('keydown', handleKey);
        return () => window.removeEventListener('keydown', handleKey);
    }, [isOpen, isSaving, onClose]);

    const handlePurchaseUnitSelect = (unit: string) => {
        setPurchaseUnit(unit);
        const preset = suggestConversionPreset(unit);
        setBaseUnit(preset.baseUnit);
        setConversionFactor(preset.conversionFactor);
        if (preset.conversionFactor > 1 && purchaseQty >= 100) {
            setPurchaseQty(1);
        }
    };

    const previewBaseCost = useMemo(() => {
        const draft: CostIngredient = {
            id: editingIngredient?.id ?? 'preview',
            categoryId: categoryId || null,
            name,
            purchaseQty,
            purchaseUnit,
            baseUnit,
            conversionFactor,
            purchasePrice,
            isPinned,
            createdAt: '',
            updatedAt: ''
        };
        return getIngredientBaseCostPerUnit(draft);
    }, [
        editingIngredient?.id,
        categoryId,
        name,
        purchaseQty,
        purchaseUnit,
        baseUnit,
        conversionFactor,
        purchasePrice,
        isPinned
    ]);

    const rippleImpacts = useMemo(() => {
        if (!editingIngredient) return [];
        if (Math.abs(purchasePrice - editingIngredient.purchasePrice) < 0.0001) return [];
        return simulateIngredientPriceChange(
            editingIngredient,
            purchasePrice,
            allIngredients,
            allRecipes
        );
    }, [editingIngredient, purchasePrice, allIngredients, allRecipes]);

    const handleCreateCategory = async () => {
        const trimmed = newCatName.trim();
        if (!trimmed || isAddingCat) return;
        setIsAddingCat(true);
        setErrorMsg(null);
        try {
            const created = await onAddCategory(trimmed);
            setCategoryId(created.id);
            setNewCatName('');
            setShowNewCatInput(false);
        } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : 'เพิ่มหมวดหมู่ไม่สำเร็จ');
        } finally {
            setIsAddingCat(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (isSaving) return;

        if (!name.trim()) {
            setErrorMsg('กรุณาระบุชื่อวัตถุดิบหรืออุปกรณ์');
            return;
        }
        if (!purchaseUnit.trim() || !baseUnit.trim()) {
            setErrorMsg('กรุณาระบุหน่วยซื้อและหน่วยใช้ให้ครบ');
            return;
        }
        if (!Number.isFinite(purchaseQty) || purchaseQty <= 0) {
            setErrorMsg('ปริมาณที่ซื้อต้องมากกว่า 0');
            return;
        }
        if (!Number.isFinite(conversionFactor) || conversionFactor <= 0) {
            setErrorMsg('ตัวคูณแปลงหน่วยต้องมากกว่า 0');
            return;
        }
        if (!Number.isFinite(purchasePrice) || purchasePrice < 0) {
            setErrorMsg('ราคาซื้อต้องไม่ติดลบ');
            return;
        }

        setIsSaving(true);
        setErrorMsg(null);
        try {
            const payload: NewCostIngredientInput = {
                categoryId: categoryId || null,
                name: name.trim(),
                purchaseQty,
                purchaseUnit: purchaseUnit.trim(),
                baseUnit: baseUnit.trim(),
                conversionFactor,
                purchasePrice,
                isPinned,
                note: note.trim() || undefined
            };

            if (editingIngredient) {
                await onSave({ id: editingIngredient.id, updates: payload });
            } else {
                await onSave(payload);
            }
            onClose();
        } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : 'บันทึกข้อมูลไม่สำเร็จ');
        } finally {
            setIsSaving(false);
        }
    };

    if (!isOpen) return null;

    const totalBaseUnits = purchaseQty * conversionFactor;

    return (
        <div className="fixed inset-0 z-[105] flex items-end md:items-center justify-center p-0 md:p-4">
            <div
                onClick={() => {
                    if (!isSaving) onClose();
                }}
                className="fixed inset-0 bg-stone-900/45 backdrop-blur-xs"
            />
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="cost-ing-modal-title"
                className="relative w-full max-w-xl bg-[#FFFBF5] border border-[#E7DDD1] rounded-t-3xl md:rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh] z-10"
            >
                {/* Header */}
                <div className="px-6 py-4 bg-[#F6EFE6] border-b border-[#E7DDD1] flex items-center justify-between gap-3">
                    <div>
                        <h2 id="cost-ing-modal-title" className="text-lg font-bold text-[#2C1E16]">
                            {editingIngredient ? 'แก้ไขวัตถุดิบ / อุปกรณ์' : 'เพิ่มวัตถุดิบ / อุปกรณ์'}
                        </h2>
                        <p className="text-xs text-stone-500 mt-0.5">
                            กรอกราคาซื้อจริง ระบบจะแปลงเป็นต้นทุนต่อหน่วยให้อัตโนมัติ
                        </p>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setIsPinned((p) => !p)}
                            aria-pressed={isPinned}
                            aria-label="ปักหมุดวัตถุดิบที่ใช้บ่อย"
                            className={`p-2 min-w-[40px] min-h-[40px] rounded-xl border transition-colors flex items-center justify-center ${
                                isPinned
                                    ? 'bg-amber-100 border-amber-300 text-amber-600'
                                    : 'bg-white border-[#E7DDD1] text-stone-400 hover:text-amber-500'
                            }`}
                            title="ปักหมุดไว้บนสุด"
                        >
                            <Star size={18} className={isPinned ? 'fill-amber-500' : ''} />
                        </button>
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={isSaving}
                            aria-label="ปิดหน้าต่าง"
                            className="p-2 min-w-[40px] min-h-[40px] rounded-full bg-white border border-[#E7DDD1] text-[#2C1E16] hover:bg-stone-50 flex items-center justify-center"
                        >
                            <X size={18} />
                        </button>
                    </div>
                </div>

                {/* Body */}
                <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
                    <div className="p-5 md:p-6 overflow-y-auto space-y-4">
                        {errorMsg && (
                            <div className="bg-rose-50 border border-rose-200 text-[#BE123C] p-3 rounded-xl text-xs font-medium flex items-center gap-2">
                                <AlertCircle size={15} className="shrink-0" />
                                <span>{errorMsg}</span>
                            </div>
                        )}

                        {/* Category */}
                        <div>
                            <div className="flex items-center justify-between mb-1">
                                <label className="text-xs font-bold text-[#2C1E16]">หมวดหมู่</label>
                                <button
                                    type="button"
                                    onClick={() => setShowNewCatInput((s) => !s)}
                                    className="text-xs font-semibold text-[#B45309] hover:underline inline-flex items-center gap-1"
                                >
                                    <Plus size={13} />
                                    {showNewCatInput ? 'ปิดช่องเพิ่มหมวด' : 'เพิ่มหมวดหมู่'}
                                </button>
                            </div>
                            {showNewCatInput && (
                                <div className="flex gap-2 mb-2">
                                    <input
                                        type="text"
                                        value={newCatName}
                                        onChange={(e) => setNewCatName(e.target.value)}
                                        placeholder="เช่น แป้ง, นม/วิปครีม, บรรจุภัณฑ์"
                                        className="flex-1 px-3 py-2 bg-white border border-[#E7DDD1] rounded-xl text-sm outline-none focus:border-[#B45309]"
                                    />
                                    <button
                                        type="button"
                                        onClick={handleCreateCategory}
                                        disabled={isAddingCat || !newCatName.trim()}
                                        className="px-3.5 py-2 bg-[#B45309] text-white rounded-xl text-xs font-bold hover:bg-amber-800 disabled:opacity-50 inline-flex items-center gap-1"
                                    >
                                        <Check size={14} />
                                        เพิ่ม
                                    </button>
                                </div>
                            )}
                            <select
                                value={categoryId}
                                onChange={(e) => setCategoryId(e.target.value)}
                                className="w-full px-3.5 py-2.5 bg-white border border-[#E7DDD1] rounded-xl text-sm text-[#2C1E16] focus:border-[#B45309] outline-none"
                            >
                                <option value="">-- ไม่ระบุหมวดหมู่ --</option>
                                {categories.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        {/* Ingredient Name */}
                        <div>
                            <label className="block text-xs font-bold text-[#2C1E16] mb-1">
                                ชื่อวัตถุดิบ หรือ อุปกรณ์ <span className="text-[#BE123C]">*</span>
                            </label>
                            <input
                                type="text"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="เช่น แป้งเค้กพัดโบก, วิปครีม Rich, กล่องเบเกอรี่ E1"
                                className="w-full px-3.5 py-2.5 bg-white border border-[#E7DDD1] rounded-xl text-sm text-[#2C1E16] focus:border-[#B45309] outline-none"
                            />
                        </div>

                        {/* Purchase Qty + Unit + Price */}
                        <div className="bg-white p-4 rounded-2xl border border-[#E7DDD1] space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-bold text-[#2C1E16]">
                                    ข้อมูลการซื้อจริง &amp; ตัวแปลงหน่วย
                                </span>
                                <span className="text-[11px] text-stone-500">
                                    แนะนำหน่วยใช้เล็กที่สุด เช่น กรัม, มล., ฟอง, ชิ้น
                                </span>
                            </div>

                            <div className="flex flex-wrap gap-1.5">
                                {PURCHASE_UNIT_OPTIONS.map((u) => (
                                    <button
                                        key={u}
                                        type="button"
                                        onClick={() => handlePurchaseUnitSelect(u)}
                                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                                            purchaseUnit === u
                                                ? 'bg-[#F6EFE6] border-[#B45309] text-[#B45309]'
                                                : 'bg-[#FFFBF5] border-[#E7DDD1] text-stone-600 hover:bg-stone-100'
                                        }`}
                                    >
                                        {u}
                                    </button>
                                ))}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div>
                                    <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                                        ปริมาณที่ซื้อ *
                                    </label>
                                    <NumberInput
                                        value={purchaseQty}
                                        allowDecimals
                                        min={0}
                                        onChange={setPurchaseQty}
                                        className="w-full px-3 py-2 bg-[#FFFBF5] border border-[#E7DDD1] rounded-xl text-sm font-bold text-[#2C1E16] tabular-nums focus:bg-white focus:border-[#B45309] outline-none"
                                    />
                                </div>
                                <div>
                                    <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                                        หน่วยที่ซื้อ *
                                    </label>
                                    <input
                                        type="text"
                                        value={purchaseUnit}
                                        onChange={(e) => setPurchaseUnit(e.target.value)}
                                        placeholder="กก. / แผง / กรัม"
                                        className="w-full px-3 py-2 bg-[#FFFBF5] border border-[#E7DDD1] rounded-xl text-sm font-semibold text-[#2C1E16] focus:bg-white focus:border-[#B45309] outline-none"
                                    />
                                </div>
                                <div>
                                    <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                                        ราคาซื้อรวม (บาท) *
                                    </label>
                                    <NumberInput
                                        value={purchasePrice}
                                        allowDecimals
                                        min={0}
                                        onChange={setPurchasePrice}
                                        className="w-full px-3 py-2 bg-[#FFFBF5] border border-[#E7DDD1] rounded-xl text-sm font-bold text-[#2C1E16] tabular-nums focus:bg-white focus:border-[#B45309] outline-none"
                                    />
                                </div>
                            </div>

                            {/* Base Unit Conversion Row */}
                            <div className="pt-2.5 border-t border-dashed border-[#E7DDD1] grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                                <div>
                                    <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                                        1 {purchaseUnit || 'หน่วยซื้อ'} เท่ากับกี่หน่วยใช้จริง
                                    </label>
                                    <NumberInput
                                        value={conversionFactor}
                                        allowDecimals
                                        min={0}
                                        onChange={setConversionFactor}
                                        className="w-full px-3 py-2 bg-[#FFFBF5] border border-[#E7DDD1] rounded-xl text-sm font-bold text-[#2C1E16] tabular-nums focus:bg-white focus:border-[#B45309] outline-none"
                                    />
                                </div>
                                <div>
                                    <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                                        หน่วยใช้จริงในสูตร (Base Unit) *
                                    </label>
                                    <input
                                        type="text"
                                        value={baseUnit}
                                        onChange={(e) => setBaseUnit(e.target.value)}
                                        placeholder="กรัม / มล. / ฟอง / ชิ้น"
                                        className="w-full px-3 py-2 bg-[#FFFBF5] border border-[#E7DDD1] rounded-xl text-sm font-semibold text-[#2C1E16] focus:bg-white focus:border-[#B45309] outline-none"
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Live Base Cost Preview */}
                        <div className="bg-[#F6EFE6] border border-[#E7DDD1] rounded-2xl p-4 flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5">
                                <div className="w-9 h-9 rounded-xl bg-white border border-[#E7DDD1] flex items-center justify-center text-[#B45309]">
                                    <Calculator size={18} />
                                </div>
                                <div>
                                    <p className="text-xs font-bold text-[#2C1E16]">ราคาต่อหน่วยใช้จริง</p>
                                    <p className="text-[11px] text-stone-500 tabular-nums">
                                        {purchaseQty} {purchaseUnit} = {totalBaseUnits.toLocaleString()} {baseUnit}
                                    </p>
                                </div>
                            </div>
                            <div className="text-right tabular-nums">
                                <p className="text-lg font-extrabold text-[#047857]">
                                    ฿{previewBaseCost.toFixed(previewBaseCost < 1 ? 4 : 2).replace(/\.?0+$/, (m) => (m === '.' ? '' : m))}
                                    <span className="text-xs font-semibold text-stone-600 ml-1">
                                        / {baseUnit || 'หน่วย'}
                                    </span>
                                </p>
                            </div>
                        </div>

                        {/* Ripple Price Impact Warning */}
                        {rippleImpacts.length > 0 && (
                            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 space-y-1.5 text-xs">
                                <div className="font-bold text-amber-900 flex items-center gap-1.5">
                                    <TrendingUp size={15} className="text-[#B45309]" />
                                    <span>
                                        พบ {rippleImpacts.length} สูตรที่จะอัปเดตต้นทุนตามทันที
                                    </span>
                                </div>
                                <div className="space-y-1 max-h-28 overflow-y-auto tabular-nums">
                                    {rippleImpacts.map((imp) => (
                                        <div key={imp.recipeId} className="flex justify-between text-amber-900">
                                            <span className="truncate pr-2">• {imp.recipeName}</span>
                                            <span className="font-semibold shrink-0">
                                                ฿{imp.oldCostPerUnit.toFixed(2)} → ฿{imp.newCostPerUnit.toFixed(2)} (
                                                {imp.deltaPerUnit >= 0 ? '+' : ''}
                                                {imp.deltaPerUnit.toFixed(2)})
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Note */}
                        <div>
                            <label className="block text-xs font-bold text-[#2C1E16] mb-1">
                                หมายเหตุ (ถ้ามี)
                            </label>
                            <input
                                type="text"
                                value={note}
                                onChange={(e) => setNote(e.target.value)}
                                placeholder="เช่น ร้านที่ซื้อประจำ / ยี่ห้อที่ใช้"
                                className="w-full px-3.5 py-2 bg-white border border-[#E7DDD1] rounded-xl text-sm text-[#2C1E16] focus:border-[#B45309] outline-none"
                            />
                        </div>
                    </div>

                    {/* Footer */}
                    <div className="px-6 py-4 bg-[#F6EFE6] border-t border-[#E7DDD1] flex justify-end gap-3">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={isSaving}
                            className="px-5 py-2.5 min-h-[42px] rounded-xl font-bold text-stone-600 hover:bg-white transition-colors text-sm"
                        >
                            ยกเลิก
                        </button>
                        <button
                            type="submit"
                            disabled={isSaving}
                            className="inline-flex items-center gap-2 px-6 py-2.5 min-h-[42px] rounded-xl font-bold bg-[#B45309] text-white hover:bg-amber-800 transition-colors text-sm disabled:opacity-60"
                        >
                            {isSaving ? (
                                <>
                                    <Loader2 size={16} className="animate-spin" />
                                    กำลังบันทึก...
                                </>
                            ) : editingIngredient ? (
                                'บันทึกการแก้ไข'
                            ) : (
                                'เพิ่มวัตถุดิบ'
                            )}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};
