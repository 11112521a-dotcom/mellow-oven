import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Ingredient, Product, Recipe, RecipeItem } from '@/types';
import { useStore } from '@/src/store';
import { Plus, Trash2, ChefHat, AlertTriangle, RotateCcw } from 'lucide-react';
import { formatCurrency } from '@/src/lib/utils';
import { NumberInput } from '@/src/components/ui/NumberInput';
import { calculateRecipeTotals } from '@/src/lib/menu/menuUtils';

interface RecipeBuilderProps {
    product: Partial<Product>;
    initialRecipe?: Recipe | null;
    onRecipeChange: (recipe: Recipe | null) => void;
}

const getDefaultRecipeName = (productName?: string): string =>
    `สูตร ${productName?.trim() || 'มาตรฐาน'}`;

export const RecipeBuilder: React.FC<RecipeBuilderProps> = ({
    product,
    initialRecipe = null,
    onRecipeChange
}) => {
    const ingredients = useStore((state) => state.ingredients);

    const recipeIdRef = useRef<string>(initialRecipe?.id || crypto.randomUUID());
    const [recipeName, setRecipeName] = useState<string>(
        initialRecipe?.name || getDefaultRecipeName(product.name)
    );
    const [yieldQty, setYieldQty] = useState<number>(
        initialRecipe && initialRecipe.yield > 0 ? initialRecipe.yield : 1
    );
    const [items, setItems] = useState<RecipeItem[]>(
        initialRecipe?.items ? initialRecipe.items.map((item) => ({ ...item })) : []
    );

    const prevInitialIdRef = useRef<string | null>(initialRecipe?.id ?? null);

    useEffect(() => {
        const incomingId = initialRecipe?.id ?? null;
        if (incomingId && incomingId === recipeIdRef.current) {
            prevInitialIdRef.current = incomingId;
            return;
        }

        if (incomingId && incomingId !== prevInitialIdRef.current) {
            recipeIdRef.current = incomingId;
            setRecipeName(initialRecipe?.name || getDefaultRecipeName(product.name));
            setYieldQty(initialRecipe && initialRecipe.yield > 0 ? initialRecipe.yield : 1);
            setItems(initialRecipe?.items ? initialRecipe.items.map((item) => ({ ...item })) : []);
        } else if (!incomingId && prevInitialIdRef.current !== null) {
            recipeIdRef.current = crypto.randomUUID();
            setRecipeName(getDefaultRecipeName(product.name));
            setYieldQty(1);
            setItems([]);
        }

        prevInitialIdRef.current = incomingId;
    }, [initialRecipe, product.name]);

    const emitRecipe = (
        nextName: string,
        nextItems: RecipeItem[],
        nextYield: number
    ) => {
        const { totalBatchCost, costPerUnit } = calculateRecipeTotals(
            nextItems,
            nextYield,
            ingredients
        );

        onRecipeChange({
            id: recipeIdRef.current,
            name: nextName.trim() || getDefaultRecipeName(product.name),
            yield: nextYield,
            items: nextItems,
            totalBatchCost,
            costPerUnit
        });
    };

    const handleRecipeNameChange = (value: string) => {
        setRecipeName(value);
        if (items.length > 0 || initialRecipe) {
            emitRecipe(value, items, yieldQty);
        }
    };

    const handleAddItem = () => {
        const nextItems: RecipeItem[] = [...items, { ingredientId: '', quantity: 0, unit: 'g' }];
        setItems(nextItems);
        emitRecipe(recipeName, nextItems, yieldQty);
    };

    const handleIngredientChange = (index: number, ingredientId: string) => {
        const matched: Ingredient | undefined = ingredients.find((ing) => ing.id === ingredientId);
        const nextItems = items.map((item, idx) =>
            idx === index
                ? {
                      ...item,
                      ingredientId,
                      unit: matched ? matched.unit : item.unit
                  }
                : item
        );
        setItems(nextItems);
        emitRecipe(recipeName, nextItems, yieldQty);
    };

    const handleQuantityChange = (index: number, quantity: number) => {
        const safeQty = Number.isFinite(quantity) && quantity >= 0 ? quantity : 0;
        const nextItems = items.map((item, idx) =>
            idx === index ? { ...item, quantity: safeQty } : item
        );
        setItems(nextItems);
        emitRecipe(recipeName, nextItems, yieldQty);
    };

    const handleRemoveItem = (index: number) => {
        const nextItems = items.filter((_, idx) => idx !== index);
        setItems(nextItems);
        if (nextItems.length === 0 && !initialRecipe) {
            onRecipeChange(null);
            return;
        }
        emitRecipe(recipeName, nextItems, yieldQty);
    };

    const handleClearRecipe = () => {
        recipeIdRef.current = crypto.randomUUID();
        prevInitialIdRef.current = null;
        setRecipeName(getDefaultRecipeName(product.name));
        setYieldQty(1);
        setItems([]);
        onRecipeChange(null);
    };

    const totals = useMemo(
        () => calculateRecipeTotals(items, yieldQty, ingredients),
        [items, yieldQty, ingredients]
    );

    return (
        <div className="bg-[#FFFBF5] p-4 rounded-2xl border border-[#E7DDD1] space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-[#E7DDD1] pb-2.5">
                <div className="flex items-center gap-2 text-[#2C1E16] font-bold text-sm">
                    <ChefHat size={18} className="text-[#B45309]" />
                    <span>สูตรผลิต (Batch Recipe)</span>
                </div>
                {(items.length > 0 || initialRecipe) && (
                    <button
                        type="button"
                        onClick={handleClearRecipe}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#BE123C] hover:bg-rose-50 px-2.5 py-1.5 rounded-lg transition-colors"
                    >
                        <RotateCcw size={13} />
                        ลบสูตร (กรอกต้นทุนเอง)
                    </button>
                )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                    <label className="block text-xs font-semibold text-stone-600 mb-1">
                        ชื่อสูตร (Batch Name)
                    </label>
                    <input
                        type="text"
                        value={recipeName}
                        onChange={(e) => handleRecipeNameChange(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-[#E7DDD1] rounded-xl bg-white text-[#2C1E16] focus:ring-2 focus:ring-amber-500/30 focus:border-[#B45309] outline-none"
                        placeholder="เช่น แป้งเค้ก 1 กะละมัง"
                    />
                </div>
                <div>
                    <label className="block text-xs font-semibold text-stone-600 mb-1">
                        จำนวนที่ได้ต่อสูตร (Yield)
                    </label>
                    <div className="flex items-center gap-2">
                        <NumberInput
                            value={yieldQty}
                            min={1}
                            onChange={(val) => {
                                setYieldQty(val);
                                if (items.length > 0 || initialRecipe) {
                                    emitRecipe(recipeName, items, val);
                                }
                            }}
                            className="w-full px-3 py-2 text-sm border border-[#E7DDD1] rounded-xl bg-white text-center font-bold text-[#2C1E16] tabular-nums focus:ring-2 focus:ring-amber-500/30 focus:border-[#B45309] outline-none"
                            placeholder="1"
                        />
                        <span className="text-sm text-stone-500 flex-shrink-0">ชิ้น</span>
                    </div>
                </div>
            </div>

            {yieldQty <= 0 && (
                <div className="flex items-center gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 px-3 py-2 rounded-xl">
                    <AlertTriangle size={14} className="flex-shrink-0" />
                    <span>กรุณาระบุจำนวนที่ได้มากกว่า 0 ชิ้น เพื่อคำนวณต้นทุนต่อชิ้นได้ถูกต้อง</span>
                </div>
            )}

            <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-stone-600">
                        ส่วนผสม ({items.length} รายการ)
                    </span>
                </div>

                {items.map((item, index) => (
                    <div key={`${index}-${item.ingredientId}`} className="flex gap-2 items-center">
                        <select
                            value={item.ingredientId}
                            onChange={(e) => handleIngredientChange(index, e.target.value)}
                            aria-label={`วัตถุดิบรายการที่ ${index + 1}`}
                            className="flex-1 min-w-0 px-3 py-2 text-sm border border-[#E7DDD1] rounded-xl bg-white text-[#2C1E16] focus:ring-2 focus:ring-amber-500/30 focus:border-[#B45309] outline-none"
                        >
                            <option value="">-- เลือกวัตถุดิบ --</option>
                            {ingredients.map((ing) => (
                                <option key={ing.id} value={ing.id}>
                                    {ing.name} ({ing.unit}) — ฿{ing.costPerUnit}/{ing.unit}
                                </option>
                            ))}
                        </select>
                        <NumberInput
                            value={item.quantity}
                            allowDecimals
                            min={0}
                            onChange={(val) => handleQuantityChange(index, val)}
                            aria-label={`ปริมาณวัตถุดิบรายการที่ ${index + 1}`}
                            className="w-24 px-2.5 py-2 text-sm border border-[#E7DDD1] rounded-xl bg-white text-center tabular-nums focus:ring-2 focus:ring-amber-500/30 focus:border-[#B45309] outline-none"
                            placeholder="จำนวน"
                        />
                        <span className="text-xs text-stone-500 w-9 truncate flex-shrink-0">
                            {item.unit}
                        </span>
                        <button
                            type="button"
                            onClick={() => handleRemoveItem(index)}
                            aria-label={`ลบส่วนผสมรายการที่ ${index + 1}`}
                            className="p-2 text-stone-400 hover:text-[#BE123C] hover:bg-rose-50 rounded-lg transition-colors"
                        >
                            <Trash2 size={16} />
                        </button>
                    </div>
                ))}

                {ingredients.length === 0 && (
                    <div className="text-xs text-[#BE123C] bg-rose-50 p-3 rounded-xl border border-rose-200">
                        ไม่พบข้อมูลวัตถุดิบในระบบ กรุณาเพิ่มวัตถุดิบที่หน้า "สต็อก &amp; จัดซื้อ" ก่อนครับ
                    </div>
                )}

                <button
                    type="button"
                    onClick={handleAddItem}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#B45309] hover:bg-amber-50 px-3 py-2 rounded-xl transition-colors"
                >
                    <Plus size={16} />
                    เพิ่มส่วนผสม
                </button>
            </div>

            {/* Summary */}
            <div className="bg-[#F6EFE6] p-3.5 rounded-xl border border-[#E7DDD1] flex justify-between items-center">
                <div>
                    <p className="text-xs text-stone-600">ต้นทุนรวมทั้งสูตร</p>
                    <p className="font-bold text-[#2C1E16] tabular-nums">
                        {formatCurrency(totals.totalBatchCost)}
                    </p>
                </div>
                <div className="text-right">
                    <p className="text-xs text-stone-600">ต้นทุนต่อชิ้น (อัปเดตอัตโนมัติ)</p>
                    <p className="text-xl font-bold text-[#047857] tabular-nums">
                        {formatCurrency(totals.costPerUnit)}
                    </p>
                </div>
            </div>
        </div>
    );
};
