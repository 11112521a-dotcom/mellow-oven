import { create } from 'zustand';
import { supabase } from '@/src/lib/supabase';
import {
    CostCategory,
    CostCategoryKind,
    CostIngredient,
    CostRecipe,
    CostRecipeItem,
    CostingBackupPayload
} from './costingTypes';

function mapCategory(row: Record<string, unknown>): CostCategory {
    return {
        id: String(row.id),
        kind: row.kind === 'recipe' ? 'recipe' : 'ingredient',
        name: String(row.name ?? ''),
        sortOrder: Number(row.sort_order ?? 0),
        createdAt: String(row.created_at ?? new Date().toISOString())
    };
}

function mapIngredient(row: Record<string, unknown>): CostIngredient {
    return {
        id: String(row.id),
        categoryId: row.category_id ? String(row.category_id) : null,
        name: String(row.name ?? ''),
        purchaseQty: Number(row.purchase_qty ?? 1),
        purchaseUnit: String(row.purchase_unit ?? 'หน่วย'),
        baseUnit: String(row.base_unit ?? 'หน่วย'),
        conversionFactor: Number(row.conversion_factor ?? 1),
        purchasePrice: Number(row.purchase_price ?? 0),
        isPinned: Boolean(row.is_pinned),
        note: row.note ? String(row.note) : undefined,
        createdAt: String(row.created_at ?? new Date().toISOString()),
        updatedAt: String(row.updated_at ?? new Date().toISOString())
    };
}

function mapRecipeItems(raw: unknown): CostRecipeItem[] {
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
        .map((item) => ({
            id: typeof item.id === 'string' && item.id ? item.id : crypto.randomUUID(),
            itemType: item.itemType === 'sub_recipe' ? 'sub_recipe' : 'ingredient',
            refId: String(item.refId ?? ''),
            qty: Number(item.qty ?? 0),
            unit: String(item.unit ?? '')
        }));
}

function mapRecipe(row: Record<string, unknown>): CostRecipe {
    return {
        id: String(row.id),
        categoryId: row.category_id ? String(row.category_id) : null,
        name: String(row.name ?? ''),
        yieldQty: Number(row.yield_qty ?? 1),
        yieldUnit: String(row.yield_unit ?? 'ชิ้น'),
        isSubRecipe: Boolean(row.is_sub_recipe),
        overheadMode: row.overhead_mode === 'fixed' ? 'fixed' : 'percent',
        overheadValue: Number(row.overhead_value ?? 0),
        pricingMode: row.pricing_mode === 'selling_price' ? 'selling_price' : 'target_margin',
        targetMarginPercent: Number(row.target_margin_percent ?? 50),
        sellingPrice: Number(row.selling_price ?? 0),
        note: row.note ? String(row.note) : undefined,
        items: mapRecipeItems(row.items),
        createdAt: String(row.created_at ?? new Date().toISOString()),
        updatedAt: String(row.updated_at ?? new Date().toISOString())
    };
}

export type NewCostIngredientInput = Omit<CostIngredient, 'id' | 'createdAt' | 'updatedAt'>;
export type UpdateCostIngredientInput = Partial<Omit<CostIngredient, 'id' | 'createdAt' | 'updatedAt'>>;
export type NewCostRecipeInput = Omit<CostRecipe, 'id' | 'createdAt' | 'updatedAt'>;
export type UpdateCostRecipeInput = Partial<Omit<CostRecipe, 'id' | 'createdAt' | 'updatedAt'>>;

interface CostingStoreState {
    categories: CostCategory[];
    ingredients: CostIngredient[];
    recipes: CostRecipe[];
    isLoading: boolean;
    hasLoaded: boolean;
    error: string | null;

    fetchAll: () => Promise<void>;

    addCategory: (kind: CostCategoryKind, name: string) => Promise<CostCategory>;
    renameCategory: (id: string, name: string) => Promise<void>;
    deleteCategory: (id: string) => Promise<void>;

    addIngredient: (input: NewCostIngredientInput) => Promise<CostIngredient>;
    updateIngredient: (id: string, updates: UpdateCostIngredientInput) => Promise<void>;
    togglePinIngredient: (id: string) => Promise<void>;
    deleteIngredient: (id: string) => Promise<void>;

    addRecipe: (input: NewCostRecipeInput) => Promise<CostRecipe>;
    updateRecipe: (id: string, updates: UpdateCostRecipeInput) => Promise<void>;
    duplicateRecipe: (id: string) => Promise<CostRecipe>;
    deleteRecipe: (id: string) => Promise<void>;

    exportBackup: () => CostingBackupPayload;
    restoreBackup: (
        payload: CostingBackupPayload,
        mode: 'merge' | 'replace'
    ) => Promise<{ categoriesCount: number; ingredientsCount: number; recipesCount: number }>;
}

