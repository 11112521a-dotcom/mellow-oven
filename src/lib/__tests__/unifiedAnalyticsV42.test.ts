import { describe, it, expect } from 'vitest';
import type { Market, Product, ProductSaleLog, VehicleConfig } from '@/types';
import {
  calculateWeightedTrend,
  calculateResidualCorrelation,
  runTitanAnalytics,
} from '@/src/lib/analytics/titanEngine';
import { calculateTripOverheadBreakEven } from '@/src/lib/forecasting/profitPlanBuilder';
import { calculateProfitMaxForecast } from '@/src/lib/forecasting/profitMaxEngine';

function rawPearson(x: number[], y: number[]): number {
  const n = x.length;
  const meanX = x.reduce((a, b) => a + b, 0) / n;
  const meanY = y.reduce((a, b) => a + b, 0) / n;
  let cov = 0;
  let varX = 0;
  let varY = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i] - meanX;
    const dy = y[i] - meanY;
    cov += dx * dy;
    varX += dx * dx;
    varY += dy * dy;
  }
  return cov / Math.sqrt(varX * varY);
}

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
  productId: string;
  productName: string;
  quantitySold: number;
  marketId?: string;
  pricePerUnit?: number;
  costPerUnit?: number;
  weatherCondition?: string;
}): ProductSaleLog {
  const price = params.pricePerUnit ?? 40;
  const cost = params.costPerUnit ?? 18;
  return {
    id: params.id,
    recordedAt: `${params.saleDate}T18:00:00Z`,
    saleDate: params.saleDate,
    marketId: params.marketId ?? 'mkt-1',
    marketName: 'ตลาดนัด A',
    productId: params.productId,
    productName: params.productName,
    category: 'ขนม',
    quantitySold: params.quantitySold,
    pricePerUnit: price,
    totalRevenue: params.quantitySold * price,
    costPerUnit: cost,
    totalCost: params.quantitySold * cost,
    grossProfit: params.quantitySold * (price - cost),
    wasteQty: 1,
    weatherCondition: params.weatherCondition ?? 'sunny',
  };
}

