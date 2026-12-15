import { describe, it, expect } from 'vitest';
import {
    calculateRecipeCost,
    convertQuantity,
    findRecipesAffectedByIngredient,
    formatRecipeShareText,
    getIngredientBaseCostPerUnit,
    scaleRecipeBreakdown,
    simulateIngredientPriceChange,
    suggestConversionPreset,
    validateCostingBackup,
    wouldCreateCycle
} from '@/src/lib/costing/costingEngine';
import { CostIngredient, CostRecipe } from '@/src/lib/costing/costingTypes';

const makeIng = (overrides: Partial<CostIngredient> = {}): CostIngredient => ({
    id: 'ing-1',
    categoryId: null,
    name: 'แป้งเค้ก',
    purchaseQty: 1,
    purchaseUnit: 'กก.',
    baseUnit: 'กรัม',
    conversionFactor: 1000,
    purchasePrice: 50,
    isPinned: false,
    createdAt: '',
    updatedAt: '',
    ...overrides
});

const makeRecipe = (overrides: Partial<CostRecipe> = {}): CostRecipe => ({
    id: 'rec-1',
    categoryId: null,
    name: 'ทาร์ตไข่',
    yieldQty: 20,
    yieldUnit: 'ชิ้น',
    isSubRecipe: false,
    overheadMode: 'percent',
    overheadValue: 0,
    pricingMode: 'target_margin',
    targetMarginPercent: 50,
    sellingPrice: 0,
    items: [],
    createdAt: '',
    updatedAt: '',
    ...overrides
});

