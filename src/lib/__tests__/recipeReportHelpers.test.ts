import { describe, it, expect } from 'vitest';
import {
    calculateRecipeCost,
    scaleRecipeBreakdown
} from '@/src/lib/costing/costingEngine';
import { CostIngredient, CostRecipe } from '@/src/lib/costing/costingTypes';
import {
    buildPrintableRecipeHtml,
    computeTopDriverSegments,
    computeUnitPriceComposition,
    escapeHtml,
    formatBaht,
    formatScaledQty,
    formatScaleMultiplier,
    formatUnitCost,
    getProfitHealth,
    getYieldStep,
    stepTargetYield,
    suggestRoundedPrices
} from '@/src/lib/costing/recipeReportHelpers';

const makeIng = (id: string, name: string, price: number): CostIngredient => ({
    id,
    categoryId: null,
    name,
    purchaseQty: 1000,
    purchaseUnit: 'กรัม',
    baseUnit: 'กรัม',
    conversionFactor: 1,
    purchasePrice: price,
    isPinned: false,
    createdAt: '',
    updatedAt: ''
});

const makeRecipe = (overrides: Partial<CostRecipe> = {}): CostRecipe => ({
    id: 'rec-test',
    categoryId: null,
    name: 'ครัวซองต์เนยสด',
    yieldQty: 20,
    yieldUnit: 'ชิ้น',
    isSubRecipe: false,
    overheadMode: 'percent',
    overheadValue: 10,
    pricingMode: 'target_margin',
    targetMarginPercent: 50,
    sellingPrice: 0,
    items: [],
    createdAt: '',
    updatedAt: '',
    ...overrides
});

