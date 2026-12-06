import type { DailyInventory, Market, Product, ProductSaleLog } from '@/types';
import type { WeatherCondition } from './weatherAdjustment';
import { calculateOptimalProduction } from './index';
import {
  calculateProfitMaxForecast,
  type OptimizationMode,
  type ProfitMaxHyperparams,
} from './profitMaxEngine';

export interface BacktestSummary {
  strategy: string;
  evaluatedPoints: number;
  totalActualDemand: number;
  totalPredictedQty: number;
  totalSoldQty: number;
  totalWasteQty: number;
  totalStockoutQty: number;
  wasteRatePercent: number;
  totalRevenue: number;
  totalCost: number;
  realizedProfit: number;
  mae: number;
  wape: number;
}

export interface BacktestBenchmarkResult {
  v4Balanced: BacktestSummary;
  v4Profit: BacktestSummary;
  v4LowWaste: BacktestSummary;
  legacy: BacktestSummary;
  evaluatedDays: number;
  evaluatedSeries: number;
  profitDeltaBalancedVsLegacy: number;
  wasteDeltaBalancedVsLegacy: number;
}

interface StrategyAccumulator {
  strategy: string;
  evaluatedPoints: number;
  totalActualDemand: number;
  totalPredictedQty: number;
  totalSoldQty: number;
  totalWasteQty: number;
  totalStockoutQty: number;
  totalRevenue: number;
  totalCost: number;
  realizedProfit: number;
  sumAbsError: number;
}

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function createAccumulator(strategy: string): StrategyAccumulator {
  return {
    strategy,
    evaluatedPoints: 0,
    totalActualDemand: 0,
    totalPredictedQty: 0,
    totalSoldQty: 0,
    totalWasteQty: 0,
    totalStockoutQty: 0,
    totalRevenue: 0,
    totalCost: 0,
    realizedProfit: 0,
    sumAbsError: 0,
  };
}

function recordOutcome(
  acc: StrategyAccumulator,
  predictedQty: number,
  actualDemand: number,
  unitPrice: number,
  unitCost: number
): void {
  const safeQ = Math.max(0, Math.round(Number.isFinite(predictedQty) ? predictedQty : 0));
  const safeActual = Math.max(0, Number.isFinite(actualDemand) ? actualDemand : 0);
  const sold = Math.min(safeActual, safeQ);
  const waste = Math.max(0, safeQ - safeActual);
  const stockout = Math.max(0, safeActual - safeQ);
  const revenue = sold * unitPrice;
  const cost = safeQ * unitCost;
  const profit = revenue - cost;

  acc.evaluatedPoints += 1;
  acc.totalActualDemand += safeActual;
  acc.totalPredictedQty += safeQ;
  acc.totalSoldQty += sold;
  acc.totalWasteQty += waste;
  acc.totalStockoutQty += stockout;
  acc.totalRevenue += revenue;
  acc.totalCost += cost;
  acc.realizedProfit += profit;
  acc.sumAbsError += Math.abs(safeQ - safeActual);
}

function finalizeSummary(acc: StrategyAccumulator): BacktestSummary {
  const wasteRatePercent =
    acc.totalPredictedQty > 0
      ? round2((acc.totalWasteQty / acc.totalPredictedQty) * 100)
      : 0;
  const mae =
    acc.evaluatedPoints > 0 ? round2(acc.sumAbsError / acc.evaluatedPoints) : 0;
  const wape =
    acc.totalActualDemand > 0
      ? round2((acc.sumAbsError / acc.totalActualDemand) * 100)
      : 0;

  return {
    strategy: acc.strategy,
    evaluatedPoints: acc.evaluatedPoints,
    totalActualDemand: round2(acc.totalActualDemand),
    totalPredictedQty: acc.totalPredictedQty,
    totalSoldQty: round2(acc.totalSoldQty),
    totalWasteQty: round2(acc.totalWasteQty),
    totalStockoutQty: round2(acc.totalStockoutQty),
    wasteRatePercent,
    totalRevenue: round2(acc.totalRevenue),
    totalCost: round2(acc.totalCost),
    realizedProfit: round2(acc.realizedProfit),
    mae,
    wape,
  };
}

