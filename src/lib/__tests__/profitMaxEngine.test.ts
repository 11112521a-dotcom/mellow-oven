import { describe, it, expect } from 'vitest';
import type { DailyInventory, Market, Product, ProductSaleLog } from '@/types';
import {
  logGamma,
  poissonPMF,
  poissonCDF,
  negativeBinomialPMF,
  negativeBinomialCDF,
} from '@/src/lib/forecasting/statisticalUtils';
import {
  calculateProfitMaxForecast,
  DEFAULT_PROFIT_MAX_HYPERPARAMS,
  type OptimizationMode,
} from '@/src/lib/forecasting/profitMaxEngine';
import {
  runWalkForwardBacktest,
  runSensitivityGrid,
} from '@/src/lib/forecasting/backtestBenchmark';

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function formatUtcDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addUtcDays(baseDateStr: string, offsetDays: number): string {
  const [y, m, d] = baseDateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + offsetDays));
  return formatUtcDate(dt);
}

const sampleProduct: Product = {
  id: 'prod-tart',
  name: 'ทาร์ตไข่',
  category: 'ทาร์ต',
  price: 25,
  cost: 10, // 60% margin
  isActive: true,
};

const thinMarginProduct: Product = {
  id: 'prod-cake',
  name: 'เค้กพรีเมียม',
  category: 'เค้ก',
  price: 50,
  cost: 38, // 24% margin (<30%)
  isActive: true,
};

function makeSale(params: {
  id: string;
  saleDate: string;
  marketId: string;
  marketName?: string;
  productId?: string;
  quantitySold: number;
  wasteQty?: number;
  weatherCondition?: string;
  pricePerUnit?: number;
  costPerUnit?: number;
}): ProductSaleLog {
  const price = params.pricePerUnit ?? 25;
  const cost = params.costPerUnit ?? 10;
  return {
    id: params.id,
    recordedAt: `${params.saleDate}T18:00:00Z`,
    saleDate: params.saleDate,
    marketId: params.marketId,
    marketName: params.marketName ?? 'ตลาดนัด A',
    productId: params.productId ?? 'prod-tart',
    productName: 'ทาร์ตไข่',
    category: 'ทาร์ต',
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
  productId?: string;
  toShopQty: number;
  soldQty: number;
}): DailyInventory {
  return {
    id: params.id,
    createdAt: `${params.businessDate}T18:00:00Z`,
    businessDate: params.businessDate,
    marketId: params.marketId,
    productId: params.productId ?? 'prod-tart',
    producedQty: params.toShopQty,
    toShopQty: params.toShopQty,
    soldQty: params.soldQty,
    stockYesterday: 0,
    leftoverHome: 0,
    unsoldShop: Math.max(0, params.toShopQty - params.soldQty),
  };
}

describe('src/lib/forecasting/statisticalUtils — log-space numerical stability', () => {
  it('computes logGamma accurately for small and large values (z = 301) without overflow', () => {
    expect(logGamma(1)).toBeCloseTo(0, 10);
    expect(logGamma(2)).toBeCloseTo(0, 10);
    expect(logGamma(5)).toBeCloseTo(Math.log(24), 10);

    const lg301 = logGamma(301);
    expect(Number.isFinite(lg301)).toBe(true);
    // Exact check against sum_{i=1..300} ln(i) = ln(300!) ≈ 1414.905849945
    let exactLn300Fact = 0;
    for (let i = 1; i <= 300; i++) {
      exactLn300Fact += Math.log(i);
    }
    expect(lg301).toBeCloseTo(exactLn300Fact, 9);
  });

  it('computes poissonPMF and poissonCDF accurately at k = 300 without NaN, Infinity, or false 0', () => {
    const pmf300 = poissonPMF(300, 300);
    expect(Number.isFinite(pmf300)).toBe(true);
    expect(pmf300).toBeGreaterThan(0.02);
    expect(pmf300).toBeLessThan(0.025);

    const cdf300 = poissonCDF(300, 300);
    expect(Number.isFinite(cdf300)).toBe(true);
    expect(cdf300).toBeGreaterThan(0.49);
    expect(cdf300).toBeLessThan(0.54);
  });

  it('computes negativeBinomialPMF and negativeBinomialCDF stably at k = 300', () => {
    // Mean = r*(1-p)/p = 50 * (6/7) / (1/7) = 300
    const r = 50;
    const p = 1 / 7;
    const pmf300 = negativeBinomialPMF(300, r, p);
    expect(Number.isFinite(pmf300)).toBe(true);
    expect(pmf300).toBeGreaterThan(0.005);
    expect(pmf300).toBeLessThan(0.02);

    const cdf300 = negativeBinomialCDF(300, r, p);
    expect(Number.isFinite(cdf300)).toBe(true);
    expect(cdf300).toBeGreaterThan(0.45);
    expect(cdf300).toBeLessThan(0.6);
  });
});

