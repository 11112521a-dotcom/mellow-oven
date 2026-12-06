import type { DailyInventory, Product, ProductSaleLog } from '@/types';
import type { WeatherCondition } from './weatherAdjustment';
import type { ForecastOutput } from './index';
import { negativeBinomialPMF, poissonPMF } from './statisticalUtils';

export type OptimizationMode = 'profit' | 'balanced' | 'low_waste';

export interface ProfitMaxHyperparams {
  lookbackDays: number;
  halfLifeVisits: number;
  emIterations: number;
  emHardCapMultiplier: number;
  emHardCapAddon: number;
  emSoftUpliftWeight: number;
  weatherShopPriorStrength: number;
  weatherMarketPriorStrength: number;
  paydayPriorStrength: number;
  trendPriorStrength: number;
  fanoPriorStrength: number;
  fanoPriorMean: number;
  maxAlphaEmp: number;
  minCombinedCtx: number;
  maxCombinedCtx: number;
}

export const DEFAULT_PROFIT_MAX_HYPERPARAMS: Readonly<ProfitMaxHyperparams> = {
  lookbackDays: 730,
  halfLifeVisits: 6,
  emIterations: 3,
  emHardCapMultiplier: 1.25,
  emHardCapAddon: 2,
  emSoftUpliftWeight: 0.3,
  weatherShopPriorStrength: 6,
  weatherMarketPriorStrength: 5,
  paydayPriorStrength: 10,
  trendPriorStrength: 12,
  fanoPriorStrength: 4,
  fanoPriorMean: 1.65,
  maxAlphaEmp: 0.45,
  minCombinedCtx: 0.6,
  maxCombinedCtx: 1.25,
};

export interface ProfitMaxTrace {
  rawWeightedMean: number;
  emAdjustedMean: number;
  emUplift: number;
  hardStockoutCount: number;
  softStockoutCount: number;
  mWeather: number;
  mPaydayRaw: number;
  mPaydayEffective: number;
  mTrendRaw: number;
  mTrendEffective: number;
  adverseWeatherDamping: number;
  mCtxRaw: number;
  mCtx: number;
  fanoRaw: number;
  fanoShrunk: number;
  alphaEmp: number;
  maxWasteRate: number;
  unconstrainedProfitQ: number;
  finalQ: number;
  hitWasteGuardrail: boolean;
}

export interface ProfitMaxForecastInput {
  product: Product;
  productId: string;
  variantId?: string;
  marketId: string;
  marketName?: string;
  targetDate: string;
  weatherCondition: WeatherCondition;
  productSales: ProductSaleLog[];
  dailyInventory?: DailyInventory[];
  optimizationMode?: OptimizationMode;
  hyperparams?: Partial<ProfitMaxHyperparams>;
}

interface VisitRecord {
  date: string;
  qty: number;
  wasteQty: number;
  weather: string;
  weight: number;
  isHardStockout: boolean;
  isSoftStockout: boolean;
  isSpecialEvent: boolean;
  winsorizedQty: number;
}

const MAX_SUPPORT_CAP = 5000;

function positiveOr(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : fallback;
}

function resolveHyperparams(
  overrides?: Partial<ProfitMaxHyperparams>
): ProfitMaxHyperparams {
  if (!overrides) return { ...DEFAULT_PROFIT_MAX_HYPERPARAMS };

  const d = DEFAULT_PROFIT_MAX_HYPERPARAMS;
  const minCtx = positiveOr(overrides.minCombinedCtx, d.minCombinedCtx);
  const maxCtx = positiveOr(overrides.maxCombinedCtx, d.maxCombinedCtx);
  const validCtxBounds = minCtx <= maxCtx;

  return {
    lookbackDays: Math.max(1, Math.round(positiveOr(overrides.lookbackDays, d.lookbackDays))),
    halfLifeVisits: positiveOr(overrides.halfLifeVisits, d.halfLifeVisits),
    emIterations: Math.min(10, Math.max(1, Math.round(positiveOr(overrides.emIterations, d.emIterations)))),
    emHardCapMultiplier: Math.max(1, positiveOr(overrides.emHardCapMultiplier, d.emHardCapMultiplier)),
    emHardCapAddon: positiveOr(overrides.emHardCapAddon, d.emHardCapAddon),
    emSoftUpliftWeight: clamp(positiveOr(overrides.emSoftUpliftWeight, d.emSoftUpliftWeight), 0.01, 1),
    weatherShopPriorStrength: positiveOr(overrides.weatherShopPriorStrength, d.weatherShopPriorStrength),
    weatherMarketPriorStrength: positiveOr(overrides.weatherMarketPriorStrength, d.weatherMarketPriorStrength),
    paydayPriorStrength: positiveOr(overrides.paydayPriorStrength, d.paydayPriorStrength),
    trendPriorStrength: positiveOr(overrides.trendPriorStrength, d.trendPriorStrength),
    fanoPriorStrength: positiveOr(overrides.fanoPriorStrength, d.fanoPriorStrength),
    fanoPriorMean: Math.max(1, positiveOr(overrides.fanoPriorMean, d.fanoPriorMean)),
    maxAlphaEmp: clamp(positiveOr(overrides.maxAlphaEmp, d.maxAlphaEmp), 0.01, 0.95),
    minCombinedCtx: validCtxBounds ? minCtx : d.minCombinedCtx,
    maxCombinedCtx: validCtxBounds ? maxCtx : d.maxCombinedCtx,
  };
}