describe('src/lib/costing/recipeReportHelpers', () => {
    describe('number and currency formatters', () => {
        it('formats scaled quantities without trailing noise and handles edge values', () => {
            expect(formatScaledQty(0)).toBe('0');
            expect(formatScaledQty(-5)).toBe('0');
            expect(formatScaledQty(Number.NaN)).toBe('0');
            expect(formatScaledQty(250)).toBe('250');
            expect(formatScaledQty(1500)).toBe('1,500');
            expect(formatScaledQty(12.5)).toBe('12.5');
            expect(formatScaledQty(0.125)).toBe('0.125');
            expect(formatScaledQty(2.0000001)).toBe('2');
        });

        it('formats scale multipliers and unit costs cleanly', () => {
            expect(formatScaleMultiplier(1)).toBe('×1');
            expect(formatScaleMultiplier(0.5)).toBe('×0.5');
            expect(formatScaleMultiplier(2.25)).toBe('×2.25');
            expect(formatScaleMultiplier(0.001)).toBe('×0.001');
            expect(formatScaleMultiplier(0.00001)).toBe('<×0.0001');
            expect(formatScaleMultiplier(0)).toBe('×1');

            expect(formatUnitCost(0)).toBe('0.00');
            expect(formatUnitCost(0.05)).toBe('0.05');
            expect(formatUnitCost(0.0025)).toBe('0.0025');
            expect(formatUnitCost(4)).toBe('4.00');
            expect(formatUnitCost(1250.5)).toBe('1,250.50');

            expect(formatBaht(1234.5)).toBe('1,234.50');
            expect(formatBaht(Number.NaN)).toBe('0.00');
        });
    });

    describe('profitability health & unit price composition', () => {
        const butter = makeIng('butter', 'เนยสด', 200);
        const flour = makeIng('flour', 'แป้งสาลี', 50);
        const ingMap = new Map([
            [butter.id, butter],
            [flour.id, flour]
        ]);

        it('classifies normal, thin, high, loss, and no-price recipes accurately', () => {
            // 500g butter (100) + 1000g flour (50) = 150 ing + 15 overhead (10%) = 165 / 10 = 16.50/unit
            const base = makeRecipe({
                yieldQty: 10,
                items: [
                    { id: '1', itemType: 'ingredient', refId: 'butter', qty: 500, unit: 'กรัม' },
                    { id: '2', itemType: 'ingredient', refId: 'flour', qty: 1000, unit: 'กรัม' }
                ]
            });

            const healthyBreakdown = calculateRecipeCost(
                { ...base, pricingMode: 'target_margin', targetMarginPercent: 50 },
                ingMap,
                new Map()
            );
            expect(getProfitHealth(healthyBreakdown).status).toBe('healthy');
            const compNormal = computeUnitPriceComposition(healthyBreakdown, 10);
            expect(compNormal.mode).toBe('normal');
            expect(compNormal.ingredientPct + compNormal.overheadPct + compNormal.profitPct).toBeCloseTo(100, 4);
            expect(compNormal.profitPct).toBeCloseTo(50, 4);

            const highBreakdown = calculateRecipeCost(
                { ...base, pricingMode: 'target_margin', targetMarginPercent: 60 },
                ingMap,
                new Map()
            );
            expect(getProfitHealth(highBreakdown).status).toBe('high');

            const thinBreakdown = calculateRecipeCost(
                { ...base, pricingMode: 'selling_price', sellingPrice: 20 },
                ingMap,
                new Map()
            );
            expect(getProfitHealth(thinBreakdown).status).toBe('thin');

            const lossBreakdown = calculateRecipeCost(
                { ...base, pricingMode: 'selling_price', sellingPrice: 12 },
                ingMap,
                new Map()
            );
            expect(getProfitHealth(lossBreakdown).status).toBe('loss');
            const compLoss = computeUnitPriceComposition(lossBreakdown, 10);
            expect(compLoss.mode).toBe('loss');
            expect(compLoss.lossPerUnit).toBeCloseTo(4.5, 4);
            expect(compLoss.profitPct).toBe(0);

            const noPriceBreakdown = calculateRecipeCost(
                { ...base, pricingMode: 'selling_price', sellingPrice: 0 },
                ingMap,
                new Map()
            );
            expect(getProfitHealth(noPriceBreakdown).status).toBe('no_price');
            expect(computeUnitPriceComposition(noPriceBreakdown, 10).mode).toBe('no_price');

            const breakEvenBreakdown = calculateRecipeCost(
                { ...base, pricingMode: 'selling_price', sellingPrice: 16.5 },
                ingMap,
                new Map()
            );
            expect(getProfitHealth(breakEvenBreakdown).status).toBe('thin');
            expect(getProfitHealth(breakEvenBreakdown).label).toContain('เท่าทุน');
        });
    });

    describe('rounded menu price suggestions & yield stepper', () => {
        it('suggests clean ฿5 / ฿10 prices strictly above unit cost', () => {
            expect(suggestRoundedPrices(32.4, 15)).toEqual([35, 40, 45]);
            expect(suggestRoundedPrices(20, 20)).toEqual([25, 30]);
            expect(suggestRoundedPrices(212, 110)).toEqual([220, 230, 240]);
            expect(suggestRoundedPrices(0, 0)).toEqual([]);
        });

        it('steps target yield safely without hitting zero or negative', () => {
            expect(getYieldStep(20)).toBe(1);
            expect(getYieldStep(100)).toBe(10);
            expect(getYieldStep(500)).toBe(50);
            expect(getYieldStep(1)).toBe(0.5);

            expect(stepTargetYield(20, 1, 20)).toBe(21);
            expect(stepTargetYield(1, -1, 20)).toBe(1);
            expect(stepTargetYield(0.5, -1, 1)).toBe(0.1);
            expect(stepTargetYield(500, 1, 500)).toBe(550);
        });
    });

    describe('top cost drivers & printable HTML safety', () => {
        it('appends an "อื่นๆ" segment when more than 5 costed ingredients exist', () => {
            const ings = Array.from({ length: 8 }, (_, idx) =>
                makeIng(`i-${idx + 1}`, `วัตถุดิบ ${idx + 1}`, (8 - idx) * 20)
            );
            const ingMap = new Map(ings.map((i) => [i.id, i]));
            const recipe = makeRecipe({
                items: ings.map((i) => ({
                    id: `item-${i.id}`,
                    itemType: 'ingredient' as const,
                    refId: i.id,
                    qty: 500,
                    unit: 'กรัม'
                }))
            });

            const breakdown = calculateRecipeCost(recipe, ingMap, new Map());
            const segments = computeTopDriverSegments(breakdown);
            expect(segments).toHaveLength(6);
            expect(segments[5].isOther).toBe(true);
            expect(segments[5].otherCount).toBe(3);

            const totalShare = segments.reduce((sum, s) => sum + s.sharePercent, 0);
            expect(totalShare).toBeCloseTo(100, 4);
        });

        it('escapes untrusted characters in printable HTML output', () => {
            expect(escapeHtml('<script>alert("x")</script> & \'test\'')).toBe(
                '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;test&#39;'
            );

            const ing = makeIng('ing-xss', '<b>แป้ง</b>', 50);
            const recipe = makeRecipe({
                name: 'เค้ก <img src=x onerror=alert(1)>',
                note: 'อบ 180°C & พักเย็น',
                items: [{ id: '1', itemType: 'ingredient', refId: ing.id, qty: 200, unit: 'กรัม' }]
            });
            const breakdown = calculateRecipeCost(recipe, new Map([[ing.id, ing]]), new Map());
            const scaled = scaleRecipeBreakdown(recipe, breakdown, 40);
            const html = buildPrintableRecipeHtml(recipe, '<หมวด>', breakdown, scaled);

            expect(html).not.toContain('<img src=x');
            expect(html).not.toContain('<b>แป้ง</b>');
            expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
            expect(html).toContain('&lt;หมวด&gt;');
            expect(html).toContain('400 กรัม');
            expect(html).toContain('อบ 180°C &amp; พักเย็น');
        });

        it('renders neutral placeholders for unpriced recipes and warning badges in printable HTML', () => {
            const unpricedRecipe = makeRecipe({
                pricingMode: 'selling_price',
                sellingPrice: 0,
                items: [{ id: 'missing-1', itemType: 'ingredient', refId: 'deleted-id', qty: 100, unit: 'กรัม' }]
            });
            const breakdown = calculateRecipeCost(unpricedRecipe, new Map(), new Map());
            const scaled = scaleRecipeBreakdown(unpricedRecipe, breakdown, 20);
            const html = buildPrintableRecipeHtml(unpricedRecipe, null, breakdown, scaled);

            expect(html).toContain('ยังไม่ตั้งราคา');
            expect(html).toContain('ไม่พบในคลัง');
            expect(html).toContain('print-color-adjust: exact');
            expect(html).not.toContain('<td class="num muted">100%</td>');
        });

        it('builds kitchen prep checklist HTML without prices or cost KPIs when mode is prep', () => {
            const ing = makeIng('ing-flour', 'แป้งเค้กมงกุฎม่วง', 38);
            const recipe = makeRecipe({
                name: 'ทาร์ตไข่สูตร 2',
                yieldQty: 240,
                yieldUnit: 'ชิ้น',
                note: 'อบไฟ 200°C นาน 18 นาที',
                items: [{ id: 'i1', itemType: 'ingredient', refId: ing.id, qty: 250, unit: 'กรัม' }]
            });
            const breakdown = calculateRecipeCost(recipe, new Map([[ing.id, ing]]), new Map());
            const scaled = scaleRecipeBreakdown(recipe, breakdown, 480);
            const html = buildPrintableRecipeHtml(recipe, 'ทาร์ต', breakdown, scaled, {
                mode: 'prep',
                printedAt: '19 ธ.ค. 2569'
            });

            expect(html).toContain('ใบชั่งตวงสำหรับครัว');
            expect(html).toContain('class="checkbox"');
            expect(html).toContain('500 กรัม');
            expect(html).toContain('อบไฟ 200°C นาน 18 นาที');
            expect(html).toContain('พิมพ์เมื่อ 19 ธ.ค. 2569');
            expect(html).not.toContain('ต้นทุนรวมทั้งหมด');
            expect(html).not.toContain('กำไรรวมทั้งสูตร');
            expect(html).not.toContain('ราคา/หน่วย');
        });
    });
});