function normalizeWeather(weather: string | undefined | null): WeatherCondition {
  const normalized = (weather ?? '').trim().toLowerCase();
  if (normalized === 'storm' || normalized === 'stormy') return 'storm';
  if (normalized === 'rain' || normalized === 'rainy') return 'rain';
  if (normalized === 'cloudy') return 'cloudy';
  return 'sunny';
}

export interface SensitivityGridCandidate {
  label: string;
  hyperparams?: Partial<ProfitMaxHyperparams>;
}

export interface SensitivityGridEntry {
  label: string;
  hyperparams: Partial<ProfitMaxHyperparams>;
  summary: BacktestSummary;
  rank: number;
  deltaVsBaselineProfit: number;
}

export interface SensitivityGridResult {
  entries: SensitivityGridEntry[];
  baselineRank: number;
  bestLabel: string;
  profitSpreadPercent: number;
  isPlateauStable: boolean;
  evaluatedDays: number;
  evaluatedSeries: number;
}

export const DEFAULT_SENSITIVITY_CANDIDATES: readonly SensitivityGridCandidate[] = [
  { label: 'baseline (default)', hyperparams: {} },
  { label: 'halfLife=4', hyperparams: { halfLifeVisits: 4 } },
  { label: 'halfLife=9', hyperparams: { halfLifeVisits: 9 } },
  { label: 'halfLife=12', hyperparams: { halfLifeVisits: 12 } },
  { label: 'emCap=1.15', hyperparams: { emHardCapMultiplier: 1.15 } },
  { label: 'emCap=1.35', hyperparams: { emHardCapMultiplier: 1.35 } },
  { label: 'alphaEmp=0.25', hyperparams: { maxAlphaEmp: 0.25 } },
  { label: 'alphaEmp=0.65', hyperparams: { maxAlphaEmp: 0.65 } },
] as const;