describe('src/lib/costing/costingEngine', () => {
    describe('unit conversion & base cost', () => {
        it('converts metric weight/volume and custom pack units accurately', () => {
            expect(convertQuantity(1, 'กก.', 'กรัม')).toBe(1000);
            expect(convertQuantity(250, 'กรัม', 'กก.')).toBe(0.25);
            expect(convertQuantity(0.5, 'ลิตร', 'มล.')).toBe(500);
            expect(convertQuantity(2, 'ช้อนโต๊ะ', 'มล.')).toBe(30);
            expect(convertQuantity(1, 'แผง', 'ฟอง', 'แผง', 'ฟอง', 30)).toBe(30);
            expect(convertQuantity(15, 'ฟอง', 'แผง', 'แผง', 'ฟอง', 30)).toBe(0.5);
            expect(convertQuantity(100, 'กรัม', 'ชิ้น')).toBeNull();
        });

        it('computes base cost per unit and suggests smart unit presets', () => {
            const flour = makeIng({ purchaseQty: 1, purchaseUnit: 'กก.', baseUnit: 'กรัม', conversionFactor: 1000, purchasePrice: 50 });
            expect(getIngredientBaseCostPerUnit(flour)).toBeCloseTo(0.05, 6);

            const eggs = makeIng({ purchaseQty: 1, purchaseUnit: 'แผง', baseUnit: 'ฟอง', conversionFactor: 30, purchasePrice: 120 });
            expect(getIngredientBaseCostPerUnit(eggs)).toBeCloseTo(4, 6);

            expect(suggestConversionPreset('กก.')).toEqual({ baseUnit: 'กรัม', conversionFactor: 1000 });
            expect(suggestConversionPreset('แผง')).toEqual({ baseUnit: 'ฟอง', conversionFactor: 30 });
        });
    });

    describe('recursive sub-recipe costing & cycle detection', () => {
        it('calculates sub-recipe cost recursively and detects cycles safely', () => {
            const milk = makeIng({ id: 'milk', name: 'นมสด', purchaseQty: 1, purchaseUnit: 'ลิตร', baseUnit: 'มล.', conversionFactor: 1000, purchasePrice: 60 });
            const sugar = makeIng({ id: 'sugar', name: 'น้ำตาล', purchaseQty: 1, purchaseUnit: 'กก.', baseUnit: 'กรัม', conversionFactor: 1000, purchasePrice: 30 });

            // Sub-recipe custard yields 500 g: 500 ml milk (30 THB) + 100 g sugar (3 THB) = 33 THB => 0.066 THB/g
            const custard = makeRecipe({
                id: 'sub-custard',
                name: 'คัสตาร์ด',
                yieldQty: 500,
                yieldUnit: 'กรัม',
                isSubRecipe: true,
                items: [
                    { id: 'i1', itemType: 'ingredient', refId: 'milk', qty: 500, unit: 'มล.' },
                    { id: 'i2', itemType: 'ingredient', refId: 'sugar', qty: 100, unit: 'กรัม' }
                ]
            });

            // Main tart recipe uses 250 g of custard = 16.5 THB total => for 10 pcs = 1.65 THB/pc
            const tart = makeRecipe({
                id: 'main-tart',
                name: 'ทาร์ตไข่',
                yieldQty: 10,
                yieldUnit: 'ชิ้น',
                items: [{ id: 'i3', itemType: 'sub_recipe', refId: 'sub-custard', qty: 250, unit: 'กรัม' }]
            });

            const ingMap = new Map([
                [milk.id, milk],
                [sugar.id, sugar]
            ]);
            const recMap = new Map([
                [custard.id, custard],
                [tart.id, tart]
            ]);

            const tartResult = calculateRecipeCost(tart, ingMap, recMap);
            expect(tartResult.hasCycleError).toBe(false);
            expect(tartResult.totalBatchCost).toBeCloseTo(16.5, 4);
            expect(tartResult.costPerUnit).toBeCloseTo(1.65, 4);

            // Cycle test: A <-> B
            const cycA = makeRecipe({
                id: 'cyc-a',
                name: 'A',
                yieldQty: 1,
                yieldUnit: 'สูตร',
                items: [{ id: 'x1', itemType: 'sub_recipe', refId: 'cyc-b', qty: 1, unit: 'สูตร' }]
            });
            const cycB = makeRecipe({
                id: 'cyc-b',
                name: 'B',
                yieldQty: 1,
                yieldUnit: 'สูตร',
                items: [{ id: 'x2', itemType: 'sub_recipe', refId: 'cyc-a', qty: 1, unit: 'สูตร' }]
            });
            const cycMap = new Map([
                [cycA.id, cycA],
                [cycB.id, cycB]
            ]);

            expect(wouldCreateCycle('cyc-a', 'cyc-b', cycMap)).toBe(true);
            const cycResult = calculateRecipeCost(cycA, ingMap, cycMap);
            expect(cycResult.hasCycleError).toBe(true);
        });
    });

    describe('ripple update simulation', () => {
        it('finds direct & transitive affected recipes and simulates cost delta', () => {
            const butter = makeIng({ id: 'butter', name: 'เนยสด', purchaseQty: 1, purchaseUnit: 'กก.', baseUnit: 'กรัม', conversionFactor: 1000, purchasePrice: 200 });
            const sauce = makeRecipe({
                id: 'sub-sauce',
                name: 'ซอสเนย',
                yieldQty: 200,
                yieldUnit: 'กรัม',
                isSubRecipe: true,
                items: [{ id: 's1', itemType: 'ingredient', refId: 'butter', qty: 100, unit: 'กรัม' }]
            });
            const bun = makeRecipe({
                id: 'main-bun',
                name: 'ขนมปังเนยสด',
                yieldQty: 10,
                yieldUnit: 'ชิ้น',
                items: [{ id: 'b1', itemType: 'sub_recipe', refId: 'sub-sauce', qty: 200, unit: 'กรัม' }]
            });

            const affected = findRecipesAffectedByIngredient('butter', [sauce, bun]);
            expect(affected.map((r) => r.id)).toEqual(['sub-sauce', 'main-bun']);

            // Double butter price 200 -> 400 (+200): bun batch cost doubles from 20 -> 40 (+2.00 per bun)
            const sim = simulateIngredientPriceChange(butter, 400, [butter], [sauce, bun]);
            const bunImpact = sim.find((s) => s.recipeId === 'main-bun');
            expect(bunImpact).toBeDefined();
            expect(bunImpact?.oldCostPerUnit).toBeCloseTo(2, 5);
            expect(bunImpact?.newCostPerUnit).toBeCloseTo(4, 5);
            expect(bunImpact?.deltaPerUnit).toBeCloseTo(2, 5);
        });
    });

    describe('overhead, 2-way pricing, batch scaler & top cost drivers', () => {
        const ingA = makeIng({ id: 'a', name: 'วิปครีม', purchaseQty: 1000, purchaseUnit: 'มล.', baseUnit: 'มล.', conversionFactor: 1, purchasePrice: 150 });
        const ingB = makeIng({ id: 'b', name: 'น้ำตาล', purchaseQty: 1000, purchaseUnit: 'กรัม', baseUnit: 'กรัม', conversionFactor: 1, purchasePrice: 25 });
        const ingMap = new Map([
            [ingA.id, ingA],
            [ingB.id, ingB]
        ]);

        it('computes overhead modes, target_margin pricing, and selling_price margin/markup', () => {
            const recMargin = makeRecipe({
                id: 'r-margin',
                yieldQty: 10,
                overheadMode: 'percent',
                overheadValue: 10,
                pricingMode: 'target_margin',
                targetMarginPercent: 50,
                items: [
                    { id: '1', itemType: 'ingredient', refId: 'a', qty: 500, unit: 'มล.' }, // 75 THB
                    { id: '2', itemType: 'ingredient', refId: 'b', qty: 1000, unit: 'กรัม' } // 25 THB
                ]
            });

            const res1 = calculateRecipeCost(recMargin, ingMap, new Map());
            expect(res1.ingredientCost).toBeCloseTo(100, 5);
            expect(res1.overheadCost).toBeCloseTo(10, 5);
            expect(res1.totalBatchCost).toBeCloseTo(110, 5);
            expect(res1.costPerUnit).toBeCloseTo(11, 5);
            expect(res1.recommendedPrice).toBeCloseTo(22, 5);
            expect(res1.grossMarginPercent).toBeCloseTo(50, 5);
            expect(res1.markupPercent).toBeCloseTo(100, 5);

            // Selling at a loss in selling_price mode
            const recFixedLoss = makeRecipe({
                ...recMargin,
                overheadMode: 'fixed',
                overheadValue: 40, // Total 140 => 14/unit
                pricingMode: 'selling_price',
                sellingPrice: 10
            });
            const res2 = calculateRecipeCost(recFixedLoss, ingMap, new Map());
            expect(res2.costPerUnit).toBeCloseTo(14, 5);
            expect(res2.profitPerUnit).toBeCloseTo(-4, 5);
            expect(res2.grossMarginPercent).toBeCloseTo(-40, 5);

            // Top cost drivers sum to 100%
            const shareSum = res2.topCostDrivers.reduce((s, d) => s + d.sharePercent, 0);
            expect(shareSum).toBeCloseTo(100, 5);
            expect(res2.topCostDrivers[0].name).toBe('วิปครีม');

            // Batch scaler x2 (10 -> 20 pcs)
            const scaled = scaleRecipeBreakdown(recFixedLoss, res2, 20);
            expect(scaled.scaleFactor).toBe(2);
            expect(scaled.scaledTotalCost).toBeCloseTo(280, 5);
            expect(scaled.scaledItems[0].scaledQty).toBe(1000);
        });
    });

    describe('share text & backup validation', () => {
        it('formats share text cleanly and rejects invalid backup payloads', () => {
            const ing = makeIng();
            const rec = makeRecipe({
                items: [{ id: '1', itemType: 'ingredient', refId: ing.id, qty: 200, unit: 'กรัม' }]
            });
            const breakdown = calculateRecipeCost(rec, new Map([[ing.id, ing]]), new Map());
            const text = formatRecipeShareText(rec, breakdown);
            expect(text).toContain('ทาร์ตไข่');
            expect(text).toContain('แป้งเค้ก: 200 กรัม');

            expect(validateCostingBackup(null).valid).toBe(false);
            expect(validateCostingBackup({ version: 2 }).valid).toBe(false);
            expect(
                validateCostingBackup({
                    version: 1,
                    exportedAt: '2026-12-14T00:00:00Z',
                    categories: [],
                    ingredients: [ing],
                    recipes: [rec]
                }).valid
            ).toBe(true);
        });
    });
});
