import type {
  DebtAllocationConfig,
  Market,
  ProductSaleLog,
  UnallocatedProfit,
} from '@/types';
import { matchMarketFromProfitSource } from './fuelCalculator';

export interface SalesWaterfallMatch {
  hasPosData: boolean;
  grossRevenue: number;
  cogsCost: number;
  wasteCost: number;
  totalCost: number;
  isExactPosMatch: boolean;
  matchedMarketNames: string[];
  matchedDates: string[];
}

export interface FinancialWaterfallSummary {
  mode: 'profit' | 'manual';
  showRevenueAndCost: boolean;
  grossRevenue: number;
  cogsCost: number;
  wasteCost: number;
  totalCost: number;
  netProfit: number;
  debtEnabled: boolean;
  debtDeducted: number;
  debtDays: number;
  debtPerDay: number;
  debtIsBelowThreshold: boolean;
  fuelEnabled: boolean;
  fuelDeducted: number;
  distributableAmount: number;
  reconciliationDelta: number;
  matchedMarketNames: string[];
  matchedDates: string[];
}

export type AllocationBlockerReason =
  | 'no_amount'
  | 'no_active_jars'
  | 'percentage_under_100'
  | 'percentage_over_100';

export interface AllocationReadiness {
  canAllocate: boolean;
  blocker: AllocationBlockerReason | null;
  totalPercentage: number;
  deltaPercentage: number;
  message: string | null;
  canQuickBalance: boolean;
}

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function normalizeText(value: string | undefined | null): string {
  return (value ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
}

function extractDateKey(dateStr: string | undefined | null): string {
  return (dateStr ?? '').trim().slice(0, 10);
}

function extractSourceSuffix(source: string | undefined | null): string {
  const normalized = normalizeText(source);
  const dashIdx = normalized.indexOf(' - ');
  return dashIdx >= 0 ? normalizeText(normalized.slice(dashIdx + 3)) : '';
}

export function matchSalesForProfits(
  profits: UnallocatedProfit[],
  productSales: ProductSaleLog[],
  markets: Market[]
): SalesWaterfallMatch {
  const emptyResult: SalesWaterfallMatch = {
    hasPosData: false,
    grossRevenue: 0,
    cogsCost: 0,
    wasteCost: 0,
    totalCost: 0,
    isExactPosMatch: false,
    matchedMarketNames: [],
    matchedDates: [],
  };

  if (!profits || profits.length === 0 || !productSales || productSales.length === 0) {
    return emptyResult;
  }

  const positiveProfits = profits.filter((p) => (Number(p.amount) || 0) > 0);
  if (positiveProfits.length === 0) {
    return emptyResult;
  }

  const seenSaleIds = new Set<string>();
  const uniqueMatchedSales: ProductSaleLog[] = [];
  const matchedDatesSet = new Set<string>();
  const matchedMarketNamesSet = new Set<string>();
  let allPositiveProfitsMatched = true;

  for (const profit of positiveProfits) {
    const profitDate = extractDateKey(profit.date);
    if (!profitDate) {
      allPositiveProfitsMatched = false;
      continue;
    }

    const matchedMarket = matchMarketFromProfitSource(profit.source, markets);
    const matchedMarketNormName = matchedMarket ? normalizeText(matchedMarket.name) : '';
    const sourceSuffix = extractSourceSuffix(profit.source);

    if (!matchedMarket && !sourceSuffix) {
      allPositiveProfitsMatched = false;
      continue;
    }

    const matchingSales = productSales.filter((sale) => {
      if (extractDateKey(sale.saleDate) !== profitDate) {
        return false;
      }

      const saleMarketNormName = normalizeText(sale.marketName);

      if (matchedMarket) {
        if (sale.marketId && sale.marketId === matchedMarket.id) {
          return true;
        }
        if (saleMarketNormName && saleMarketNormName === matchedMarketNormName) {
          return true;
        }
      }

      if (sourceSuffix && saleMarketNormName && saleMarketNormName === sourceSuffix) {
        return true;
      }

      return false;
    });

    if (matchingSales.length === 0) {
      allPositiveProfitsMatched = false;
      continue;
    }

    matchedDatesSet.add(profitDate);
    const displayMarketName = (
      matchedMarket?.name ||
      matchingSales[0].marketName ||
      ''
    ).trim();
    if (displayMarketName) {
      matchedMarketNamesSet.add(displayMarketName);
    }

    for (const sale of matchingSales) {
      const dedupeKey =
        sale.id ||
        `${extractDateKey(sale.saleDate)}::${sale.marketId}::${sale.productId}::${sale.variantId ?? ''}::${sale.recordedAt}`;
      if (!seenSaleIds.has(dedupeKey)) {
        seenSaleIds.add(dedupeKey);
        uniqueMatchedSales.push(sale);
      }
    }
  }

  if (uniqueMatchedSales.length === 0) {
    return emptyResult;
  }

  const grossRevenue = round2(
    uniqueMatchedSales.reduce((sum, s) => sum + (Number(s.totalRevenue) || 0), 0)
  );
  const cogsCost = round2(
    uniqueMatchedSales.reduce((sum, s) => sum + (Number(s.totalCost) || 0), 0)
  );
  const wasteCost = round2(
    uniqueMatchedSales.reduce(
      (sum, s) => sum + (Number(s.wasteQty) || 0) * (Number(s.costPerUnit) || 0),
      0
    )
  );
  const totalCost = round2(cogsCost + wasteCost);

  return {
    hasPosData: true,
    grossRevenue,
    cogsCost,
    wasteCost,
    totalCost,
    isExactPosMatch: allPositiveProfitsMatched,
    matchedMarketNames: Array.from(matchedMarketNamesSet),
    matchedDates: Array.from(matchedDatesSet).sort(),
  };
}

export function calculateFinancialWaterfall(params: {
  mode: 'profit' | 'manual';
  netProfit: number;
  salesMatch: SalesWaterfallMatch;
  debtConfig: DebtAllocationConfig;
  availableDatesCount: number;
  selectedProfitDate: string;
  manualStackDays: number;
  fuelEnabled: boolean;
  rawFuelAmount: number;
}): FinancialWaterfallSummary {
  const {
    mode,
    netProfit,
    salesMatch,
    debtConfig,
    availableDatesCount,
    selectedProfitDate,
    manualStackDays,
    fuelEnabled,
    rawFuelAmount,
  } = params;

  const showRevenueAndCost = mode === 'profit' && salesMatch.hasPosData;
  const safeNetProfit =
    Number.isFinite(netProfit) && netProfit > 0 ? round2(netProfit) : 0;

  // Debt-First deduction
  let debtDeducted = 0;
  let debtDays = 0;
  let debtPerDay = 0;
  let debtIsBelowThreshold = false;

  if (debtConfig.isEnabled && safeNetProfit > 0) {
    const rawDays =
      mode === 'profit'
        ? selectedProfitDate === 'all'
          ? availableDatesCount
          : 1
        : manualStackDays;
    debtDays = Math.max(1, Number.isFinite(rawDays) ? Math.floor(rawDays) : 1);

    const avgDailyProfit = safeNetProfit / debtDays;
    debtIsBelowThreshold = avgDailyProfit < debtConfig.safetyThreshold;
    debtPerDay = round2(
      debtIsBelowThreshold
        ? avgDailyProfit * debtConfig.safetyRatio
        : debtConfig.fixedAmount
    );
    debtDeducted = Math.min(round2(debtPerDay * debtDays), safeNetProfit);
  }

  // Fuel deduction (clamped to remaining profit after debt)
  const maxFuel = Math.max(0, round2(safeNetProfit - debtDeducted));
  const safeRawFuel = Number.isFinite(rawFuelAmount) ? rawFuelAmount : 0;
  const fuelDeducted =
    fuelEnabled && safeNetProfit > 0
      ? Math.min(Math.max(0, round2(safeRawFuel)), maxFuel)
      : 0;

  // Final distributable amount into jars
  const distributableAmount = Math.max(
    0,
    round2(safeNetProfit - debtDeducted - fuelDeducted)
  );

  // Reconciliation check between POS (revenue - totalCost) and unallocated netProfit
  const reconciliationDelta = showRevenueAndCost
    ? round2(salesMatch.grossRevenue - salesMatch.totalCost - safeNetProfit)
    : 0;

  return {
    mode,
    showRevenueAndCost,
    grossRevenue: showRevenueAndCost ? salesMatch.grossRevenue : 0,
    cogsCost: showRevenueAndCost ? salesMatch.cogsCost : 0,
    wasteCost: showRevenueAndCost ? salesMatch.wasteCost : 0,
    totalCost: showRevenueAndCost ? salesMatch.totalCost : 0,
    netProfit: safeNetProfit,
    debtEnabled: debtConfig.isEnabled,
    debtDeducted,
    debtDays,
    debtPerDay,
    debtIsBelowThreshold,
    fuelEnabled,
    fuelDeducted,
    distributableAmount,
    reconciliationDelta,
    matchedMarketNames: showRevenueAndCost ? salesMatch.matchedMarketNames : [],
    matchedDates: showRevenueAndCost ? salesMatch.matchedDates : [],
  };
}

export function evaluateAllocationReadiness(params: {
  amount: number;
  totalPercentage: number;
  activeJarsCount: number;
  isLocked: boolean;
}): AllocationReadiness {
  const { amount, totalPercentage, activeJarsCount, isLocked } = params;
  const safeTotalPercentage = Number.isFinite(totalPercentage)
    ? round2(totalPercentage)
    : 0;

  if (activeJarsCount <= 0) {
    return {
      canAllocate: false,
      blocker: 'no_active_jars',
      totalPercentage: safeTotalPercentage,
      deltaPercentage: 0,
      message: 'กรุณาเปิดใช้งานหรือสร้างกระเป๋าอย่างน้อย 1 ใบก่อนจัดสรร',
      canQuickBalance: false,
    };
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    return {
      canAllocate: false,
      blocker: 'no_amount',
      totalPercentage: safeTotalPercentage,
      deltaPercentage: 0,
      message: 'กรุณาระบุหรือเลือกยอดเงินที่ต้องการจัดสรร (> ฿0)',
      canQuickBalance: false,
    };
  }

  if (safeTotalPercentage < 99.9) {
    const deltaPercentage = round2(100 - safeTotalPercentage);
    return {
      canAllocate: false,
      blocker: 'percentage_under_100',
      totalPercentage: safeTotalPercentage,
      deltaPercentage,
      message: `สัดส่วนกระเป๋ารวม ${safeTotalPercentage}% (ขาดอีก ${deltaPercentage}%) — ต้องครบ 100% ก่อนจัดสรร`,
      canQuickBalance: !isLocked,
    };
  }

  if (safeTotalPercentage > 100.1) {
    const deltaPercentage = round2(safeTotalPercentage - 100);
    return {
      canAllocate: false,
      blocker: 'percentage_over_100',
      totalPercentage: safeTotalPercentage,
      deltaPercentage,
      message: `สัดส่วนกระเป๋ารวม ${safeTotalPercentage}% (เกินมา ${deltaPercentage}%) — ต้องปรับให้ครบ 100% ก่อนจัดสรร`,
      canQuickBalance: !isLocked,
    };
  }

  return {
    canAllocate: true,
    blocker: null,
    totalPercentage: safeTotalPercentage,
    deltaPercentage: 0,
    message: null,
    canQuickBalance: false,
  };
}