const WEATHER_PRIORS: Readonly<Record<string, number>> = {
  sunny: 1.0,
  cloudy: 1.0,
  wind: 0.95,
  rain: 0.8,
  storm: 0.75,
  cold: 1.0,
};

const THAI_HOLIDAY_MONTH_DAYS = new Set<string>([
  '01-01',
  '04-13',
  '04-14',
  '04-15',
  '05-01',
  '12-05',
  '12-10',
  '12-31',
]);

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function round4(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 10000) / 10000;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function extractDateKey(dateStr: string | undefined | null): string {
  return (dateStr ?? '').trim().slice(0, 10);
}

function parseUtcMs(dateKey: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const ms = Date.UTC(year, month - 1, day);
  return Number.isFinite(ms) ? ms : null;
}

function getDayOfWeekUtc(dateKey: string): number | null {
  const ms = parseUtcMs(dateKey);
  if (ms === null) return null;
  return new Date(ms).getUTCDay();
}

function getDayOfMonthUtc(dateKey: string): number | null {
  const ms = parseUtcMs(dateKey);
  if (ms === null) return null;
  return new Date(ms).getUTCDate();
}

function isPaydayDate(dateKey: string): boolean {
  const day = getDayOfMonthUtc(dateKey);
  if (day === null) return false;
  return day >= 25 || day <= 5;
}

function isSpecialEventDate(dateKey: string): boolean {
  if (dateKey.length < 10) return false;
  return THAI_HOLIDAY_MONTH_DAYS.has(dateKey.slice(5, 10));
}

function normalizeText(value: string | undefined | null): string {
  return (value ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
}

function normalizeWeatherKey(weather: string | undefined | null): string {
  const w = normalizeText(weather);
  if (!w) return 'sunny';
  if (w === 'rainy' || w.includes('rain') || w.includes('ฝน')) return 'rain';
  if (w === 'stormy' || w.includes('storm') || w.includes('พายุ')) return 'storm';
  if (w.includes('cloud') || w.includes('ครึ้ม')) return 'cloudy';
  if (w.includes('wind') || w.includes('ลม')) return 'wind';
  if (w.includes('cold') || w.includes('หนาว')) return 'cold';
  return 'sunny';
}

function calculateMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[mid - 1] + sorted[mid]) / 2;
  }
  return sorted[mid];
}

function weightedMeanAndVariance(
  values: number[],
  weights: number[]
): { mean: number; variance: number } {
  let wSum = 0;
  let wSqSum = 0;
  let weightedTotal = 0;

  for (let i = 0; i < values.length; i++) {
    const w = weights[i];
    const x = values[i];
    if (w > 0 && Number.isFinite(x)) {
      wSum += w;
      wSqSum += w * w;
      weightedTotal += w * x;
    }
  }

  if (wSum <= 0) return { mean: 0, variance: 0 };

  const mean = weightedTotal / wSum;
  let sqDiffSum = 0;
  for (let i = 0; i < values.length; i++) {
    const w = weights[i];
    const x = values[i];
    if (w > 0 && Number.isFinite(x)) {
      const diff = x - mean;
      sqDiffSum += w * diff * diff;
    }
  }

  const effectiveDenom = wSum - wSqSum / wSum;
  const variance =
    values.length >= 2 && effectiveDenom > 1e-6
      ? sqDiffSum / effectiveDenom
      : sqDiffSum / wSum;

  return {
    mean,
    variance: Number.isFinite(variance) && variance >= 0 ? variance : 0,
  };
}

