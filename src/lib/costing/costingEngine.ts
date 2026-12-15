import {
    CostCategory,
    CostIngredient,
    CostRecipe,
    CostRecipeItem,
    CostingBackupPayload
} from './costingTypes';

// ============================================================
// Unit Conversion Engine
// ============================================================

export interface ConversionPreset {
    baseUnit: string;
    conversionFactor: number;
}

const WEIGHT_TO_GRAM: Record<string, number> = {
    'กรัม': 1,
    'g': 1,
    'gram': 1,
    'grams': 1,
    'ขีด': 100,
    'กิโลกรัม': 1000,
    'กก.': 1000,
    'กก': 1000,
    'kg': 1000,
    'kilogram': 1000
};

const VOLUME_TO_ML: Record<string, number> = {
    'มล.': 1,
    'มล': 1,
    'มิลลิลิตร': 1,
    'ml': 1,
    'cc': 1,
    'ช้อนชา': 5,
    'ชช.': 5,
    'tsp': 5,
    'ช้อนโต๊ะ': 15,
    'ชต.': 15,
    'tbsp': 15,
    'ถ้วยตวง': 240,
    'ถ้วย': 240,
    'cup': 240,
    'ลิตร': 1000,
    'ล.': 1000,
    'l': 1000,
    'liter': 1000
};

export const PURCHASE_UNIT_OPTIONS: readonly string[] = [
    'กรัม',
    'กก.',
    'มล.',
    'ลิตร',
    'ฟอง',
    'แผง',
    'ชิ้น',
    'แพ็ค',
    'กล่อง',
    'ซอง',
    'ขวด',
    'ถุง'
] as const;

export function normalizeUnit(unit: string): string {
    return unit.trim().toLowerCase();
}

export function suggestConversionPreset(purchaseUnit: string): ConversionPreset {
    const norm = normalizeUnit(purchaseUnit);
    if (norm === 'กก.' || norm === 'กก' || norm === 'กิโลกรัม' || norm === 'kg') {
        return { baseUnit: 'กรัม', conversionFactor: 1000 };
    }
    if (norm === 'ขีด') {
        return { baseUnit: 'กรัม', conversionFactor: 100 };
    }
    if (norm === 'ลิตร' || norm === 'ล.' || norm === 'l' || norm === 'liter') {
        return { baseUnit: 'มล.', conversionFactor: 1000 };
    }
    if (norm === 'แผง') {
        return { baseUnit: 'ฟอง', conversionFactor: 30 };
    }
    if (norm === 'แพ็ค' || norm === 'กล่อง' || norm === 'ถุง' || norm === 'ลัง') {
        return { baseUnit: 'ชิ้น', conversionFactor: 1 };
    }
    if (norm === 'ขวด' || norm === 'กระป๋อง') {
        return { baseUnit: 'มล.', conversionFactor: 1 };
    }
    return { baseUnit: purchaseUnit.trim() || 'หน่วย', conversionFactor: 1 };
}

function getMetricFamilyAndFactor(unit: string): { family: 'weight' | 'volume'; factor: number } | null {
    const norm = normalizeUnit(unit);
    if (norm in WEIGHT_TO_GRAM) {
        return { family: 'weight', factor: WEIGHT_TO_GRAM[norm] };
    }
    if (norm in VOLUME_TO_ML) {
        return { family: 'volume', factor: VOLUME_TO_ML[norm] };
    }
    return null;
}

export function getCompatibleUnits(baseUnit: string, purchaseUnit?: string): string[] {
    const cleanBase = baseUnit.trim() || 'หน่วย';
    const result: string[] = [cleanBase];
    const seen = new Set<string>([normalizeUnit(cleanBase)]);

    const addUnique = (u: string) => {
        const clean = u.trim();
        const norm = normalizeUnit(clean);
        if (!clean || seen.has(norm)) return;
        seen.add(norm);
        result.push(clean);
    };

    const metric = getMetricFamilyAndFactor(cleanBase);
    if (metric?.family === 'weight') {
        ['กรัม', 'ขีด', 'กก.'].forEach(addUnique);
    } else if (metric?.family === 'volume') {
        ['มล.', 'ช้อนชา', 'ช้อนโต๊ะ', 'ถ้วยตวง', 'ลิตร'].forEach(addUnique);
    }

    if (purchaseUnit) {
        addUnique(purchaseUnit);
    }

    return result;
}

