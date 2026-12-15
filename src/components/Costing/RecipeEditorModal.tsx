import React, { useEffect, useMemo, useState } from 'react';
import {
    X,
    Plus,
    Trash2,
    Search,
    Star,
    Layers,
    AlertCircle,
    AlertTriangle,
    Loader2,
    Check
} from 'lucide-react';
import { NumberInput } from '@/src/components/ui/NumberInput';
import {
    CostCategory,
    CostIngredient,
    CostRecipe,
    CostRecipeItem,
    OverheadMode,
    PricingMode
} from '@/src/lib/costing/costingTypes';
import {
    calculateRecipeCost,
    getCompatibleUnits,
    getIngredientBaseCostPerUnit,
    wouldCreateCycle
} from '@/src/lib/costing/costingEngine';
import { NewCostRecipeInput, UpdateCostRecipeInput } from '@/src/lib/costing/costingStore';

interface RecipeEditorModalProps {
    isOpen: boolean;
    editingRecipe: CostRecipe | null;
    categories: CostCategory[];
    ingredients: CostIngredient[];
    allRecipes: CostRecipe[];
    onClose: () => void;
    onAddCategory: (name: string) => Promise<CostCategory>;
    onSave: (
        data: NewCostRecipeInput | { id: string; updates: UpdateCostRecipeInput }
    ) => Promise<void>;
}

const YIELD_UNITS = ['ชิ้น', 'กล่อง', 'ถาด', 'ปอนด์', 'แก้ว', 'กรัม', 'มล.', 'สูตร'];