describe('src/lib/forecasting/profitMaxEngine — Stochastic Profit-Max v4', () => {
  it('handles 60-day market calendar gaps gracefully without collapsing to 1 piece', () => {
    const targetDate = '2026-12-07';
    // 8 historical visits, with the most recent visit 60 days BEFORE targetDate
    const visitOffsets = [-116, -109, -102, -95, -88, -81, -74, -60];
    const quantities = [28, 32, 30, 35, 29, 31, 33, 30];

    const sales = visitOffsets.map((offset, idx) =>
      makeSale({
        id: `gap-sale-${idx}`,
        saleDate: addUtcDays(targetDate, offset),
        marketId: 'mkt-gap',
        quantitySold: quantities[idx],
        wasteQty: 2,
      })
    );

    const forecast = calculateProfitMaxForecast({
      product: sampleProduct,
      productId: sampleProduct.id,
      marketId: 'mkt-gap',
      targetDate,
      weatherCondition: 'sunny',
      productSales: sales,
      optimizationMode: 'balanced',
    });

    expect(forecast.success).toBe(true);
    expect(forecast.noData).toBe(false);
    expect(forecast.optimalQuantity).toBeGreaterThanOrEqual(24);
    expect(forecast.optimalQuantity).toBeLessThanOrEqual(45);
    expect(forecast.lastSoldDate).toBe(addUtcDays(targetDate, -60));
    expect(forecast.marketTotalVisits).toBe(8);
    expect(forecast.optimizationMode).toBe('balanced');
  });

  it('lifts recommended quantity via EM uncensoring when dailyInventory shows hard stockouts', () => {
    const targetDate = '2026-12-07';
    const dates = [-56, -49, -42, -35, -28, -21, -14, -7].map((d) =>
      addUtcDays(targetDate, d)
    );
    const sales = dates.map((date, idx) =>
      makeSale({
        id: `so-sale-${idx}`,
        saleDate: date,
        marketId: 'mkt-a',
        quantitySold: 20,
        wasteQty: 0,
      })
    );

    // Scenario A: Sold out completely (toShopQty === 20 === soldQty, wasteQty === 0)
    const hardStockoutInventory = dates.map((date, idx) =>
      makeInventory({
        id: `inv-so-${idx}`,
        businessDate: date,
        marketId: 'mkt-a',
        toShopQty: 20,
        soldQty: 20,
      })
    );

    // Scenario B: Plenty of leftover stock (toShopQty === 35 > soldQty 20 -> NOT censored)
    const uncensoredInventory = dates.map((date, idx) =>
      makeInventory({
        id: `inv-ok-${idx}`,
        businessDate: date,
        marketId: 'mkt-a',
        toShopQty: 35,
        soldQty: 20,
      })
    );

    const resStockout = calculateProfitMaxForecast({
      product: sampleProduct,
      productId: sampleProduct.id,
      marketId: 'mkt-a',
      targetDate,
      weatherCondition: 'sunny',
      productSales: sales,
      dailyInventory: hardStockoutInventory,
      optimizationMode: 'profit',
    });

    const resUncensored = calculateProfitMaxForecast({
      product: sampleProduct,
      productId: sampleProduct.id,
      marketId: 'mkt-a',
      targetDate,
      weatherCondition: 'sunny',
      productSales: sales,
      dailyInventory: uncensoredInventory,
      optimizationMode: 'profit',
    });

    expect(resStockout.stockoutCount).toBe(8);
    expect(resUncensored.stockoutCount).toBe(0);
    expect(resStockout.baselineForecast).toBeGreaterThan(resUncensored.baselineForecast);
    expect(resStockout.optimalQuantity).toBeGreaterThan(resUncensored.optimalQuantity);
  });

  it('applies Empirical-Bayes shrinkage to prevent extreme weather and payday multiplier swings', () => {
    const targetPaydayDate = '2026-12-28'; // Payday (>= 25)
    const sales: ProductSaleLog[] = [
      // Normal sunny days: 20 pcs
      makeSale({ id: 'eb-1', saleDate: '2026-11-10', marketId: 'mkt-eb', quantitySold: 20, wasteQty: 2, weatherCondition: 'sunny' }),
      makeSale({ id: 'eb-2', saleDate: '2026-11-12', marketId: 'mkt-eb', quantitySold: 20, wasteQty: 2, weatherCondition: 'sunny' }),
      makeSale({ id: 'eb-3', saleDate: '2026-11-15', marketId: 'mkt-eb', quantitySold: 20, wasteQty: 2, weatherCondition: 'sunny' }),
      makeSale({ id: 'eb-4', saleDate: '2026-11-18', marketId: 'mkt-eb', quantitySold: 20, wasteQty: 2, weatherCondition: 'sunny' }),
      // Extreme single storm outlier (only 1 pc!) -> without shrinkage would collapse by 95%
      makeSale({ id: 'eb-5', saleDate: '2026-11-20', marketId: 'mkt-eb', quantitySold: 1, wasteQty: 5, weatherCondition: 'storm' }),
      // Extreme single payday outlier (100 pcs!) -> without shrinkage would explode 5x
      makeSale({ id: 'eb-6', saleDate: '2026-11-28', marketId: 'mkt-eb', quantitySold: 100, wasteQty: 1, weatherCondition: 'sunny' }),
    ];

    const resStorm = calculateProfitMaxForecast({
      product: sampleProduct,
      productId: sampleProduct.id,
      marketId: 'mkt-eb',
      targetDate: '2026-12-15', // normal non-payday
      weatherCondition: 'storm',
      productSales: sales,
      optimizationMode: 'balanced',
    });

    const resPaydaySunny = calculateProfitMaxForecast({
      product: sampleProduct,
      productId: sampleProduct.id,
      marketId: 'mkt-eb',
      targetDate: targetPaydayDate,
      weatherCondition: 'sunny',
      productSales: sales,
      optimizationMode: 'balanced',
    });

    // Storm multiplier must stay clamped >= 0.65 (not collapse to 0.05)
    expect(resStorm.weatherAdjustedForecast / resStorm.baselineForecast).toBeGreaterThanOrEqual(0.60);
    // Payday sunny multiplier must stay bounded <= 1.12 * 1.12 (never explode 3x-5x)
    expect(resPaydaySunny.weatherAdjustedForecast / resPaydaySunny.baselineForecast).toBeLessThanOrEqual(1.26);
  });

  it('enforces exact economic identities and mode ordering low_waste <= balanced <= profit', () => {
    const targetDate = '2026-12-07';
    const quantities = [22, 26, 18, 30, 24, 28, 20, 27, 25, 23];
    const sales = quantities.map((qty, idx) =>
      makeSale({
        id: `mode-sale-${idx}`,
        saleDate: addUtcDays(targetDate, -(quantities.length - idx) * 7),
        marketId: 'mkt-mode',
        quantitySold: qty,
        wasteQty: 2,
      })
    );

    const modes: OptimizationMode[] = ['low_waste', 'balanced', 'profit'];
    const outputs = modes.map((mode) =>
      calculateProfitMaxForecast({
        product: sampleProduct,
        productId: sampleProduct.id,
        marketId: 'mkt-mode',
        targetDate,
        weatherCondition: 'sunny',
        productSales: sales,
        optimizationMode: mode,
      })
    );

    const [lowWaste, balanced, profit] = outputs;

    // Mode ordering invariant
    expect(lowWaste.optimalQuantity).toBeLessThanOrEqual(balanced.optimalQuantity);
    expect(balanced.optimalQuantity).toBeLessThanOrEqual(profit.optimalQuantity);
    expect(lowWaste.optimalQuantity).toBeGreaterThanOrEqual(1);

    // low_waste waste-rate guardrail (<= 2.5% when feasible)
    expect(lowWaste.expectedWasteRate).toBeDefined();
    expect(lowWaste.expectedWasteRate!).toBeLessThanOrEqual(0.026);

    // Exact economic identities for every mode
    for (const out of outputs) {
      expect(round2(out.economics.expectedSales + out.economics.expectedWaste)).toBe(
        out.optimalQuantity
      );
      expect(out.economics.expectedProfit).toBe(
        round2(out.economics.expectedRevenue - out.economics.expectedCost)
      );
      expect(out.predictionInterval.lower).toBeLessThanOrEqual(out.predictionInterval.upper);
    }

    // Also check thin-margin product maintains mode ordering & economic identities
    const thinLow = calculateProfitMaxForecast({
      product: thinMarginProduct,
      productId: thinMarginProduct.id,
      marketId: 'mkt-mode',
      targetDate,
      weatherCondition: 'sunny',
      productSales: sales.map((s) => ({
        ...s,
        productId: thinMarginProduct.id,
        pricePerUnit: thinMarginProduct.price,
        costPerUnit: thinMarginProduct.cost,
      })),
      optimizationMode: 'low_waste',
    });
    const thinBalanced = calculateProfitMaxForecast({
      product: thinMarginProduct,
      productId: thinMarginProduct.id,
      marketId: 'mkt-mode',
      targetDate,
      weatherCondition: 'sunny',
      productSales: sales.map((s) => ({
        ...s,
        productId: thinMarginProduct.id,
        pricePerUnit: thinMarginProduct.price,
        costPerUnit: thinMarginProduct.cost,
      })),
      optimizationMode: 'balanced',
    });
    const thinProfit = calculateProfitMaxForecast({
      product: thinMarginProduct,
      productId: thinMarginProduct.id,
      marketId: 'mkt-mode',
      targetDate,
      weatherCondition: 'sunny',
      productSales: sales.map((s) => ({
        ...s,
        productId: thinMarginProduct.id,
        pricePerUnit: thinMarginProduct.price,
        costPerUnit: thinMarginProduct.cost,
      })),
      optimizationMode: 'profit',
    });

    expect(thinLow.optimalQuantity).toBeLessThanOrEqual(thinBalanced.optimalQuantity);
    expect(thinBalanced.optimalQuantity).toBeLessThanOrEqual(thinProfit.optimalQuantity);
    expect(round2(thinBalanced.economics.expectedSales + thinBalanced.economics.expectedWaste)).toBe(
      thinBalanced.optimalQuantity
    );
  });

  it('returns clean noData output with marketTotalVisits when product has no history in market', () => {
    const sales = [
      makeSale({
        id: 'other-1',
        saleDate: '2026-11-20',
        marketId: 'mkt-x',
        productId: 'other-prod',
        quantitySold: 15,
      }),
      makeSale({
        id: 'other-2',
        saleDate: '2026-11-27',
        marketId: 'mkt-x',
        productId: 'other-prod',
        quantitySold: 18,
      }),
    ];

    const out = calculateProfitMaxForecast({
      product: sampleProduct,
      productId: sampleProduct.id,
      marketId: 'mkt-x',
      targetDate: '2026-12-07',
      weatherCondition: 'sunny',
      productSales: sales,
    });

    expect(out.noData).toBe(true);
    expect(out.success).toBe(false);
    expect(out.optimalQuantity).toBe(0);
    expect(out.marketTotalVisits).toBe(2);
    expect(out.stockoutCount).toBe(0);
    expect(out.optimizationMode).toBe('balanced');
  });
});