export function convertQuantity(
    qty: number,
    fromUnit: string,
    toUnit: string,
    purchaseUnit?: string,
    baseUnit?: string,
    conversionFactor = 1
): number | null {
    if (!Number.isFinite(qty)) return null;
    const normFrom = normalizeUnit(fromUnit);
    const normTo = normalizeUnit(toUnit);

    if (!normFrom || !normTo || normFrom === normTo) {
        return qty;
    }

    // Check explicit ingredient purchaseUnit <-> baseUnit conversion first
    const normPurchase = purchaseUnit ? normalizeUnit(purchaseUnit) : '';
    const normBase = baseUnit ? normalizeUnit(baseUnit) : '';
    if (normPurchase && normBase && Number.isFinite(conversionFactor) && conversionFactor > 0) {
        if (normFrom === normPurchase && normTo === normBase) {
            return qty * conversionFactor;
        }
        if (normFrom === normBase && normTo === normPurchase) {
            return qty / conversionFactor;
        }
    }

    // Check metric family (weight / volume)
    const fromMetric = getMetricFamilyAndFactor(fromUnit);
    const toMetric = getMetricFamilyAndFactor(toUnit);
    if (fromMetric && toMetric && fromMetric.family === toMetric.family) {
        return (qty * fromMetric.factor) / toMetric.factor;
    }

    // Chain: e.g. fromUnit is metric-compatible with purchaseUnit -> baseUnit, or from purchaseUnit -> metric baseUnit
    if (normPurchase && normBase && Number.isFinite(conversionFactor) && conversionFactor > 0) {
        const purchaseMetric = getMetricFamilyAndFactor(purchaseUnit || '');
        const baseMetric = getMetricFamilyAndFactor(baseUnit || '');
        if (fromMetric && baseMetric && fromMetric.family === baseMetric.family && normTo === normBase) {
            return (qty * fromMetric.factor) / baseMetric.factor;
        }
        if (normFrom === normPurchase && toMetric && baseMetric && toMetric.family === baseMetric.family) {
            const qtyInBase = qty * conversionFactor;
            return (qtyInBase * baseMetric.factor) / toMetric.factor;
        }
        if (fromMetric && purchaseMetric && fromMetric.family === purchaseMetric.family && normTo === normBase) {
            const qtyInPurchase = (qty * fromMetric.factor) / purchaseMetric.factor;
            return qtyInPurchase * conversionFactor;
        }
    }

    return null;
}

export function getIngredientBaseCostPerUnit(ing: CostIngredient): number {
    const totalBaseQty = ing.purchaseQty * ing.conversionFactor;
    if (!Number.isFinite(totalBaseQty) || totalBaseQty <= 0) return 0;
    if (!Number.isFinite(ing.purchasePrice) || ing.purchasePrice < 0) return 0;
    return ing.purchasePrice / totalBaseQty;
}

// ============================================================
// Recipe Costing Engine + Recursive Sub-Recipe + Cycle Guard
// ============================================================

export interface ResolvedRecipeItem {
    id: string;
    itemType: CostRecipeItem['itemType'];
    refId: string;
    name: string;
    qty: number;
    unit: string;
    unitCost: number;
    lineCost: number;
    sharePercent: number;
    isMissing: boolean;
    hasCycle: boolean;
    unitMismatch: boolean;
    isSubRecipe: boolean;
}

export interface RecipeCostBreakdown {
    ingredientCost: number;
    overheadCost: number;
    totalBatchCost: number;
    costPerUnit: number;
    recommendedPrice: number;
    activePrice: number;
    profitPerUnit: number;
    totalBatchProfit: number;
    grossMarginPercent: number;
    markupPercent: number;
    items: ResolvedRecipeItem[];
    topCostDrivers: ResolvedRecipeItem[];
    hasCycleError: boolean;
    hasMissingItems: boolean;
}

