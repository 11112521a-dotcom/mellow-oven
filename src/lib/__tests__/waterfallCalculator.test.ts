import { describe, it, expect } from 'vitest';
import type {
  DebtAllocationConfig,
  Market,
  ProductSaleLog,
  UnallocatedProfit,
} from '@/types';
import {
  matchSalesForProfits,
  calculateFinancialWaterfall,
  evaluateAllocationReadiness,
  type SalesWaterfallMatch,
} from '@/src/lib/finance/waterfallCalculator';

const markets: Market[] = [
  {
    id: 'mkt-tadob',
    name: 'ตะดอบในวัด',
    type: 'market',
    isActive: true,
    roundTripDistanceKm: 28,
  },
  {
    id: 'mkt-wed',
    name: 'ตลาดนัดวันพุธ',
    type: 'market',
    isActive: true,
    roundTripDistanceKm: 40,
  },
];

const defaultDebtConfig: DebtAllocationConfig = {
  isEnabled: true,
  fixedAmount: 100,
  safetyThreshold: 400,
  safetyRatio: 0.5,
  targetAmount: 40000,
  accumulatedAmount: 5000,
};

function makeSaleLog(
  overrides: Partial<ProductSaleLog> & {
    id: string;
    saleDate: string;
    marketId: string;
    marketName: string;
    totalRevenue: number;
    totalCost: number;
  }
): ProductSaleLog {
  const {
    id,
    saleDate,
    marketId,
    marketName,
    totalRevenue,
    totalCost,
    ...rest
  } = overrides;
  return {
    id,
    recordedAt: `${saleDate}T18:00:00Z`,
    saleDate,
    marketId,
    marketName,
    productId: 'prod-1',
    productName: 'เค้กถ้วย',
    category: 'เค้ก',
    quantitySold: 10,
    pricePerUnit: totalRevenue / 10,
    totalRevenue,
    costPerUnit: totalCost / 10,
    totalCost,
    grossProfit: totalRevenue - totalCost,
    wasteQty: 0,
    ...rest,
  };
}