export async function runWalkForwardBacktest(params: {
  productSales: ProductSaleLog[];
  dailyInventory?: DailyInventory[];
  products: Product[];
  markets?: Market[];
  optimizationMode?: OptimizationMode;
  minHistoryVisits?: number;
  hyperparams?: Partial<ProfitMaxHyperparams>;
  onlyBalanced?: boolean;
}): Promise<BacktestBenchmarkResult> {
  const {
    productSales,
    dailyInventory = [],
    products,
    markets = [],
    minHistoryVisits = 4,
    hyperparams,
    onlyBalanced = false,
  } = params;

  const consignmentMarketIds = new Set(
    markets.filter((m) => m.type === 'consignment').map((m) => m.id)
  );

  const regularSales = productSales.filter(
    (s) => !s.marketId || !consignmentMarketIds.has(s.marketId)
  );

  // Build product lookup
  const productMap = new Map<string, Product>();
  for (const product of products) {
    productMap.set(product.id, product);
  }

  // Group sales into series by (marketId, productId, variantId)
  interface SeriesVisit {
    date: string;
    actualQty: number;
    weather: WeatherCondition;
    unitPrice: number;
    unitCost: number;
  }

  interface SeriesMeta {
    marketId: string;
    marketName: string;
    productId: string;
    variantId?: string;
    visitsByDate: Map<string, SeriesVisit>;
  }

  const seriesMap = new Map<string, SeriesMeta>();

  for (const sale of regularSales) {
    const dateKey = (sale.saleDate ?? '').trim().slice(0, 10);
    if (!dateKey) continue;

    const seriesKey = `${sale.marketId || ''}::${sale.productId}::${sale.variantId || ''}`;
    let series = seriesMap.get(seriesKey);
    if (!series) {
      series = {
        marketId: sale.marketId || '',
        marketName: sale.marketName || '',
        productId: sale.productId,
        variantId: sale.variantId,
        visitsByDate: new Map(),
      };
      seriesMap.set(seriesKey, series);
    }

    const qty = Math.max(0, Number(sale.quantitySold) || 0);
    const existing = series.visitsByDate.get(dateKey);
    if (existing) {
      existing.actualQty += qty;
    } else {
      series.visitsByDate.set(dateKey, {
        date: dateKey,
        actualQty: qty,
        weather: normalizeWeather(sale.weatherCondition),
        unitPrice: Math.max(0, Number(sale.pricePerUnit) || 0),
        unitCost: Math.max(0, Number(sale.costPerUnit) || 0),
      });
    }
  }

  const accBalanced = createAccumulator('v4_balanced');
  const accProfit = createAccumulator('v4_profit');
  const accLowWaste = createAccumulator('v4_low_waste');
  const accLegacy = createAccumulator('legacy');

  const evaluatedDates = new Set<string>();
  let evaluatedSeries = 0;
  const minVisits = Math.max(1, minHistoryVisits);

  for (const series of seriesMap.values()) {
    const sortedVisits = Array.from(series.visitsByDate.values())
      .filter((v) => v.actualQty > 0)
      .sort((a, b) => a.date.localeCompare(b.date));

    if (sortedVisits.length <= minVisits) continue;
    evaluatedSeries += 1;

    const baseProduct = productMap.get(series.productId);
    const matchedVariant = series.variantId
      ? baseProduct?.variants?.find((v) => v.id === series.variantId)
      : undefined;

    for (let idx = minVisits; idx < sortedVisits.length; idx++) {
      const visit = sortedVisits[idx];
      const evalDate = visit.date;
      evaluatedDates.add(evalDate);

      const unitPrice = matchedVariant?.price ?? baseProduct?.price ?? visit.unitPrice;
      const unitCost = matchedVariant?.cost ?? baseProduct?.cost ?? visit.unitCost;

      const effectiveProduct: Product = baseProduct
        ? {
            ...baseProduct,
            price: unitPrice,
            cost: unitCost,
          }
        : {
            id: series.productId,
            name: series.productId,
            category: '',
            price: unitPrice,
            cost: unitCost,
          };

      // Strictly causal history: ONLY sales and inventory strictly BEFORE evalDate
      const pastSales = regularSales.filter(
        (s) => (s.saleDate ?? '').trim().slice(0, 10) < evalDate
      );
      const pastInventory = dailyInventory.filter(
        (inv) => (inv.businessDate ?? '').trim().slice(0, 10) < evalDate
      );

      const baseV4Input = {
        product: effectiveProduct,
        productId: series.productId,
        variantId: series.variantId,
        marketId: series.marketId,
        marketName: series.marketName,
        targetDate: evalDate,
        weatherCondition: visit.weather,
        productSales: pastSales,
        dailyInventory: pastInventory,
        hyperparams,
      };

      const resBalanced = calculateProfitMaxForecast({
        ...baseV4Input,
        optimizationMode: 'balanced',
      });
      recordOutcome(
        accBalanced,
        resBalanced.optimalQuantity,
        visit.actualQty,
        unitPrice,
        unitCost
      );

      if (!onlyBalanced) {
        const resProfit = calculateProfitMaxForecast({
          ...baseV4Input,
          optimizationMode: 'profit',
        });
        const resLowWaste = calculateProfitMaxForecast({
          ...baseV4Input,
          optimizationMode: 'low_waste',
        });
        const resLegacy = await calculateOptimalProduction({
          marketId: series.marketId,
          marketName: series.marketName,
          productId: series.productId,
          variantId: series.variantId,
          weatherForecast: visit.weather,
          product: effectiveProduct,
          productSales: pastSales,
          targetDate: evalDate,
        });

        recordOutcome(
          accProfit,
          resProfit.optimalQuantity,
          visit.actualQty,
          unitPrice,
          unitCost
        );
        recordOutcome(
          accLowWaste,
          resLowWaste.optimalQuantity,
          visit.actualQty,
          unitPrice,
          unitCost
        );
        recordOutcome(
          accLegacy,
          resLegacy.optimalQuantity,
          visit.actualQty,
          unitPrice,
          unitCost
        );
      }
    }
  }

  const v4Balanced = finalizeSummary(accBalanced);
  const v4Profit = finalizeSummary(accProfit);
  const v4LowWaste = finalizeSummary(accLowWaste);
  const legacy = finalizeSummary(accLegacy);

  return {
    v4Balanced,
    v4Profit,
    v4LowWaste,
    legacy,
    evaluatedDays: evaluatedDates.size,
    evaluatedSeries,
    profitDeltaBalancedVsLegacy: round2(
      v4Balanced.realizedProfit - legacy.realizedProfit
    ),
    wasteDeltaBalancedVsLegacy: round2(
      v4Balanced.totalWasteQty - legacy.totalWasteQty
    ),
  };
}