export function computeRecommendedPrice(costPerUnit: number, targetMarginPercent: number): number {
    if (!Number.isFinite(costPerUnit) || costPerUnit <= 0) return 0;
    const clampedMargin = Math.min(Math.max(targetMarginPercent, 0), 99.9);
    const divisor = 1 - clampedMargin / 100;
    return divisor > 0 ? costPerUnit / divisor : 0;
}

export function calculateRecipeCost(
    recipe: CostRecipe,
    ingredientsMap: ReadonlyMap<string, CostIngredient>,
    recipesMap: ReadonlyMap<string, CostRecipe>,
    visited: Set<string> = new Set<string>()
): RecipeCostBreakdown {
    const nextVisited = new Set(visited);
    if (recipe.id) {
        nextVisited.add(recipe.id);
    }

    let hasCycleError = false;
    let hasMissingItems = false;

    const resolvedRaw: Omit<ResolvedRecipeItem, 'sharePercent'>[] = recipe.items.map((item) => {
        const safeQty = Number.isFinite(item.qty) && item.qty >= 0 ? item.qty : 0;

        if (item.itemType === 'sub_recipe') {
            const sub = recipesMap.get(item.refId);
            if (!sub) {
                hasMissingItems = true;
                return {
                    id: item.id,
                    itemType: 'sub_recipe',
                    refId: item.refId,
                    name: '(ไม่พบสูตรย่อย)',
                    qty: safeQty,
                    unit: item.unit,
                    unitCost: 0,
                    lineCost: 0,
                    isMissing: true,
                    hasCycle: false,
                    unitMismatch: false,
                    isSubRecipe: true
                };
            }

            if (nextVisited.has(sub.id)) {
                hasCycleError = true;
                return {
                    id: item.id,
                    itemType: 'sub_recipe',
                    refId: item.refId,
                    name: `${sub.name} (วนซ้ำ)`,
                    qty: safeQty,
                    unit: item.unit,
                    unitCost: 0,
                    lineCost: 0,
                    isMissing: false,
                    hasCycle: true,
                    unitMismatch: false,
                    isSubRecipe: true
                };
            }

            const subBreakdown = calculateRecipeCost(sub, ingredientsMap, recipesMap, nextVisited);
            if (subBreakdown.hasCycleError) hasCycleError = true;
            if (subBreakdown.hasMissingItems) hasMissingItems = true;

            const convertedQty = convertQuantity(safeQty, item.unit, sub.yieldUnit);
            const unitMismatch = convertedQty === null;
            const qtyInYieldUnit = convertedQty ?? safeQty;
            const unitCost = subBreakdown.costPerUnit;
            const lineCost = unitMismatch ? 0 : qtyInYieldUnit * unitCost;

            return {
                id: item.id,
                itemType: 'sub_recipe',
                refId: sub.id,
                name: sub.name,
                qty: safeQty,
                unit: item.unit,
                unitCost: safeQty > 0 ? lineCost / safeQty : unitCost,
                lineCost,
                isMissing: false,
                hasCycle: false,
                unitMismatch,
                isSubRecipe: true
            };
        }

        const ing = ingredientsMap.get(item.refId);
        if (!ing) {
            hasMissingItems = true;
            return {
                id: item.id,
                itemType: 'ingredient',
                refId: item.refId,
                name: '(ไม่พบวัตถุดิบ)',
                qty: safeQty,
                unit: item.unit,
                unitCost: 0,
                lineCost: 0,
                isMissing: true,
                hasCycle: false,
                unitMismatch: false,
                isSubRecipe: false
            };
        }

        const baseUnitCost = getIngredientBaseCostPerUnit(ing);
        const convertedQty = convertQuantity(
            safeQty,
            item.unit,
            ing.baseUnit,
            ing.purchaseUnit,
            ing.baseUnit,
            ing.conversionFactor
        );
        const unitMismatch = convertedQty === null;
        const lineCost = convertedQty !== null ? convertedQty * baseUnitCost : 0;
        const effectiveDisplayUnitCost = safeQty > 0 ? lineCost / safeQty : baseUnitCost;

        return {
            id: item.id,
            itemType: 'ingredient',
            refId: ing.id,
            name: ing.name,
            qty: safeQty,
            unit: item.unit,
            unitCost: effectiveDisplayUnitCost,
            lineCost,
            isMissing: false,
            hasCycle: false,
            unitMismatch,
            isSubRecipe: false
        };
    });

    const ingredientCost = resolvedRaw.reduce((sum, item) => sum + item.lineCost, 0);
    const items: ResolvedRecipeItem[] = resolvedRaw.map((item) => ({
        ...item,
        sharePercent: ingredientCost > 0 ? (item.lineCost / ingredientCost) * 100 : 0
    }));

    const safeOverheadValue =
        Number.isFinite(recipe.overheadValue) && recipe.overheadValue >= 0
            ? recipe.overheadValue
            : 0;
    const overheadCost =
        recipe.overheadMode === 'percent'
            ? ingredientCost * (safeOverheadValue / 100)
            : safeOverheadValue;

    const totalBatchCost = ingredientCost + overheadCost;
    const safeYieldQty = Number.isFinite(recipe.yieldQty) && recipe.yieldQty > 0 ? recipe.yieldQty : 1;
    const costPerUnit = totalBatchCost / safeYieldQty;

    const recommendedPrice = computeRecommendedPrice(costPerUnit, recipe.targetMarginPercent);
    const activePrice =
        recipe.pricingMode === 'selling_price'
            ? Number.isFinite(recipe.sellingPrice) && recipe.sellingPrice >= 0
                ? recipe.sellingPrice
                : 0
            : recommendedPrice;

    const profitPerUnit = activePrice - costPerUnit;
    const totalBatchProfit = profitPerUnit * safeYieldQty;
    const grossMarginPercent = activePrice > 0 ? (profitPerUnit / activePrice) * 100 : 0;
    const markupPercent = costPerUnit > 0 ? (profitPerUnit / costPerUnit) * 100 : 0;

    const topCostDrivers = [...items]
        .filter((item) => item.lineCost > 0)
        .sort((a, b) => b.lineCost - a.lineCost)
        .slice(0, 5);

    return {
        ingredientCost,
        overheadCost,
        totalBatchCost,
        costPerUnit,
        recommendedPrice,
        activePrice,
        profitPerUnit,
        totalBatchProfit,
        grossMarginPercent,
        markupPercent,
        items,
        topCostDrivers,
        hasCycleError,
        hasMissingItems
    };
}

