import { describe, it, expect } from 'vitest';
import type {
  Market,
  MarketSchedule,
  MarketTripLog,
  Product,
  ProductSaleLog,
} from '@/types';
import type { ForecastOutput } from '@/src/lib/forecasting';
import {
  classifyMarginTier,
  buildHumanReason,
  buildDailyProfitPlan,
  resolveScheduledMarketForDate,
  isMarketSkippedOnDate,
  type MarginTier,
} from '@/src/lib/forecasting/profitPlanBuilder';
import {
  analyzeAccuracy,
  type ProductionForecast,
} from '@/src/lib/forecasting/accuracyAnalytics';

const FORBIDDEN_TECH_TERMS =
  /poisson|lambda|iqr|outlier|newsvendor|adaptive\s*gain|exponential\s*bias|negative\s*binomial|cdf|variance|holt-winters|bayesian|ensemble|service\s*level|quantile/i;

function makeForecast(overrides: Partial<ForecastOutput> = {}): ForecastOutput {
  const unitPrice = overrides.economics?.unitPrice ?? 40;
  const unitCost = overrides.economics?.unitCost ?? 15;
  const optimalQuantity = overrides.optimalQuantity ?? 20;
  const expectedDemand = overrides.economics?.expectedDemand ?? 18;
  const expectedSales = overrides.economics?.expectedSales ?? 17;
  const expectedWaste = overrides.economics?.expectedWaste ?? 3;
  const expectedRevenue = overrides.economics?.expectedRevenue ?? expectedSales * unitPrice;
  const expectedCost = overrides.economics?.expectedCost ?? optimalQuantity * unitCost;
  const expectedProfit = overrides.economics?.expectedProfit ?? expectedRevenue - expectedCost;

  return {
    success: true,
    noData: false,
    optimalQuantity,
    baselineForecast: 18,
    weatherAdjustedForecast: 18,
    lambda: 18,
    distributionType: 'poisson',
    variance: 18,
    serviceLevelTarget: 0.625,
    stockoutProbability: 0.25,
    wasteProbability: 0.55,
    confidenceLevel: 'high',
    dataPoints: 10,
    sameDayDataPoints: 4,
    outliersRemoved: 1,
    predictionInterval: { lower: 12, upper: 24 },
    ...overrides,
    economics: {
      unitPrice,
      unitCost,
      expectedDemand,
      expectedSales,
      expectedWaste,
      expectedRevenue,
      expectedCost,
      expectedProfit,
      ...(overrides.economics || {}),
    },
  };
}

function makeNoDataForecast(unitPrice = 40, unitCost = 18): ForecastOutput {
  return makeForecast({
    success: false,
    noData: true,
    optimalQuantity: 0,
    baselineForecast: 0,
    weatherAdjustedForecast: 0,
    lambda: 0,
    confidenceLevel: 'none',
    dataPoints: 0,
    sameDayDataPoints: 0,
    economics: {
      unitPrice,
      unitCost,
      expectedDemand: 0,
      expectedSales: 0,
      expectedWaste: 0,
      expectedRevenue: 0,
      expectedCost: 0,
      expectedProfit: 0,
    },
  });
}