describe('src/lib/forecasting/backtestBenchmark — Causal Walk-Forward Backtest', () => {
  it('outperforms legacy on realized profit and/or waste over overdispersed demand with a 45-day market gap', async () => {
    // Anchor dates relative to today so legacy (180-day window) also receives valid history
    const todayStr = formatUtcDate(new Date());
    const markets: Market[] = [
      { id: 'mkt-bt', name: 'ตลาดทดสอบ', isActive: true, type: 'market' },
    ];

    // 14 visits with a 45-day gap between visit 6 and visit 7, overdispersed demand + rain days
    const dayOffsets = [
      -135, -128, -121, -114, -107, -100,
      // 45-day gap here (-100 -> -55)
      -55, -48, -41, -34, -27, -20, -13, -6,
    ];
    const demands = [18, 34, 15, 29, 22, 36, 20, 31, 16, 27, 24, 33, 19, 28];
    const weathers = [
      'sunny', 'sunny', 'rain', 'sunny', 'cloudy', 'sunny',
      'sunny', 'sunny', 'rain', 'sunny', 'cloudy', 'sunny', 'rain', 'sunny',
    ];

    const sales: ProductSaleLog[] = dayOffsets.map((offset, idx) =>
      makeSale({
        id: `bt-${idx}`,
        saleDate: addUtcDays(todayStr, offset),
        marketId: 'mkt-bt',
        marketName: 'ตลาดทดสอบ',
        productId: thinMarginProduct.id,
        quantitySold: demands[idx],
        wasteQty: 2,
        weatherCondition: weathers[idx],
        pricePerUnit: thinMarginProduct.price,
        costPerUnit: thinMarginProduct.cost,
      })
    );

    const benchmark = await runWalkForwardBacktest({
      productSales: sales,
      products: [thinMarginProduct],
      markets,
      minHistoryVisits: 4,
    });

    expect(benchmark.evaluatedSeries).toBe(1);
    expect(benchmark.evaluatedDays).toBe(10); // 14 visits - 4 minHistoryVisits
    expect(benchmark.v4Balanced.evaluatedPoints).toBe(10);
    expect(benchmark.legacy.evaluatedPoints).toBe(10);

    // v4 balanced should beat legacy on realized profit and/or produce lower waste
    const v4BeatsLegacy =
      benchmark.v4Balanced.realizedProfit >= benchmark.legacy.realizedProfit ||
      benchmark.v4Balanced.totalWasteQty < benchmark.legacy.totalWasteQty;
    expect(v4BeatsLegacy).toBe(true);

    // Low-waste mode must have <= balanced waste <= profit waste
    expect(benchmark.v4LowWaste.totalWasteQty).toBeLessThanOrEqual(
      benchmark.v4Balanced.totalWasteQty
    );
    expect(benchmark.v4Balanced.totalWasteQty).toBeLessThanOrEqual(
      benchmark.v4Profit.totalWasteQty
    );
  });
});

