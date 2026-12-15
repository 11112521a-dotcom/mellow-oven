import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    Calculator,
    BookOpen,
    ShoppingBasket,
    Database,
    RefreshCw,
    CheckCircle2,
    AlertCircle,
    X,
    Loader2
} from 'lucide-react';
import { useCostingStore } from '@/src/lib/costing/costingStore';
import { CostIngredient, CostRecipe } from '@/src/lib/costing/costingTypes';
import { calculateRecipeCost } from '@/src/lib/costing/costingEngine';
import { RecipeListView } from '@/src/components/Costing/RecipeListView';
import { RecipeEditorModal } from '@/src/components/Costing/RecipeEditorModal';
import { RecipeReportView } from '@/src/components/Costing/RecipeReportView';
import { IngredientCatalogView } from '@/src/components/Costing/IngredientCatalogView';
import { IngredientFormModal } from '@/src/components/Costing/IngredientFormModal';
import { CostingBackupPanel } from '@/src/components/Costing/CostingBackupPanel';

type CostingTab = 'recipes' | 'ingredients' | 'backup';

const CostCalculatorPage: React.FC = () => {
    const {
        categories,
        ingredients,
        recipes,
        isLoading,
        hasLoaded,
        error,
        fetchAll,
        addCategory,
        renameCategory,
        deleteCategory,
        addIngredient,
        updateIngredient,
        togglePinIngredient,
        deleteIngredient,
        addRecipe,
        updateRecipe,
        duplicateRecipe,
        deleteRecipe,
        exportBackup,
        restoreBackup
    } = useCostingStore();

    const [activeTab, setActiveTab] = useState<CostingTab>('recipes');
    const [selectedReportRecipeId, setSelectedReportRecipeId] = useState<string | null>(null);

    const [ingModalOpen, setIngModalOpen] = useState(false);
    const [editingIngredient, setEditingIngredient] = useState<CostIngredient | null>(null);

    const [recipeModalOpen, setRecipeModalOpen] = useState(false);
    const [editingRecipe, setEditingRecipe] = useState<CostRecipe | null>(null);

    const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
    const toastTimerRef = useRef<number | null>(null);

    const notify = useCallback((type: 'success' | 'error', message: string) => {
        if (toastTimerRef.current !== null) {
            window.clearTimeout(toastTimerRef.current);
        }
        setToast({ type, message });
        toastTimerRef.current = window.setTimeout(() => {
            setToast(null);
            toastTimerRef.current = null;
        }, 3500);
    }, []);

    useEffect(() => {
        if (!hasLoaded) {
            fetchAll().catch((err) => {
                notify('error', err instanceof Error ? err.message : 'โหลดข้อมูลไม่สำเร็จ');
            });
        }
        return () => {
            if (toastTimerRef.current !== null) {
                window.clearTimeout(toastTimerRef.current);
            }
        };
    }, [hasLoaded, fetchAll, notify]);

    const ingredientCategories = useMemo(
        () => categories.filter((c) => c.kind === 'ingredient'),
        [categories]
    );
    const recipeCategories = useMemo(
        () => categories.filter((c) => c.kind === 'recipe'),
        [categories]
    );

    const ingredientsMap = useMemo(
        () => new Map(ingredients.map((i) => [i.id, i])),
        [ingredients]
    );
    const recipesMap = useMemo(
        () => new Map(recipes.map((r) => [r.id, r])),
        [recipes]
    );

    const selectedReportRecipe = useMemo(
        () => recipes.find((r) => r.id === selectedReportRecipeId) ?? null,
        [recipes, selectedReportRecipeId]
    );

    const kpiStats = useMemo(() => {
        const pinnedCount = ingredients.filter((i) => i.isPinned).length;
        const avgMargin =
            recipes.length > 0
                ? recipes.reduce((sum, r) => {
                      const b = calculateRecipeCost(r, ingredientsMap, recipesMap);
                      return sum + b.grossMarginPercent;
                  }, 0) / recipes.length
                : 0;
        return {
            recipeCount: recipes.length,
            ingredientCount: ingredients.length,
            pinnedCount,
            avgMargin
        };
    }, [ingredients, recipes, ingredientsMap, recipesMap]);

    return (
        <div className="space-y-6 animate-in fade-in duration-300 pb-16">
            {/* Warm Bakery Header */}
            <header className="print:hidden bg-white rounded-3xl border border-[#E7DDD1] p-5 md:p-6 space-y-5">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                        <div className="w-12 h-12 rounded-2xl bg-[#F6EFE6] border border-[#E7DDD1] flex items-center justify-center text-[#B45309] shrink-0">
                            <Calculator size={24} />
                        </div>
                        <div>
                            <div className="flex flex-wrap items-center gap-2">
                                <h1 className="text-xl md:text-2xl font-bold text-[#2C1E16]">
                                    คำนวณต้นทุนสินค้า &amp; สูตรขนม
                                </h1>
                                <span className="px-2.5 py-0.5 rounded-full bg-[#F6EFE6] border border-[#E7DDD1] text-[11px] font-semibold text-[#B45309]">
                                    Standalone Mode
                                </span>
                            </div>
                            <p className="text-xs md:text-sm text-stone-500 mt-0.5">
                                คิดต้นทุนต่อชิ้น แปลงหน่วยอัตโนมัติ สูตรย่อยซ้อนสูตร และจำลองราคาขาย 2 ทาง
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => fetchAll().catch(() => {})}
                            disabled={isLoading}
                            aria-label="รีเฟรชข้อมูล"
                            className="p-2.5 min-h-[40px] rounded-xl bg-[#FFFBF5] border border-[#E7DDD1] text-stone-600 hover:bg-[#F6EFE6] transition-colors inline-flex items-center gap-1.5 text-xs font-semibold"
                        >
                            <RefreshCw size={15} className={isLoading ? 'animate-spin text-[#B45309]' : ''} />
                            รีเฟรช
                        </button>
                    </div>
                </div>

                {/* KPI Strip & Tabs */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-4 border-t border-[#E7DDD1]">
                    <div className="flex flex-wrap gap-2 bg-[#F6EFE6] p-1.5 rounded-2xl border border-[#E7DDD1] w-fit">
                        {[
                            {
                                id: 'recipes' as const,
                                icon: BookOpen,
                                label: `สูตรอาหาร / ขนม (${recipes.length})`
                            },
                            {
                                id: 'ingredients' as const,
                                icon: ShoppingBasket,
                                label: `วัตถุดิบ / อุปกรณ์ (${ingredients.length})`
                            },
                            {
                                id: 'backup' as const,
                                icon: Database,
                                label: 'สำรอง / กู้คืนข้อมูล'
                            }
                        ].map((tab) => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => {
                                    setActiveTab(tab.id);
                                    if (tab.id !== 'recipes') setSelectedReportRecipeId(null);
                                }}
                                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                                    activeTab === tab.id
                                        ? 'bg-white text-[#2C1E16] shadow-xs'
                                        : 'text-stone-600 hover:text-[#2C1E16]'
                                }`}
                            >
                                <tab.icon
                                    size={16}
                                    className={activeTab === tab.id ? 'text-[#B45309]' : 'text-stone-400'}
                                />
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums text-stone-600">
                        <span>
                            ปักหมุดไว้ <strong className="text-[#2C1E16]">{kpiStats.pinnedCount}</strong>
                        </span>
                        <span>•</span>
                        <span>
                            กำไรเฉลี่ยทุกสูตร{' '}
                            <strong className="text-[#047857]">{kpiStats.avgMargin.toFixed(1)}%</strong>
                        </span>
                    </div>
                </div>
            </header>

            {error && (
                <div className="bg-rose-50 border border-rose-200 text-[#BE123C] p-4 rounded-2xl text-xs font-semibold flex items-center gap-2">
                    <AlertCircle size={16} />
                    <span>{error}</span>
                </div>
            )}

            {/* Main Workspace */}
            {isLoading && !hasLoaded ? (
                <div className="bg-white rounded-3xl border border-[#E7DDD1] p-16 flex flex-col items-center justify-center gap-3 text-stone-500">
                    <Loader2 size={28} className="animate-spin text-[#B45309]" />
                    <p className="text-sm font-medium">กำลังโหลดข้อมูลคำนวณต้นทุน...</p>
                </div>
            ) : (
                <>
                    {activeTab === 'recipes' && (
                        selectedReportRecipe ? (
                            <RecipeReportView
                                key={selectedReportRecipe.id}
                                recipe={selectedReportRecipe}
                                category={
                                    recipeCategories.find((c) => c.id === selectedReportRecipe.categoryId) ??
                                    null
                                }
                                ingredients={ingredients}
                                allRecipes={recipes}
                                onBack={() => setSelectedReportRecipeId(null)}
                                onEdit={() => {
                                    setEditingRecipe(selectedReportRecipe);
                                    setRecipeModalOpen(true);
                                }}
                                onDuplicate={async () => {
                                    try {
                                        const dup = await duplicateRecipe(selectedReportRecipe.id);
                                        setSelectedReportRecipeId(dup.id);
                                        notify('success', `คัดลอกสูตรเป็น "${dup.name}" แล้ว`);
                                    } catch (err) {
                                        notify(
                                            'error',
                                            err instanceof Error ? err.message : 'คัดลอกสูตรไม่สำเร็จ'
                                        );
                                    }
                                }}
                                onDelete={async () => {
                                    try {
                                        await deleteRecipe(selectedReportRecipe.id);
                                        setSelectedReportRecipeId(null);
                                        notify('success', `ลบสูตร "${selectedReportRecipe.name}" แล้ว`);
                                    } catch (err) {
                                        notify(
                                            'error',
                                            err instanceof Error ? err.message : 'ลบสูตรไม่สำเร็จ'
                                        );
                                    }
                                }}
                                onUpdatePricing={updateRecipe}
                                onNotify={notify}
                            />
                        ) : (
                            <RecipeListView
                                categories={recipeCategories}
                                ingredients={ingredients}
                                recipes={recipes}
                                onOpenReport={(r) => setSelectedReportRecipeId(r.id)}
                                onAddClick={() => {
                                    setEditingRecipe(null);
                                    setRecipeModalOpen(true);
                                }}
                                onEditClick={(r) => {
                                    setEditingRecipe(r);
                                    setRecipeModalOpen(true);
                                }}
                                onDuplicateClick={async (r) => {
                                    try {
                                        const dup = await duplicateRecipe(r.id);
                                        notify('success', `คัดลอกสูตรเป็น "${dup.name}" แล้ว`);
                                    } catch (err) {
                                        notify(
                                            'error',
                                            err instanceof Error ? err.message : 'คัดลอกสูตรไม่สำเร็จ'
                                        );
                                    }
                                }}
                                onDeleteClick={async (id) => {
                                    try {
                                        await deleteRecipe(id);
                                        notify('success', 'ลบสูตรเรียบร้อยแล้ว');
                                    } catch (err) {
                                        notify(
                                            'error',
                                            err instanceof Error ? err.message : 'ลบสูตรไม่สำเร็จ'
                                        );
                                    }
                                }}
                                onAddCategory={async (catName) => {
                                    const created = await addCategory('recipe', catName);
                                    notify('success', `เพิ่มประเภทสูตร "${created.name}" แล้ว`);
                                    return created;
                                }}
                                onDeleteCategory={async (id) => {
                                    try {
                                        await deleteCategory(id);
                                        notify('success', 'ลบประเภทสูตรแล้ว');
                                    } catch (err) {
                                        notify(
                                            'error',
                                            err instanceof Error ? err.message : 'ลบประเภทสูตรไม่สำเร็จ'
                                        );
                                    }
                                }}
                            />
                        )
                    )}

                    {activeTab === 'ingredients' && (
                        <IngredientCatalogView
                            categories={ingredientCategories}
                            ingredients={ingredients}
                            recipes={recipes}
                            onAddClick={() => {
                                setEditingIngredient(null);
                                setIngModalOpen(true);
                            }}
                            onEditClick={(ing) => {
                                setEditingIngredient(ing);
                                setIngModalOpen(true);
                            }}
                            onTogglePin={async (id) => {
                                try {
                                    await togglePinIngredient(id);
                                } catch (err) {
                                    notify(
                                        'error',
                                        err instanceof Error ? err.message : 'เปลี่ยนปักหมุดไม่สำเร็จ'
                                    );
                                }
                            }}
                            onDeleteIngredient={async (id) => {
                                try {
                                    await deleteIngredient(id);
                                    notify('success', 'ลบวัตถุดิบเรียบร้อยแล้ว');
                                } catch (err) {
                                    notify(
                                        'error',
                                        err instanceof Error ? err.message : 'ลบวัตถุดิบไม่สำเร็จ'
                                    );
                                }
                            }}
                            onAddCategory={async (catName) => {
                                const created = await addCategory('ingredient', catName);
                                notify('success', `เพิ่มหมวดหมู่ "${created.name}" แล้ว`);
                                return created;
                            }}
                            onRenameCategory={async (id, newName) => {
                                try {
                                    await renameCategory(id, newName);
                                    notify('success', 'เปลี่ยนชื่อหมวดหมู่แล้ว');
                                } catch (err) {
                                    notify(
                                        'error',
                                        err instanceof Error ? err.message : 'เปลี่ยนชื่อหมวดหมู่ไม่สำเร็จ'
                                    );
                                }
                            }}
                            onDeleteCategory={async (id) => {
                                try {
                                    await deleteCategory(id);
                                    notify('success', 'ลบหมวดหมู่แล้ว');
                                } catch (err) {
                                    notify(
                                        'error',
                                        err instanceof Error ? err.message : 'ลบหมวดหมู่ไม่สำเร็จ'
                                    );
                                }
                            }}
                        />
                    )}

                    {activeTab === 'backup' && (
                        <CostingBackupPanel
                            categoriesCount={categories.length}
                            ingredientsCount={ingredients.length}
                            recipesCount={recipes.length}
                            onExport={exportBackup}
                            onRestore={restoreBackup}
                            onNotify={notify}
                        />
                    )}
                </>
            )}

            {/* Ingredient Add/Edit Modal */}
            <IngredientFormModal
                isOpen={ingModalOpen}
                editingIngredient={editingIngredient}
                categories={ingredientCategories}
                allIngredients={ingredients}
                allRecipes={recipes}
                onClose={() => {
                    setIngModalOpen(false);
                    setEditingIngredient(null);
                }}
                onAddCategory={(catName) => addCategory('ingredient', catName)}
                onSave={async (payload) => {
                    if ('id' in payload) {
                        await updateIngredient(payload.id, payload.updates);
                        notify('success', 'บันทึกการแก้ไขวัตถุดิบแล้ว (อัปเดตต้นทุนทุกสูตรอัตโนมัติ)');
                    } else {
                        const created = await addIngredient(payload);
                        notify('success', `เพิ่มวัตถุดิบ "${created.name}" แล้ว`);
                    }
                }}
            />

            {/* Recipe Add/Edit Modal */}
            <RecipeEditorModal
                isOpen={recipeModalOpen}
                editingRecipe={editingRecipe}
                categories={recipeCategories}
                ingredients={ingredients}
                allRecipes={recipes}
                onClose={() => {
                    setRecipeModalOpen(false);
                    setEditingRecipe(null);
                }}
                onAddCategory={(catName) => addCategory('recipe', catName)}
                onSave={async (payload) => {
                    if ('id' in payload) {
                        await updateRecipe(payload.id, payload.updates);
                        notify('success', 'บันทึกการแก้ไขสูตรเรียบร้อยแล้ว');
                    } else {
                        const created = await addRecipe(payload);
                        notify('success', `สร้างสูตร "${created.name}" เรียบร้อยแล้ว`);
                    }
                }}
            />

            {/* Toast */}
            {toast && (
                <div
                    role="status"
                    aria-live="polite"
                    className={`print:hidden fixed bottom-6 left-1/2 -translate-x-1/2 px-4 py-3 rounded-2xl shadow-lg border flex items-center gap-3 text-sm font-semibold z-[130] max-w-[90vw] ${
                        toast.type === 'success'
                            ? 'bg-[#2C1E16] text-white border-stone-700'
                            : 'bg-[#BE123C] text-white border-rose-700'
                    }`}
                >
                    {toast.type === 'success' ? (
                        <CheckCircle2 size={17} className="text-emerald-400 shrink-0" />
                    ) : (
                        <AlertCircle size={17} className="text-rose-200 shrink-0" />
                    )}
                    <span className="truncate">{toast.message}</span>
                    <button
                        type="button"
                        onClick={() => setToast(null)}
                        aria-label="ปิดการแจ้งเตือน"
                        className="text-white/70 hover:text-white p-0.5 shrink-0"
                    >
                        <X size={15} />
                    </button>
                </div>
            )}
        </div>
    );
};

export default CostCalculatorPage;