describe('src/lib/finance/waterfallCalculator', () => {
  describe('Real-world Dec 5 ตะดอบในวัด waterfall (2810 - 1491 = 1319 -> debt 100 -> fuel 85 -> 1134)', () => {
    it('matches POS sales accurately and computes full waterfall to 1134', () => {
      const profits: UnallocatedProfit[] = [
        {
          id: 'prof-dec5',
          date: '2026-12-05',
          amount: 1319,
          source: 'กำไร - ตะดอบในวัด',
          createdAt: '2026-12-05T19:00:00Z',
        },
      ];

      const productSales: ProductSaleLog[] = [
        makeSaleLog({
          id: 'sale-1',
          saleDate: '2026-12-05',
          marketId: 'mkt-tadob',
          marketName: 'ตะดอบในวัด',
          totalRevenue: 1810,
          totalCost: 991,
        }),
        makeSaleLog({
          id: 'sale-2',
          saleDate: '2026-12-05',
          marketId: 'mkt-tadob',
          marketName: 'ตะดอบในวัด',
          totalRevenue: 1000,
          totalCost: 500,
        }),
      ];

      const salesMatch = matchSalesForProfits(profits, productSales, markets);
      expect(salesMatch).toEqual({
        hasPosData: true,
        grossRevenue: 2810,
        cogsCost: 1491,
        wasteCost: 0,
        totalCost: 1491,
        isExactPosMatch: true,
        matchedMarketNames: ['ตะดอบในวัด'],
        matchedDates: ['2026-12-05'],
      });

      const waterfall = calculateFinancialWaterfall({
        mode: 'profit',
        netProfit: 1319,
        salesMatch,
        debtConfig: defaultDebtConfig,
        availableDatesCount: 1,
        selectedProfitDate: '2026-12-05',
        manualStackDays: 1,
        fuelEnabled: true,
        rawFuelAmount: 85,
      });

      expect(waterfall.showRevenueAndCost).toBe(true);
      expect(waterfall.grossRevenue).toBe(2810);
      expect(waterfall.cogsCost).toBe(1491);
      expect(waterfall.wasteCost).toBe(0);
      expect(waterfall.totalCost).toBe(1491);
      expect(waterfall.netProfit).toBe(1319);
      expect(waterfall.debtDeducted).toBe(100);
      expect(waterfall.debtDays).toBe(1);
      expect(waterfall.debtPerDay).toBe(100);
      expect(waterfall.debtIsBelowThreshold).toBe(false);
      expect(waterfall.fuelDeducted).toBe(85);
      expect(waterfall.distributableAmount).toBe(1134);
      expect(waterfall.reconciliationDelta).toBe(0);
    });
  });

  describe('Waste cost accounting (wasteQty * costPerUnit)', () => {
    it('includes wasteCost in totalCost and reconciles against netProfit', () => {
      const profits: UnallocatedProfit[] = [
        {
          id: 'prof-waste',
          date: '2026-12-06',
          amount: 850,
          source: 'กำไร - ตะดอบในวัด',
          createdAt: '2026-12-06T19:00:00Z',
        },
      ];

      // Revenue 1500, COGS 600, Waste 5 pcs * 10 THB = 50 -> totalCost 650 -> 1500 - 650 = 850
      const productSales: ProductSaleLog[] = [
        makeSaleLog({
          id: 'sale-w1',
          saleDate: '2026-12-06',
          marketId: 'mkt-tadob',
          marketName: 'ตะดอบในวัด',
          quantitySold: 60,
          pricePerUnit: 25,
          totalRevenue: 1500,
          costPerUnit: 10,
          totalCost: 600,
          wasteQty: 5,
        }),
      ];

      const salesMatch = matchSalesForProfits(profits, productSales, markets);
      expect(salesMatch.grossRevenue).toBe(1500);
      expect(salesMatch.cogsCost).toBe(600);
      expect(salesMatch.wasteCost).toBe(50);
      expect(salesMatch.totalCost).toBe(650);
      expect(salesMatch.isExactPosMatch).toBe(true);

      const waterfall = calculateFinancialWaterfall({
        mode: 'profit',
        netProfit: 850,
        salesMatch,
        debtConfig: { ...defaultDebtConfig, isEnabled: false },
        availableDatesCount: 1,
        selectedProfitDate: '2026-12-06',
        manualStackDays: 1,
        fuelEnabled: false,
        rawFuelAmount: 0,
      });

      expect(waterfall.wasteCost).toBe(50);
      expect(waterfall.totalCost).toBe(650);
      expect(waterfall.reconciliationDelta).toBe(0);
      expect(waterfall.distributableAmount).toBe(850);
    });
  });

  describe('Multi-day ("all") aggregation and POS deduplication', () => {
    it('deduplicates ProductSaleLog by id across multiple profits on the same day and stacks debt across days', () => {
      const profits: UnallocatedProfit[] = [
        // Two profit rows for the same date+market -> should NOT double count POS sales!
        {
          id: 'p-d1-a',
          date: '2026-12-04',
          amount: 500,
          source: 'กำไร - ตลาดนัดวันพุธ',
          createdAt: '2026-12-04T18:00:00Z',
        },
        {
          id: 'p-d1-b',
          date: '2026-12-04',
          amount: 500,
          source: 'Daily Sales - ตลาดนัดวันพุธ',
          createdAt: '2026-12-04T19:00:00Z',
        },
        {
          id: 'p-d2',
          date: '2026-12-05',
          amount: 1200,
          source: 'กำไร - ตะดอบในวัด',
          createdAt: '2026-12-05T19:00:00Z',
        },
      ];

      const productSales: ProductSaleLog[] = [
        makeSaleLog({
          id: 'sale-d1',
          saleDate: '2026-12-04',
          marketId: 'mkt-wed',
          marketName: 'ตลาดนัดวันพุธ',
          totalRevenue: 2000,
          totalCost: 1000,
        }),
        makeSaleLog({
          id: 'sale-d2',
          saleDate: '2026-12-05',
          marketId: 'mkt-tadob',
          marketName: 'ตะดอบในวัด',
          totalRevenue: 2200,
          totalCost: 1000,
        }),
      ];

      const salesMatch = matchSalesForProfits(profits, productSales, markets);
      expect(salesMatch.hasPosData).toBe(true);
      expect(salesMatch.grossRevenue).toBe(4200); // 2000 + 2200 (NOT 6200)
      expect(salesMatch.cogsCost).toBe(2000);
      expect(salesMatch.isExactPosMatch).toBe(true);
      expect(salesMatch.matchedDates).toEqual(['2026-12-04', '2026-12-05']);
      expect(salesMatch.matchedMarketNames).toEqual(['ตลาดนัดวันพุธ', 'ตะดอบในวัด']);

      const waterfall = calculateFinancialWaterfall({
        mode: 'profit',
        netProfit: 2200,
        salesMatch,
        debtConfig: defaultDebtConfig,
        availableDatesCount: 2,
        selectedProfitDate: 'all',
        manualStackDays: 1,
        fuelEnabled: true,
        rawFuelAmount: 200,
      });

      expect(waterfall.debtDays).toBe(2);
      expect(waterfall.debtPerDay).toBe(100);
      expect(waterfall.debtDeducted).toBe(200);
      expect(waterfall.fuelDeducted).toBe(200);
      expect(waterfall.distributableAmount).toBe(1800);
      expect(waterfall.reconciliationDelta).toBe(0);
    });
  });

  describe('Consignment / missing POS data', () => {
    it('returns hasPosData: false and showRevenueAndCost: false when no POS logs match', () => {
      const profits: UnallocatedProfit[] = [
        {
          id: 'p-consign',
          date: '2026-12-05',
          amount: 1500,
          source: 'consignment:CS-2026-001',
          walletId: 'shop-uuid-1',
          createdAt: '2026-12-05T19:00:00Z',
        },
      ];

      const salesMatch = matchSalesForProfits(profits, [], markets);
      expect(salesMatch).toEqual({
        hasPosData: false,
        grossRevenue: 0,
        cogsCost: 0,
        wasteCost: 0,
        totalCost: 0,
        isExactPosMatch: false,
        matchedMarketNames: [],
        matchedDates: [],
      });

      const waterfall = calculateFinancialWaterfall({
        mode: 'profit',
        netProfit: 1500,
        salesMatch,
        debtConfig: defaultDebtConfig,
        availableDatesCount: 1,
        selectedProfitDate: '2026-12-05',
        manualStackDays: 1,
        fuelEnabled: false,
        rawFuelAmount: 0,
      });

      expect(waterfall.showRevenueAndCost).toBe(false);
      expect(waterfall.grossRevenue).toBe(0);
      expect(waterfall.totalCost).toBe(0);
      expect(waterfall.reconciliationDelta).toBe(0);
      expect(waterfall.distributableAmount).toBe(1400);
    });

    it('marks isExactPosMatch: false when only a subset of positive profits match POS logs', () => {
      const profits: UnallocatedProfit[] = [
        {
          id: 'p-matched',
          date: '2026-12-05',
          amount: 1000,
          source: 'กำไร - ตะดอบในวัด',
          createdAt: '2026-12-05T18:00:00Z',
        },
        {
          id: 'p-snackbox',
          date: '2026-12-05',
          amount: 400,
          source: 'Snack Box: Set A x10',
          createdAt: '2026-12-05T18:30:00Z',
        },
      ];

      const productSales: ProductSaleLog[] = [
        makeSaleLog({
          id: 'sale-only-market',
          saleDate: '2026-12-05',
          marketId: 'mkt-tadob',
          marketName: 'ตะดอบในวัด',
          totalRevenue: 1800,
          totalCost: 800,
        }),
      ];

      const salesMatch = matchSalesForProfits(profits, productSales, markets);
      expect(salesMatch.hasPosData).toBe(true);
      expect(salesMatch.isExactPosMatch).toBe(false);
      expect(salesMatch.grossRevenue).toBe(1800);
    });
  });

  describe('Manual mode & safety threshold', () => {
    it('hides revenue/cost in manual mode and applies manualStackDays + safetyThreshold', () => {
      const dummySalesMatch: SalesWaterfallMatch = {
        hasPosData: true,
        grossRevenue: 3000,
        cogsCost: 1500,
        wasteCost: 0,
        totalCost: 1500,
        isExactPosMatch: true,
        matchedMarketNames: ['ตะดอบในวัด'],
        matchedDates: ['2026-12-05'],
      };

      // 3 days, total 900 -> avgDailyProfit = 300 < safetyThreshold 400 -> 50% safetyRatio -> 150/day * 3 = 450
      const waterfall = calculateFinancialWaterfall({
        mode: 'manual',
        netProfit: 900,
        salesMatch: dummySalesMatch,
        debtConfig: defaultDebtConfig,
        availableDatesCount: 1,
        selectedProfitDate: 'all',
        manualStackDays: 3,
        fuelEnabled: true,
        rawFuelAmount: 150,
      });

      expect(waterfall.mode).toBe('manual');
      expect(waterfall.showRevenueAndCost).toBe(false);
      expect(waterfall.grossRevenue).toBe(0);
      expect(waterfall.totalCost).toBe(0);
      expect(waterfall.debtDays).toBe(3);
      expect(waterfall.debtIsBelowThreshold).toBe(true);
      expect(waterfall.debtPerDay).toBe(150);
      expect(waterfall.debtDeducted).toBe(450);
      expect(waterfall.fuelDeducted).toBe(150);
      expect(waterfall.distributableAmount).toBe(300);
    });
  });

  describe('Clamping when debt + fuel exceed netProfit', () => {
    it('clamps debtDeducted <= netProfit, fuelDeducted <= netProfit - debtDeducted, and distributableAmount === 0', () => {
      const emptyMatch: SalesWaterfallMatch = {
        hasPosData: false,
        grossRevenue: 0,
        cogsCost: 0,
        wasteCost: 0,
        totalCost: 0,
        isExactPosMatch: false,
        matchedMarketNames: [],
        matchedDates: [],
      };

      // Case A: debt alone exceeds netProfit (fixedAmount 500 > netProfit 200, threshold 0)
      const debtHeavy = calculateFinancialWaterfall({
        mode: 'manual',
        netProfit: 200,
        salesMatch: emptyMatch,
        debtConfig: {
          ...defaultDebtConfig,
          fixedAmount: 500,
          safetyThreshold: 0,
        },
        availableDatesCount: 1,
        selectedProfitDate: '2026-12-05',
        manualStackDays: 1,
        fuelEnabled: true,
        rawFuelAmount: 120,
      });

      expect(debtHeavy.debtDeducted).toBe(200);
      expect(debtHeavy.debtDeducted).toBeLessThanOrEqual(debtHeavy.netProfit);
      expect(debtHeavy.fuelDeducted).toBe(0);
      expect(debtHeavy.distributableAmount).toBe(0);

      // Case B: debt fits (100), fuel exceeds remainder (rawFuel 300 > 250 - 100 = 150)
      const fuelHeavy = calculateFinancialWaterfall({
        mode: 'manual',
        netProfit: 250,
        salesMatch: emptyMatch,
        debtConfig: {
          ...defaultDebtConfig,
          fixedAmount: 100,
          safetyThreshold: 0,
        },
        availableDatesCount: 1,
        selectedProfitDate: '2026-12-05',
        manualStackDays: 1,
        fuelEnabled: true,
        rawFuelAmount: 300,
      });

      expect(fuelHeavy.debtDeducted).toBe(100);
      expect(fuelHeavy.fuelDeducted).toBe(150);
      expect(fuelHeavy.fuelDeducted).toBeLessThanOrEqual(
        fuelHeavy.netProfit - fuelHeavy.debtDeducted
      );
      expect(fuelHeavy.distributableAmount).toBe(0);
    });
  });

  describe('evaluateAllocationReadiness', () => {
    it('blocks when activeJarsCount <= 0', () => {
      const res = evaluateAllocationReadiness({
        amount: 1000,
        totalPercentage: 100,
        activeJarsCount: 0,
        isLocked: false,
      });
      expect(res.canAllocate).toBe(false);
      expect(res.blocker).toBe('no_active_jars');
      expect(res.canQuickBalance).toBe(false);
      expect(res.message).toBeTruthy();
    });

    it('blocks when amount <= 0 or NaN', () => {
      const zero = evaluateAllocationReadiness({
        amount: 0,
        totalPercentage: 100,
        activeJarsCount: 5,
        isLocked: false,
      });
      expect(zero.canAllocate).toBe(false);
      expect(zero.blocker).toBe('no_amount');
      expect(zero.canQuickBalance).toBe(false);

      const nan = evaluateAllocationReadiness({
        amount: Number.NaN,
        totalPercentage: 100,
        activeJarsCount: 5,
        isLocked: false,
      });
      expect(nan.blocker).toBe('no_amount');
    });

    it('blocks percentage_under_100 (95% and 87%) and sets canQuickBalance based on isLocked', () => {
      const pct95Unlocked = evaluateAllocationReadiness({
        amount: 1319,
        totalPercentage: 95,
        activeJarsCount: 5,
        isLocked: false,
      });
      expect(pct95Unlocked).toMatchObject({
        canAllocate: false,
        blocker: 'percentage_under_100',
        totalPercentage: 95,
        deltaPercentage: 5,
        canQuickBalance: true,
      });
      expect(pct95Unlocked.message).toContain('95%');
      expect(pct95Unlocked.message).toContain('5%');

      const pct87Locked = evaluateAllocationReadiness({
        amount: 1319,
        totalPercentage: 87,
        activeJarsCount: 5,
        isLocked: true,
      });
      expect(pct87Locked).toMatchObject({
        canAllocate: false,
        blocker: 'percentage_under_100',
        totalPercentage: 87,
        deltaPercentage: 13,
        canQuickBalance: false,
      });
    });

    it('blocks percentage_over_100 (110%) with delta 10 and respects isLocked', () => {
      const pct110 = evaluateAllocationReadiness({
        amount: 1319,
        totalPercentage: 110,
        activeJarsCount: 5,
        isLocked: false,
      });
      expect(pct110).toMatchObject({
        canAllocate: false,
        blocker: 'percentage_over_100',
        totalPercentage: 110,
        deltaPercentage: 10,
        canQuickBalance: true,
      });
      expect(pct110.message).toContain('110%');
      expect(pct110.message).toContain('10%');

      const pct110Locked = evaluateAllocationReadiness({
        amount: 1319,
        totalPercentage: 110,
        activeJarsCount: 5,
        isLocked: true,
      });
      expect(pct110Locked.canQuickBalance).toBe(false);
    });

    it('allows allocation when totalPercentage is 100% (or within 99.9..100.1 tolerance)', () => {
      expect(
        evaluateAllocationReadiness({
          amount: 1319,
          totalPercentage: 100,
          activeJarsCount: 5,
          isLocked: true,
        })
      ).toEqual({
        canAllocate: true,
        blocker: null,
        totalPercentage: 100,
        deltaPercentage: 0,
        message: null,
        canQuickBalance: false,
      });

      expect(
        evaluateAllocationReadiness({
          amount: 1319,
          totalPercentage: 99.95,
          activeJarsCount: 5,
          isLocked: false,
        }).canAllocate
      ).toBe(true);
    });
  });
});