describe('src/lib/forecasting/profitMaxEngine v4.1 — Hardening, Trace & Sensitivity Grid', () => {
  it('populates complete diagnostics trace and reflects stockout uplift and waste guardrail', () => {
    const targetDate = '2026-12-07';
    const dates = [-56, -49, -42, -35, -28, -21, -14, -7].map((d) =>
      addUtcDays(targetDate, d)
    );
    const sales = dates.map((date, idx) =>
      makeSale({
        id: `tr-sale-${idx}`,
        saleDate: date,
        marketId: 'mkt-tr',
        quantitySold: 24,
        wasteQty: 0,
      })
    );
    const inventory = dates.map((date, idx) =>
      makeInventory({
        id: `tr-inv-${idx}`,
        businessDate: date,
        marketId: 'mkt-tr',
        toShopQty: 24,
        soldQty: 24,
      })
    );

    const lowWasteRes = calculateProfitMaxForecast({
      product: sampleProduct,
      productId: sampleProduct.id,
      marketId: 'mkt-tr',
      targetDate,
      weatherCondition: 'sunny',
      productSales: sales,
      dailyInventory: inventory,
      optimizationMode: 'low_waste',
    });

    const profitRes = calculateProfitMaxForecast({
      product: sampleProduct,
      productId: sampleProduct.id,
      marketId: 'mkt-tr',
      targetDate,
      weatherCondition: 'sunny',
      productSales: sales,
      dailyInventory: inventory,
      optimizationMode: 'profit',
    });

    expect(lowWasteRes.diagnostics).toBeDefined();
    const trace = lowWasteRes.diagnostics!;
    expect(trace.hardStockoutCount).toBe(8);
    expect(trace.softStockoutCount).toBe(0);
    expect(trace.emAdjustedMean).toBeGreaterThanOrEqual(trace.rawWeightedMean);
    expect(trace.emUplift).toBeGreaterThanOrEqual(0);
    expect(trace.unconstrainedProfitQ).toBeGreaterThanOrEqual(trace.finalQ);
    expect(trace.finalQ).toBe(lowWasteRes.optimalQuantity);
    expect(trace.hitWasteGuardrail).toBe(true);
    expect(trace.maxWasteRate).toBe(0.025);

    expect(profitRes.diagnostics).toBeDefined();
    expect(profitRes.diagnostics!.hitWasteGuardrail).toBe(false);
    expect(profitRes.diagnostics!.finalQ).toBe(profitRes.diagnostics!.unconstrainedProfitQ);

    // noData omits diagnostics cleanly
    const noDataRes = calculateProfitMaxForecast({
      product: sampleProduct,
      productId: 'nonexistent-prod',
      marketId: 'mkt-tr',
      targetDate,
      weatherCondition: 'sunny',
      productSales: sales,
    });
    expect(noDataRes.noData).toBe(true);
    expect(noDataRes.diagnostics).toBeUndefined();
  });

  it('dampens positive payday/trend lifts during adverse rain/storm weather and clamps combined mCtx', () => {
    const sales: ProductSaleLog[] = [
      // Normal non-payday sunny days (~20 pcs)
      makeSale({ id: 'aw-1', saleDate: '2026-10-10', marketId: 'mkt-aw', quantitySold: 20, wasteQty: 2, weatherCondition: 'sunny' }),
      makeSale({ id: 'aw-2', saleDate: '2026-10-14', marketId: 'mkt-aw', quantitySold: 20, wasteQty: 2, weatherCondition: 'sunny' }),
      makeSale({ id: 'aw-3', saleDate: '2026-11-10', marketId: 'mkt-aw', quantitySold: 20, wasteQty: 2, weatherCondition: 'sunny' }),
      makeSale({ id: 'aw-4', saleDate: '2026-11-14', marketId: 'mkt-aw', quantitySold: 20, wasteQty: 2, weatherCondition: 'sunny' }),
      // Strong payday sunny days (~40 pcs -> mPaydayRaw > 1)
      makeSale({ id: 'aw-5', saleDate: '2026-10-28', marketId: 'mkt-aw', quantitySold: 40, wasteQty: 2, weatherCondition: 'sunny' }),
      makeSale({ id: 'aw-6', saleDate: '2026-11-01', marketId: 'mkt-aw', quantitySold: 40, wasteQty: 2, weatherCondition: 'sunny' }),
      makeSale({ id: 'aw-7', saleDate: '2026-11-28', marketId: 'mkt-aw', quantitySold: 40, wasteQty: 2, weatherCondition: 'sunny' }),
      makeSale({ id: 'aw-8', saleDate: '2026-12-01', marketId: 'mkt-aw', quantitySold: 40, wasteQty: 2, weatherCondition: 'sunny' }),
      // Storm days (~10 pcs -> mWeather < 0.90)
      makeSale({ id: 'aw-9', saleDate: '2026-11-16', marketId: 'mkt-aw', quantitySold: 10, wasteQty: 2, weatherCondition: 'storm' }),
      makeSale({ id: 'aw-10', saleDate: '2026-11-19', marketId: 'mkt-aw', quantitySold: 10, wasteQty: 2, weatherCondition: 'storm' }),
    ];

    // Storm hitting on a payday (2026-12-28)
    const stormPayday = calculateProfitMaxForecast({
      product: sampleProduct,
      productId: sampleProduct.id,
      marketId: 'mkt-aw',
      targetDate: '2026-12-28',
      weatherCondition: 'storm',
      productSales: sales,
      optimizationMode: 'balanced',
    });

    const trace = stormPayday.diagnostics!;
    expect(trace.mWeather).toBeLessThan(0.9);
    expect(trace.mPaydayRaw).toBeGreaterThan(1);
    expect(trace.adverseWeatherDamping).toBeLessThan(1);
    expect(trace.adverseWeatherDamping).toBeGreaterThanOrEqual(0.25);
    expect(trace.mPaydayEffective).toBeLessThan(trace.mPaydayRaw);
    expect(trace.mPaydayEffective).toBeGreaterThan(1);
    expect(trace.mCtx).toBeGreaterThanOrEqual(DEFAULT_PROFIT_MAX_HYPERPARAMS.minCombinedCtx);
    expect(trace.mCtx).toBeLessThanOrEqual(DEFAULT_PROFIT_MAX_HYPERPARAMS.maxCombinedCtx);
  });

  it('supports custom hyperparams with safe sanitization and evaluates 8-candidate sensitivity grid', async () => {
    const targetDate = '2026-12-07';
    // Upward shifting series so halfLifeVisits=2 reacts faster than halfLifeVisits=20
    const demands = [10, 10, 10, 10, 12, 14, 18, 26, 34, 42];
    const sales = demands.map((qty, idx) =>
      makeSale({
        id: `hp-${idx}`,
        saleDate: addUtcDays(targetDate, -(demands.length - idx) * 7),
        marketId: 'mkt-hp',
        quantitySold: qty,
        wasteQty: 2,
      })
    );

    const fastDecay = calculateProfitMaxForecast({
      product: sampleProduct,
      productId: sampleProduct.id,
      marketId: 'mkt-hp',
      targetDate,
      weatherCondition: 'sunny',
      productSales: sales,
      hyperparams: { halfLifeVisits: 2 },
    });

    const slowDecay = calculateProfitMaxForecast({
      product: sampleProduct,
      productId: sampleProduct.id,
      marketId: 'mkt-hp',
      targetDate,
      weatherCondition: 'sunny',
      productSales: sales,
      hyperparams: { halfLifeVisits: 20 },
    });

    expect(fastDecay.baselineForecast).toBeGreaterThan(slowDecay.baselineForecast);

    // Sanitization check: invalid <= 0 / NaN hyperparams fall back cleanly without NaN
    const sanitized = calculateProfitMaxForecast({
      product: sampleProduct,
      productId: sampleProduct.id,
      marketId: 'mkt-hp',
      targetDate,
      weatherCondition: 'sunny',
      productSales: sales,
      hyperparams: {
        halfLifeVisits: -5,
        emIterations: Number.NaN,
        maxAlphaEmp: 0,
        minCombinedCtx: 2,
        maxCombinedCtx: 0.5,
      },
    });
    expect(sanitized.success).toBe(true);
    expect(Number.isFinite(sanitized.optimalQuantity)).toBe(true);
    expect(sanitized.optimalQuantity).toBeGreaterThan(0);

    // Run default 8-candidate sensitivity grid on steady-state realistic dataset
    const steadyDemands = [22, 26, 20, 28, 24, 27, 21, 25, 29, 23, 26, 24];
    const gridSales = steadyDemands.map((qty, idx) =>
      makeSale({
        id: `grid-${idx}`,
        saleDate: addUtcDays(targetDate, -(steadyDemands.length - idx) * 7),
        marketId: 'mkt-grid',
        quantitySold: qty,
        wasteQty: 2,
      })
    );

    const grid = await runSensitivityGrid({
      productSales: gridSales,
      products: [sampleProduct],
      minHistoryVisits: 4,
    });

    expect(grid.entries).toHaveLength(8);
    expect(grid.baselineRank).toBeGreaterThanOrEqual(1);
    expect(grid.baselineRank).toBeLessThanOrEqual(8);
    expect(grid.evaluatedDays).toBe(8);
    expect(grid.evaluatedSeries).toBe(1);

    // Verify descending sort by realizedProfit
    for (let i = 1; i < grid.entries.length; i++) {
      expect(grid.entries[i - 1].summary.realizedProfit).toBeGreaterThanOrEqual(
        grid.entries[i].summary.realizedProfit
      );
      expect(grid.entries[i].rank).toBe(i + 1);
    }

    expect(grid.profitSpreadPercent).toBeGreaterThanOrEqual(0);
    expect(grid.profitSpreadPercent).toBeLessThanOrEqual(15);
    expect(grid.isPlateauStable).toBe(true);
  });
});
