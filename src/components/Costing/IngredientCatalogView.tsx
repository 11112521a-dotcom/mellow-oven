import React, { useMemo, useState } from 'react';
import {
    Search,
    Plus,
    Star,
    ChevronDown,
    ChevronUp,
    Edit3,
    Trash2,
    FolderPlus,
    X,
    Check,
    ShoppingBasket
} from 'lucide-react';
import { CostCategory, CostIngredient, CostRecipe } from '@/src/lib/costing/costingTypes';
import {
    findRecipesAffectedByIngredient,
    getIngredientBaseCostPerUnit
} from '@/src/lib/costing/costingEngine';

interface IngredientCatalogViewProps {
    categories: CostCategory[];
    ingredients: CostIngredient[];
    recipes: CostRecipe[];
    onAddClick: () => void;
    onEditClick: (ingredient: CostIngredient) => void;
    onTogglePin: (id: string) => Promise<void>;
    onDeleteIngredient: (id: string) => Promise<void>;
    onAddCategory: (name: string) => Promise<CostCategory>;
    onRenameCategory: (id: string, name: string) => Promise<void>;
    onDeleteCategory: (id: string) => Promise<void>;
}

export const IngredientCatalogView: React.FC<IngredientCatalogViewProps> = ({
    categories,
    ingredients,
    recipes,
    onAddClick,
    onEditClick,
    onTogglePin,
    onDeleteIngredient,
    onAddCategory,
    onRenameCategory,
    onDeleteCategory
}) => {
    const [searchQuery, setSearchQuery] = useState('');
    const [expandedCatIds, setExpandedCatIds] = useState<Set<string>>(() => new Set());
    const [showNewCatBar, setShowNewCatBar] = useState(false);
    const [newCatName, setNewCatName] = useState('');
    const [editingCatId, setEditingCatId] = useState<string | null>(null);
    const [editingCatName, setEditingCatName] = useState('');
    const [confirmDeleteIng, setConfirmDeleteIng] = useState<CostIngredient | null>(null);
    const [confirmDeleteCat, setConfirmDeleteCat] = useState<CostCategory | null>(null);

    const filtered = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return ingredients;
        return ingredients.filter(
            (ing) =>
                ing.name.toLowerCase().includes(q) ||
                ing.baseUnit.toLowerCase().includes(q) ||
                ing.purchaseUnit.toLowerCase().includes(q)
        );
    }, [ingredients, searchQuery]);

    const pinnedList = useMemo(() => filtered.filter((i) => i.isPinned), [filtered]);

    const groupedByCategory = useMemo(() => {
        const map = new Map<string, CostIngredient[]>();
        for (const cat of categories) {
            map.set(cat.id, []);
        }
        const uncategorized: CostIngredient[] = [];
        for (const ing of filtered) {
            if (ing.categoryId && map.has(ing.categoryId)) {
                map.get(ing.categoryId)?.push(ing);
            } else {
                uncategorized.push(ing);
            }
        }
        return { map, uncategorized };
    }, [categories, filtered]);

    const isSearching = searchQuery.trim().length > 0;

    const allAccordionKeys = useMemo(() => {
        const keys = categories.map((c) => c.id);
        if (groupedByCategory.uncategorized.length > 0) {
            keys.push('__uncategorized__');
        }
        return keys;
    }, [categories, groupedByCategory.uncategorized.length]);

    const areAllExpanded =
        allAccordionKeys.length > 0 && allAccordionKeys.every((id) => expandedCatIds.has(id));

    const toggleExpand = (key: string) => {
        setExpandedCatIds((prev) => {
            const next = new Set(prev);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
        });
    };

    const toggleExpandAll = () => {
        setExpandedCatIds(areAllExpanded ? new Set() : new Set(allAccordionKeys));
    };

    const handleCreateCategory = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newCatName.trim()) return;
        await onAddCategory(newCatName.trim());
        setNewCatName('');
        setShowNewCatBar(false);
    };

    const handleSaveRenameCat = async () => {
        if (!editingCatId || !editingCatName.trim()) {
            setEditingCatId(null);
            return;
        }
        await onRenameCategory(editingCatId, editingCatName.trim());
        setEditingCatId(null);
    };

    const renderIngredientRow = (ing: CostIngredient) => {
        const unitCost = getIngredientBaseCostPerUnit(ing);
        const usedInCount = findRecipesAffectedByIngredient(ing.id, recipes).length;

        return (
            <div
                key={ing.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-white rounded-2xl border border-[#E7DDD1] hover:border-[#B45309]/40 transition-colors"
            >
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-[#2C1E16] text-sm truncate">{ing.name}</span>
                        {usedInCount > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-[#047857] border border-emerald-200 text-[10px] font-semibold tabular-nums">
                                ใช้ใน {usedInCount} สูตร
                            </span>
                        )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500 mt-1 tabular-nums">
                        <span>
                            ซื้อ {ing.purchaseQty} {ing.purchaseUnit} • ฿{ing.purchasePrice.toFixed(2)}
                        </span>
                        <span className="font-bold text-[#B45309]">
                            เฉลี่ย ฿{unitCost.toFixed(unitCost < 1 ? 4 : 2).replace(/\.?0+$/, (m) => (m === '.' ? '' : m))} / {ing.baseUnit}
                        </span>
                    </div>
                </div>

                <div className="flex items-center justify-end gap-1.5 shrink-0">
                    <button
                        type="button"
                        onClick={() => onTogglePin(ing.id)}
                        aria-pressed={ing.isPinned}
                        aria-label={`ปักหมุด ${ing.name}`}
                        className={`p-2 min-w-[38px] min-h-[38px] rounded-xl border transition-colors flex items-center justify-center ${
                            ing.isPinned
                                ? 'bg-amber-50 border-amber-300 text-amber-500'
                                : 'bg-[#FFFBF5] border-[#E7DDD1] text-stone-400 hover:text-amber-500'
                        }`}
                    >
                        <Star size={16} className={ing.isPinned ? 'fill-amber-500' : ''} />
                    </button>
                    <button
                        type="button"
                        onClick={() => onEditClick(ing)}
                        aria-label={`แก้ไข ${ing.name}`}
                        className="p-2 min-w-[38px] min-h-[38px] rounded-xl bg-[#FFFBF5] border border-[#E7DDD1] text-stone-500 hover:text-[#B45309] hover:bg-[#F6EFE6] transition-colors flex items-center justify-center"
                    >
                        <Edit3 size={15} />
                    </button>
                    <button
                        type="button"
                        onClick={() => setConfirmDeleteIng(ing)}
                        aria-label={`ลบ ${ing.name}`}
                        className="p-2 min-w-[38px] min-h-[38px] rounded-xl bg-[#FFFBF5] border border-[#E7DDD1] text-stone-400 hover:text-[#BE123C] hover:bg-rose-50 transition-colors flex items-center justify-center"
                    >
                        <Trash2 size={15} />
                    </button>
                </div>
            </div>
        );
    };

    return (
        <div className="space-y-4">
            {/* Toolbar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-[#E7DDD1]">
                <div className="relative flex-1 max-w-md">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" size={16} />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="ค้นหาวัตถุดิบ / อุปกรณ์ / หน่วย..."
                        className="w-full pl-9 pr-8 py-2 bg-[#FFFBF5] border border-[#E7DDD1] rounded-xl text-sm outline-none focus:bg-white focus:border-[#B45309]"
                    />
                    {searchQuery && (
                        <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            aria-label="ล้างคำค้นหา"
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-[#2C1E16]"
                        >
                            <X size={14} />
                        </button>
                    )}
                </div>

                <div className="flex flex-wrap gap-2">
                    {categories.length > 0 && !isSearching && (
                        <button
                            type="button"
                            onClick={toggleExpandAll}
                            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl bg-white border border-[#E7DDD1] text-xs font-semibold text-stone-600 hover:bg-[#FFFBF5] hover:text-[#2C1E16] transition-colors"
                        >
                            {areAllExpanded ? (
                                <>
                                    <ChevronUp size={15} className="text-[#B45309]" />
                                    หุบทั้งหมด
                                </>
                            ) : (
                                <>
                                    <ChevronDown size={15} className="text-[#B45309]" />
                                    กางทั้งหมด
                                </>
                            )}
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => setShowNewCatBar((s) => !s)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-[#F6EFE6] border border-[#E7DDD1] text-xs font-bold text-[#2C1E16] hover:bg-amber-100/70 transition-colors"
                    >
                        <FolderPlus size={15} className="text-[#B45309]" />
                        เพิ่มหมวดหมู่
                    </button>
                    <button
                        type="button"
                        onClick={onAddClick}
                        className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl bg-[#B45309] text-white text-xs font-bold hover:bg-amber-800 transition-colors"
                    >
                        <Plus size={16} />
                        เพิ่มวัตถุดิบ / อุปกรณ์
                    </button>
                </div>
            </div>

            {/* Inline Add Category */}
            {showNewCatBar && (
                <form
                    onSubmit={handleCreateCategory}
                    className="bg-white p-3.5 rounded-2xl border border-[#E7DDD1] flex flex-col sm:flex-row gap-2 items-stretch sm:items-center"
                >
                    <input
                        type="text"
                        value={newCatName}
                        onChange={(e) => setNewCatName(e.target.value)}
                        placeholder="ชื่อหมวดหมู่วัตถุดิบใหม่ เช่น แป้ง, นม/วิปครีม, บรรจุภัณฑ์..."
                        className="flex-1 px-3.5 py-2 bg-[#FFFBF5] border border-[#E7DDD1] rounded-xl text-sm outline-none focus:border-[#B45309]"
                    />
                    <div className="flex gap-2">
                        <button
                            type="submit"
                            disabled={!newCatName.trim()}
                            className="px-4 py-2 rounded-xl bg-[#B45309] text-white text-xs font-bold hover:bg-amber-800 disabled:opacity-50"
                        >
                            บันทึกหมวดหมู่
                        </button>
                        <button
                            type="button"
                            onClick={() => setShowNewCatBar(false)}
                            className="px-3 py-2 rounded-xl bg-stone-100 text-stone-600 text-xs font-semibold"
                        >
                            ยกเลิก
                        </button>
                    </div>
                </form>
            )}

            {/* Empty State */}
            {ingredients.length === 0 ? (
                <div className="bg-white rounded-3xl border border-[#E7DDD1] p-12 text-center space-y-3">
                    <div className="w-14 h-14 mx-auto rounded-2xl bg-[#F6EFE6] border border-[#E7DDD1] flex items-center justify-center text-[#B45309]">
                        <ShoppingBasket size={28} />
                    </div>
                    <h3 className="text-base font-bold text-[#2C1E16]">ยังไม่มีวัตถุดิบหรืออุปกรณ์ในคลังคำนวณ</h3>
                    <p className="text-xs text-stone-500 max-w-md mx-auto">
                        เริ่มจากการสร้างหมวดหมู่ หรือกดเพิ่มวัตถุดิบชิ้นแรกเพื่อนำไปคำนวณต้นทุนในสูตรขนมได้ทันที
                    </p>
                    <button
                        type="button"
                        onClick={onAddClick}
                        className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#B45309] text-white text-sm font-bold hover:bg-amber-800 transition-colors"
                    >
                        <Plus size={16} />
                        เพิ่มวัตถุดิบแรก
                    </button>
                </div>
            ) : (
                <div className="space-y-4">
                    {/* Pinned Section */}
                    {pinnedList.length > 0 && (
                        <div className="bg-amber-50/60 border border-amber-200/80 rounded-2xl p-4 space-y-2.5">
                            <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                                <Star size={14} className="fill-amber-500 text-amber-500" />
                                <span>วัตถุดิบปักหมุดที่ใช้บ่อย ({pinnedList.length})</span>
                            </div>
                            <div className="space-y-2">
                                {pinnedList.map(renderIngredientRow)}
                            </div>
                        </div>
                    )}

                    {/* Category Accordions */}
                    {categories.map((cat) => {
                        const list = groupedByCategory.map.get(cat.id) ?? [];
                        if (isSearching && list.length === 0) return null;
                        const isExpanded = isSearching ? list.length > 0 : expandedCatIds.has(cat.id);

                        return (
                            <div
                                key={cat.id}
                                className="bg-[#F6EFE6]/70 border border-[#E7DDD1] rounded-2xl overflow-hidden"
                            >
                                <div className="px-4 py-3 flex items-center justify-between gap-2 bg-[#F6EFE6]">
                                    {editingCatId === cat.id ? (
                                        <div className="flex items-center gap-2 flex-1">
                                            <input
                                                type="text"
                                                value={editingCatName}
                                                onChange={(e) => setEditingCatName(e.target.value)}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Enter') handleSaveRenameCat();
                                                    if (e.key === 'Escape') setEditingCatId(null);
                                                }}
                                                autoFocus
                                                className="px-2.5 py-1 bg-white border border-[#B45309] rounded-lg text-sm font-bold outline-none"
                                            />
                                            <button
                                                type="button"
                                                onClick={handleSaveRenameCat}
                                                className="p-1.5 rounded-lg bg-[#047857] text-white"
                                                aria-label="บันทึกชื่อหมวดหมู่"
                                            >
                                                <Check size={14} />
                                            </button>
                                        </div>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={() => toggleExpand(cat.id)}
                                            aria-expanded={isExpanded}
                                            className="flex items-center gap-2 text-left flex-1 min-w-0"
                                        >
                                            {isExpanded ? (
                                                <ChevronUp size={16} className="text-[#B45309]" />
                                            ) : (
                                                <ChevronDown size={16} className="text-[#B45309]" />
                                            )}
                                            <span className="font-bold text-sm text-[#2C1E16] truncate">
                                                {cat.name}
                                            </span>
                                            <span className="px-2 py-0.5 rounded-full bg-white border border-[#E7DDD1] text-[11px] font-bold text-stone-600 tabular-nums">
                                                {list.length}
                                            </span>
                                        </button>
                                    )}

                                    <div className="flex items-center gap-1">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setEditingCatId(cat.id);
                                                setEditingCatName(cat.name);
                                            }}
                                            aria-label={`เปลี่ยนชื่อหมวด ${cat.name}`}
                                            className="p-1.5 rounded-lg text-stone-500 hover:bg-white hover:text-[#B45309]"
                                        >
                                            <Edit3 size={13} />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setConfirmDeleteCat(cat)}
                                            aria-label={`ลบหมวด ${cat.name}`}
                                            className="p-1.5 rounded-lg text-stone-400 hover:bg-white hover:text-[#BE123C]"
                                        >
                                            <Trash2 size={13} />
                                        </button>
                                    </div>
                                </div>

                                {isExpanded && (
                                    <div className="p-3 space-y-2">
                                        {list.length > 0 ? (
                                            list.map(renderIngredientRow)
                                        ) : (
                                            <p className="text-xs text-stone-500 text-center py-3">
                                                ยังไม่มีวัตถุดิบในหมวดนี้
                                            </p>
                                        )}
                                    </div>
                                )}
                            </div>
                        );
                    })}

                    {/* Uncategorized */}
                    {groupedByCategory.uncategorized.length > 0 && (() => {
                        const isUncatExpanded = isSearching || expandedCatIds.has('__uncategorized__');
                        return (
                            <div className="bg-[#F6EFE6]/70 border border-[#E7DDD1] rounded-2xl overflow-hidden">
                                <div className="px-4 py-3 flex items-center justify-between gap-2 bg-[#F6EFE6]">
                                    <button
                                        type="button"
                                        onClick={() => toggleExpand('__uncategorized__')}
                                        aria-expanded={isUncatExpanded}
                                        className="flex items-center gap-2 text-left flex-1 min-w-0"
                                    >
                                        {isUncatExpanded ? (
                                            <ChevronUp size={16} className="text-[#B45309]" />
                                        ) : (
                                            <ChevronDown size={16} className="text-[#B45309]" />
                                        )}
                                        <span className="font-bold text-sm text-stone-600 truncate">
                                            ไม่ระบุหมวดหมู่
                                        </span>
                                        <span className="px-2 py-0.5 rounded-full bg-white border border-[#E7DDD1] text-[11px] font-bold text-stone-600 tabular-nums">
                                            {groupedByCategory.uncategorized.length}
                                        </span>
                                    </button>
                                </div>
                                {isUncatExpanded && (
                                    <div className="p-3 space-y-2">
                                        {groupedByCategory.uncategorized.map(renderIngredientRow)}
                                    </div>
                                )}
                            </div>
                        );
                    })()}
                </div>
            )}

            {/* Delete Ingredient Confirm Modal */}
            {confirmDeleteIng && (
                <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
                    <div
                        onClick={() => setConfirmDeleteIng(null)}
                        className="fixed inset-0 bg-stone-900/40 backdrop-blur-xs"
                    />
                    <div
                        role="dialog"
                        aria-modal="true"
                        className="relative bg-[#FFFBF5] border border-[#E7DDD1] rounded-2xl max-w-sm w-full p-6 shadow-2xl z-10 space-y-4"
                    >
                        <h3 className="text-base font-bold text-[#2C1E16]">ยืนยันการลบวัตถุดิบ?</h3>
                        <p className="text-sm text-stone-600">
                            ต้องการลบ <span className="font-bold text-[#2C1E16]">"{confirmDeleteIng.name}"</span> ใช่หรือไม่?
                            {findRecipesAffectedByIngredient(confirmDeleteIng.id, recipes).length > 0 && (
                                <span className="block mt-1.5 text-xs text-[#BE123C] font-semibold">
                                    คำเตือน: วัตถุดิบนี้กำลังถูกใช้อยู่ใน {findRecipesAffectedByIngredient(confirmDeleteIng.id, recipes).length} สูตร
                                </span>
                            )}
                        </p>
                        <div className="flex gap-2.5">
                            <button
                                type="button"
                                onClick={() => setConfirmDeleteIng(null)}
                                className="flex-1 py-2.5 rounded-xl bg-white border border-[#E7DDD1] text-sm font-bold text-stone-600"
                            >
                                ยกเลิก
                            </button>
                            <button
                                type="button"
                                onClick={async () => {
                                    await onDeleteIngredient(confirmDeleteIng.id);
                                    setConfirmDeleteIng(null);
                                }}
                                className="flex-1 py-2.5 rounded-xl bg-[#BE123C] text-white text-sm font-bold hover:bg-rose-800"
                            >
                                ลบเลย
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Delete Category Confirm Modal */}
            {confirmDeleteCat && (
                <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
                    <div
                        onClick={() => setConfirmDeleteCat(null)}
                        className="fixed inset-0 bg-stone-900/40 backdrop-blur-xs"
                    />
                    <div
                        role="dialog"
                        aria-modal="true"
                        className="relative bg-[#FFFBF5] border border-[#E7DDD1] rounded-2xl max-w-sm w-full p-6 shadow-2xl z-10 space-y-4"
                    >
                        <h3 className="text-base font-bold text-[#2C1E16]">ยืนยันการลบหมวดหมู่?</h3>
                        <p className="text-xs text-stone-600">
                            ต้องการลบหมวด <span className="font-bold text-[#2C1E16]">"{confirmDeleteCat.name}"</span> ใช่หรือไม่? (วัตถุดิบข้างในจะไม่ถูกลบ แค่ย้ายไปอยู่ในกลุ่ม "ไม่ระบุหมวดหมู่")
                        </p>
                        <div className="flex gap-2.5">
                            <button
                                type="button"
                                onClick={() => setConfirmDeleteCat(null)}
                                className="flex-1 py-2.5 rounded-xl bg-white border border-[#E7DDD1] text-sm font-bold text-stone-600"
                            >
                                ยกเลิก
                            </button>
                            <button
                                type="button"
                                onClick={async () => {
                                    await onDeleteCategory(confirmDeleteCat.id);
                                    setConfirmDeleteCat(null);
                                }}
                                className="flex-1 py-2.5 rounded-xl bg-[#BE123C] text-white text-sm font-bold hover:bg-rose-800"
                            >
                                ลบหมวดหมู่
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};
