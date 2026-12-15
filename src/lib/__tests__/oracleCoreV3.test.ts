import { describe, it, expect } from 'vitest';
import type { DailyInventory, Market, Product, ProductSaleLog } from '@/types';
import {
  incompleteBeta,
  applyBenjaminiHochberg,
  translateDim,
  runOracleV3,
  runCannibalismV3,
  runMarketTitansV3,
  runOracleSuiteInternal,
} from '@/src/lib/oracle/oracleCoreV3';

const LEAKAGE_DIM_KEYS = new Set([
  'traffic',
  'saturation',
  'velocity',
  'momentum',
  'priceTier',
  'gap',
]);

function addUtcDays(baseDateStr: string, offsetDays: number): string {
  const [y, m, d] = baseDateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + offsetDays));
  const yr = dt.getUTCFullYear();
  const mo = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const da = String(dt.getUTCDate()).padStart(2, '0');
  return `${yr}-${mo}-${da}`;
}

function makeSale(params: {
  id: string;
  saleDate: string;
  marketId: string;
  marketName: string;
  productId: string;
  productName: string;
  variantId?: string;
  variantName?: string;
  quantitySold: number;
  wasteQty?: number;
  pricePerUnit?: number;
  costPerUnit?: number;
  weatherCondition?: string;
  category?: string;
}): ProductSaleLog {
  const price = params.pricePerUnit ?? 40;
  const cost = params.costPerUnit ?? 18;
  return {
    id: params.id,
    recordedAt: `${params.saleDate}T18:00:00Z`,
    saleDate: params.saleDate,
    marketId: params.marketId,
    marketName: params.marketName,
    productId: params.productId,
    productName: params.productName,
    variantId: params.variantId,
    variantName: params.variantName,
    category: params.category ?? 'เค้ก',
    quantitySold: params.quantitySold,
    pricePerUnit: price,
    totalRevenue: params.quantitySold * price,
    costPerUnit: cost,
    totalCost: params.quantitySold * cost,
    grossProfit: params.quantitySold * (price - cost),
    wasteQty: params.wasteQty ?? 0,
    weatherCondition: params.weatherCondition ?? 'sunny',
  };
}

function makeInventory(params: {
  id: string;
  businessDate: string;
  marketId: string;
  productId: string;
  variantId?: string;
  toShopQty: number;
  soldQty: number;
}): DailyInventory {
  return {
    id: params.id,
    createdAt: `${params.businessDate}T18:00:00Z`,
    businessDate: params.businessDate,
    marketId: params.marketId,
    productId: params.productId,
    variantId: params.variantId,
    producedQty: params.toShopQty,
    toShopQty: params.toShopQty,
    soldQty: params.soldQty,
    stockYesterday: 0,
    leftoverHome: 0,
    unsoldShop: Math.max(0, params.toShopQty - params.soldQty),
  };
}