// ============================================================
// Cycle Pre-Check & Ripple Impact Analysis
// ============================================================

export function wouldCreateCycle(
    parentRecipeId: string | null,
    candidateSubRecipeId: string,
    recipesMap: ReadonlyMap<string, CostRecipe>
): boolean {
    if (!parentRecipeId) return false;
    if (parentRecipeId === candidateSubRecipeId) return true;

    const visited = new Set<string>();
    const stack: string[] = [candidateSubRecipeId];

    while (stack.length > 0) {
        const currentId = stack.pop();
        if (!currentId || visited.has(currentId)) continue;
        visited.add(currentId);

        const recipe = recipesMap.get(currentId);
        if (!recipe) continue;

        for (const item of recipe.items) {
            if (item.itemType === 'sub_recipe') {
                if (item.refId === parentRecipeId) return true;
                stack.push(item.refId);
            }
        }
    }

    return false;
}

export function findRecipesAffectedByIngredient(
    ingredientId: string,
    recipes: readonly CostRecipe[]
): CostRecipe[] {
    const directlyAffectedIds = new Set<string>();
    for (const recipe of recipes) {
        if (recipe.items.some((item) => item.itemType === 'ingredient' && item.refId === ingredientId)) {
            directlyAffectedIds.add(recipe.id);
        }
    }

    const affectedIds = new Set<string>(directlyAffectedIds);
    let expanded = true;
    while (expanded) {
        expanded = false;
        for (const recipe of recipes) {
            if (affectedIds.has(recipe.id)) continue;
            const referencesAffectedSub = recipe.items.some(
                (item) => item.itemType === 'sub_recipe' && affectedIds.has(item.refId)
            );
            if (referencesAffectedSub) {
                affectedIds.add(recipe.id);
                expanded = true;
            }
        }
    }

    return recipes.filter((r) => affectedIds.has(r.id));
}

