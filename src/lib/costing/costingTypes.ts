export type CostCategoryKind = 'ingredient' | 'recipe';

export interface CostCategory {
    id: string;
    kind: CostCategoryKind;
    name: string;
    sortOrder: number;
    createdAt: string;
}

export interface CostIngredient {
    id: string;
    categoryId: string | null;
    name: string;
    purchaseQty: number;
    purchaseUnit: string;
    baseUnit: string;
    conversionFactor: number;
    purchasePrice: number;
    isPinned: boolean;
    note?: string;
    createdAt: string;
    updatedAt: string;
}

export type OverheadMode = 'percent' | 'fixed';
export type PricingMode = 'target_margin' | 'selling_price';
export type CostRecipeItemType = 'ingredient' | 'sub_recipe';

export interface CostRecipeItem {
    id: string;
    itemType: CostRecipeItemType;
    refId: string;
    qty: number;
    unit: string;
}

export interface CostRecipe {
    id: string;
    categoryId: string | null;
    name: string;
    yieldQty: number;
    yieldUnit: string;
    isSubRecipe: boolean;
    overheadMode: OverheadMode;
    overheadValue: number;
    pricingMode: PricingMode;
    targetMarginPercent: number;
    sellingPrice: number;
    note?: string;
    items: CostRecipeItem[];
    createdAt: string;
    updatedAt: string;
}

export interface CostingBackupPayload {
    version: 1;
    exportedAt: string;
    categories: CostCategory[];
    ingredients: CostIngredient[];
    recipes: CostRecipe[];
}