export const RecipeEditorModal: React.FC<RecipeEditorModalProps> = ({
    isOpen,
    editingRecipe,
    categories,
    ingredients,
    allRecipes,
    onClose,
    onAddCategory,
    onSave
}) => {
    const [name, setName] = useState('');
    const [categoryId, setCategoryId] = useState('');
    const [yieldQty, setYieldQty] = useState<number>(1);
    const [yieldUnit, setYieldUnit] = useState<string>('ชิ้น');
    const [isSubRecipe, setIsSubRecipe] = useState(false);
    const [overheadMode, setOverheadMode] = useState<OverheadMode>('percent');
    const [overheadValue, setOverheadValue] = useState<number>(0);
    const [pricingMode, setPricingMode] = useState<PricingMode>('target_margin');
    const [targetMarginPercent, setTargetMarginPercent] = useState<number>(50);
    const [sellingPrice, setSellingPrice] = useState<number>(0);
    const [note, setNote] = useState('');
    const [items, setItems] = useState<CostRecipeItem[]>([]);

    const [showNewCat, setShowNewCat] = useState(false);
    const [newCatName, setNewCatName] = useState('');
    const [isAddingCat, setIsAddingCat] = useState(false);

    const [showPicker, setShowPicker] = useState(false);
    const [pickerSearch, setPickerSearch] = useState('');
    const [pickerTab, setPickerTab] = useState<'ingredients' | 'sub_recipes'>('ingredients');

    const [isSaving, setIsSaving] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    useEffect(() => {
        if (!isOpen) return;
        if (editingRecipe) {
            setName(editingRecipe.name);
            setCategoryId(editingRecipe.categoryId ?? '');
            setYieldQty(editingRecipe.yieldQty);
            setYieldUnit(editingRecipe.yieldUnit || 'ชิ้น');
            setIsSubRecipe(editingRecipe.isSubRecipe);
            setOverheadMode(editingRecipe.overheadMode);
            setOverheadValue(editingRecipe.overheadValue);
            setPricingMode(editingRecipe.pricingMode);
            setTargetMarginPercent(editingRecipe.targetMarginPercent);
            setSellingPrice(editingRecipe.sellingPrice);
            setNote(editingRecipe.note ?? '');
            setItems(editingRecipe.items.map((item) => ({ ...item })));
        } else {
            setName('');
            setCategoryId('');
            setYieldQty(1);
            setYieldUnit('ชิ้น');
            setIsSubRecipe(false);
            setOverheadMode('percent');
            setOverheadValue(0);
            setPricingMode('target_margin');
            setTargetMarginPercent(50);
            setSellingPrice(0);
            setNote('');
            setItems([]);
        }
        setShowNewCat(false);
        setNewCatName('');
        setShowPicker(false);
        setPickerSearch('');
        setPickerTab('ingredients');
        setErrorMsg(null);
    }, [isOpen, editingRecipe]);

    useEffect(() => {
        if (!isOpen) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && !isSaving) onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [isOpen, isSaving, onClose]);

    const ingredientsMap = useMemo(
        () => new Map(ingredients.map((i) => [i.id, i])),
        [ingredients]
    );
    const recipesMap = useMemo(
        () => new Map(allRecipes.map((r) => [r.id, r])),
        [allRecipes]
    );

    const liveDraftRecipe: CostRecipe = useMemo(
        () => ({
            id: editingRecipe?.id ?? 'draft-recipe',
            categoryId: categoryId || null,
            name: name || 'สูตรใหม่',
            yieldQty: yieldQty > 0 ? yieldQty : 1,
            yieldUnit: yieldUnit || 'ชิ้น',
            isSubRecipe,
            overheadMode,
            overheadValue,
            pricingMode,
            targetMarginPercent,
            sellingPrice,
            note,
            items,
            createdAt: '',
            updatedAt: ''
        }),
        [
            editingRecipe?.id,
            categoryId,
            name,
            yieldQty,
            yieldUnit,
            isSubRecipe,
            overheadMode,
            overheadValue,
            pricingMode,
            targetMarginPercent,
            sellingPrice,
            note,
            items
        ]
    );

    const breakdown = useMemo(
        () => calculateRecipeCost(liveDraftRecipe, ingredientsMap, recipesMap),
        [liveDraftRecipe, ingredientsMap, recipesMap]
    );

    const filteredPickerIngredients = useMemo(() => {
        const q = pickerSearch.trim().toLowerCase();
        const sorted = [...ingredients].sort((a, b) => {
            if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
            return a.name.localeCompare(b.name, 'th');
        });
        if (!q) return sorted;
        return sorted.filter((i) => i.name.toLowerCase().includes(q));
    }, [ingredients, pickerSearch]);

    const subRecipeCandidates = useMemo(() => {
        const q = pickerSearch.trim().toLowerCase();
        return allRecipes
            .filter((r) => r.id !== editingRecipe?.id)
            .sort((a, b) => {
                if (a.isSubRecipe !== b.isSubRecipe) return a.isSubRecipe ? -1 : 1;
                return a.name.localeCompare(b.name, 'th');
            })
            .filter((r) => !q || r.name.toLowerCase().includes(q));
    }, [allRecipes, editingRecipe?.id, pickerSearch]);

    const handleAddIngredientItem = (ing: CostIngredient) => {
        setItems((prev) => [
            ...prev,
            {
                id: crypto.randomUUID(),
                itemType: 'ingredient',
                refId: ing.id,
                qty: 0,
                unit: ing.baseUnit
            }
        ]);
        setShowPicker(false);
    };

    const handleAddSubRecipeItem = (sub: CostRecipe) => {
        if (wouldCreateCycle(editingRecipe?.id ?? null, sub.id, recipesMap)) {
            return;
        }
        setItems((prev) => [
            ...prev,
            {
                id: crypto.randomUUID(),
                itemType: 'sub_recipe',
                refId: sub.id,
                qty: 1,
                unit: sub.yieldUnit
            }
        ]);
        setShowPicker(false);
    };

    const handleItemQtyChange = (itemId: string, qty: number) => {
        setItems((prev) => prev.map((it) => (it.id === itemId ? { ...it, qty } : it)));
    };

    const handleItemUnitChange = (itemId: string, unit: string) => {
        setItems((prev) => prev.map((it) => (it.id === itemId ? { ...it, unit } : it)));
    };

    const handleRemoveItem = (itemId: string) => {
        setItems((prev) => prev.filter((it) => it.id !== itemId));
    };

    const handleCreateCategory = async () => {
        const trimmed = newCatName.trim();
        if (!trimmed || isAddingCat) return;
        setIsAddingCat(true);
        try {
            const created = await onAddCategory(trimmed);
            setCategoryId(created.id);
            setNewCatName('');
            setShowNewCat(false);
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
            setErrorMsg('กรุณาระบุชื่อสูตร');
            return;
        }
        if (!Number.isFinite(yieldQty) || yieldQty <= 0) {
            setErrorMsg('จำนวนที่ได้ต่อสูตรต้องมากกว่า 0');
            return;
        }
        if (breakdown.hasCycleError) {
            setErrorMsg('พบการอ้างอิงสูตรย่อยวนซ้ำ กรุณานำรายการที่วนซ้ำออกก่อน');
            return;
        }

        setIsSaving(true);
        setErrorMsg(null);
        try {
            const payload: NewCostRecipeInput = {
                categoryId: categoryId || null,
                name: name.trim(),
                yieldQty,
                yieldUnit: yieldUnit.trim() || 'ชิ้น',
                isSubRecipe,
                overheadMode,
                overheadValue,
                pricingMode,
                targetMarginPercent: Math.min(Math.max(targetMarginPercent, 0), 99.9),
                sellingPrice,
                note: note.trim() || undefined,
                items
            };

            if (editingRecipe) {
                await onSave({ id: editingRecipe.id, updates: payload });
            } else {
                await onSave(payload);
            }
            onClose();
        } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : 'บันทึกสูตรไม่สำเร็จ');
        } finally {
            setIsSaving(false);
        }
    };

    if (!isOpen) return null;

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
                aria-labelledby="cost-recipe-editor-title"
                className="relative w-full max-w-3xl bg-[#FFFBF5] border border-[#E7DDD1] rounded-t-3xl md:rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[94dvh] z-10"
            >
                {/* Header */}
                <div className="px-6 py-4 bg-[#F6EFE6] border-b border-[#E7DDD1] flex items-center justify-between gap-3 shrink-0">
                    <div>
                        <h2 id="cost-recipe-editor-title" className="text-lg font-bold text-[#2C1E16]">
                            {editingRecipe ? 'แก้ไขสูตรคำนวณต้นทุน' : 'สร้างสูตรคำนวณต้นทุนใหม่'}
                        </h2>
                        <p className="text-xs text-stone-500 mt-0.5">
                            ประกอบวัตถุดิบ/สูตรย่อย กำหนดค่าแฝง และตั้งราคาขายที่ต้องการ
                        </p>
                    </div>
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

                {/* Form */}
                <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
                    <div className="p-5 md:p-6 overflow-y-auto flex-1 space-y-5">
                        {errorMsg && (
                            <div className="bg-rose-50 border border-rose-200 text-[#BE123C] p-3 rounded-xl text-xs font-semibold flex items-center gap-2">
                                <AlertCircle size={15} className="shrink-0" />
                                <span>{errorMsg}</span>
                            </div>
                        )}

                        {/* Basic Info */}
                        <div className="bg-white p-4 rounded-2xl border border-[#E7DDD1] space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-bold text-[#2C1E16] mb-1">
                                        ชื่อสูตรอาหาร / ขนม <span className="text-[#BE123C]">*</span>
                                    </label>
                                    <input
                                        type="text"
                                        value={name}
                                        onChange={(e) => setName(e.target.value)}
                                        placeholder="เช่น ทาร์ตไข่สไตล์มาเก๊า, ครีมคัสตาร์ด"
                                        className="w-full px-3.5 py-2.5 bg-[#FFFBF5] border border-[#E7DDD1] rounded-xl text-sm font-medium text-[#2C1E16] focus:bg-white focus:border-[#B45309] outline-none"
                                    />
                                </div>

                                <div>
                                    <div className="flex items-center justify-between mb-1">
                                        <label className="text-xs font-bold text-[#2C1E16]">หมวดหมู่สูตร</label>
                                        <button
                                            type="button"
                                            onClick={() => setShowNewCat((s) => !s)}
                                            className="text-xs font-semibold text-[#B45309] hover:underline inline-flex items-center gap-1"
                                        >
                                            <Plus size={12} />
                                            เพิ่มหมวดหมู่
                                        </button>
                                    </div>
                                    {showNewCat && (
                                        <div className="flex gap-1.5 mb-2">
                                            <input
                                                type="text"
                                                value={newCatName}
                                                onChange={(e) => setNewCatName(e.target.value)}
                                                placeholder="ชื่อหมวดสูตร..."
                                                className="flex-1 px-3 py-1.5 bg-[#FFFBF5] border border-[#E7DDD1] rounded-lg text-xs outline-none focus:border-[#B45309]"
                                            />
                                            <button
                                                type="button"
                                                onClick={handleCreateCategory}
                                                disabled={isAddingCat || !newCatName.trim()}
                                                className="px-3 py-1.5 bg-[#B45309] text-white rounded-lg text-xs font-bold inline-flex items-center gap-1"
                                            >
                                                <Check size={12} />
                                                เพิ่ม
                                            </button>
                                        </div>
                                    )}
                                    <select
                                        value={categoryId}
                                        onChange={(e) => setCategoryId(e.target.value)}
                                        className="w-full px-3.5 py-2.5 bg-[#FFFBF5] border border-[#E7DDD1] rounded-xl text-sm text-[#2C1E16] focus:bg-white focus:border-[#B45309] outline-none"
                                    >
                                        <option value="">-- ไม่ระบุหมวดหมู่ --</option>
                                        {categories.map((c) => (
                                            <option key={c.id} value={c.id}>
                                                {c.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                                <div>
                                    <label className="block text-xs font-bold text-[#2C1E16] mb-1">
                                        ทำได้ทั้งหมด (Yield) *
                                    </label>
                                    <NumberInput
                                        value={yieldQty}
                                        allowDecimals
                                        min={0}
                                        onChange={setYieldQty}
                                        className="w-full px-3.5 py-2 bg-[#FFFBF5] border border-[#E7DDD1] rounded-xl text-sm font-bold text-[#2C1E16] tabular-nums focus:bg-white focus:border-[#B45309] outline-none"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-[#2C1E16] mb-1">
                                        หน่วยผลผลิต
                                    </label>
                                    <input
                                        type="text"
                                        list="costing-yield-units"
                                        value={yieldUnit}
                                        onChange={(e) => setYieldUnit(e.target.value)}
                                        placeholder="ชิ้น / กรัม / กล่อง"
                                        className="w-full px-3.5 py-2 bg-[#FFFBF5] border border-[#E7DDD1] rounded-xl text-sm font-medium text-[#2C1E16] focus:bg-white focus:border-[#B45309] outline-none"
                                    />
                                    <datalist id="costing-yield-units">
                                        {YIELD_UNITS.map((u) => (
                                            <option key={u} value={u} />
                                        ))}
                                    </datalist>
                                </div>
                                <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[#FFFBF5] border border-[#E7DDD1] cursor-pointer select-none">
                                    <input
                                        type="checkbox"
                                        checked={isSubRecipe}
                                        onChange={(e) => setIsSubRecipe(e.target.checked)}
                                        className="w-4 h-4 accent-[#B45309] rounded"
                                    />
                                    <div>
                                        <p className="text-xs font-bold text-[#2C1E16]">ตั้งเป็นสูตรย่อย</p>
                                        <p className="text-[10px] text-stone-500">ดึงไปใส่สูตรอื่นได้</p>
                                    </div>
                                </label>
                            </div>
                        </div>

                        {/* Ingredients & Sub-Recipes Section */}
                        <div className="bg-white p-4 rounded-2xl border border-[#E7DDD1] space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <h3 className="text-sm font-bold text-[#2C1E16]">
                                        วัตถุดิบ / ส่วนผสม ({items.length} รายการ)
                                    </h3>
                                    <p className="text-[11px] text-stone-500">
                                        ใส่วัตถุดิบจากคลังหรือดึงสูตรย่อยเข้ามาคำนวณพร้อมแปลงหน่วยอัตโนมัติ
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setShowPicker((p) => !p)}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#B45309] text-white text-xs font-bold hover:bg-amber-800 transition-colors"
                                >
                                    <Plus size={15} />
                                    {showPicker ? 'ปิดตัวเลือก' : 'เพิ่มวัตถุดิบ / สูตรย่อย'}
                                </button>
                            </div>

                            {/* Picker Drawer */}
                            {showPicker && (
                                <div className="bg-[#FFFBF5] border border-[#B45309]/40 rounded-2xl p-3.5 space-y-3">
                                    <div className="flex flex-col sm:flex-row gap-2">
                                        <div className="relative flex-1">
                                            <Search
                                                size={15}
                                                className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"
                                            />
                                            <input
                                                type="text"
                                                value={pickerSearch}
                                                onChange={(e) => setPickerSearch(e.target.value)}
                                                placeholder="พิมพ์ชื่อวัตถุดิบหรือสูตรย่อย..."
                                                className="w-full pl-8 pr-3 py-2 bg-white border border-[#E7DDD1] rounded-xl text-xs outline-none focus:border-[#B45309]"
                                            />
                                        </div>
                                        <div className="flex gap-1 bg-[#F6EFE6] p-1 rounded-xl border border-[#E7DDD1]">
                                            <button
                                                type="button"
                                                onClick={() => setPickerTab('ingredients')}
                                                className={`px-3 py-1 rounded-lg text-xs font-bold ${
                                                    pickerTab === 'ingredients'
                                                        ? 'bg-white text-[#2C1E16] shadow-xs'
                                                        : 'text-stone-500'
                                                }`}
                                            >
                                                วัตถุดิบ ({filteredPickerIngredients.length})
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setPickerTab('sub_recipes')}
                                                className={`px-3 py-1 rounded-lg text-xs font-bold ${
                                                    pickerTab === 'sub_recipes'
                                                        ? 'bg-white text-[#2C1E16] shadow-xs'
                                                        : 'text-stone-500'
                                                }`}
                                            >
                                                สูตรย่อย ({subRecipeCandidates.length})
                                            </button>
                                        </div>
                                    </div>

                                    <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1">
                                        {pickerTab === 'ingredients' ? (
                                            filteredPickerIngredients.length > 0 ? (
                                                filteredPickerIngredients.map((ing) => {
                                                    const baseCost = getIngredientBaseCostPerUnit(ing);
                                                    return (
                                                        <button
                                                            key={ing.id}
                                                            type="button"
                                                            onClick={() => handleAddIngredientItem(ing)}
                                                            className="w-full text-left px-3 py-2 bg-white hover:bg-[#F6EFE6] rounded-xl border border-[#E7DDD1] flex items-center justify-between gap-2 transition-colors"
                                                        >
                                                            <div className="flex items-center gap-2 min-w-0">
                                                                {ing.isPinned && (
                                                                    <Star
                                                                        size={13}
                                                                        className="fill-amber-500 text-amber-500 shrink-0"
                                                                    />
                                                                )}
                                                                <span className="text-xs font-bold text-[#2C1E16] truncate">
                                                                    {ing.name}
                                                                </span>
                                                            </div>
                                                            <span className="text-[11px] text-[#B45309] font-semibold shrink-0 tabular-nums">
                                                                ฿{baseCost.toFixed(baseCost < 1 ? 4 : 2)}/{ing.baseUnit}
                                                            </span>
                                                        </button>
                                                    );
                                                })
                                            ) : (
                                                <p className="text-xs text-stone-400 text-center py-4">
                                                    ไม่พบวัตถุดิบ (กรุณาเพิ่มในแท็บ "วัตถุดิบ / อุปกรณ์" ก่อน)
                                                </p>
                                            )
                                        ) : subRecipeCandidates.length > 0 ? (
                                            subRecipeCandidates.map((sub) => {
                                                const cyclic = wouldCreateCycle(
                                                    editingRecipe?.id ?? null,
                                                    sub.id,
                                                    recipesMap
                                                );
                                                return (
                                                    <button
                                                        key={sub.id}
                                                        type="button"
                                                        disabled={cyclic}
                                                        onClick={() => handleAddSubRecipeItem(sub)}
                                                        className={`w-full text-left px-3 py-2 rounded-xl border flex items-center justify-between gap-2 transition-colors ${
                                                            cyclic
                                                                ? 'bg-stone-100 border-stone-200 text-stone-400 cursor-not-allowed'
                                                                : 'bg-white hover:bg-[#F6EFE6] border-[#E7DDD1]'
                                                        }`}
                                                    >
                                                        <div className="flex items-center gap-2 min-w-0">
                                                            <Layers size={13} className="text-[#B45309] shrink-0" />
                                                            <span className="text-xs font-bold truncate">
                                                                {sub.name}
                                                            </span>
                                                            {sub.isSubRecipe && (
                                                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                                                                    สูตรย่อย
                                                                </span>
                                                            )}
                                                        </div>
                                                        <span className="text-[11px] shrink-0">
                                                            {cyclic ? 'ซ้อนวนซ้ำไม่ได้' : `${sub.yieldQty} ${sub.yieldUnit}`}
                                                        </span>
                                                    </button>
                                                );
                                            })
                                        ) : (
                                            <p className="text-xs text-stone-400 text-center py-4">
                                                ยังไม่มีสูตรอื่นให้เลือกเป็นสูตรย่อย
                                            </p>
                                        )}
                                    </div>
                                </div>
                            )}

                            {/* Added Items Table/List */}
                            {items.length === 0 ? (
                                <div className="text-center py-6 text-stone-400 border border-dashed border-[#E7DDD1] rounded-xl text-xs">
                                    ยังไม่มีส่วนผสม กด "+ เพิ่มวัตถุดิบ / สูตรย่อย" ด้านบน
                                </div>
                            ) : (
                                <div className="space-y-2">
                                    {items.map((item) => {
                                        const resolved = breakdown.items.find((r) => r.id === item.id);
                                        const ing =
                                            item.itemType === 'ingredient'
                                                ? ingredientsMap.get(item.refId)
                                                : undefined;
                                        const sub =
                                            item.itemType === 'sub_recipe'
                                                ? recipesMap.get(item.refId)
                                                : undefined;

                                        const unitOptions = ing
                                            ? getCompatibleUnits(ing.baseUnit, ing.purchaseUnit)
                                            : sub
                                              ? getCompatibleUnits(sub.yieldUnit)
                                              : [item.unit || 'หน่วย'];

                                        if (item.unit && !unitOptions.includes(item.unit)) {
                                            unitOptions.push(item.unit);
                                        }

                                        return (
                                            <div
                                                key={item.id}
                                                className="p-3 bg-[#FFFBF5] border border-[#E7DDD1] rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                                            >
                                                <div className="min-w-0 flex-1">
                                                    <div className="flex items-center gap-1.5">
                                                        {item.itemType === 'sub_recipe' && (
                                                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold">
                                                                สูตรย่อย
                                                            </span>
                                                        )}
                                                        <span className="font-bold text-xs text-[#2C1E16] truncate">
                                                            {resolved?.name || 'ไม่พบรายการ'}
                                                        </span>
                                                    </div>
                                                    {resolved?.unitMismatch && (
                                                        <p className="text-[11px] text-[#BE123C] mt-0.5 flex items-center gap-1">
                                                            <AlertTriangle size={12} />
                                                            หน่วย "{item.unit}" แปลงเป็นหน่วยพื้นฐานไม่ได้
                                                        </p>
                                                    )}
                                                </div>

                                                <div className="flex items-center gap-2">
                                                    <NumberInput
                                                        value={item.qty}
                                                        allowDecimals
                                                        min={0}
                                                        onChange={(val) => handleItemQtyChange(item.id, val)}
                                                        className="w-24 px-2.5 py-1.5 bg-white border border-[#E7DDD1] rounded-lg text-xs font-bold text-center tabular-nums focus:border-[#B45309] outline-none"
                                                        placeholder="จำนวน"
                                                    />
                                                    <select
                                                        value={item.unit}
                                                        onChange={(e) => handleItemUnitChange(item.id, e.target.value)}
                                                        className="px-2 py-1.5 bg-white border border-[#E7DDD1] rounded-lg text-xs font-medium text-[#2C1E16] outline-none"
                                                    >
                                                        {unitOptions.map((u) => (
                                                            <option key={u} value={u}>
                                                                {u}
                                                            </option>
                                                        ))}
                                                    </select>
                                                    <div className="w-24 text-right text-xs font-bold text-[#047857] tabular-nums">
                                                        ฿{(resolved?.lineCost ?? 0).toFixed(2)}
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRemoveItem(item.id)}
                                                        aria-label="ลบส่วนผสม"
                                                        className="p-1.5 text-stone-400 hover:text-[#BE123C] rounded-lg"
                                                    >
                                                        <Trash2 size={15} />
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        {/* Overhead & 2-Way Pricing Simulator */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {/* Overhead */}
                            <div className="bg-white p-4 rounded-2xl border border-[#E7DDD1] space-y-3">
                                <h3 className="text-xs font-bold text-[#2C1E16]">
                                    ค่าใช้จ่ายแฝง (ค่าน้ำ ไฟ แก๊ส ค่าแรง บรรจุภัณฑ์)
                                </h3>
                                <div className="grid grid-cols-2 gap-1.5 bg-[#F6EFE6] p-1 rounded-xl border border-[#E7DDD1]">
                                    <button
                                        type="button"
                                        onClick={() => setOverheadMode('percent')}
                                        className={`py-1.5 rounded-lg text-xs font-bold transition-colors ${
                                            overheadMode === 'percent'
                                                ? 'bg-white text-[#2C1E16] shadow-xs'
                                                : 'text-stone-500'
                                        }`}
                                    >
                                        คิดเป็น % (เริ่มที่ 0%)
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setOverheadMode('fixed')}
                                        className={`py-1.5 rounded-lg text-xs font-bold transition-colors ${
                                            overheadMode === 'fixed'
                                                ? 'bg-white text-[#2C1E16] shadow-xs'
                                                : 'text-stone-500'
                                        }`}
                                    >
                                        ใส่เป็น บาท / สูตร
                                    </button>
                                </div>

                                <div className="flex items-center gap-2">
                                    <NumberInput
                                        value={overheadValue}
                                        allowDecimals
                                        min={0}
                                        onChange={setOverheadValue}
                                        className="flex-1 px-3 py-2 bg-[#FFFBF5] border border-[#E7DDD1] rounded-xl text-sm font-bold text-[#2C1E16] tabular-nums focus:bg-white focus:border-[#B45309] outline-none"
                                    />
                                    <span className="text-xs font-bold text-stone-600 w-14">
                                        {overheadMode === 'percent' ? '%' : 'บาท'}
                                    </span>
                                </div>
                                <p className="text-[11px] text-stone-500 tabular-nums">
                                    ค่าแฝงคำนวณได้: <strong className="text-[#2C1E16]">฿{breakdown.overheadCost.toFixed(2)}</strong> / สูตร
                                </p>
                            </div>

                            {/* 2-Way Pricing */}
                            <div className="bg-white p-4 rounded-2xl border border-[#E7DDD1] space-y-3">
                                <h3 className="text-xs font-bold text-[#2C1E16]">
                                    ตั้งราคาขาย &amp; เป้าหมายกำไร (2 ทาง)
                                </h3>
                                <div className="grid grid-cols-2 gap-1.5 bg-[#F6EFE6] p-1 rounded-xl border border-[#E7DDD1]">
                                    <button
                                        type="button"
                                        onClick={() => setPricingMode('target_margin')}
                                        className={`py-1.5 rounded-lg text-xs font-bold transition-colors ${
                                            pricingMode === 'target_margin'
                                                ? 'bg-white text-[#2C1E16] shadow-xs'
                                                : 'text-stone-500'
                                        }`}
                                    >
                                        ตั้งจาก % กำไรเป้าหมาย
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setPricingMode('selling_price')}
                                        className={`py-1.5 rounded-lg text-xs font-bold transition-colors ${
                                            pricingMode === 'selling_price'
                                                ? 'bg-white text-[#2C1E16] shadow-xs'
                                                : 'text-stone-500'
                                        }`}
                                    >
                                        พิมพ์ราคาขายจริง
                                    </button>
                                </div>

                                {pricingMode === 'target_margin' ? (
                                    <div className="space-y-1.5">
                                        <div className="flex items-center gap-2">
                                            <NumberInput
                                                value={targetMarginPercent}
                                                allowDecimals
                                                min={0}
                                                max={99}
                                                onChange={(v) => setTargetMarginPercent(Math.min(v, 99))}
                                                className="flex-1 px-3 py-2 bg-[#FFFBF5] border border-[#E7DDD1] rounded-xl text-sm font-bold text-[#2C1E16] tabular-nums focus:bg-white focus:border-[#B45309] outline-none"
                                            />
                                            <span className="text-xs font-bold text-stone-600 w-16">% Margin</span>
                                        </div>
                                        <p className="text-[11px] text-[#047857] font-semibold tabular-nums">
                                            ราคาขายแนะนำ: ฿{breakdown.recommendedPrice.toFixed(2)} / {yieldUnit || 'ชิ้น'}
                                        </p>
                                    </div>
                                ) : (
                                    <div className="space-y-1.5">
                                        <div className="flex items-center gap-2">
                                            <NumberInput
                                                value={sellingPrice}
                                                allowDecimals
                                                min={0}
                                                onChange={setSellingPrice}
                                                className="flex-1 px-3 py-2 bg-[#FFFBF5] border border-[#E7DDD1] rounded-xl text-sm font-bold text-[#2C1E16] tabular-nums focus:bg-white focus:border-[#B45309] outline-none"
                                            />
                                            <span className="text-xs font-bold text-stone-600 w-16">
                                                บาท/{yieldUnit || 'ชิ้น'}
                                            </span>
                                        </div>
                                        <p
                                            className={`text-[11px] font-semibold tabular-nums ${
                                                breakdown.profitPerUnit < 0 ? 'text-[#BE123C]' : 'text-[#047857]'
                                            }`}
                                        >
                                            กำไรสุทธิ: ฿{breakdown.profitPerUnit.toFixed(2)} ({breakdown.grossMarginPercent.toFixed(1)}%)
                                        </p>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Note */}
                        <div>
                            <label className="block text-xs font-bold text-[#2C1E16] mb-1">
                                หมายเหตุ / ขั้นตอนวิธีทำ (Note)
                            </label>
                            <textarea
                                value={note}
                                onChange={(e) => setNote(e.target.value)}
                                rows={3}
                                placeholder="เช่น อุณหภูมิเตาอบ 180°C เวลา 25 นาที หรือแหล่งซื้อบรรจุภัณฑ์..."
                                className="w-full px-3.5 py-2.5 bg-white border border-[#E7DDD1] rounded-xl text-sm text-[#2C1E16] focus:border-[#B45309] outline-none"
                            />
                        </div>
                    </div>

                    {/* Sticky Live Summary Footer */}
                    <div className="px-5 md:px-6 py-3.5 bg-[#F6EFE6] border-t border-[#E7DDD1] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
                        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs tabular-nums">
                            <div>
                                <span className="text-stone-500">ต้นทุนรวม: </span>
                                <strong className="text-[#2C1E16]">฿{breakdown.totalBatchCost.toFixed(2)}</strong>
                            </div>
                            <div>
                                <span className="text-stone-500">ต้นทุน/{yieldUnit || 'ชิ้น'}: </span>
                                <strong className="text-[#B45309] text-sm">฿{breakdown.costPerUnit.toFixed(2)}</strong>
                            </div>
                            <div>
                                <span className="text-stone-500">กำไร/{yieldUnit || 'ชิ้น'}: </span>
                                <strong className={breakdown.profitPerUnit < 0 ? 'text-[#BE123C]' : 'text-[#047857]'}>
                                    ฿{breakdown.profitPerUnit.toFixed(2)} ({breakdown.grossMarginPercent.toFixed(0)}%)
                                </strong>
                            </div>
                        </div>

                        <div className="flex justify-end gap-2.5">
                            <button
                                type="button"
                                onClick={onClose}
                                disabled={isSaving}
                                className="px-4 py-2.5 min-h-[42px] rounded-xl font-bold text-stone-600 hover:bg-white text-sm"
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
                                        <Loader2 size={15} className="animate-spin" />
                                        กำลังบันทึก...
                                    </>
                                ) : editingRecipe ? (
                                    'บันทึกการแก้ไข'
                                ) : (
                                    'บันทึกสูตร'
                                )}
                            </button>
                        </div>
                    </div>
                </form>
            </div>
        </div>
    );
};
