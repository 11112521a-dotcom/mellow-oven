import React, { useMemo, useState } from 'react';
import {
    Search,
    Plus,
    FolderPlus,
    BookOpen,
    Copy,
    Edit3,
    Trash2,
    Layers,
    X,
    FileSpreadsheet
} from 'lucide-react';
import { CostCategory, CostIngredient, CostRecipe } from '@/src/lib/costing/costingTypes';
import { calculateRecipeCost } from '@/src/lib/costing/costingEngine';

interface RecipeListViewProps {
    categories: CostCategory[];
    ingredients: CostIngredient[];
    recipes: CostRecipe[];
    onOpenReport: (recipe: CostRecipe) => void;
    onAddClick: () => void;
    onEditClick: (recipe: CostRecipe) => void;
    onDuplicateClick: (recipe: CostRecipe) => Promise<void>;
    onDeleteClick: (id: string) => Promise<void>;
    onAddCategory: (name: string) => Promise<CostCategory>;
    onDeleteCategory: (id: string) => Promise<void>;
}

export const RecipeListView: React.FC<RecipeListViewProps> = ({
    categories,
    ingredients,
    recipes,
    onOpenReport,
    onAddClick,
    onEditClick,
    onDuplicateClick,
    onDeleteClick,
    onAddCategory,
    onDeleteCategory
}) => {
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
    const [subFilter, setSubFilter] = useState<'all' | 'main' | 'sub'>('all');
    const [showNewCatBar, setShowNewCatBar] = useState(false);
    const [newCatName, setNewCatName] = useState('');
    const [confirmDeleteRecipe, setConfirmDeleteRecipe] = useState<CostRecipe | null>(null);

    const ingredientsMap = useMemo(
        () => new Map(ingredients.map((i) => [i.id, i])),
        [ingredients]
    );
    const recipesMap = useMemo(
        () => new Map(recipes.map((r) => [r.id, r])),
        [recipes]
    );
    const categoryMap = useMemo(
        () => new Map(categories.map((c) => [c.id, c])),
        [categories]
    );

    const filteredRecipes = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return recipes.filter((r) => {
            if (selectedCategoryId !== 'all') {
                if (selectedCategoryId === 'uncategorized') {
                    if (r.categoryId) return false;
                } else if (r.categoryId !== selectedCategoryId) {
                    return false;
                }
            }
            if (subFilter === 'main' && r.isSubRecipe) return false;
            if (subFilter === 'sub' && !r.isSubRecipe) return false;
            if (q && !r.name.toLowerCase().includes(q)) return false;
            return true;
        });
    }, [recipes, selectedCategoryId, subFilter, searchQuery]);

    const handleCreateCategory = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newCatName.trim()) return;
        await onAddCategory(newCatName.trim());
        setNewCatName('');
        setShowNewCatBar(false);
    };

    return (
        <div className="space-y-4">
            {/* Toolbar */}
            <div className="bg-white p-4 rounded-2xl border border-[#E7DDD1] space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="relative flex-1 max-w-md">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" size={16} />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="ค้นหาชื่อสูตรขนม..."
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
                        <button
                            type="button"
                            onClick={() => setShowNewCatBar((s) => !s)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-[#F6EFE6] border border-[#E7DDD1] text-xs font-bold text-[#2C1E16] hover:bg-amber-100/70 transition-colors"
                        >
                            <FolderPlus size={15} className="text-[#B45309]" />
                            เพิ่มประเภทสูตร
                        </button>
                        <button
                            type="button"
                            onClick={onAddClick}
                            className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl bg-[#B45309] text-white text-xs font-bold hover:bg-amber-800 transition-colors"
                        >
                            <Plus size={16} />
                            สร้างสูตรใหม่
                        </button>
                    </div>
                </div>

                {/* Filters Row */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-dashed border-[#E7DDD1]">
                    <div className="flex flex-wrap items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() => setSelectedCategoryId('all')}
                            className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                                selectedCategoryId === 'all'
                                    ? 'bg-[#B45309] text-white border-[#B45309]'
                                    : 'bg-[#FFFBF5] border-[#E7DDD1] text-stone-600 hover:bg-[#F6EFE6]'
                            }`}
                        >
                            ทุกประเภท ({recipes.length})
                        </button>
                        {categories.map((cat) => (
                            <div key={cat.id} className="inline-flex items-center">
                                <button
                                    type="button"
                                    onClick={() => setSelectedCategoryId(cat.id)}
                                    className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                                        selectedCategoryId === cat.id
                                            ? 'bg-[#B45309] text-white border-[#B45309]'
                                            : 'bg-[#FFFBF5] border-[#E7DDD1] text-stone-600 hover:bg-[#F6EFE6]'
                                    }`}
                                >
                                    {cat.name}
                                </button>
                                {selectedCategoryId === cat.id && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            onDeleteCategory(cat.id);
                                            setSelectedCategoryId('all');
                                        }}
                                        aria-label={`ลบประเภท ${cat.name}`}
                                        className="ml-0.5 p-1 text-stone-400 hover:text-[#BE123C]"
                                        title="ลบหมวดหมู่นี้"
                                    >
                                        <X size={12} />
                                    </button>
                                )}
                            </div>
                        ))}
                    </div>

                    <div className="flex items-center gap-1 bg-[#F6EFE6] p-1 rounded-xl border border-[#E7DDD1]">
                        {[
                            { id: 'all' as const, label: 'ทั้งหมด' },
                            { id: 'main' as const, label: 'สูตรหลัก' },
                            { id: 'sub' as const, label: 'สูตรย่อย' }
                        ].map((tab) => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setSubFilter(tab.id)}
                                className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                                    subFilter === tab.id
                                        ? 'bg-white text-[#2C1E16] shadow-xs'
                                        : 'text-stone-500'
                                }`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {/* Inline Add Category */}
            {showNewCatBar && (
                <form
                    onSubmit={handleCreateCategory}
                    className="bg-white p-3.5 rounded-2xl border border-[#E7DDD1] flex flex-col sm:flex-row gap-2"
                >
                    <input
                        type="text"
                        value={newCatName}
                        onChange={(e) => setNewCatName(e.target.value)}
                        placeholder="ชื่อประเภทสูตรใหม่ เช่น เค้ก, ทาร์ต, ไส้/ครีม..."
                        className="flex-1 px-3.5 py-2 bg-[#FFFBF5] border border-[#E7DDD1] rounded-xl text-sm outline-none focus:border-[#B45309]"
                    />
                    <div className="flex gap-2">
                        <button
                            type="submit"
                            disabled={!newCatName.trim()}
                            className="px-4 py-2 rounded-xl bg-[#B45309] text-white text-xs font-bold hover:bg-amber-800 disabled:opacity-50"
                        >
                            บันทึกประเภท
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

            {/* Empty / List */}
            {recipes.length === 0 ? (
                <div className="bg-white rounded-3xl border border-[#E7DDD1] p-12 text-center space-y-3">
                    <div className="w-14 h-14 mx-auto rounded-2xl bg-[#F6EFE6] border border-[#E7DDD1] flex items-center justify-center text-[#B45309]">
                        <BookOpen size={28} />
                    </div>
                    <h3 className="text-base font-bold text-[#2C1E16]">ยังไม่มีสูตรคำนวณต้นทุน</h3>
                    <p className="text-xs text-stone-500 max-w-md mx-auto">
                        เริ่มเพิ่มวัตถุดิบในแท็บ "วัตถุดิบ / อุปกรณ์" ก่อน จากนั้นกดสร้างสูตรเพื่อดูต้นทุนต่อชิ้นและราคาขายที่เหมาะสม
                    </p>
                    <button
                        type="button"
                        onClick={onAddClick}
                        className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#B45309] text-white text-sm font-bold hover:bg-amber-800"
                    >
                        <Plus size={16} />
                        สร้างสูตรแรก
                    </button>
                </div>
            ) : filteredRecipes.length === 0 ? (
                <div className="bg-white rounded-2xl border border-[#E7DDD1] p-10 text-center text-xs text-stone-500">
                    ไม่พบสูตรที่ตรงกับเงื่อนไขการค้นหา
                </div>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {filteredRecipes.map((recipe) => {
                        const breakdown = calculateRecipeCost(recipe, ingredientsMap, recipesMap);
                        const cat = recipe.categoryId ? categoryMap.get(recipe.categoryId) : undefined;
                        const isLoss = breakdown.profitPerUnit < 0;

                        return (
                            <article
                                key={recipe.id}
                                className="bg-white rounded-2xl border border-[#E7DDD1] p-4 hover:border-[#B45309]/45 hover:shadow-sm transition-all flex flex-col justify-between gap-3"
                            >
                                <div className="space-y-2.5">
                                    <div className="flex items-start justify-between gap-2">
                                        <button
                                            type="button"
                                            onClick={() => onOpenReport(recipe)}
                                            className="text-left flex-1 min-w-0"
                                        >
                                            <h3 className="font-bold text-base text-[#2C1E16] hover:text-[#B45309] transition-colors truncate">
                                                {recipe.name}
                                            </h3>
                                            <p className="text-[11px] text-stone-500 mt-0.5 tabular-nums">
                                                ได้ {recipe.yieldQty} {recipe.yieldUnit} • {recipe.items.length} ส่วนผสม
                                            </p>
                                        </button>

                                        <div className="flex items-center gap-1 shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => onEditClick(recipe)}
                                                aria-label={`แก้ไขสูตร ${recipe.name}`}
                                                className="p-1.5 rounded-lg text-stone-400 hover:text-[#B45309] hover:bg-[#F6EFE6]"
                                            >
                                                <Edit3 size={15} />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => onDuplicateClick(recipe)}
                                                aria-label={`คัดลอกสูตร ${recipe.name}`}
                                                className="p-1.5 rounded-lg text-stone-400 hover:text-[#2C1E16] hover:bg-[#F6EFE6]"
                                            >
                                                <Copy size={15} />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setConfirmDeleteRecipe(recipe)}
                                                aria-label={`ลบสูตร ${recipe.name}`}
                                                className="p-1.5 rounded-lg text-stone-400 hover:text-[#BE123C] hover:bg-rose-50"
                                            >
                                                <Trash2 size={15} />
                                            </button>
                                        </div>
                                    </div>

                                    {(cat || recipe.isSubRecipe) && (
                                        <div className="flex flex-wrap gap-1.5">
                                            {cat && (
                                                <span className="px-2 py-0.5 rounded-full bg-[#F6EFE6] border border-[#E7DDD1] text-[10px] font-semibold text-[#B45309]">
                                                    {cat.name}
                                                </span>
                                            )}
                                            {recipe.isSubRecipe && (
                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold">
                                                    <Layers size={10} />
                                                    สูตรย่อย
                                                </span>
                                            )}
                                        </div>
                                    )}
                                </div>

                                <div className="pt-3 border-t border-dashed border-[#E7DDD1] flex items-end justify-between gap-2 tabular-nums">
                                    <div>
                                        <p className="text-[11px] text-stone-500">
                                            ต้นทุน/{recipe.yieldUnit}
                                        </p>
                                        <p className="text-lg font-extrabold text-[#B45309]">
                                            ฿{breakdown.costPerUnit.toFixed(2)}
                                        </p>
                                    </div>

                                    <div className="text-right">
                                        <span
                                            className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                                isLoss
                                                    ? 'bg-rose-50 text-[#BE123C] border border-rose-200'
                                                    : 'bg-emerald-50 text-[#047857] border border-emerald-200'
                                            }`}
                                        >
                                            กำไร ฿{breakdown.profitPerUnit.toFixed(2)} ({breakdown.grossMarginPercent.toFixed(0)}%)
                                        </span>
                                        <p className="text-[11px] text-stone-600 font-semibold mt-1">
                                            ขาย ฿{breakdown.activePrice.toFixed(2)}
                                        </p>
                                    </div>
                                </div>

                                <button
                                    type="button"
                                    onClick={() => onOpenReport(recipe)}
                                    className="w-full py-2 rounded-xl bg-[#FFFBF5] hover:bg-[#F6EFE6] border border-[#E7DDD1] text-xs font-bold text-[#2C1E16] inline-flex items-center justify-center gap-1.5 transition-colors"
                                >
                                    <FileSpreadsheet size={14} className="text-[#B45309]" />
                                    เปิดรายงาน &amp; คำนวณขนาดสูตร
                                </button>
                            </article>
                        );
                    })}
                </div>
            )}

            {/* Delete Confirm Modal */}
            {confirmDeleteRecipe && (
                <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
                    <div
                        onClick={() => setConfirmDeleteRecipe(null)}
                        className="fixed inset-0 bg-stone-900/40 backdrop-blur-xs"
                    />
                    <div
                        role="dialog"
                        aria-modal="true"
                        className="relative bg-[#FFFBF5] border border-[#E7DDD1] rounded-2xl max-w-sm w-full p-6 shadow-2xl z-10 space-y-4"
                    >
                        <h3 className="text-base font-bold text-[#2C1E16]">ยืนยันการลบสูตร?</h3>
                        <p className="text-xs text-stone-600">
                            ต้องการลบสูตร <span className="font-bold text-[#2C1E16]">"{confirmDeleteRecipe.name}"</span> ใช่หรือไม่?
                        </p>
                        <div className="flex gap-2.5">
                            <button
                                type="button"
                                onClick={() => setConfirmDeleteRecipe(null)}
                                className="flex-1 py-2.5 rounded-xl bg-white border border-[#E7DDD1] text-sm font-bold text-stone-600"
                            >
                                ยกเลิก
                            </button>
                            <button
                                type="button"
                                onClick={async () => {
                                    await onDeleteClick(confirmDeleteRecipe.id);
                                    setConfirmDeleteRecipe(null);
                                }}
                                className="flex-1 py-2.5 rounded-xl bg-[#BE123C] text-white text-sm font-bold hover:bg-rose-800"
                            >
                                ลบเลย
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};