export interface RippleImpactRow {
    recipeId: string;
    recipeName: string;
    oldCostPerUnit: number;
    newCostPerUnit: number;
    deltaPerUnit: number;
}

export function simulateIngredientPriceChange(
    ingredient: CostIngredient,
    newPurchasePrice: number,
    allIngredients: readonly CostIngredient[],
    allRecipes: readonly CostRecipe[]
): RippleImpactRow[] {
    const affectedRecipes = findRecipesAffectedByIngredient(ingredient.id, allRecipes);
    if (affectedRecipes.length === 0) return [];

    const oldIngMap = new Map(allIngredients.map((i) => [i.id, i]));
    const newIngMap = new Map(oldIngMap);
    newIngMap.set(ingredient.id, { ...ingredient, purchasePrice: newPurchasePrice });

    const recipesMap = new Map(allRecipes.map((r) => [r.id, r]));

    return affectedRecipes.map((recipe) => {
        const before = calculateRecipeCost(recipe, oldIngMap, recipesMap);
        const after = calculateRecipeCost(recipe, newIngMap, recipesMap);
        return {
            recipeId: recipe.id,
            recipeName: recipe.name,
            oldCostPerUnit: before.costPerUnit,
            newCostPerUnit: after.costPerUnit,
            deltaPerUnit: after.costPerUnit - before.costPerUnit
        };
    });
}

// ============================================================
// Batch Scaler, Share Text & Backup Validation
// ============================================================

export interface ScaledRecipeItem extends ResolvedRecipeItem {
    scaledQty: number;
    scaledLineCost: number;
}

export interface ScaledRecipeBreakdown {
    scaleFactor: number;
    targetYieldQty: number;
    scaledIngredientCost: number;
    scaledOverheadCost: number;
    scaledTotalCost: number;
    scaledItems: ScaledRecipeItem[];
}

export function scaleRecipeBreakdown(
    recipe: CostRecipe,
    breakdown: RecipeCostBreakdown,
    targetYieldQty: number
): ScaledRecipeBreakdown {
    const baseYield = recipe.yieldQty > 0 ? recipe.yieldQty : 1;
    const safeTarget = Number.isFinite(targetYieldQty) && targetYieldQty > 0 ? targetYieldQty : baseYield;
    const scaleFactor = safeTarget / baseYield;

    return {
        scaleFactor,
        targetYieldQty: safeTarget,
        scaledIngredientCost: breakdown.ingredientCost * scaleFactor,
        scaledOverheadCost: breakdown.overheadCost * scaleFactor,
        scaledTotalCost: breakdown.totalBatchCost * scaleFactor,
        scaledItems: breakdown.items.map((item) => ({
            ...item,
            scaledQty: item.qty * scaleFactor,
            scaledLineCost: item.lineCost * scaleFactor
        }))
    };
}

