import {
    Ingredient,
    Product,
    ProductSaleLog,
    RecipeItem
} from '@/types';

export const CONSIGNMENT_ONLY_MARKET_ID = 'consignment_only';

export interface MenuCategoryOption {
    readonly value: string;
    readonly label: string;
    readonly icon: string;
}

export const MENU_CATEGORIES: readonly MenuCategoryOption[] = [
    { value: 'Cake', label: 'เค้ก (Cake)', icon: '🍰' },
    { value: 'Bakery', label: 'เบเกอรี่ (Bakery)', icon: '🥐' },
    { value: 'Bread', label: 'ขนมปัง (Bread)', icon: '🍞' },
    { value: 'Tart', label: 'ทาร์ต/พาย (Tart/Pie)', icon: '🥧' },
    { value: 'Dessert', label: 'ขนมหวาน (Dessert)', icon: '🧁' },
    { value: 'Coffee', label: 'กาแฟ (Coffee)', icon: '☕' },
    { value: 'Tea', label: 'ชา (Tea)', icon: '🍵' },
    { value: 'Beverage', label: 'เครื่องดื่มอื่นๆ (Beverage)', icon: '🥤' },
    { value: 'Snack Box', label: 'สแน็คบ็อกซ์ (Snack Box)', icon: '📦' }
] as const;

const CATEGORY_MAP = new Map<string, MenuCategoryOption>(
    MENU_CATEGORIES.map((item) => [item.value, item])
);

export function getCategoryIcon(category?: string): string {
    if (!category) return '🍽️';
    return CATEGORY_MAP.get(category)?.icon ?? '🍽️';
}

export function getCategoryLabel(category?: string): string {
    if (!category) return 'ไม่ระบุหมวดหมู่';
    return CATEGORY_MAP.get(category)?.label ?? category;
}

export function getAvailableCategories(products: readonly Product[]): string[] {
    const categories = MENU_CATEGORIES.map((c) => c.value);
    const seen = new Set<string>(categories);

    for (const product of products) {
        const trimmed = product.category?.trim();
        if (trimmed && !seen.has(trimmed)) {
            seen.add(trimmed);
            categories.push(trimmed);
        }
    }

    return categories;
}

export type DistributionMode = 'all' | 'specific' | 'consignment_only';

export function isConsignmentOnlyProduct(product: Pick<Product, 'marketIds'>): boolean {
    return Array.isArray(product.marketIds) && product.marketIds.includes(CONSIGNMENT_ONLY_MARKET_ID);
}

export function getSpecificMarketIds(marketIds?: readonly string[]): string[] {
    if (!Array.isArray(marketIds)) return [];
    const seen = new Set<string>();
    const result: string[] = [];

    for (const rawId of marketIds) {
        const id = rawId.trim();
        if (!id || id === CONSIGNMENT_ONLY_MARKET_ID || seen.has(id)) continue;
        seen.add(id);
        result.push(id);
    }

    return result;
}

export function getProductDistributionMode(marketIds?: readonly string[]): DistributionMode {
    if (Array.isArray(marketIds) && marketIds.includes(CONSIGNMENT_ONLY_MARKET_ID)) {
        return 'consignment_only';
    }
    if (getSpecificMarketIds(marketIds).length === 0) {
        return 'all';
    }
    return 'specific';
}

export function buildMarketIdsForMode(
    mode: DistributionMode,
    selectedMarketIds: readonly string[]
): string[] {
    if (mode === 'all') return [];
    if (mode === 'consignment_only') return [CONSIGNMENT_ONLY_MARKET_ID];
    return getSpecificMarketIds(selectedMarketIds);
}

export type MenuStatusFilter = 'all' | 'active' | 'inactive' | 'consignment';

export interface ProductFilterState {
    query: string;
    status: MenuStatusFilter;
    category: string;
    marketId: string;
}