export async function runSensitivityGrid(params: {
  productSales: ProductSaleLog[];
  dailyInventory?: DailyInventory[];
  products: Product[];
  markets?: Market[];
  minHistoryVisits?: number;
  candidates?: readonly SensitivityGridCandidate[];
}): Promise<SensitivityGridResult> {
  const candidates =
    params.candidates && params.candidates.length > 0
      ? params.candidates
      : DEFAULT_SENSITIVITY_CANDIDATES;

  const rawResults: Array<{
    label: string;
    hyperparams: Partial<ProfitMaxHyperparams>;
    summary: BacktestSummary;
    evaluatedDays: number;
    evaluatedSeries: number;
  }> = [];

  for (const candidate of candidates) {
    const bt = await runWalkForwardBacktest({
      productSales: params.productSales,
      dailyInventory: params.dailyInventory,
      products: params.products,
      markets: params.markets,
      minHistoryVisits: params.minHistoryVisits,
      hyperparams: candidate.hyperparams,
      onlyBalanced: true,
    });

    rawResults.push({
      label: candidate.label,
      hyperparams: { ...(candidate.hyperparams || {}) },
      summary: bt.v4Balanced,
      evaluatedDays: bt.evaluatedDays,
      evaluatedSeries: bt.evaluatedSeries,
    });
  }

  const baselineEntry =
    rawResults.find((r) => r.label === 'baseline (default)') ?? rawResults[0];
  const baselineProfit = baselineEntry?.summary.realizedProfit ?? 0;

  const sorted = [...rawResults].sort((a, b) => {
    if (b.summary.realizedProfit !== a.summary.realizedProfit) {
      return b.summary.realizedProfit - a.summary.realizedProfit;
    }
    if (a.summary.totalWasteQty !== b.summary.totalWasteQty) {
      return a.summary.totalWasteQty - b.summary.totalWasteQty;
    }
    return a.label.localeCompare(b.label);
  });

  const entries: SensitivityGridEntry[] = sorted.map((item, idx) => ({
    label: item.label,
    hyperparams: item.hyperparams,
    summary: item.summary,
    rank: idx + 1,
    deltaVsBaselineProfit: round2(item.summary.realizedProfit - baselineProfit),
  }));

  const maxProfit = entries.length > 0 ? entries[0].summary.realizedProfit : 0;
  const minProfit =
    entries.length > 0 ? entries[entries.length - 1].summary.realizedProfit : 0;
  const profitSpreadPercent =
    maxProfit > 0 ? round2(((maxProfit - minProfit) / maxProfit) * 100) : 0;
  const baselineRank =
    entries.find((e) => e.label === 'baseline (default)')?.rank ?? 1;
  const isPlateauStable =
    entries.length > 0 &&
    maxProfit > 0 &&
    minProfit >= 0 &&
    profitSpreadPercent <= 15;

  return {
    entries,
    baselineRank,
    bestLabel: entries[0]?.label ?? '',
    profitSpreadPercent,
    isPlateauStable,
    evaluatedDays: baselineEntry?.evaluatedDays ?? 0,
    evaluatedSeries: baselineEntry?.evaluatedSeries ?? 0,
  };
}