export function formatRecipeShareText(
    recipe: CostRecipe,
    breakdown: RecipeCostBreakdown,
    targetYieldQty?: number
): string {
    const scaled = scaleRecipeBreakdown(recipe, breakdown, targetYieldQty ?? recipe.yieldQty);
    const lines: string[] = [
        `📋 สูตร: ${recipe.name} (${scaled.targetYieldQty} ${recipe.yieldUnit})`,
        '━━━━━━━━━━━━━━',
        '🧁 ส่วนผสม:'
    ];

    scaled.scaledItems.forEach((item, index) => {
        const qtyStr = Number.isInteger(item.scaledQty)
            ? item.scaledQty.toString()
            : item.scaledQty.toFixed(2).replace(/\.?0+$/, '');
        lines.push(
            `${index + 1}. ${item.name}: ${qtyStr} ${item.unit} (฿${item.scaledLineCost.toFixed(2)})`
        );
    });

    lines.push('━━━━━━━━━━━━━━');
    lines.push(`ต้นทุนวัตถุดิบ: ฿${scaled.scaledIngredientCost.toFixed(2)}`);
    if (scaled.scaledOverheadCost > 0) {
        lines.push(`ค่าแฝง/บรรจุภัณฑ์: ฿${scaled.scaledOverheadCost.toFixed(2)}`);
    }
    lines.push(`ต้นทุนรวมทั้งสูตร: ฿${scaled.scaledTotalCost.toFixed(2)}`);
    lines.push(`ต้นทุนต่อ${recipe.yieldUnit}: ฿${breakdown.costPerUnit.toFixed(2)}`);
    lines.push(
        `ราคาขาย: ฿${breakdown.activePrice.toFixed(2)} | กำไรต่อ${recipe.yieldUnit}: ฿${breakdown.profitPerUnit.toFixed(2)} (${breakdown.grossMarginPercent.toFixed(1)}%)`
    );

    if (recipe.note?.trim()) {
        lines.push('');
        lines.push(`📝 หมายเหตุ/วิธีทำ: ${recipe.note.trim()}`);
    }

    return lines.join('\n');
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function validateCostingBackup(
    raw: unknown
): { valid: true; data: CostingBackupPayload } | { valid: false; error: string } {
    if (!isObjectRecord(raw)) {
        return { valid: false, error: 'โครงสร้างไฟล์ไม่ถูกต้อง (ต้องเป็น JSON Object)' };
    }
    if (raw.version !== 1) {
        return { valid: false, error: 'ไม่รองรับเวอร์ชันของไฟล์สำรองนี้ (ต้องเป็น version: 1)' };
    }
    if (!Array.isArray(raw.categories) || !Array.isArray(raw.ingredients) || !Array.isArray(raw.recipes)) {
        return { valid: false, error: 'ไฟล์สำรองขาดหมวดหมู่ วัตถุดิบ หรือสูตรอาหาร' };
    }

    for (const cat of raw.categories) {
        if (
            !isObjectRecord(cat) ||
            typeof cat.id !== 'string' ||
            (cat.kind !== 'ingredient' && cat.kind !== 'recipe') ||
            typeof cat.name !== 'string' ||
            !cat.name.trim()
        ) {
            return { valid: false, error: 'ข้อมูลหมวดหมู่ในไฟล์สำรองไม่ถูกต้อง' };
        }
    }

    for (const ing of raw.ingredients) {
        if (
            !isObjectRecord(ing) ||
            typeof ing.id !== 'string' ||
            typeof ing.name !== 'string' ||
            !ing.name.trim() ||
            typeof ing.purchaseQty !== 'number' ||
            ing.purchaseQty <= 0 ||
            typeof ing.purchasePrice !== 'number' ||
            ing.purchasePrice < 0 ||
            typeof ing.purchaseUnit !== 'string' ||
            typeof ing.baseUnit !== 'string'
        ) {
            return { valid: false, error: 'ข้อมูลวัตถุดิบในไฟล์สำรองไม่ถูกต้อง' };
        }
    }

    for (const rec of raw.recipes) {
        if (
            !isObjectRecord(rec) ||
            typeof rec.id !== 'string' ||
            typeof rec.name !== 'string' ||
            !rec.name.trim() ||
            typeof rec.yieldQty !== 'number' ||
            rec.yieldQty <= 0 ||
            !Array.isArray(rec.items)
        ) {
            return { valid: false, error: 'ข้อมูลสูตรอาหารในไฟล์สำรองไม่ถูกต้อง' };
        }
    }

    return {
        valid: true,
        data: raw as unknown as CostingBackupPayload
    };
}

export type CostCategoryMap = ReadonlyMap<string, CostCategory>;