describe('src/lib/oracle/oracleCoreV3 — Zero-Leakage Pattern Engine v3', () => {
  describe('1. Exact Symmetric incompleteBeta & translateDim (0 "วันวัน" typo)', () => {
    it('satisfies exact symmetry I_x(a,b) + I_{1-x}(b,a) = 1 across small and large x', () => {
      expect(incompleteBeta(1, 1, 0.3)).toBeCloseTo(0.3, 8);
      expect(incompleteBeta(1, 1, 0.8)).toBeCloseTo(0.8, 8);
      expect(incompleteBeta(2, 2, 0.5)).toBeCloseTo(0.5, 8);
      // Symmetry reflection check for x > (a+1)/(a+b+2)
      const lhs = incompleteBeta(5, 2, 0.85);
      const rhs = incompleteBeta(2, 5, 0.15);
      expect(lhs + rhs).toBeCloseTo(1, 8);
    });

    it('translates all 7 weekdays without duplicate "วันวัน" prefix', () => {
      const days = [
        'Sunday',
        'Monday',
        'Tuesday',
        'Wednesday',
        'Thursday',
        'Friday',
        'Saturday',
      ];
      for (const day of days) {
        const th = translateDim('day', day);
        expect(th).toMatch(/^วัน[^ว]/);
        expect(th).not.toContain('วันวัน');
      }
      expect(translateDim('day', 'Saturday')).toBe('วันเสาร์');
    });
  });

  describe('2. Visit-Level SKU Aggregation (12 flavors in 1 day = 1 visit per SKU)', () => {
    it('does not inflate visit count when 12 variants of a product sell on the same single day', () => {
      const sales: ProductSaleLog[] = Array.from({ length: 12 }, (_, idx) =>
        makeSale({
          id: `cup-${idx}`,
          saleDate: '2026-11-01',
          marketId: 'mkt-a',
          marketName: 'ตลาดนัด A',
          productId: 'prod-cupcake',
          productName: 'คัพเค้ก',
          variantId: `var-${idx + 1}`,
          variantName: `รสที่ ${idx + 1}`,
          quantitySold: 10 + idx,
        })
      );

      const suite = runOracleSuiteInternal({ allSales: sales });
      // Each variant only has 1 visit (< 6), so 0 SKUs qualify for pattern mining
      expect(suite.analyzedSkuCount).toBe(0);
      expect(suite.patterns).toHaveLength(0);
    });
  });

  describe('3. Zero Target-Leakage Dimensions & BH-FDR Noise Control', () => {
    it('emits only ex-ante dimensions (0 leakage dims) and detects genuine verified rain SILENT_KILLER', () => {
      // 16 visits: 10 sunny (~30 pcs) vs 6 rain (~12 pcs)
      const sales: ProductSaleLog[] = [];
      for (let i = 0; i < 16; i++) {
        const isRain = i % 3 === 0; // 6 rain days, 10 sunny days
        const date = addUtcDays('2026-08-01', i * 7);
        sales.push(
          makeSale({
            id: `w-${i}`,
            saleDate: date,
            marketId: 'mkt-a',
            marketName: 'ตลาดนัดเสาร์',
            productId: 'prod-tart',
            productName: 'ทาร์ตไข่',
            quantitySold: isRain ? 11 + (i % 2) : 29 + (i % 3),
            wasteQty: isRain ? 0 : 1,
            weatherCondition: isRain ? 'rain' : 'sunny',
          })
        );
      }

      const patterns = runOracleV3('ทาร์ตไข่', 'prod-tart', sales, sales, 5);
      expect(patterns.length).toBeGreaterThan(0);

      const rainKiller = patterns.find(
        (p) => p.type === 'SILENT_KILLER' && p.dimensions.weather === 'rain'
      );
      expect(rainKiller).toBeDefined();
      expect(rainKiller!.reliabilityTier).toBe('verified');
      expect(rainKiller!.metrics.qValue).toBeLessThanOrEqual(0.1);
      expect(rainKiller!.metrics.bahtImpactPerVisit).toBeLessThan(0);

      // Verify ZERO target-leakage dimensions and ZERO "วันวัน" typos across all emitted patterns
      for (const p of patterns) {
        for (const dimKey of Object.keys(p.dimensions)) {
          expect(LEAKAGE_DIM_KEYS.has(dimKey)).toBe(false);
        }
        expect(p.analysis).not.toContain('วันวัน');
        expect(p.action).not.toContain('วันวัน');
      }
    });

    it('filters out pure random noise via BH-FDR (0 verified false positives)', () => {
      // Deterministic pseudo-random stationary noise around 20 pcs (no real signal)
      const noiseQty = [20, 21, 19, 20, 21, 19, 20, 19, 21, 20, 19, 21, 20, 20, 19, 21];
      const weathers = ['sunny', 'cloudy', 'rain', 'sunny'];
      const sales: ProductSaleLog[] = noiseQty.map((qty, idx) =>
        makeSale({
          id: `n-${idx}`,
          saleDate: addUtcDays('2026-06-01', idx * 7),
          marketId: 'mkt-noise',
          marketName: 'ตลาดนิ่ง',
          productId: 'prod-flat',
          productName: 'คุกกี้เนย',
          quantitySold: qty,
          wasteQty: 1,
          weatherCondition: weathers[idx % weathers.length],
        })
      );

      // Direct BH-FDR monotonicity & adjustment check
      const bh = applyBenjaminiHochberg([0.005, 0.04, 0.08, 0.5, 0.9]);
      expect(bh[0]).toBeCloseTo(0.025, 4);
      expect(bh[1]).toBeCloseTo(0.1, 4);
      expect(bh[2]).toBeGreaterThan(0.1); // adjusted > 0.10

      const patterns = runOracleV3('คุกกี้เนย', 'prod-flat', sales, sales, 5);
      expect(patterns.filter((p) => p.reliabilityTier === 'verified')).toHaveLength(0);
    });
  });

  describe('4. Stock & Waste Miners (SOLD_OUT_GOLDMINE & WASTE_TRAP)', () => {
    it('detects verified SOLD_OUT_GOLDMINE from dailyInventory with positive bahtImpactPerVisit', () => {
      const sales: ProductSaleLog[] = [];
      const inventory: DailyInventory[] = [];

      // 6 visits at mkt-a: 5 visits sold out completely (toShopQty=20, soldQty=20, waste=0)
      for (let i = 0; i < 6; i++) {
        const date = addUtcDays('2026-09-01', i * 7);
        const soldOut = i < 5;
        sales.push(
          makeSale({
            id: `so-${i}`,
            saleDate: date,
            marketId: 'mkt-a',
            marketName: 'ตลาดนัดเย็น',
            productId: 'prod-hot',
            productName: 'ชิฟฟ่อนมะพร้าว',
            quantitySold: soldOut ? 20 : 17,
            wasteQty: soldOut ? 0 : 3,
            pricePerUnit: 45,
            costPerUnit: 20, // margin = 25
          })
        );
        inventory.push(
          makeInventory({
            id: `inv-so-${i}`,
            businessDate: date,
            marketId: 'mkt-a',
            productId: 'prod-hot',
            toShopQty: 20,
            soldQty: soldOut ? 20 : 17,
          })
        );
      }

      const suite = runOracleSuiteInternal({ allSales: sales, dailyInventory: inventory });
      const goldmine = suite.patterns.find((p) => p.type === 'SOLD_OUT_GOLDMINE');

      expect(goldmine).toBeDefined();
      expect(goldmine!.reliabilityTier).toBe('verified');
      expect(goldmine!.metrics.soldOutRate).toBeCloseTo(5 / 6, 3);
      expect(goldmine!.metrics.bahtImpactPerVisit).toBeGreaterThan(0);
    });

    it('detects verified WASTE_TRAP with negative bahtImpactPerVisit', () => {
      const sales: ProductSaleLog[] = [];
      // 6 visits: 5 visits have 6 waste out of 20 prepared (wasteRate ~ 25% >= 15%)
      for (let i = 0; i < 6; i++) {
        const date = addUtcDays('2026-09-01', i * 7);
        const hasWaste = i < 5;
        sales.push(
          makeSale({
            id: `wt-${i}`,
            saleDate: date,
            marketId: 'mkt-w',
            marketName: 'ตลาดนัดบ่าย',
            productId: 'prod-slow',
            productName: 'พายสับปะรด',
            quantitySold: hasWaste ? 14 : 20,
            wasteQty: hasWaste ? 6 : 0,
            pricePerUnit: 35,
            costPerUnit: 15,
          })
        );
      }

      const suite = runOracleSuiteInternal({ allSales: sales });
      const wasteTrap = suite.patterns.find((p) => p.type === 'WASTE_TRAP');

      expect(wasteTrap).toBeDefined();
      expect(wasteTrap!.reliabilityTier).toBe('verified');
      expect(wasteTrap!.metrics.wasteRate).toBeGreaterThanOrEqual(0.15);
      expect(wasteTrap!.metrics.bahtImpactPerVisit).toBeLessThan(0);
    });
  });

  describe('5. Same-Market Traffic-Normalized Cannibalism v3', () => {
    it('does NOT trigger false cannibalism when post-launch drop is caused by rainy market-wide slowdown', () => {
      const sales: ProductSaleLog[] = [];
      // Days 0..5 (before launch): sunny, old=20, shopRest=100 -> share = 20/120 = 16.7%
      // Days 6..10 (after launch of new product): RAINY (-50% traffic everywhere!), old=10, shopRest=50, new=8 -> share = 10/(10+50) = 16.7%
      for (let i = 0; i < 11; i++) {
        const date = addUtcDays('2026-08-01', i * 7);
        const afterLaunch = i >= 6;
        const scale = afterLaunch ? 0.5 : 1.0;

        sales.push(
          makeSale({
            id: `old-${i}`,
            saleDate: date,
            marketId: 'mkt-c',
            marketName: 'ตลาด C',
            productId: 'prod-old',
            productName: 'เค้กส้ม',
            quantitySold: Math.round(20 * scale),
            weatherCondition: afterLaunch ? 'rain' : 'sunny',
          }),
          makeSale({
            id: `rest-${i}`,
            saleDate: date,
            marketId: 'mkt-c',
            marketName: 'ตลาด C',
            productId: 'prod-other',
            productName: 'เมนูหลักอื่นๆ',
            quantitySold: Math.round(100 * scale),
            weatherCondition: afterLaunch ? 'rain' : 'sunny',
          })
        );

        if (afterLaunch) {
          sales.push(
            makeSale({
              id: `new-${i}`,
              saleDate: date,
              marketId: 'mkt-c',
              marketName: 'ตลาด C',
              productId: 'prod-new',
              productName: 'เค้กเลมอน',
              quantitySold: 8,
              weatherCondition: 'rain',
            })
          );
        }
      }

      const cannibals = runCannibalismV3(sales);
      expect(cannibals).toHaveLength(0);
    });

    it('detects verified CANNIBAL when new product genuinely steals traffic share inside the same market', () => {
      const sales: ProductSaleLog[] = [];
      // Before launch (days 0..5): old ~ 24, rest = 100 -> share ~ 19.4%
      // After launch (days 6..10): old ~ 10, rest = 100, new ~ 16 -> share ~ 9.1% (-53% drop, p << 0.05)
      for (let i = 0; i < 11; i++) {
        const date = addUtcDays('2026-08-01', i * 7);
        const afterLaunch = i >= 6;
        sales.push(
          makeSale({
            id: `c-old-${i}`,
            saleDate: date,
            marketId: 'mkt-c',
            marketName: 'ตลาด C',
            productId: 'prod-old',
            productName: 'เค้กช็อกโกแลต',
            quantitySold: afterLaunch ? 9 + (i % 2) : 23 + (i % 3),
          }),
          makeSale({
            id: `c-rest-${i}`,
            saleDate: date,
            marketId: 'mkt-c',
            marketName: 'ตลาด C',
            productId: 'prod-rest',
            productName: 'เมนูอื่นๆ',
            quantitySold: 100,
          })
        );

        if (afterLaunch) {
          sales.push(
            makeSale({
              id: `c-new-${i}`,
              saleDate: date,
              marketId: 'mkt-c',
              marketName: 'ตลาด C',
              productId: 'prod-new',
              productName: 'บราวนี่ฟัดจ์',
              quantitySold: 16,
            })
          );
        }
      }

      const cannibals = runCannibalismV3(sales);
      expect(cannibals.length).toBeGreaterThan(0);
      const hit = cannibals.find(
        (c) => c.productId === 'prod-new' && c.relatedProductId === 'prod-old'
      );
      expect(hit).toBeDefined();
      expect(hit!.reliabilityTier).toBe('verified');
      expect(hit!.metrics.pValue).toBeLessThanOrEqual(0.05);
      expect(hit!.metrics.bahtImpactPerVisit).toBeLessThan(0);
    });
  });

  describe('6. MarketTitans v3 (No Fabricated Fallbacks, Consignment Filter, Clean Thai)', () => {
    it('returns goldenFormula: null when no pattern passes statistical criteria and excludes consignment & หมอลำ', () => {
      const markets: Market[] = [
        { id: 'mkt-calm', name: 'ตลาดสงบ', type: 'market', isActive: true },
        { id: 'mkt-consign', name: 'ร้านกาแฟฝากขาย', type: 'consignment', isActive: true },
      ];

      // 4 calm visits with slight normal variation, plenty of stock (no stockout, no waste trap) -> no significant goldenFormula or silentKiller!
      const calmSales: ProductSaleLog[] = [0, 7, 14, 21].map((offset, idx) =>
        makeSale({
          id: `calm-${idx}`,
          saleDate: addUtcDays('2026-10-03', offset), // Saturdays
          marketId: 'mkt-calm',
          marketName: 'ตลาดสงบ',
          productId: 'prod-a',
          productName: 'บราวนี่',
          quantitySold: 15 + (idx % 2),
          wasteQty: idx === 0 ? 1 : 0,
          costPerUnit: 10,
        })
      );
      const calmInv: DailyInventory[] = [0, 7, 14, 21].map((offset, idx) =>
        makeInventory({
          id: `calm-inv-${idx}`,
          businessDate: addUtcDays('2026-10-03', offset),
          marketId: 'mkt-calm',
          productId: 'prod-a',
          toShopQty: 16 + (idx % 2),
          soldQty: 15 + (idx % 2),
        })
      );

      const sales: ProductSaleLog[] = [
        ...calmSales,
        // Consignment market sales (must be excluded)
        ...[0, 7, 14, 21].map((offset, idx) =>
          makeSale({
            id: `con-${idx}`,
            saleDate: addUtcDays('2026-10-03', offset),
            marketId: 'mkt-consign',
            marketName: 'ร้านกาแฟฝากขาย',
            productId: 'prod-a',
            productName: 'บราวนี่',
            quantitySold: 30,
          })
        ),
        // หมอลำ event sales (must be excluded)
        ...[0, 7, 14, 21].map((offset, idx) =>
          makeSale({
            id: `ml-${idx}`,
            saleDate: addUtcDays('2026-10-03', offset),
            marketId: 'mkt-ml',
            marketName: 'งานหมอลำวัด',
            productId: 'prod-a',
            productName: 'บราวนี่',
            quantitySold: 50,
          })
        ),
      ];

      const titans = runMarketTitansV3(sales, markets, calmInv);
      expect(titans).toHaveLength(1);
      expect(titans[0].marketId).toBe('mkt-calm');
      expect(titans[0].goldenFormula).toBeNull();
      expect(titans[0].silentKiller).toBeNull();
      expect(titans[0].strategicSummary).toContain('วันเสาร์');
      expect(titans[0].strategicSummary).not.toContain('วันวัน');
    });
  });

  describe('7. runOracleSuiteInternal Orchestration & Ranking', () => {
    it('aggregates all miners, counts verified/earlySignal/analyzedSkuCount, and ranks verified first by |bahtImpactPerVisit|', () => {
      const markets: Market[] = [
        { id: 'mkt-1', name: 'ตลาดหลัก', type: 'market', isActive: true },
        { id: 'mkt-2', name: 'ตลาดรอง', type: 'market', isActive: true },
      ];
      const sales: ProductSaleLog[] = [];
      const inventory: DailyInventory[] = [];

      for (let i = 0; i < 12; i++) {
        const date = addUtcDays('2026-07-01', i * 7);
        const isRain = i % 3 === 0;
        // High-margin item with strong rain drop & sold-out sunny days
        sales.push(
          makeSale({
            id: `s1-${i}`,
            saleDate: date,
            marketId: 'mkt-1',
            marketName: 'ตลาดหลัก',
            productId: 'prod-hero',
            productName: 'เค้กสตรอว์เบอร์รี',
            quantitySold: isRain ? 8 : 26,
            wasteQty: isRain ? 5 : 0,
            pricePerUnit: 60,
            costPerUnit: 25,
            weatherCondition: isRain ? 'rain' : 'sunny',
          })
        );
        inventory.push(
          makeInventory({
            id: `inv1-${i}`,
            businessDate: date,
            marketId: 'mkt-1',
            productId: 'prod-hero',
            toShopQty: isRain ? 13 : 26,
            soldQty: isRain ? 8 : 26,
          })
        );
        // Market 2 noise sale to verify selectedMarketId scoping
        sales.push(
          makeSale({
            id: `s2-${i}`,
            saleDate: date,
            marketId: 'mkt-2',
            marketName: 'ตลาดรอง',
            productId: 'prod-other',
            productName: 'คุกกี้',
            quantitySold: 12,
            wasteQty: 1,
          })
        );
      }

      const suite = runOracleSuiteInternal({
        allSales: sales,
        dailyInventory: inventory,
        markets,
        selectedMarketId: 'mkt-1',
      });

      expect(suite.analyzedSkuCount).toBe(1);
      expect(suite.marketTitans).toHaveLength(1);
      expect(suite.marketTitans[0].marketId).toBe('mkt-1');
      expect(suite.verifiedCount + suite.earlySignalCount).toBe(suite.patterns.length);
      expect(suite.verifiedCount).toBeGreaterThan(0);

      // Verify ranking: all verified patterns come before any early_signal
      let seenEarly = false;
      for (const p of suite.patterns) {
        if (p.reliabilityTier === 'early_signal') {
          seenEarly = true;
        } else {
          expect(seenEarly).toBe(false);
        }
        expect(p.analysis).not.toContain('วันวัน');
        expect(p.action).not.toContain('วันวัน');
      }
    });
  });

  describe('8. Active Menu & 60-Day Dormancy Filter', () => {
    it('excludes deleted/paused variants (Layer 1) and SKUs dormant > 60 days (Layer 2) while preserving historical market revenue and supporting includeInactiveSkus', () => {
      const markets: Market[] = [{ id: 'mkt-a', name: 'ตลาด ก', type: 'market', isActive: true }];

      const products: Product[] = [
        {
          id: 'prod-smallcake',
          name: 'เค้กเล็ก',
          category: 'เค้ก',
          price: 30,
          cost: 12,
          isActive: true,
          variants: [
            // Active recent flavor
            { id: 'var-choc', name: 'ช็อกโกแลต', price: 30, cost: 12, isActive: true },
            // Discontinued/paused flavor ("อัลมอนด์")
            { id: 'var-almond', name: 'อัลมอนด์', price: 30, cost: 12, isActive: false },
          ],
        },
        {
          id: 'prod-dormant',
          name: 'คุกกี้เนยสด',
          category: 'คุกกี้',
          price: 25,
          cost: 10,
          isActive: true, // still active in catalog, but not sold in > 60 days
        },
      ];

      const sales: ProductSaleLog[] = [];
      let expectedTotalRevenue = 0;

      // 1. Discontinued variant: เค้กเล็ก - อัลมอนด์ (strong sunny lift, sold recently within 60 days)
      for (let i = 0; i < 10; i++) {
        const date = addUtcDays('2026-11-01', i * 3); // up to 2026-11-28
        const isSunny = i % 2 === 0;
        const qty = isSunny ? 15 : 3;
        expectedTotalRevenue += qty * 30;
        sales.push(
          makeSale({
            id: `alm-${i}`,
            saleDate: date,
            marketId: 'mkt-a',
            marketName: 'ตลาด ก',
            productId: 'prod-smallcake',
            productName: 'เค้กเล็ก',
            variantId: 'var-almond',
            variantName: 'อัลมอนด์',
            quantitySold: qty,
            pricePerUnit: 30,
            costPerUnit: 12,
            weatherCondition: isSunny ? 'sunny' : 'cloudy',
          })
        );
      }

      // 2. Active catalog SKU, but dormant > 60 days (sold in Aug-Sep 2026 vs ref 2026-12-15 -> > 60 days ago)
      for (let i = 0; i < 10; i++) {
        const date = addUtcDays('2026-08-01', i * 3); // ends 2026-08-28 (> 100 days before 2026-12-15)
        const isSunny = i % 2 === 0;
        const qty = isSunny ? 14 : 4;
        expectedTotalRevenue += qty * 25;
        sales.push(
          makeSale({
            id: `dor-${i}`,
            saleDate: date,
            marketId: 'mkt-a',
            marketName: 'ตลาด ก',
            productId: 'prod-dormant',
            productName: 'คุกกี้เนยสด',
            quantitySold: qty,
            pricePerUnit: 25,
            costPerUnit: 10,
            weatherCondition: isSunny ? 'sunny' : 'cloudy',
          })
        );
      }

      // 3. Active & recently sold variant: เค้กเล็ก - ช็อกโกแลต (sold up to 2026-12-10)
      for (let i = 0; i < 10; i++) {
        const date = addUtcDays('2026-11-13', i * 3); // ends 2026-12-10
        const isSunny = i % 2 === 0;
        const qty = isSunny ? 18 : 5;
        expectedTotalRevenue += qty * 30;
        sales.push(
          makeSale({
            id: `choc-${i}`,
            saleDate: date,
            marketId: 'mkt-a',
            marketName: 'ตลาด ก',
            productId: 'prod-smallcake',
            productName: 'เค้กเล็ก',
            variantId: 'var-choc',
            variantName: 'ช็อกโกแลต',
            quantitySold: qty,
            pricePerUnit: 30,
            costPerUnit: 12,
            weatherCondition: isSunny ? 'sunny' : 'cloudy',
          })
        );
      }

      // Default filtered run (Layer 1 + Layer 2 at 60 days, referenceDate = 2026-12-15)
      const filteredSuite = runOracleSuiteInternal({
        allSales: sales,
        markets,
        products,
        includeInactiveSkus: false,
        maxInactiveDays: 60,
        referenceDate: '2026-12-15',
      });

      expect(filteredSuite.excludedInactiveSkuCount).toBe(2);
      expect(filteredSuite.analyzedSkuCount).toBe(1);
      expect(filteredSuite.patterns.some((p) => p.productName.includes('อัลมอนด์'))).toBe(false);
      expect(filteredSuite.patterns.some((p) => p.productName.includes('คุกกี้เนยสด'))).toBe(false);
      expect(filteredSuite.patterns.some((p) => p.productName.includes('ช็อกโกแลต'))).toBe(true);

      expect(filteredSuite.marketTitans).toHaveLength(1);
      expect(filteredSuite.marketTitans[0].totalRevenue).toBe(expectedTotalRevenue);
      expect(filteredSuite.marketTitans[0].topProduct?.productName).toContain('ช็อกโกแลต');
      expect(filteredSuite.marketTitans[0].goldenFormula?.productName).not.toContain('อัลมอนด์');

      // With includeInactiveSkus = true -> all 3 SKUs restored
      const unfilteredSuite = runOracleSuiteInternal({
        allSales: sales,
        markets,
        products,
        includeInactiveSkus: true,
        maxInactiveDays: 60,
        referenceDate: '2026-12-15',
      });

      expect(unfilteredSuite.excludedInactiveSkuCount).toBe(0);
      expect(unfilteredSuite.analyzedSkuCount).toBe(3);
      expect(unfilteredSuite.patterns.some((p) => p.productName.includes('อัลมอนด์'))).toBe(true);
      expect(unfilteredSuite.patterns.some((p) => p.productName.includes('คุกกี้เนยสด'))).toBe(true);
    });
  });
});