function buildNormalizedParametricPMF(
  mean: number,
  variance: number,
  dMax: number
): { pmf: number[]; distributionType: 'poisson' | 'negativeBinomial' } {
  const safeMean = Math.max(0.5, mean);
  const safeVar = Math.max(safeMean, variance);
  const fano = safeVar / safeMean;

  let useNB = false;
  let r = 0;
  let p = 0;

  if (fano > 1.05) {
    p = safeMean / safeVar;
    r = (safeMean * p) / (1 - p);
    if (
      Number.isFinite(r) &&
      r > 0 &&
      Number.isFinite(p) &&
      p > 1e-9 &&
      p < 1 - 1e-9
    ) {
      useNB = true;
    }
  }

  const pmf = new Array<number>(dMax + 1);
  let sum = 0;

  for (let d = 0; d <= dMax; d++) {
    const prob = useNB ? negativeBinomialPMF(d, r, p) : poissonPMF(d, safeMean);
    const safeProb = Number.isFinite(prob) && prob > 0 ? prob : 0;
    pmf[d] = safeProb;
    sum += safeProb;
  }

  if (sum <= 0) {
    const fallbackIndex = Math.min(dMax, Math.max(0, Math.round(safeMean)));
    pmf.fill(0);
    pmf[fallbackIndex] = 1;
    return { pmf, distributionType: 'poisson' };
  }

  for (let d = 0; d <= dMax; d++) {
    pmf[d] /= sum;
  }

  return {
    pmf,
    distributionType: useNB ? 'negativeBinomial' : 'poisson',
  };
}

function conditionalExpectedDemandAtLeast(c: number, pmf: number[]): number {
  const start = Math.max(0, Math.ceil(c));
  if (start >= pmf.length) return c;

  let tailProb = 0;
  let tailWeightedSum = 0;

  for (let d = start; d < pmf.length; d++) {
    const prob = pmf[d];
    tailProb += prob;
    tailWeightedSum += d * prob;
  }

  if (tailProb <= 1e-12) return c;
  return tailWeightedSum / tailProb;
}

function buildWeightedEmpiricalPMF(
  adjustedValues: number[],
  weights: number[],
  scaleRatio: number,
  stdDev: number,
  dMax: number
): number[] {
  const pmf = new Array<number>(dMax + 1).fill(0);
  const bandwidth = Math.max(0.75, 0.25 * stdDev);
  const twoBwSq = 2 * bandwidth * bandwidth;
  const radius = Math.ceil(3.5 * bandwidth);

  let totalSum = 0;

  for (let i = 0; i < adjustedValues.length; i++) {
    const w = weights[i];
    if (w <= 0) continue;

    const scaledX = Math.max(0, adjustedValues[i] * scaleRatio);
    const lo = Math.max(0, Math.floor(scaledX) - radius);
    const hi = Math.min(dMax, Math.ceil(scaledX) + radius);

    let kernelSum = 0;
    for (let d = lo; d <= hi; d++) {
      const diff = d - scaledX;
      kernelSum += Math.exp(-(diff * diff) / twoBwSq);
    }

    if (kernelSum <= 0) continue;

    for (let d = lo; d <= hi; d++) {
      const diff = d - scaledX;
      const mass = (w * Math.exp(-(diff * diff) / twoBwSq)) / kernelSum;
      pmf[d] += mass;
      totalSum += mass;
    }
  }

  if (totalSum <= 0) return pmf;

  for (let d = 0; d <= dMax; d++) {
    pmf[d] /= totalSum;
  }

  return pmf;
}

function getMaxWasteRateForMode(
  mode: OptimizationMode,
  marginPercent: number
): number {
  if (mode === 'profit') return 1.0;
  if (mode === 'low_waste') return 0.025;
  if (marginPercent >= 50) return 0.08;
  if (marginPercent >= 30) return 0.05;
  return 0.03;
}

function quantileFromPMF(pmf: number[], q: number): number {
  let cdf = 0;
  for (let d = 0; d < pmf.length; d++) {
    cdf += pmf[d];
    if (cdf >= q) return d;
  }
  return pmf.length - 1;
}

function resolveTodayDateKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function calculateProfitMaxForecast(
  input: ProfitMaxForecastInput
): ForecastOutput {
  const {
    product,
    productId,
    variantId,
    marketId,
    marketName,
    targetDate,
    weatherCondition,
    productSales,
    dailyInventory = [],
  } = input;

  const hp = resolveHyperparams(input.hyperparams);
  const optimizationMode: OptimizationMode = input.optimizationMode ?? 'balanced';
  const safePrice = Math.max(
    0,
    Number.isFinite(product.price) ? product.price : 0
  );
  const safeCost = Math.max(
    0,
    Math.min(safePrice, Number.isFinite(product.cost) ? product.cost : 0)
  );

  const targetDateKey = extractDateKey(targetDate) || resolveTodayDateKey();
  const targetMs = parseUtcMs(targetDateKey) ?? Date.now();
  const cutoffMs = targetMs - hp.lookbackDays * 86_400_000;

  const normalizedMarketName = normalizeText(marketName);
  const matchesMarket = (sale: ProductSaleLog): boolean => {
    if (!marketId) return true;
    if (sale.marketId === marketId) return true;
    if (normalizedMarketName && normalizeText(sale.marketName) === normalizedMarketName) {
      return true;
    }
    return false;
  };

  const matchesItem = (sale: ProductSaleLog): boolean => {
    if (sale.productId !== productId) return false;
    return variantId ? sale.variantId === variantId : !sale.variantId;
  };

  // =========================================================================
  // STEP 1: Visit-Indexed History (up to 730 days lookback)
  // =========================================================================
  const windowSales: ProductSaleLog[] = [];
  const marketVisitDates = new Set<string>();

  for (const sale of productSales || []) {
    const saleDateKey = extractDateKey(sale.saleDate);
    const saleMs = parseUtcMs(saleDateKey);
    if (saleMs === null) continue;
    if (saleMs < cutoffMs || saleMs > targetMs) continue;

    windowSales.push(sale);
    if (matchesMarket(sale)) {
      marketVisitDates.add(saleDateKey);
    }
  }

  const marketTotalVisits = marketVisitDates.size;

  const dailyItemMap = new Map<
    string,
    { qty: number; wasteQty: number; weather: string }
  >();

  for (const sale of windowSales) {
    if (!matchesMarket(sale) || !matchesItem(sale)) continue;
    const dateKey = extractDateKey(sale.saleDate);
    const qty = Math.max(0, Number(sale.quantitySold) || 0);
    const waste = Math.max(0, Number(sale.wasteQty) || 0);
    const weather = normalizeWeatherKey(sale.weatherCondition);

    const existing = dailyItemMap.get(dateKey);
    if (existing) {
      existing.qty += qty;
      existing.wasteQty += waste;
      if (existing.weather === 'sunny' && weather !== 'sunny') {
        existing.weather = weather;
      }
    } else {
      dailyItemMap.set(dateKey, { qty, wasteQty: waste, weather });
    }
  }

  const sortedEntries = Array.from(dailyItemMap.entries())
    .filter(([, agg]) => agg.qty > 0 || agg.wasteQty > 0)
    .sort(([dateA], [dateB]) => dateA.localeCompare(dateB));

  const n = sortedEntries.length;

  if (n === 0) {
    return {
      success: false,
      noData: true,
      optimalQuantity: 0,
      baselineForecast: 0,
      weatherAdjustedForecast: 0,
      lambda: 0,
      distributionType: 'poisson',
      variance: 0,
      serviceLevelTarget: 0,
      stockoutProbability: 0,
      wasteProbability: 0,
      confidenceLevel: 'none',
      dataPoints: 0,
      sameDayDataPoints: 0,
      outliersRemoved: 0,
      predictionInterval: { lower: 0, upper: 0 },
      economics: {
        unitPrice: safePrice,
        unitCost: safeCost,
        expectedDemand: 0,
        expectedSales: 0,
        expectedWaste: 0,
        expectedRevenue: 0,
        expectedCost: 0,
        expectedProfit: 0,
      },
      marketTotalVisits,
      stockoutCount: 0,
      expectedWasteRate: 0,
      optimizationMode,
    };
  }

  const lastSoldDate = sortedEntries[n - 1][0];
  const rawQuantities = sortedEntries.map(([, agg]) => agg.qty);
  const medianQty = calculateMedian(rawQuantities);
  const absDeviations = rawQuantities.map((q) => Math.abs(q - medianQty));
  const mad = calculateMedian(absDeviations);
  const upperCap = medianQty + 2.5 * Math.max(1, 1.4826 * mad);

  // Index dailyInventory for this item & market by businessDate
  const inventoryByDate = new Map<string, { toShopQty: number; soldQty: number }>();
  for (const inv of dailyInventory) {
    if (inv.productId !== productId) continue;
    if (variantId ? inv.variantId !== variantId : Boolean(inv.variantId)) continue;
    if (marketId && inv.marketId && inv.marketId !== marketId) continue;

    const invDateKey = extractDateKey(inv.businessDate);
    if (!invDateKey) continue;

    const existing = inventoryByDate.get(invDateKey);
    const toShop = Math.max(0, Number(inv.toShopQty) || 0);
    const sold = Math.max(0, Number(inv.soldQty) || 0);
    if (existing) {
      existing.toShopQty += toShop;
      existing.soldQty += sold;
    } else {
      inventoryByDate.set(invDateKey, { toShopQty: toShop, soldQty: sold });
    }
  }

  // =========================================================================
  // STEP 2: Censored-Demand Detection & MAD Winsorization
  // =========================================================================
  let hardStockoutCount = 0;
  let softStockoutCount = 0;
  let outliersRemoved = 0;

  const visits: VisitRecord[] = sortedEntries.map(([date, agg], idx) => {
    const visitAge = n - 1 - idx;
    const weight = Math.pow(0.5, visitAge / hp.halfLifeVisits);

    const inv = inventoryByDate.get(date);
    const isHardStockout =
      Boolean(inv) &&
      (inv?.toShopQty ?? 0) > 0 &&
      agg.qty >= (inv?.toShopQty ?? 0) &&
      agg.wasteQty === 0;
    const isSoftStockout =
      !inv && agg.wasteQty === 0 && agg.qty > 0 && agg.qty >= medianQty * 0.85;

    if (isHardStockout) {
      hardStockoutCount += 1;
    } else if (isSoftStockout) {
      softStockoutCount += 1;
    }

    const isSpecialEvent = isSpecialEventDate(date);
    let winsorizedQty = agg.qty;
    if (!isSpecialEvent && agg.qty > upperCap) {
      winsorizedQty = upperCap;
      outliersRemoved += 1;
    }

    return {
      date,
      qty: agg.qty,
      wasteQty: agg.wasteQty,
      weather: agg.weather,
      weight,
      isHardStockout,
      isSoftStockout,
      isSpecialEvent,
      winsorizedQty,
    };
  });

  const stockoutCount = hardStockoutCount + softStockoutCount;
  const weights = visits.map((v) => v.weight);
  const rawWeightedStats = weightedMeanAndVariance(
    visits.map((v) => v.winsorizedQty),
    weights
  );
  const rawWeightedMean = Math.max(0.5, rawWeightedStats.mean);

  // =========================================================================
  // STEP 3: EM Censored-Demand Uncensoring
  // =========================================================================
  const adjustedQty = visits.map((v) => v.winsorizedQty);
  const maxObserved = Math.max(1, ...adjustedQty);

  for (let iter = 0; iter < hp.emIterations; iter++) {
    const { mean: iterMean, variance: iterVar } = weightedMeanAndVariance(
      adjustedQty,
      weights
    );
    const safeIterMean = Math.max(0.5, iterMean);
    const safeIterVar = Math.max(safeIterMean, iterVar);
    const emDMax = Math.min(
      MAX_SUPPORT_CAP,
      Math.max(
        30,
        Math.ceil(safeIterMean + 6 * Math.sqrt(safeIterVar)) + 10,
        Math.ceil(maxObserved * 2) + 10
      )
    );

    const { pmf } = buildNormalizedParametricPMF(safeIterMean, safeIterVar, emDMax);

    for (let i = 0; i < n; i++) {
      const c = visits[i].winsorizedQty;
      if (visits[i].isHardStockout) {
        const condExp = conditionalExpectedDemandAtLeast(c, pmf);
        adjustedQty[i] = Math.max(
          c,
          Math.min(c * hp.emHardCapMultiplier + hp.emHardCapAddon, condExp)
        );
      } else if (visits[i].isSoftStockout) {
        const condExp = conditionalExpectedDemandAtLeast(c, pmf);
        adjustedQty[i] = c + hp.emSoftUpliftWeight * Math.max(0, condExp - c);
      } else {
        adjustedQty[i] = c;
      }
    }
  }

  const { mean: muEmRaw, variance: varEmRaw } = weightedMeanAndVariance(
    adjustedQty,
    weights
  );
  const muEm = Math.max(0.5, muEmRaw);
  const varEm = Math.max(0, varEmRaw);

  // =========================================================================
  // STEP 4: Empirical-Bayes Shrinkage Multipliers + Adverse-Weather Damping
  // =========================================================================
  const storeDailyTotals = new Map<
    string,
    { date: string; marketMatch: boolean; totalQty: number; weather: string }
  >();

  for (const sale of windowSales) {
    const dateKey = extractDateKey(sale.saleDate);
    const mktKey = sale.marketId || normalizeText(sale.marketName) || 'all';
    const compositeKey = `${dateKey}::${mktKey}`;
    const qty = Math.max(0, Number(sale.quantitySold) || 0);
    const weather = normalizeWeatherKey(sale.weatherCondition);
    const isMarket = matchesMarket(sale);

    const existing = storeDailyTotals.get(compositeKey);
    if (existing) {
      existing.totalQty += qty;
      if (existing.weather === 'sunny' && weather !== 'sunny') {
        existing.weather = weather;
      }
      if (isMarket) existing.marketMatch = true;
    } else {
      storeDailyTotals.set(compositeKey, {
        date: dateKey,
        marketMatch: isMarket,
        totalQty: qty,
        weather,
      });
    }
  }

  const targetWeatherKey = normalizeWeatherKey(weatherCondition);
  const priorWeather = WEATHER_PRIORS[targetWeatherKey] ?? 1.0;

  let mWeather = 1.0;
  if (targetWeatherKey !== 'sunny') {
    let storeSunnySum = 0;
    let storeSunnyCount = 0;
    let storeCondSum = 0;
    let storeCondCount = 0;

    let mktSunnySum = 0;
    let mktSunnyCount = 0;
    let mktCondSum = 0;
    let mktCondCount = 0;

    for (const day of storeDailyTotals.values()) {
      if (day.totalQty <= 0) continue;
      if (day.weather === 'sunny') {
        storeSunnySum += day.totalQty;
        storeSunnyCount += 1;
        if (day.marketMatch) {
          mktSunnySum += day.totalQty;
          mktSunnyCount += 1;
        }
      } else if (day.weather === targetWeatherKey) {
        storeCondSum += day.totalQty;
        storeCondCount += 1;
        if (day.marketMatch) {
          mktCondSum += day.totalQty;
          mktCondCount += 1;
        }
      }
    }

    const storeSunnyAvg = storeSunnyCount > 0 ? storeSunnySum / storeSunnyCount : 0;
    const storeCondAvg = storeCondCount > 0 ? storeCondSum / storeCondCount : 0;
    const storeWeatherFactor =
      storeSunnyAvg > 0 && storeCondCount > 0
        ? (storeCondCount * (storeCondAvg / storeSunnyAvg) +
            hp.weatherShopPriorStrength * priorWeather) /
          (storeCondCount + hp.weatherShopPriorStrength)
        : priorWeather;

    const mktSunnyAvg = mktSunnyCount > 0 ? mktSunnySum / mktSunnyCount : 0;
    const mktCondAvg = mktCondCount > 0 ? mktCondSum / mktCondCount : 0;
    const marketWeatherFactor =
      mktSunnyAvg > 0 && mktCondCount > 0
        ? (mktCondCount * (mktCondAvg / mktSunnyAvg) +
            hp.weatherMarketPriorStrength * storeWeatherFactor) /
          (mktCondCount + hp.weatherMarketPriorStrength)
        : storeWeatherFactor;

    mWeather = clamp(marketWeatherFactor, 0.65, 1.15);
  }

  // Payday multiplier (shrunk toward 1.0, clamped [0.92, 1.12])
  let mPaydayRaw = 1.0;
  if (isPaydayDate(targetDateKey)) {
    let paydaySum = 0;
    let paydayCount = 0;
    let normalSum = 0;
    let normalCount = 0;

    for (const day of storeDailyTotals.values()) {
      if (!day.marketMatch || day.totalQty <= 0) continue;
      if (isPaydayDate(day.date)) {
        paydaySum += day.totalQty;
        paydayCount += 1;
      } else {
        normalSum += day.totalQty;
        normalCount += 1;
      }
    }

    if (paydayCount > 0 && normalCount > 0) {
      const avgPayday = paydaySum / paydayCount;
      const avgNormal = normalSum / normalCount;
      if (avgNormal > 0) {
        const rawPaydayRatio = avgPayday / avgNormal;
        const shrunkPayday =
          (paydayCount * rawPaydayRatio + hp.paydayPriorStrength * 1.0) /
          (paydayCount + hp.paydayPriorStrength);
        mPaydayRaw = clamp(shrunkPayday, 0.92, 1.12);
      }
    }
  }

  // Trend multiplier (only when n >= 6, heavily shrunk & clamped [0.88, 1.12])
  let mTrendRaw = 1.0;
  if (n >= 6) {
    const recentStart = n - 4;
    const prevStart = Math.max(0, recentStart - 8);

    const recentStats = weightedMeanAndVariance(
      adjustedQty.slice(recentStart),
      weights.slice(recentStart)
    );
    const prevStats = weightedMeanAndVariance(
      adjustedQty.slice(prevStart, recentStart),
      weights.slice(prevStart, recentStart)
    );

    if (prevStats.mean > 0) {
      const rawTrend = recentStats.mean / prevStats.mean;
      const effSample = Math.min(4, recentStart - prevStart);
      const shrunkTrend =
        (effSample * rawTrend + hp.trendPriorStrength * 1.0) /
        (effSample + hp.trendPriorStrength);
      mTrendRaw = clamp(shrunkTrend, 0.88, 1.12);
    }
  }

  // Adverse-Weather Interaction Damping: dampen positive lifts (>1) during rain/storm
  const adverseWeatherDamping =
    mWeather < 0.9 ? clamp((mWeather - 0.65) / 0.25, 0.25, 1.0) : 1.0;
  const mPaydayEffective =
    mPaydayRaw > 1 ? 1 + (mPaydayRaw - 1) * adverseWeatherDamping : mPaydayRaw;
  const mTrendEffective =
    mTrendRaw > 1 ? 1 + (mTrendRaw - 1) * adverseWeatherDamping : mTrendRaw;

  const mCtxRaw = mWeather * mPaydayEffective * mTrendEffective;
  const mCtx = clamp(mCtxRaw, hp.minCombinedCtx, hp.maxCombinedCtx);
  const muStar = Math.max(0.5, muEm * mCtx);

  // Fano Dispersion Shrinkage
  const fanoRaw = varEm / Math.max(0.5, muEm);
  const fanoShrunk =
    (n * fanoRaw + hp.fanoPriorStrength * hp.fanoPriorMean) /
    (n + hp.fanoPriorStrength);
  const varStar = Math.max(muStar, muStar * fanoShrunk);

  // =========================================================================
  // STEP 5: Hybrid Exact Discrete PMF (Parametric + Weighted Empirical)
  // =========================================================================
  const dMax = Math.min(
    MAX_SUPPORT_CAP,
    Math.max(30, Math.ceil(muStar + 6 * Math.sqrt(varStar)) + 10)
  );

  const { pmf: paramPmf, distributionType } = buildNormalizedParametricPMF(
    muStar,
    varStar,
    dMax
  );

  const scaleRatio = muEm > 0 ? muStar / muEm : 1;
  const empPmf = buildWeightedEmpiricalPMF(
    adjustedQty,
    weights,
    scaleRatio,
    Math.sqrt(varStar),
    dMax
  );

  const alphaEmp = Math.min(hp.maxAlphaEmp, n / 30);
  const hybridPmf = new Array<number>(dMax + 1);
  let hybridSum = 0;

  for (let d = 0; d <= dMax; d++) {
    const val = (1 - alphaEmp) * paramPmf[d] + alphaEmp * empPmf[d];
    hybridPmf[d] = val > 0 && Number.isFinite(val) ? val : 0;
    hybridSum += hybridPmf[d];
  }

  if (hybridSum > 0) {
    for (let d = 0; d <= dMax; d++) {
      hybridPmf[d] /= hybridSum;
    }
  }

  // =========================================================================
  // STEP 6: Exact Stochastic Profit-Max + Waste Guardrail Optimization
  // =========================================================================
  const marginPercent =
    safePrice > 0 ? ((safePrice - safeCost) / safePrice) * 100 : 0;
  const maxWasteRate = getMaxWasteRateForMode(optimizationMode, marginPercent);

  // Exact O(D_max) evaluation using recurrence:
  // E_sales(Q) = E_sales(Q - 1) + P(D >= Q) = E_sales(Q - 1) + (1 - CDF(Q - 1))
  let bestFeasibleQ = -1;
  let bestFeasibleProfit = -Infinity;

  let unconstrainedProfitQ = 1;
  let bestUnconstrainedProfit = -Infinity;

  let fallbackBestQ = 1;
  let fallbackMinWasteRate = Infinity;
  let fallbackBestProfit = -Infinity;

  let cdfPrev = hybridPmf[0]; // P(D <= 0)
  let expectedSalesRec = 0;

  for (let q = 1; q <= dMax; q++) {
    const probAtLeastQ = Math.max(0, 1 - cdfPrev);
    expectedSalesRec += probAtLeastQ;
    const expectedWasteRec = Math.max(0, q - expectedSalesRec);
    const wasteRateQ = expectedWasteRec / q;
    const profitQ = safePrice * expectedSalesRec - safeCost * q;

    if (profitQ > bestUnconstrainedProfit + 1e-9) {
      bestUnconstrainedProfit = profitQ;
      unconstrainedProfitQ = q;
    }

    if (wasteRateQ <= maxWasteRate + 1e-12) {
      if (profitQ > bestFeasibleProfit + 1e-9) {
        bestFeasibleProfit = profitQ;
        bestFeasibleQ = q;
      }
    }

    // Track fallback (lowest wasteRate, tie-break by highest profit)
    if (
      wasteRateQ < fallbackMinWasteRate - 1e-12 ||
      (Math.abs(wasteRateQ - fallbackMinWasteRate) <= 1e-12 &&
        profitQ > fallbackBestProfit + 1e-9)
    ) {
      fallbackMinWasteRate = wasteRateQ;
      fallbackBestProfit = profitQ;
      fallbackBestQ = q;
    }

    cdfPrev += hybridPmf[q];
  }

  const optimalQuantity = bestFeasibleQ >= 1 ? bestFeasibleQ : fallbackBestQ;

  // Compute exact final metrics directly from hybridPmf at optimalQuantity
  let rawExpectedSales = 0;
  let expectedDemand = 0;
  let wasteProbability = 0;
  let stockoutProbability = 0;

  for (let d = 0; d <= dMax; d++) {
    const p = hybridPmf[d];
    expectedDemand += d * p;
    rawExpectedSales += p * Math.min(d, optimalQuantity);
    if (d < optimalQuantity) wasteProbability += p;
    if (d > optimalQuantity) stockoutProbability += p;
  }

  const expectedSales = Math.min(
    optimalQuantity,
    Math.max(0, round2(rawExpectedSales))
  );
  const expectedWaste = round2(optimalQuantity - expectedSales);
  const expectedRevenue = round2(expectedSales * safePrice);
  const expectedCost = round2(optimalQuantity * safeCost);
  const expectedProfit = round2(expectedRevenue - expectedCost);
  const expectedWasteRate =
    optimalQuantity > 0 ? round4(expectedWaste / optimalQuantity) : 0;

  const targetDow = getDayOfWeekUtc(targetDateKey);
  const sameDayDataPoints =
    targetDow !== null
      ? visits.filter((v) => getDayOfWeekUtc(v.date) === targetDow).length
      : 0;

  const confidenceLevel: ForecastOutput['confidenceLevel'] =
    n >= 8 ? 'high' : n >= 4 ? 'medium' : 'low';

  const predictionInterval = {
    lower: quantileFromPMF(hybridPmf, 0.1),
    upper: quantileFromPMF(hybridPmf, 0.9),
  };

  const roundedRawWeightedMean = round2(rawWeightedMean);
  const roundedEmAdjustedMean = round2(muEm);
  const diagnostics: ProfitMaxTrace = {
    rawWeightedMean: roundedRawWeightedMean,
    emAdjustedMean: roundedEmAdjustedMean,
    emUplift: round2(roundedEmAdjustedMean - roundedRawWeightedMean),
    hardStockoutCount,
    softStockoutCount,
    mWeather: round4(mWeather),
    mPaydayRaw: round4(mPaydayRaw),
    mPaydayEffective: round4(mPaydayEffective),
    mTrendRaw: round4(mTrendRaw),
    mTrendEffective: round4(mTrendEffective),
    adverseWeatherDamping: round4(adverseWeatherDamping),
    mCtxRaw: round4(mCtxRaw),
    mCtx: round4(mCtx),
    fanoRaw: round4(fanoRaw),
    fanoShrunk: round4(fanoShrunk),
    alphaEmp: round4(alphaEmp),
    maxWasteRate: round4(maxWasteRate),
    unconstrainedProfitQ,
    finalQ: optimalQuantity,
    hitWasteGuardrail: optimalQuantity < unconstrainedProfitQ,
  };

  return {
    success: true,
    noData: false,
    optimalQuantity,
    baselineForecast: roundedEmAdjustedMean,
    weatherAdjustedForecast: round2(muStar),
    lambda: round2(muStar),
    distributionType,
    variance: round2(varStar),
    serviceLevelTarget:
      safePrice > 0 ? round4((safePrice - safeCost) / safePrice) : 0,
    stockoutProbability: round4(clamp(stockoutProbability, 0, 1)),
    wasteProbability: round4(clamp(wasteProbability, 0, 1)),
    confidenceLevel,
    dataPoints: n,
    sameDayDataPoints,
    outliersRemoved,
    predictionInterval,
    economics: {
      unitPrice: safePrice,
      unitCost: safeCost,
      expectedDemand: round2(expectedDemand),
      expectedSales,
      expectedWaste,
      expectedRevenue,
      expectedCost,
      expectedProfit,
    },
    lastSoldDate,
    stockoutCount,
    expectedWasteRate,
    marketTotalVisits,
    optimizationMode,
    diagnostics,
  };
}