export function filterProducts(
    products: readonly Product[],
    filter: ProductFilterState
): Product[] {
    const normalizedQuery = filter.query.trim().toLowerCase();

    return products.filter((product) => {
        if (filter.status === 'active' && product.isActive === false) return false;
        if (filter.status === 'inactive' && product.isActive !== false) return false;
        if (filter.status === 'consignment' && !isConsignmentOnlyProduct(product)) return false;

        if (filter.category && filter.category !== 'all' && product.category !== filter.category) {
            return false;
        }

        if (filter.marketId && filter.marketId !== 'all') {
            if (isConsignmentOnlyProduct(product)) return false;
            const specificIds = getSpecificMarketIds(product.marketIds);
            if (specificIds.length > 0 && !specificIds.includes(filter.marketId)) {
                return false;
            }
        }

        if (normalizedQuery) {
            const matchesProduct =
                product.name.toLowerCase().includes(normalizedQuery) ||
                (product.flavor ?? '').toLowerCase().includes(normalizedQuery) ||
                (product.category ?? '').toLowerCase().includes(normalizedQuery);
            const matchesVariant = (product.variants ?? []).some((variant) =>
                variant.name.toLowerCase().includes(normalizedQuery)
            );
            if (!matchesProduct && !matchesVariant) return false;
        }

        return true;
    });
}

export interface MenuStatsSummary {
    total: number;
    activeCount: number;
    inactiveCount: number;
    consignmentCount: number;
    totalVariants: number;
}

export function summarizeMenuStats(products: readonly Product[]): MenuStatsSummary {
    let activeCount = 0;
    let inactiveCount = 0;
    let consignmentCount = 0;
    let totalVariants = 0;

    for (const product of products) {
        if (product.isActive === false) {
            inactiveCount += 1;
        } else {
            activeCount += 1;
        }

        if (isConsignmentOnlyProduct(product)) {
            consignmentCount += 1;
        }

        totalVariants += product.variants?.length ?? 0;
    }

    return {
        total: products.length,
        activeCount,
        inactiveCount,
        consignmentCount,
        totalVariants
    };
}

export interface ProductPricingSummary {
    minPrice: number;
    maxPrice: number;
    effectiveCost: number;
    profit: number;
    profitMargin: number;
    hasEstimatedCost: boolean;
    isNegativeMargin: boolean;
}

export function calculateProductPricingSummary(product: Product): ProductPricingSummary {
    const basePrice = Number.isFinite(product.price) ? product.price : 0;
    const baseCost = Number.isFinite(product.cost) ? product.cost : 0;
    const variants = product.variants ?? [];

    if (variants.length === 0) {
        const profit = basePrice - baseCost;
        const profitMargin = basePrice > 0 ? (profit / basePrice) * 100 : 0;
        return {
            minPrice: basePrice,
            maxPrice: basePrice,
            effectiveCost: baseCost,
            profit,
            profitMargin,
            hasEstimatedCost: false,
            isNegativeMargin: profit < 0
        };
    }

    const prices = variants.map((v) => (Number.isFinite(v.price) ? v.price : 0));
    const minPrice = Math.min(...prices);
    const maxPrice = Math.max(...prices);
    const totalCost = variants.reduce((sum, v) => {
        const vCost = Number.isFinite(v.cost) && v.cost > 0 ? v.cost : baseCost;
        return sum + vCost;
    }, 0);
    const effectiveCost = totalCost / variants.length;
    const profit = minPrice - effectiveCost;
    const profitMargin = minPrice > 0 ? (profit / minPrice) * 100 : 0;
    const hasEstimatedCost = variants.some((v) => !(Number.isFinite(v.cost) && v.cost > 0));

    return {
        minPrice,
        maxPrice,
        effectiveCost,
        profit,
        profitMargin,
        hasEstimatedCost,
        isNegativeMargin: profit < 0
    };
}

export interface ProductSalesHistorySummary {
    rowCount: number;
    totalUnitsSold: number;
}

export function countProductSalesHistory(
    productId: string,
    productSales: readonly ProductSaleLog[]
): ProductSalesHistorySummary {
    let rowCount = 0;
    let totalUnitsSold = 0;

    for (const log of productSales) {
        if (log.productId === productId) {
            rowCount += 1;
            totalUnitsSold += Number.isFinite(log.quantitySold) ? log.quantitySold : 0;
        }
    }

    return { rowCount, totalUnitsSold };
}

export interface RecipeTotals {
    totalBatchCost: number;
    costPerUnit: number;
}