describe('src/lib/forecasting/profitPlanBuilder', () => {
  describe('classifyMarginTier', () => {
    it('classifies >= 50% margin as high', () => {
      expect(classifyMarginTier(100, 50)).toEqual({
        marginPercent: 50,
        tier: 'high',
        label: 'กำไรดี เผื่อหมด',
      });
      expect(classifyMarginTier(60, 20)).toEqual({
        marginPercent: 66.7,
        tier: 'high',
        label: 'กำไรดี เผื่อหมด',
      });
    });

    it('classifies 30%..49.9% margin as balanced', () => {
      expect(classifyMarginTier(100, 70)).toEqual({
        marginPercent: 30,
        tier: 'balanced',
        label: 'กำไรกลาง พอดีขาย',
      });
      expect(classifyMarginTier(50, 26)).toEqual({
        marginPercent: 48,
        tier: 'balanced',
        label: 'กำไรกลาง พอดีขาย',
      });
    });

    it('classifies < 30% margin and invalid prices as thin', () => {
      expect(classifyMarginTier(100, 75)).toEqual({
        marginPercent: 25,
        tier: 'thin',
        label: 'กำไรบาง คุมเข้ม',
      });
      expect(classifyMarginTier(0, 10)).toEqual({
        marginPercent: 0,
        tier: 'thin',
        label: 'กำไรบาง คุมเข้ม',
      });
      expect(classifyMarginTier(30, 35)).toEqual({
        marginPercent: -16.7,
        tier: 'thin',
        label: 'กำไรบาง คุมเข้ม',
      });
    });
  });

  describe('buildHumanReason', () => {
    it('generates readable Thai reason with weekday and high-margin strategy', () => {
      // 2026-12-02 is Wednesday (วันพุธ)
      const reason = buildHumanReason({
        forecast: makeForecast({ baselineForecast: 22, sameDayDataPoints: 4 }),
        weatherCondition: 'sunny',
        targetDate: '2026-12-02',
        marginTier: 'high',
        marginPercent: 60,
      });

      expect(reason).toContain('วันพุธ');
      expect(reason).toContain('22');
      expect(reason).toContain('กำไรดี');
      expect(reason).not.toMatch(FORBIDDEN_TECH_TERMS);
    });

    it('reflects rain and thin margin without technical terms', () => {
      const reason = buildHumanReason({
        forecast: makeForecast({ baselineForecast: 20, weatherAdjustedForecast: 12 }),
        weatherCondition: 'rain',
        targetDate: '2026-12-02',
        marginTier: 'thin',
        marginPercent: 22,
      });

      expect(reason).toContain('ฝนตก');
      expect(reason).toContain('กำไรบาง');
      expect(reason).not.toMatch(FORBIDDEN_TECH_TERMS);
    });

    it('returns friendly no-history message when forecast has no data', () => {
      const reason = buildHumanReason({
        forecast: makeNoDataForecast(),
        weatherCondition: 'sunny',
        targetDate: '2026-12-02',
        marginTier: 'high',
        marginPercent: 55,
      });

      expect(reason).toBe('ยังไม่มีประวัติขายตลาดนี้');
    });

    it('never leaks technical jargon across any weather/margin combination', () => {
      const weathers = ['sunny', 'cloudy', 'rain', 'storm'];
      const tiers: MarginTier[] = ['high', 'balanced', 'thin'];
      const forecasts = [
        makeForecast({ sameDayDataPoints: 4, dataPoints: 12 }),
        makeForecast({ sameDayDataPoints: 0, dataPoints: 5 }),
        makeNoDataForecast(),
      ];

      for (const weather of weathers) {
        for (const marginTier of tiers) {
          for (const forecast of forecasts) {
            const text = buildHumanReason({
              forecast,
              weatherCondition: weather,
              targetDate: '2026-12-02',
              marginTier,
              marginPercent: marginTier === 'high' ? 60 : marginTier === 'balanced' ? 40 : 20,
            });
            expect(text.length).toBeGreaterThan(0);
            expect(text).not.toMatch(FORBIDDEN_TECH_TERMS);
          }
        }
      }
    });
  });

  describe('buildDailyProfitPlan', () => {
    const products: Product[] = [
      {
        id: 'prod-cake',
        name: 'เค้กถ้วย',
        category: 'เค้ก',
        price: 45,
        cost: 18,
        isActive: true,
        variants: [
          { id: 'var-orange', name: 'ส้ม', price: 45, cost: 18, isActive: true },
          { id: 'var-choco', name: 'ช็อกโกแลต', price: 50, cost: 20, isActive: true },
          { id: 'var-paused', name: 'มัทฉะ (หยุดขาย)', price: 55, cost: 22, isActive: false },
        ],
      },
      {
        id: 'prod-tart',
        name: 'ทาร์ตไข่',
        category: 'ทาร์ต',
        price: 25,
        cost: 10,
        isActive: true,
        marketIds: ['mkt-a'],
      },
      {
        id: 'prod-other-market',
        name: 'บราวนี่ (เฉพาะตลาด B)',
        category: 'เค้ก',
        price: 40,
        cost: 15,
        isActive: true,
        marketIds: ['mkt-b'],
      },
      {
        id: 'prod-inactive',
        name: 'เมนูหยุดขาย',
        category: 'เค้ก',
        price: 35,
        cost: 15,
        isActive: false,
      },
      {
        id: 'prod-nodata',
        name: 'คุกกี้ใหม่',
        category: 'คุกกี้',
        price: 30,
        cost: 12,
        isActive: true,
      },
    ];

    it('groups parent+variants, uses real economics.expectedProfit, sorts by profit desc, and filters by marketIds & isActive', () => {
      // Notice: optimalQuantity * (price - cost) would be:
      // var-orange: 15 * (45 - 18) = 405, but real expectedProfit after waste risk = 320
      // var-choco:  20 * (50 - 20) = 600, but real expectedProfit after waste risk = 490
      // prod-tart:  30 * (25 - 10) = 450, but real expectedProfit after waste risk = 380
      const results = [
        {
          productId: 'var-orange',
          productName: 'เค้กถ้วย - ส้ม',
          forecast: makeForecast({
            optimalQuantity: 15,
            baselineForecast: 14,
            economics: {
              unitPrice: 45,
              unitCost: 18,
              expectedDemand: 13.5,
              expectedSales: 13.1,
              expectedWaste: 1.9,
              expectedRevenue: 590,
              expectedCost: 270,
              expectedProfit: 320,
            },
          }),
        },
        {
          productId: 'var-choco',
          productName: 'เค้กถ้วย - ช็อกโกแลต',
          forecast: makeForecast({
            optimalQuantity: 20,
            baselineForecast: 19,
            economics: {
              unitPrice: 50,
              unitCost: 20,
              expectedDemand: 18,
              expectedSales: 17.8,
              expectedWaste: 2.2,
              expectedRevenue: 890,
              expectedCost: 400,
              expectedProfit: 490,
            },
          }),
        },
        {
          productId: 'var-paused',
          productName: 'เค้กถ้วย - มัทฉะ (หยุดขาย)',
          forecast: makeForecast({ optimalQuantity: 10 }),
        },
        {
          productId: 'prod-tart',
          productName: 'ทาร์ตไข่',
          forecast: makeForecast({
            optimalQuantity: 30,
            baselineForecast: 28,
            economics: {
              unitPrice: 25,
              unitCost: 10,
              expectedDemand: 27.2,
              expectedSales: 27.2,
              expectedWaste: 2.8,
              expectedRevenue: 680,
              expectedCost: 300,
              expectedProfit: 380,
            },
          }),
        },
        {
          productId: 'prod-other-market',
          productName: 'บราวนี่ (เฉพาะตลาด B)',
          forecast: makeForecast({
            optimalQuantity: 25,
            economics: {
              unitPrice: 40,
              unitCost: 15,
              expectedDemand: 25,
              expectedSales: 25,
              expectedWaste: 0,
              expectedRevenue: 1000,
              expectedCost: 375,
              expectedProfit: 625,
            },
          }),
        },
        {
          productId: 'prod-inactive',
          productName: 'เมนูหยุดขาย',
          forecast: makeForecast({ optimalQuantity: 20 }),
        },
        {
          productId: 'prod-nodata',
          productName: 'คุกกี้ใหม่',
          forecast: makeNoDataForecast(30, 12),
        },
      ];

      const summary = buildDailyProfitPlan({
        results,
        products,
        selectedMarketId: 'mkt-a',
        weatherCondition: 'sunny',
        targetDate: '2026-12-02',
      });

      // Filtered out prod-other-market (mkt-b only) and prod-inactive (isActive: false)
      expect(summary.groups.map((g) => g.productId)).toEqual([
        'prod-cake', // totalExpectedProfit = 490 + 320 = 810
        'prod-tart', // totalExpectedProfit = 380
        'prod-nodata', // no history -> last
      ]);

      const cakeGroup = summary.groups[0];
      expect(cakeGroup.hasVariants).toBe(true);
      // Paused variant is excluded; sorted by expectedProfit desc (choco 490 > orange 320)
      expect(cakeGroup.variants.map((v) => v.itemId)).toEqual(['var-choco', 'var-orange']);
      expect(cakeGroup.variants[0].name).toBe('ช็อกโกแลต');
      expect(cakeGroup.variants[0].expectedProfit).toBe(490);
      expect(cakeGroup.variants[0].expectedProfit).not.toBe(20 * (50 - 20)); // Must NOT use naive Q*(P-C)
      expect(cakeGroup.totalRecommendedQty).toBe(35);
      expect(cakeGroup.totalExpectedProfit).toBe(810);
      expect(cakeGroup.totalExpectedRevenue).toBe(1480);
      expect(cakeGroup.totalExpectedCost).toBe(670);
      expect(cakeGroup.summaryReason).not.toMatch(FORBIDDEN_TECH_TERMS);

      const tartGroup = summary.groups[1];
      expect(tartGroup.hasVariants).toBe(false);
      expect(tartGroup.totalExpectedProfit).toBe(380);
      expect(tartGroup.totalExpectedProfit).not.toBe(30 * (25 - 10));

      const noDataGroup = summary.groups[2];
      expect(noDataGroup.hasHistory).toBe(false);
      expect(noDataGroup.totalRecommendedQty).toBe(0);
      expect(noDataGroup.summaryReason).toBe('ยังไม่มีประวัติขายตลาดนี้');

      // Summary totals
      expect(summary.totalQty).toBe(65);
      expect(summary.totalExpectedProfit).toBe(1190);
      expect(summary.totalExpectedRevenue).toBe(2160);
      expect(summary.totalExpectedCost).toBe(970);
      expect(summary.activeMenuCount).toBe(2);
      expect(summary.noDataMenuCount).toBe(1);
    });
  });

  describe('resolveScheduledMarketForDate', () => {
    const markets: Market[] = [
      { id: 'mkt-wed', name: 'ตลาดนัดวันพุธ', isActive: true, type: 'market' },
      { id: 'mkt-inactive', name: 'ตลาดปิดปรับปรุง', isActive: false, type: 'market' },
      { id: 'mkt-consign', name: 'ร้านฝากขาย', isActive: true, type: 'consignment' },
    ];

    const schedules: MarketSchedule[] = [
      { id: 's1', marketId: 'mkt-wed', dayOfWeek: 3, isActive: true, createdAt: '2026-01-01' },
      { id: 's2', marketId: 'mkt-inactive', dayOfWeek: 4, isActive: true, createdAt: '2026-01-01' },
      { id: 's3', marketId: 'mkt-consign', dayOfWeek: 5, isActive: true, createdAt: '2026-01-01' },
      { id: 's4', marketId: 'mkt-wed', dayOfWeek: 6, isActive: false, createdAt: '2026-01-01' },
    ];

    it('returns matching active regular market for the day of week', () => {
      // 2026-12-02 is Wednesday (dayOfWeek = 3)
      const market = resolveScheduledMarketForDate('2026-12-02', schedules, markets);
      expect(market?.id).toBe('mkt-wed');
    });

    it('returns null when day has no schedule, inactive market, consignment market, or inactive schedule', () => {
      // 2026-12-01 is Tuesday (2) - no schedule
      expect(resolveScheduledMarketForDate('2026-12-01', schedules, markets)).toBeNull();
      // 2026-12-03 is Thursday (4) - market is inactive
      expect(resolveScheduledMarketForDate('2026-12-03', schedules, markets)).toBeNull();
      // 2026-12-04 is Friday (5) - consignment market excluded
      expect(resolveScheduledMarketForDate('2026-12-04', schedules, markets)).toBeNull();
      // 2026-12-05 is Saturday (6) - schedule is inactive
      expect(resolveScheduledMarketForDate('2026-12-05', schedules, markets)).toBeNull();
    });
  });

  describe('isMarketSkippedOnDate', () => {
    const logs: MarketTripLog[] = [
      {
        id: 'log-1',
        date: '2026-12-02',
        marketId: 'mkt-a',
        marketName: 'ตลาด A',
        status: 'skipped',
        isAutoSaved: false,
        createdAt: '2026-12-01T10:00:00Z',
      },
      {
        id: 'log-2',
        date: '2026-12-03',
        marketId: 'mkt-a',
        marketName: 'ตลาด A',
        status: 'visited',
        isAutoSaved: false,
        createdAt: '2026-12-03T18:00:00Z',
      },
      {
        id: 'log-3',
        date: '2026-12-04',
        marketId: 'mkt-a',
        marketName: 'ตลาด A',
        status: 'skipped',
        isAutoSaved: false,
        createdAt: '2026-12-04T08:00:00Z',
      },
      {
        id: 'log-4',
        date: '2026-12-04',
        marketId: 'mkt-a',
        marketName: 'ตลาด A',
        status: 'visited',
        isAutoSaved: false,
        createdAt: '2026-12-04T09:00:00Z',
      },
    ];

    it('detects skipped date+market accurately and respects latest log status', () => {
      expect(isMarketSkippedOnDate('2026-12-02', 'mkt-a', logs)).toBe(true);
      expect(isMarketSkippedOnDate('2026-12-02', 'mkt-b', logs)).toBe(false);
      expect(isMarketSkippedOnDate('2026-12-03', 'mkt-a', logs)).toBe(false);
      // Latest log on 2026-12-04 switched back to visited
      expect(isMarketSkippedOnDate('2026-12-04', 'mkt-a', logs)).toBe(false);
      expect(isMarketSkippedOnDate('2026-12-02', 'mkt-a', [])).toBe(false);
    });
  });
});