export const useCostingStore = create<CostingStoreState>((set, get) => ({
    categories: [],
    ingredients: [],
    recipes: [],
    isLoading: false,
    hasLoaded: false,
    error: null,

    fetchAll: async () => {
        set({ isLoading: true, error: null });
        try {
            const [catRes, ingRes, recRes] = await Promise.all([
                supabase
                    .from('cost_categories')
                    .select('*')
                    .order('sort_order', { ascending: true })
                    .order('name', { ascending: true }),
                supabase
                    .from('cost_ingredients')
                    .select('*')
                    .order('is_pinned', { ascending: false })
                    .order('name', { ascending: true }),
                supabase
                    .from('cost_recipes')
                    .select('*')
                    .order('name', { ascending: true })
            ]);

            if (catRes.error) throw new Error(catRes.error.message);
            if (ingRes.error) throw new Error(ingRes.error.message);
            if (recRes.error) throw new Error(recRes.error.message);

            set({
                categories: (catRes.data ?? []).map((r) => mapCategory(r as Record<string, unknown>)),
                ingredients: (ingRes.data ?? []).map((r) => mapIngredient(r as Record<string, unknown>)),
                recipes: (recRes.data ?? []).map((r) => mapRecipe(r as Record<string, unknown>)),
                isLoading: false,
                hasLoaded: true
            });
        } catch (err) {
            const message = err instanceof Error ? err.message : 'โหลดข้อมูลคำนวณต้นทุนไม่สำเร็จ';
            set({ isLoading: false, error: message });
            throw new Error(message);
        }
    },

    addCategory: async (kind, name) => {
        const trimmed = name.trim();
        if (!trimmed) throw new Error('กรุณาระบุชื่อหมวดหมู่');

        const nextSort =
            get().categories.filter((c) => c.kind === kind).reduce((max, c) => Math.max(max, c.sortOrder), 0) + 1;

        const { data, error } = await supabase
            .from('cost_categories')
            .insert({ kind, name: trimmed, sort_order: nextSort })
            .select()
            .single();

        if (error || !data) {
            throw new Error(`เพิ่มหมวดหมู่ไม่สำเร็จ: ${error?.message || 'Unknown error'}`);
        }

        const created = mapCategory(data as Record<string, unknown>);
        set((state) => ({
            categories: [...state.categories, created]
        }));
        return created;
    },

    renameCategory: async (id, name) => {
        const trimmed = name.trim();
        if (!trimmed) throw new Error('กรุณาระบุชื่อหมวดหมู่');

        const prev = get().categories;
        set((state) => ({
            categories: state.categories.map((c) => (c.id === id ? { ...c, name: trimmed } : c))
        }));

        const { error } = await supabase
            .from('cost_categories')
            .update({ name: trimmed })
            .eq('id', id);

        if (error) {
            set({ categories: prev });
            throw new Error(`เปลี่ยนชื่อหมวดหมู่ไม่สำเร็จ: ${error.message}`);
        }
    },

    deleteCategory: async (id) => {
        const prevCats = get().categories;
        const prevIngs = get().ingredients;
        const prevRecs = get().recipes;

        const { error } = await supabase.from('cost_categories').delete().eq('id', id);
        if (error) {
            throw new Error(`ลบหมวดหมู่ไม่สำเร็จ: ${error.message}`);
        }

        set({
            categories: prevCats.filter((c) => c.id !== id),
            ingredients: prevIngs.map((i) => (i.categoryId === id ? { ...i, categoryId: null } : i)),
            recipes: prevRecs.map((r) => (r.categoryId === id ? { ...r, categoryId: null } : r))
        });
    },

    addIngredient: async (input) => {
        const dbRow = {
            category_id: input.categoryId,
            name: input.name.trim(),
            purchase_qty: input.purchaseQty,
            purchase_unit: input.purchaseUnit.trim(),
            base_unit: input.baseUnit.trim(),
            conversion_factor: input.conversionFactor,
            purchase_price: input.purchasePrice,
            is_pinned: input.isPinned,
            note: input.note?.trim() || null
        };

        const { data, error } = await supabase
            .from('cost_ingredients')
            .insert(dbRow)
            .select()
            .single();

        if (error || !data) {
            throw new Error(`เพิ่มวัตถุดิบไม่สำเร็จ: ${error?.message || 'Unknown error'}`);
        }

        const created = mapIngredient(data as Record<string, unknown>);
        set((state) => ({
            ingredients: [...state.ingredients, created]
        }));
        return created;
    },

    updateIngredient: async (id, updates) => {
        const prev = get().ingredients;
        const now = new Date().toISOString();

        set((state) => ({
            ingredients: state.ingredients.map((item) =>
                item.id === id ? { ...item, ...updates, updatedAt: now } : item
            )
        }));

        const dbUpdates: Record<string, unknown> = { updated_at: now };
        if ('categoryId' in updates) dbUpdates.category_id = updates.categoryId ?? null;
        if (updates.name !== undefined) dbUpdates.name = updates.name.trim();
        if (updates.purchaseQty !== undefined) dbUpdates.purchase_qty = updates.purchaseQty;
        if (updates.purchaseUnit !== undefined) dbUpdates.purchase_unit = updates.purchaseUnit.trim();
        if (updates.baseUnit !== undefined) dbUpdates.base_unit = updates.baseUnit.trim();
        if (updates.conversionFactor !== undefined) dbUpdates.conversion_factor = updates.conversionFactor;
        if (updates.purchasePrice !== undefined) dbUpdates.purchase_price = updates.purchasePrice;
        if (updates.isPinned !== undefined) dbUpdates.is_pinned = updates.isPinned;
        if ('note' in updates) dbUpdates.note = updates.note?.trim() || null;

        const { error } = await supabase
            .from('cost_ingredients')
            .update(dbUpdates)
            .eq('id', id);

        if (error) {
            set({ ingredients: prev });
            throw new Error(`อัปเดตวัตถุดิบไม่สำเร็จ: ${error.message}`);
        }
    },

    togglePinIngredient: async (id) => {
        const target = get().ingredients.find((i) => i.id === id);
        if (!target) return;
        await get().updateIngredient(id, { isPinned: !target.isPinned });
    },

    deleteIngredient: async (id) => {
        const prev = get().ingredients;
        const { error } = await supabase.from('cost_ingredients').delete().eq('id', id);
        if (error) {
            throw new Error(`ลบวัตถุดิบไม่สำเร็จ: ${error.message}`);
        }
        set({ ingredients: prev.filter((i) => i.id !== id) });
    },

    addRecipe: async (input) => {
        const dbRow = {
            category_id: input.categoryId,
            name: input.name.trim(),
            yield_qty: input.yieldQty,
            yield_unit: input.yieldUnit.trim() || 'ชิ้น',
            is_sub_recipe: input.isSubRecipe,
            overhead_mode: input.overheadMode,
            overhead_value: input.overheadValue,
            pricing_mode: input.pricingMode,
            target_margin_percent: input.targetMarginPercent,
            selling_price: input.sellingPrice,
            note: input.note?.trim() || null,
            items: input.items
        };

        const { data, error } = await supabase
            .from('cost_recipes')
            .insert(dbRow)
            .select()
            .single();

        if (error || !data) {
            throw new Error(`สร้างสูตรไม่สำเร็จ: ${error?.message || 'Unknown error'}`);
        }

        const created = mapRecipe(data as Record<string, unknown>);
        set((state) => ({
            recipes: [...state.recipes, created]
        }));
        return created;
    },

    updateRecipe: async (id, updates) => {
        const prev = get().recipes;
        const now = new Date().toISOString();

        set((state) => ({
            recipes: state.recipes.map((r) => (r.id === id ? { ...r, ...updates, updatedAt: now } : r))
        }));

        const dbUpdates: Record<string, unknown> = { updated_at: now };
        if ('categoryId' in updates) dbUpdates.category_id = updates.categoryId ?? null;
        if (updates.name !== undefined) dbUpdates.name = updates.name.trim();
        if (updates.yieldQty !== undefined) dbUpdates.yield_qty = updates.yieldQty;
        if (updates.yieldUnit !== undefined) dbUpdates.yield_unit = updates.yieldUnit.trim() || 'ชิ้น';
        if (updates.isSubRecipe !== undefined) dbUpdates.is_sub_recipe = updates.isSubRecipe;
        if (updates.overheadMode !== undefined) dbUpdates.overhead_mode = updates.overheadMode;
        if (updates.overheadValue !== undefined) dbUpdates.overhead_value = updates.overheadValue;
        if (updates.pricingMode !== undefined) dbUpdates.pricing_mode = updates.pricingMode;
        if (updates.targetMarginPercent !== undefined) dbUpdates.target_margin_percent = updates.targetMarginPercent;
        if (updates.sellingPrice !== undefined) dbUpdates.selling_price = updates.sellingPrice;
        if ('note' in updates) dbUpdates.note = updates.note?.trim() || null;
        if (updates.items !== undefined) dbUpdates.items = updates.items;

        const { error } = await supabase
            .from('cost_recipes')
            .update(dbUpdates)
            .eq('id', id);

        if (error) {
            set({ recipes: prev });
            throw new Error(`บันทึกสูตรไม่สำเร็จ: ${error.message}`);
        }
    },

    duplicateRecipe: async (id) => {
        const source = get().recipes.find((r) => r.id === id);
        if (!source) throw new Error('ไม่พบสูตรที่ต้องการคัดลอก');

        return get().addRecipe({
            categoryId: source.categoryId,
            name: `${source.name} (สำเนา)`,
            yieldQty: source.yieldQty,
            yieldUnit: source.yieldUnit,
            isSubRecipe: source.isSubRecipe,
            overheadMode: source.overheadMode,
            overheadValue: source.overheadValue,
            pricingMode: source.pricingMode,
            targetMarginPercent: source.targetMarginPercent,
            sellingPrice: source.sellingPrice,
            note: source.note,
            items: source.items.map((item) => ({ ...item, id: crypto.randomUUID() }))
        });
    },

    deleteRecipe: async (id) => {
        const prev = get().recipes;
        const { error } = await supabase.from('cost_recipes').delete().eq('id', id);
        if (error) {
            throw new Error(`ลบสูตรไม่สำเร็จ: ${error.message}`);
        }
        set({ recipes: prev.filter((r) => r.id !== id) });
    },

    exportBackup: () => {
        const state = get();
        return {
            version: 1,
            exportedAt: new Date().toISOString(),
            categories: state.categories,
            ingredients: state.ingredients,
            recipes: state.recipes
        };
    },

    restoreBackup: async (payload, mode) => {
        if (mode === 'replace') {
            const delRec = await supabase.from('cost_recipes').delete().neq('id', '00000000-0000-0000-0000-000000000000');
            if (delRec.error) throw new Error(`ล้างข้อมูลสูตรเดิมไม่สำเร็จ: ${delRec.error.message}`);

            const delIng = await supabase.from('cost_ingredients').delete().neq('id', '00000000-0000-0000-0000-000000000000');
            if (delIng.error) throw new Error(`ล้างข้อมูลวัตถุดิบเดิมไม่สำเร็จ: ${delIng.error.message}`);

            const delCat = await supabase.from('cost_categories').delete().neq('id', '00000000-0000-0000-0000-000000000000');
            if (delCat.error) throw new Error(`ล้างหมวดหมู่เดิมไม่สำเร็จ: ${delCat.error.message}`);
        }

        if (payload.categories.length > 0) {
            const { error } = await supabase.from('cost_categories').upsert(
                payload.categories.map((c) => ({
                    id: c.id,
                    kind: c.kind,
                    name: c.name.trim(),
                    sort_order: c.sortOrder ?? 0
                })),
                { onConflict: 'id' }
            );
            if (error) throw new Error(`กู้คืนหมวดหมู่ไม่สำเร็จ: ${error.message}`);
        }

        if (payload.ingredients.length > 0) {
            const { error } = await supabase.from('cost_ingredients').upsert(
                payload.ingredients.map((i) => ({
                    id: i.id,
                    category_id: i.categoryId ?? null,
                    name: i.name.trim(),
                    purchase_qty: i.purchaseQty,
                    purchase_unit: i.purchaseUnit,
                    base_unit: i.baseUnit,
                    conversion_factor: i.conversionFactor ?? 1,
                    purchase_price: i.purchasePrice,
                    is_pinned: Boolean(i.isPinned),
                    note: i.note ?? null
                })),
                { onConflict: 'id' }
            );
            if (error) throw new Error(`กู้คืนวัตถุดิบไม่สำเร็จ: ${error.message}`);
        }

        if (payload.recipes.length > 0) {
            const { error } = await supabase.from('cost_recipes').upsert(
                payload.recipes.map((r) => ({
                    id: r.id,
                    category_id: r.categoryId ?? null,
                    name: r.name.trim(),
                    yield_qty: r.yieldQty,
                    yield_unit: r.yieldUnit || 'ชิ้น',
                    is_sub_recipe: Boolean(r.isSubRecipe),
                    overhead_mode: r.overheadMode === 'fixed' ? 'fixed' : 'percent',
                    overhead_value: r.overheadValue ?? 0,
                    pricing_mode: r.pricingMode === 'selling_price' ? 'selling_price' : 'target_margin',
                    target_margin_percent: r.targetMarginPercent ?? 50,
                    selling_price: r.sellingPrice ?? 0,
                    note: r.note ?? null,
                    items: r.items ?? []
                })),
                { onConflict: 'id' }
            );
            if (error) throw new Error(`กู้คืนสูตรอาหารไม่สำเร็จ: ${error.message}`);
        }

        await get().fetchAll();

        return {
            categoriesCount: payload.categories.length,
            ingredientsCount: payload.ingredients.length,
            recipesCount: payload.recipes.length
        };
    }
}));