export function calculateRecipeTotals(
    items: readonly RecipeItem[],
    yieldQty: number,
    ingredients: readonly Ingredient[]
): RecipeTotals {
    const ingredientMap = new Map(ingredients.map((ing) => [ing.id, ing]));
    let totalBatchCost = 0;

    for (const item of items) {
        const ingredient = ingredientMap.get(item.ingredientId);
        if (!ingredient) continue;
        if (!Number.isFinite(item.quantity) || item.quantity <= 0) continue;
        const unitCost = Number.isFinite(ingredient.costPerUnit) ? ingredient.costPerUnit : 0;
        totalBatchCost += item.quantity * unitCost;
    }

    const costPerUnit = Number.isFinite(yieldQty) && yieldQty > 0
        ? totalBatchCost / yieldQty
        : 0;

    return { totalBatchCost, costPerUnit };
}

export interface DraftVariantInput {
    id: string;
    name: string;
    price: number;
    cost: number;
}

export interface ProductDraftValidationInput {
    name: string;
    price: number;
    cost: number;
    distributionMode: DistributionMode;
    selectedMarketIds: readonly string[];
    variants?: readonly DraftVariantInput[];
}

export interface ProductValidationResult {
    errors: string[];
    warnings: string[];
}

export function validateProductDraft(
    input: ProductDraftValidationInput,
    existingProducts: readonly Product[],
    editingProductId?: string
): ProductValidationResult {
    const errors: string[] = [];
    const warnings: string[] = [];

    const trimmedName = input.name.trim();
    if (!trimmedName) {
        errors.push('กรุณาระบุชื่อเมนู');
    }

    if (!Number.isFinite(input.price) || input.price <= 0) {
        errors.push('ราคาขายต้องมากกว่า 0 บาท');
    }

    if (!Number.isFinite(input.cost) || input.cost < 0) {
        errors.push('ต้นทุนต้องเป็นตัวเลขที่มากกว่าหรือเท่ากับ 0');
    }

    if (input.distributionMode === 'specific' && getSpecificMarketIds(input.selectedMarketIds).length === 0) {
        errors.push('กรุณาเลือกอย่างน้อย 1 ตลาด หรือเปลี่ยนเป็น "วางขายทุกตลาด"');
    }

    const variants = input.variants ?? [];
    for (let i = 0; i < variants.length; i += 1) {
        const variant = variants[i];
        const vLabel = variant.name.trim() || `รายการที่ ${i + 1}`;
        if (!variant.name.trim()) {
            errors.push(`ตัวเลือกที่ ${i + 1}: กรุณาระบุชื่อตัวเลือก`);
        }
        if (!Number.isFinite(variant.price) || variant.price <= 0) {
            errors.push(`ตัวเลือก "${vLabel}": ราคาขายต้องมากกว่า 0 บาท`);
        }
        if (!Number.isFinite(variant.cost) || variant.cost < 0) {
            errors.push(`ตัวเลือก "${vLabel}": ต้นทุนต้องมากกว่าหรือเท่ากับ 0`);
        }
    }

    if (trimmedName) {
        const lowerName = trimmedName.toLowerCase();
        const duplicate = existingProducts.find(
            (p) => p.id !== editingProductId && p.name.trim().toLowerCase() === lowerName
        );
        if (duplicate) {
            warnings.push(`มีเมนูชื่อ "${duplicate.name}" อยู่ในระบบแล้ว`);
        }
    }

    const hasMainNegativeMargin =
        Number.isFinite(input.price) &&
        input.price > 0 &&
        Number.isFinite(input.cost) &&
        input.cost > input.price;

    const hasVariantNegativeMargin = variants.some((variant) => {
        if (!Number.isFinite(variant.price) || variant.price <= 0) return false;
        const effectiveCost = Number.isFinite(variant.cost) && variant.cost > 0
            ? variant.cost
            : input.cost;
        return Number.isFinite(effectiveCost) && effectiveCost > variant.price;
    });

    if (hasMainNegativeMargin || hasVariantNegativeMargin) {
        warnings.push('ต้นทุนสูงกว่าราคาขาย (กำไรติดลบ)');
    }

    const hasAnyVariantCost = variants.some((v) => Number.isFinite(v.cost) && v.cost > 0);
    if (Number.isFinite(input.cost) && input.cost === 0 && !hasAnyVariantCost) {
        warnings.push('ยังไม่ได้ระบุต้นทุน (ต้นทุนเป็น ฿0) กำไรในรายงานจะคำนวณเต็มราคาขาย');
    }

    return { errors, warnings };
}