describe('src/lib/forecasting/accuracyAnalytics — 2-layer skipped day filtering', () => {
  const products: Product[] = [
    { id: 'p1', name: 'ทาร์ตไข่', category: 'ทาร์ต', price: 25, cost: 10, isActive: true },
    { id: 'p2', name: 'เค้กส้ม', category: 'เค้ก', price: 40, cost: 15, isActive: true },
  ];

  const markets: Market[] = [
    { id: 'mkt-a', name: 'ตลาด A', isActive: true, type: 'market' },
    { id: 'mkt-b', name: 'ตลาด B', isActive: true, type: 'market' },
  ];

  const makeSale = (
    saleDate: string,
    marketId: string,
    productId: string,
    productName: string,
    quantitySold: number
  ): ProductSaleLog => ({
    id: `sale-${saleDate}-${marketId}-${productId}`,
    recordedAt: `${saleDate}T18:00:00Z`,
    saleDate,
    marketId,
    marketName: marketId === 'mkt-a' ? 'ตลาด A' : 'ตลาด B',
    productId,
    productName,
    category: 'ขนม',
    quantitySold,
    pricePerUnit: 25,
    totalRevenue: quantitySold * 25,
    costPerUnit: 10,
    totalCost: quantitySold * 10,
    grossProfit: quantitySold * 15,
  });

  it('Layer 1: excludes days marked skipped in marketTripLogs from accuracy and waste', () => {
    const forecasts: ProductionForecast[] = [
      // Day 1 (visited, exact match -> 100% accuracy)
      {
        id: 'f1',
        productId: 'p1',
        productName: 'ทาร์ตไข่',
        marketId: 'mkt-a',
        marketName: 'ตลาด A',
        forecastForDate: '2025-11-10',
        optimalQuantity: 20,
      },
      // Day 2 (explicitly skipped in trip logs -> should be ignored completely)
      {
        id: 'f2',
        productId: 'p1',
        productName: 'ทาร์ตไข่',
        marketId: 'mkt-a',
        marketName: 'ตลาด A',
        forecastForDate: '2025-11-11',
        optimalQuantity: 25,
      },
      {
        id: 'f3',
        productId: 'p2',
        productName: 'เค้กส้ม',
        marketId: 'mkt-a',
        marketName: 'ตลาด A',
        forecastForDate: '2025-11-11',
        optimalQuantity: 15,
      },
    ];

    const sales: ProductSaleLog[] = [
      makeSale('2025-11-10', 'mkt-a', 'p1', 'ทาร์ตไข่', 20),
    ];

    const tripLogs: MarketTripLog[] = [
      {
        id: 'trip-skip-1',
        date: '2025-11-11',
        marketId: 'mkt-a',
        marketName: 'ตลาด A',
        status: 'skipped',
        isAutoSaved: false,
        createdAt: '2025-11-11T06:00:00Z',
      },
    ];

    const result = analyzeAccuracy(forecasts, sales, products, [], markets, tripLogs);

    expect(result.summary.overallAccuracy).toBe(100);
    expect(result.summary.totalWasteQty).toBe(0);
    expect(result.summary.totalWasteCost).toBe(0);
    expect(result.summary.skippedDaysCount).toBe(1); // 2 forecasts on same skipped day = 1 skipped day
    expect(result.records).toHaveLength(1);
    expect(result.marketAccuracy[0].accuracy).toBe(100);
    expect(result.productAccuracy).toHaveLength(1);
    expect(result.productAccuracy[0].accuracy).toBe(100);
  });

  it('Layer 2: excludes past days with 0 actual sales on that date+market so accuracy never drops to 0%', () => {
    const forecasts: ProductionForecast[] = [
      // Day 1 (visited, 90% accuracy: forecast 18 vs actual 20)
      {
        id: 'f1',
        productId: 'p1',
        productName: 'ทาร์ตไข่',
        marketId: 'mkt-a',
        marketName: 'ตลาด A',
        forecastForDate: '2025-11-12',
        optimalQuantity: 18,
      },
      // Day 2 (past day at mkt-a with 0 sales at mkt-a, even though mkt-b had sales on same day)
      {
        id: 'f2',
        productId: 'p1',
        productName: 'ทาร์ตไข่',
        marketId: 'mkt-a',
        marketName: 'ตลาด A',
        forecastForDate: '2025-11-13',
        optimalQuantity: 30,
      },
    ];

    const sales: ProductSaleLog[] = [
      makeSale('2025-11-12', 'mkt-a', 'p1', 'ทาร์ตไข่', 20),
      // Different market sold on 2025-11-13, NOT mkt-a
      makeSale('2025-11-13', 'mkt-b', 'p1', 'ทาร์ตไข่', 15),
    ];

    // Backward-compatible call without 6th param (marketTripLogs omitted)
    const result = analyzeAccuracy(forecasts, sales, products, [], markets);

    expect(result.summary.overallAccuracy).toBe(90);
    expect(result.summary.totalWasteQty).toBe(0);
    expect(result.summary.totalWasteCost).toBe(0);
    expect(result.summary.skippedDaysCount).toBe(1);
    expect(result.records).toHaveLength(1);
    expect(result.dailyTrend).toHaveLength(1);
    expect(result.dailyTrend[0].date).toBe('2025-11-12');
  });

  it('combines Layer 1 and Layer 2 skipped days cleanly without inflating denominator', () => {
    const forecasts: ProductionForecast[] = [
      // Visited day: exact 100%
      {
        id: 'f-ok',
        productId: 'p1',
        productName: 'ทาร์ตไข่',
        marketId: 'mkt-a',
        marketName: 'ตลาด A',
        forecastForDate: '2025-11-14',
        optimalQuantity: 10,
      },
      // Layer 1 skipped
      {
        id: 'f-l1',
        productId: 'p1',
        productName: 'ทาร์ตไข่',
        marketId: 'mkt-a',
        marketName: 'ตลาด A',
        forecastForDate: '2025-11-15',
        optimalQuantity: 10,
      },
      // Layer 2 no sales in past
      {
        id: 'f-l2',
        productId: 'p1',
        productName: 'ทาร์ตไข่',
        marketId: 'mkt-a',
        marketName: 'ตลาด A',
        forecastForDate: '2025-11-16',
        optimalQuantity: 10,
      },
    ];

    const sales: ProductSaleLog[] = [
      makeSale('2025-11-14', 'mkt-a', 'p1', 'ทาร์ตไข่', 10),
    ];

    const tripLogs: MarketTripLog[] = [
      {
        id: 'trip-1',
        date: '2025-11-15',
        marketId: 'mkt-a',
        marketName: 'ตลาด A',
        status: 'skipped',
        isAutoSaved: false,
        createdAt: '2025-11-15T06:00:00Z',
      },
    ];

    const result = analyzeAccuracy(forecasts, sales, products, [], markets, tripLogs);

    expect(result.summary.overallAccuracy).toBe(100);
    expect(result.summary.skippedDaysCount).toBe(2);
    expect(result.summary.totalDays).toBe(1);
    expect(result.summary.daysWithData).toBe(1);
    expect(result.summary.totalForecasts).toBe(1);
  });
});