describe('v4.2 Unified Analytics — WLS Trend, Residual Correlation & Trip Break-Even', () => {
  describe('1. Minimum Visits Guard (Titan Trend)', () => {
    it('does not brand new products with < 6 visits as Rising or Dying Star', () => {
      const products: Product[] = [
        { id: 'p-drop', name: 'เมนูใหม่ตกไว', category: 'เค้ก', price: 40, cost: 18 },
        { id: 'p-rise', name: 'เมนูใหม่พุ่งไว', category: 'เค้ก', price: 40, cost: 18 },
      ];

      const sales: ProductSaleLog[] = [
        // Only 4 visits each
        ...[40, 28, 16, 6].map((qty, idx) =>
          makeSale({
            id: `drop-${idx}`,
            saleDate: addUtcDays('2026-11-01', idx * 7),
            productId: 'p-drop',
            productName: 'เมนูใหม่ตกไว',
            quantitySold: qty,
          })
        ),
        ...[6, 16, 28, 40].map((qty, idx) =>
          makeSale({
            id: `rise-${idx}`,
            saleDate: addUtcDays('2026-11-01', idx * 7),
            productId: 'p-rise',
            productName: 'เมนูใหม่พุ่งไว',
            quantitySold: qty,
          })
        ),
      ];

      const insights = runTitanAnalytics(sales, products);
      const trendAlerts = insights.filter((i) => i.type === 'TREND_ALERT');
      expect(trendAlerts).toHaveLength(0);
    });
  });

  describe('2. WLS Rebound Alignment & Trend Accuracy', () => {
    it('produces positive WLS normalizedSlope and avoids Dying Star when a product rebounds strongly in the last 3 visits', () => {
      // Early decline followed by strong 3-visit rebound
      const reboundValues = [28, 24, 20, 15, 12, 11, 13, 21, 28, 35];
      const trend = calculateWeightedTrend(reboundValues, {
        maxVisits: 16,
        halfLifeVisits: 6,
      });

      expect(trend.visitsUsed).toBe(10);
      expect(trend.normalizedSlope).toBeGreaterThan(0);
      expect(trend.growthPercentPerVisit).toBeGreaterThan(0);

      const products: Product[] = [
        { id: 'p-rebound', name: 'เค้กส้มฟื้นตัว', category: 'เค้ก', price: 45, cost: 18 },
      ];
      const sales = reboundValues.map((qty, idx) =>
        makeSale({
          id: `reb-${idx}`,
          saleDate: addUtcDays('2026-09-01', idx * 7),
          productId: 'p-rebound',
          productName: 'เค้กส้มฟื้นตัว',
          quantitySold: qty,
        })
      );

      const insights = runTitanAnalytics(sales, products);
      const dyingAlerts = insights.filter(
        (i) => i.type === 'TREND_ALERT' && i.title.includes('Dying Star')
      );
      expect(dyingAlerts).toHaveLength(0);
    });

    it('flags genuine sustained decline as Dying Star and sustained growth as Rising Star', () => {
      const products: Product[] = [
        { id: 'p-dying', name: 'เมนูขาลงจริง', category: 'เค้ก', price: 40, cost: 18 },
        { id: 'p-rising', name: 'เมนูขาขึ้นจริง', category: 'เค้ก', price: 40, cost: 18 },
      ];

      const declining = [36, 33, 30, 27, 24, 20, 17, 14, 11, 8];
      const growing = [10, 12, 14, 16, 19, 22, 26, 30, 35, 41];

      const sales: ProductSaleLog[] = [
        ...declining.map((qty, idx) =>
          makeSale({
            id: `dec-${idx}`,
            saleDate: addUtcDays('2026-09-01', idx * 7),
            productId: 'p-dying',
            productName: 'เมนูขาลงจริง',
            quantitySold: qty,
          })
        ),
        ...growing.map((qty, idx) =>
          makeSale({
            id: `gro-${idx}`,
            saleDate: addUtcDays('2026-09-01', idx * 7),
            productId: 'p-rising',
            productName: 'เมนูขาขึ้นจริง',
            quantitySold: qty,
          })
        ),
      ];

      const insights = runTitanAnalytics(sales, products);
      expect(
        insights.some(
          (i) =>
            i.targetProductId === 'p-dying' &&
            i.type === 'TREND_ALERT' &&
            i.title.includes('Dying Star')
        )
      ).toBe(true);
      expect(
        insights.some(
          (i) =>
            i.targetProductId === 'p-rising' &&
            i.type === 'TREND_ALERT' &&
            i.title.includes('Rising Star')
        )
      ).toBe(true);
    });
  });

  describe('3. Normalized Slope Scale Fairness', () => {
    it('scales raw slope by weighted mean (+2/visit on 50 pcs ≈ +4%/visit vs on 5 pcs ≈ +40%/visit)', () => {
      // Construct exact linear series with slope = +2/visit centered so weightedMean is ~50 vs ~5
      // Using high half-life to verify exact scaling cleanly, plus standard half-life = 6
      const n = 5;
      // Compute weighted mean of indices x = 0..4 with halfLife = 6
      const weights = Array.from({ length: n }, (_, i) => Math.pow(0.5, (n - 1 - i) / 6));
      const wSum = weights.reduce((a, b) => a + b, 0);
      const barX = weights.reduce((acc, w, i) => acc + w * i, 0) / wSum;

      // y(i) = targetMean + 2 * (i - barX) => exact rawSlope = 2, exact weightedMean = targetMean
      const highVolumeSeries = Array.from({ length: n }, (_, i) => 50 + 2 * (i - barX));
      const lowVolumeSeries = Array.from({ length: n }, (_, i) => 5 + 2 * (i - barX));

      const highTrend = calculateWeightedTrend(highVolumeSeries, { halfLifeVisits: 6 });
      const lowTrend = calculateWeightedTrend(lowVolumeSeries, { halfLifeVisits: 6 });

      expect(highTrend.rawSlope).toBeCloseTo(2, 6);
      expect(lowTrend.rawSlope).toBeCloseTo(2, 6);
      expect(highTrend.weightedMean).toBeCloseTo(50, 6);
      expect(lowTrend.weightedMean).toBeCloseTo(5, 6);

      expect(highTrend.growthPercentPerVisit).toBeCloseTo(4, 5);
      expect(lowTrend.growthPercentPerVisit).toBeCloseTo(40, 5);
      expect(lowTrend.normalizedSlope / highTrend.normalizedSlope).toBeCloseTo(10, 5);
    });
  });

  describe('4. Leave-Pair-Out Residual Correlation (Spurious Shock Removal)', () => {
    it('eliminates spurious traffic-shock correlation (raw r > 0.85 -> residual |r| < 0.25) while preserving true soulmates & cannibals', () => {
      // 12 market days with strong macro traffic shocks: rain (-45% = 0.55x) & busy (+35% = 1.35x)
      const shocks = [0.55, 1.35, 1.0, 0.55, 1.35, 1.0, 0.55, 1.35, 1.0, 0.55, 1.35, 1.0];
      // Strictly orthogonal zero-mean independent perturbations for A and B (dot(noiseA, noiseB) === 0)
      const noiseA = [1.5, -1.5, 1.5, -1.5, 1.5, -1.5, 1.5, -1.5, 1.5, -1.5, 1.5, -1.5];
      const noiseB = [1.5, 1.5, -1.5, -1.5, 1.5, 1.5, -1.5, -1.5, 1.5, 1.5, -1.5, -1.5];
      // True shared driver for soulmates & cannibals (balanced net shop impact: +1 +0.6 -1.6 = 0)
      const truePairSignal = [4, -4, 3, -3, 5, -5, 2, -2, 4, -4, 3, -3];

      const mapA = new Map<string, number>();
      const mapB = new Map<string, number>();
      const mapSoul1 = new Map<string, number>();
      const mapSoul2 = new Map<string, number>();
      const mapCannibal = new Map<string, number>();
      const shopTotals = new Map<string, number>();

      const rawA: number[] = [];
      const rawB: number[] = [];

      for (let i = 0; i < shocks.length; i++) {
        const date = addUtcDays('2026-10-01', i * 7);
        const s = shocks[i];

        const a = 20 * s + noiseA[i];
        const b = 16 * s + noiseB[i];
        const soul1 = 18 * s + truePairSignal[i];
        const soul2 = 14 * s + 0.6 * truePairSignal[i];
        const cannibal = 15 * s - 1.6 * truePairSignal[i];
        const otherShop = 100 * s;

        mapA.set(date, a);
        mapB.set(date, b);
        mapSoul1.set(date, soul1);
        mapSoul2.set(date, soul2);
        mapCannibal.set(date, cannibal);
        shopTotals.set(date, a + b + soul1 + soul2 + cannibal + otherShop);

        rawA.push(a);
        rawB.push(b);
      }

      // Verify raw Pearson is heavily confounded (> 0.85)
      const spuriousRawR = rawPearson(rawA, rawB);
      expect(spuriousRawR).toBeGreaterThan(0.85);

      // Leave-Pair-Out Residual correlation strips out the traffic shock!
      const cleanAB = calculateResidualCorrelation(mapA, mapB, shopTotals, 8);
      expect(cleanAB).not.toBeNull();
      expect(cleanAB!.commonDays).toBe(12);
      expect(Math.abs(cleanAB!.correlation)).toBeLessThan(0.25);

      // True soulmate pair keeps strong positive residual correlation
      const trueSoulmate = calculateResidualCorrelation(mapSoul1, mapSoul2, shopTotals, 8);
      expect(trueSoulmate).not.toBeNull();
      expect(trueSoulmate!.correlation).toBeGreaterThan(0.75);

      // True cannibal pair keeps strong negative residual correlation
      const trueCannibal = calculateResidualCorrelation(mapSoul1, mapCannibal, shopTotals, 8);
      expect(trueCannibal).not.toBeNull();
      expect(trueCannibal!.correlation).toBeLessThan(-0.75);
    });

    it('returns null when common co-occurring days < 8 (N = 6)', () => {
      const mapA = new Map<string, number>();
      const mapB = new Map<string, number>();
      const totals = new Map<string, number>();

      for (let i = 0; i < 6; i++) {
        const d = addUtcDays('2026-10-01', i * 7);
        mapA.set(d, 10 + i);
        mapB.set(d, 12 + i);
        totals.set(d, 100 + i * 5);
      }

      expect(calculateResidualCorrelation(mapA, mapB, totals, 8)).toBeNull();
    });
  });

  describe('5. Trip Overhead Break-Even (calculateTripOverheadBreakEven)', () => {
    const vehicle: VehicleConfig = {
      id: 'veh-1',
      vehicleName: 'รถขนมหลัก',
      fuelType: 'gasohol_95',
      fuelStation: 'ptt',
      kmPerLiter: 12,
      customFuelPrice: null,
      isFuelDeductionEnabled: true,
    };

    const marketWithOverhead: Market = {
      id: 'mkt-far',
      name: 'ตลาดนัดไกล',
      type: 'market',
      isActive: true,
      stallFee: 150,
      roundTripDistanceKm: 40, // 40 / 12 * 36 = 120 THB fuel -> total fixed overhead = 270 THB
    };

    it('classifies healthy, thin (< 150), loss (<= overhead), and none states accurately', () => {
      // Healthy: 800 - 270 = 530 >= 150
      const healthy = calculateTripOverheadBreakEven({
        totalExpectedProfit: 800,
        market: marketWithOverhead,
        vehicleConfig: vehicle,
        fuelPricePerLiter: 36,
      });
      expect(healthy).toEqual({
        hasOverheadData: true,
        stallFee: 150,
        estimatedFuelCost: 120,
        roundTripDistanceKm: 40,
        fixedDailyOverhead: 270,
        expectedGrossProfit: 800,
        netProfitAfterOverhead: 530,
        status: 'healthy',
        warningThreshold: 150,
      });

      // Thin: 350 - 270 = 80 (< 150)
      const thin = calculateTripOverheadBreakEven({
        totalExpectedProfit: 350,
        market: marketWithOverhead,
        vehicleConfig: vehicle,
        fuelPricePerLiter: 36,
      });
      expect(thin.status).toBe('thin');
      expect(thin.netProfitAfterOverhead).toBe(80);

      // Loss: 270 - 270 = 0 (<= overhead) & 200 - 270 = -70
      const exactBreakEven = calculateTripOverheadBreakEven({
        totalExpectedProfit: 270,
        market: marketWithOverhead,
        vehicleConfig: vehicle,
        fuelPricePerLiter: 36,
      });
      expect(exactBreakEven.status).toBe('loss');
      expect(exactBreakEven.netProfitAfterOverhead).toBe(0);

      const loss = calculateTripOverheadBreakEven({
        totalExpectedProfit: 200,
        market: marketWithOverhead,
        vehicleConfig: vehicle,
        fuelPricePerLiter: 36,
      });
      expect(loss.status).toBe('loss');
      expect(loss.netProfitAfterOverhead).toBe(-70);

      // None: all markets
      const allMarkets = calculateTripOverheadBreakEven({
        totalExpectedProfit: 800,
        market: marketWithOverhead,
        vehicleConfig: vehicle,
        fuelPricePerLiter: 36,
        isAllMarkets: true,
      });
      expect(allMarkets.hasOverheadData).toBe(false);
      expect(allMarkets.status).toBe('none');

      // None: market has neither stallFee nor distance
      const noOverheadMarket: Market = {
        id: 'mkt-free',
        name: 'ตลาดหน้าบ้าน',
        type: 'market',
        stallFee: 0,
        roundTripDistanceKm: 0,
      };
      const none = calculateTripOverheadBreakEven({
        totalExpectedProfit: 500,
        market: noOverheadMarket,
        vehicleConfig: vehicle,
        fuelPricePerLiter: 36,
      });
      expect(none.hasOverheadData).toBe(false);
      expect(none.status).toBe('none');
    });

    it('updates netProfitAfterOverhead and status immediately when switching mode balanced -> low_waste', () => {
      const targetDate = '2026-12-07';
      const product: Product = {
        id: 'prod-tart',
        name: 'ทาร์ตไข่',
        category: 'ทาร์ต',
        price: 30,
        cost: 12, // 60% margin -> 18 THB margin/unit
        isActive: true,
      };
      const demands = [22, 30, 18, 32, 24, 28, 20, 29, 25, 27];
      const sales = demands.map((qty, idx) =>
        makeSale({
          id: `sw-${idx}`,
          saleDate: addUtcDays(targetDate, -(demands.length - idx) * 7),
          marketId: marketWithOverhead.id,
          productId: product.id,
          productName: product.name,
          quantitySold: qty,
          pricePerUnit: product.price,
          costPerUnit: product.cost,
        })
      );

      const balancedForecast = calculateProfitMaxForecast({
        product,
        productId: product.id,
        marketId: marketWithOverhead.id,
        targetDate,
        weatherCondition: 'sunny',
        productSales: sales,
        optimizationMode: 'balanced',
      });
      const lowWasteForecast = calculateProfitMaxForecast({
        product,
        productId: product.id,
        marketId: marketWithOverhead.id,
        targetDate,
        weatherCondition: 'sunny',
        productSales: sales,
        optimizationMode: 'low_waste',
      });

      // Set overhead so balanced is 'healthy' while low_waste drops into 'thin' or 'loss'
      const balancedProfit = balancedForecast.economics.expectedProfit;
      const lowWasteProfit = lowWasteForecast.economics.expectedProfit;
      expect(balancedProfit).toBeGreaterThan(lowWasteProfit);

      // Pick stallFee such that balancedProfit - overhead >= 150 and lowWasteProfit - overhead < 150
      const targetStallFee = Math.max(0, Math.round(balancedProfit - 160 - 120));
      const dynamicMarket: Market = {
        ...marketWithOverhead,
        stallFee: targetStallFee,
      };

      const beBalanced = calculateTripOverheadBreakEven({
        totalExpectedProfit: balancedProfit,
        market: dynamicMarket,
        vehicleConfig: vehicle,
        fuelPricePerLiter: 36,
      });
      const beLowWaste = calculateTripOverheadBreakEven({
        totalExpectedProfit: lowWasteProfit,
        market: dynamicMarket,
        vehicleConfig: vehicle,
        fuelPricePerLiter: 36,
      });

      expect(beBalanced.netProfitAfterOverhead).toBeGreaterThan(beLowWaste.netProfitAfterOverhead);
      expect(beBalanced.status).toBe('healthy');
      expect(['thin', 'loss']).toContain(beLowWaste.status);
    });
  });
});
