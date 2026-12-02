import type { Market, MarketSchedule, MarketTripLog, Product, Variant } from '@/types';
import type { ForecastOutput } from './index';

export type MarginTier = 'high' | 'balanced' | 'thin';

export interface ProductionVariantPlan {
  itemId: string;
  productId: string;
  variantId?: string;
  name: string;
  recommendedQty: number;
  expectedProfit: number;
  expectedRevenue: number;
  expectedCost: number;
  expectedWaste: number;
  unitPrice: number;
  unitCost: number;
  marginPercent: number;
  marginTier: MarginTier;
  marginLabel: string;
  reasonText: string;
  hasHistory: boolean;
  confidenceLevel: 'high' | 'medium' | 'low' | 'none';
}

export interface ProductionMenuGroupPlan {
  productId: string;
  productName: string;
  category: string;
  totalRecommendedQty: number;
  totalExpectedProfit: number;
  totalExpectedRevenue: number;
  totalExpectedCost: number;
  avgMarginPercent: number;
  marginTier: MarginTier;
  marginLabel: string;
  summaryReason: string;
  hasVariants: boolean;
  variants: ProductionVariantPlan[];
  hasHistory: boolean;
}

export interface DailyProfitPlanSummary {
  groups: ProductionMenuGroupPlan[];
  totalQty: number;
  totalExpectedProfit: number;
  totalExpectedRevenue: number;
  totalExpectedCost: number;
  activeMenuCount: number;
  noDataMenuCount: number;
}

const THAI_DAY_NAMES = [
  'อาทิตย์',
  'จันทร์',
  'อังคาร',
  'พุธ',
  'พฤหัสบดี',
  'ศุกร์',
  'เสาร์',
] as const;

const MARGIN_TIER_LABELS: Record<MarginTier, string> = {
  high: 'กำไรดี เผื่อหมด',
  balanced: 'กำไรกลาง พอดีขาย',
  thin: 'กำไรบาง คุมเข้ม',
};

const MARGIN_REASON_ACTIONS: Record<MarginTier, string> = {
  high: 'กำไรดี ทำเผื่อขายหมด',
  balanced: 'กำไรกลาง เตรียมพอดีขาย',
  thin: 'กำไรบาง คุมไม่ให้เหลือ',
};

function finiteOr(value: number | undefined | null, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function roundTo1Decimal(value: number): number {
  return Math.round(value * 10) / 10;
}

function roundTo2Decimals(value: number): number {
  return Math.round(value * 100) / 100;
}

function parseDayOfWeek(dateStr: string): number | null {
  if (!dateStr) return null;
  const trimmed = dateStr.trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    const utcDate = new Date(Date.UTC(year, month - 1, day));
    if (
      utcDate.getUTCFullYear() === year &&
      utcDate.getUTCMonth() === month - 1 &&
      utcDate.getUTCDate() === day
    ) {
      return utcDate.getUTCDay();
    }
    return null;
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed.getDay();
}

function tierFromMarginPercent(marginPercent: number): { tier: MarginTier; label: string } {
  if (marginPercent >= 50) {
    return { tier: 'high', label: MARGIN_TIER_LABELS.high };
  }
  if (marginPercent >= 30) {
    return { tier: 'balanced', label: MARGIN_TIER_LABELS.balanced };
  }
  return { tier: 'thin', label: MARGIN_TIER_LABELS.thin };
}

function normalizeWeather(weatherCondition: string): 'storm' | 'rain' | 'cloudy' | 'sunny' {
  const normalized = (weatherCondition || '').trim().toLowerCase();
  if (normalized === 'storm' || normalized === 'stormy' || normalized.includes('พายุ')) {
    return 'storm';
  }
  if (normalized === 'rain' || normalized === 'rainy' || normalized.includes('ฝน')) {
    return 'rain';
  }
  if (normalized === 'cloudy' || normalized.includes('ครึ้ม') || normalized.includes('เมฆ')) {
    return 'cloudy';
  }
  return 'sunny';
}

export function classifyMarginTier(
  price: number,
  cost: number
): { marginPercent: number; tier: MarginTier; label: string } {
  const safePrice = finiteOr(price, 0);
  const safeCost = Math.max(0, finiteOr(cost, 0));

  if (safePrice <= 0) {
    return {
      marginPercent: 0,
      tier: 'thin',
      label: MARGIN_TIER_LABELS.thin,
    };
  }

  const marginPercent = roundTo1Decimal(((safePrice - safeCost) / safePrice) * 100);
  const { tier, label } = tierFromMarginPercent(marginPercent);

  return {
    marginPercent,
    tier,
    label,
  };
}

export function buildHumanReason(params: {
  forecast: ForecastOutput;
  weatherCondition: string;
  targetDate: string;
  marginTier: MarginTier;
  marginPercent: number;
}): string {
  const { forecast, weatherCondition, targetDate, marginTier } = params;

  const hasValidForecast =
    Boolean(forecast) &&
    !forecast.noData &&
    forecast.success !== false &&
    (finiteOr(forecast.dataPoints, 0) > 0 || finiteOr(forecast.optimalQuantity, 0) > 0);

  if (!hasValidForecast) {
    return 'ยังไม่มีประวัติขายตลาดนี้';
  }

  const weather = normalizeWeather(weatherCondition);
  const dayOfWeek = parseDayOfWeek(targetDate);
  const dayLabel = dayOfWeek !== null ? `วัน${THAI_DAY_NAMES[dayOfWeek]}` : '';

  const baseQty = Math.max(
    1,
    Math.round(
      finiteOr(forecast.baselineForecast, 0) ||
        finiteOr(forecast.economics?.expectedDemand, 0) ||
        finiteOr(forecast.optimalQuantity, 0)
    )
  );
  const adjustedQty = Math.max(
    1,
    Math.round(
      finiteOr(forecast.weatherAdjustedForecast, 0) ||
        finiteOr(forecast.economics?.expectedDemand, 0) ||
        finiteOr(forecast.optimalQuantity, 0)
    )
  );

  let contextPart: string;
  if (weather === 'storm') {
    contextPart = 'พายุเข้าลดยอดลง';
  } else if (weather === 'rain') {
    contextPart = 'ฝนตกลดยอดลง';
  } else if (weather === 'cloudy') {
    contextPart =
      finiteOr(forecast.sameDayDataPoints, 0) > 0 && dayLabel
        ? `เฉลี่ย${dayLabel} ${baseQty} ชิ้น (ฟ้าครึ้ม)`
        : `ฟ้าครึ้มยอดราว ${adjustedQty} ชิ้น`;
  } else if (finiteOr(forecast.sameDayDataPoints, 0) > 0 && dayLabel) {
    contextPart = `เฉลี่ย${dayLabel} ${baseQty} ชิ้น`;
  } else if (finiteOr(forecast.dataPoints, 0) > 0) {
    contextPart = `ขายเฉลี่ย ${baseQty} ชิ้น/วัน`;
  } else {
    contextPart = `คาดขายราว ${adjustedQty} ชิ้น`;
  }

  const strategyPart = MARGIN_REASON_ACTIONS[marginTier];
  return `${contextPart} • ${strategyPart}`;
}

export function buildDailyProfitPlan(params: {
  results: Array<{
    productId: string;
    productName: string;
    forecast: ForecastOutput;
    error?: string;
  }>;
  products: Product[];
  selectedMarketId: string;
  weatherCondition: string;
  targetDate: string;
}): DailyProfitPlanSummary {
  const { results, products, selectedMarketId, weatherCondition, targetDate } = params;
  const trimmedMarketId = (selectedMarketId || '').trim();

  if (!results || results.length === 0 || !products || products.length === 0) {
    return {
      groups: [],
      totalQty: 0,
      totalExpectedProfit: 0,
      totalExpectedRevenue: 0,
      totalExpectedCost: 0,
      activeMenuCount: 0,
      noDataMenuCount: 0,
    };
  }

  // Filter eligible products: active & sold in selectedMarketId (when marketIds is configured)
  const eligibleProducts = products.filter((product) => {
    if (product.isActive === false) return false;
    if (trimmedMarketId && product.marketIds && product.marketIds.length > 0) {
      return product.marketIds.includes(trimmedMarketId);
    }
    return true;
  });

  // Build quick lookup from itemId (variant.id or product.id) to result entry
  const resultMap = new Map<
    string,
    {
      productId: string;
      productName: string;
      forecast: ForecastOutput;
      error?: string;
    }
  >();

  for (const entry of results) {
    if (entry && entry.productId) {
      resultMap.set(entry.productId, entry);
    }
  }

  const buildVariantPlan = (
    product: Product,
    entry: {
      productId: string;
      productName: string;
      forecast: ForecastOutput;
      error?: string;
    },
    variant?: Variant
  ): ProductionVariantPlan => {
    const forecast = entry.forecast;
    const hasHistory =
      !entry.error &&
      Boolean(forecast) &&
      !forecast.noData &&
      forecast.success !== false;

    const fallbackPrice = variant ? variant.price : product.price;
    const fallbackCost = variant ? variant.cost : product.cost;

    const unitPrice = Math.max(
      0,
      finiteOr(hasHistory ? forecast.economics?.unitPrice : undefined, finiteOr(fallbackPrice, 0))
    );
    const unitCost = Math.max(
      0,
      finiteOr(hasHistory ? forecast.economics?.unitCost : undefined, finiteOr(fallbackCost, 0))
    );

    const { marginPercent, tier: marginTier, label: marginLabel } = classifyMarginTier(
      unitPrice,
      unitCost
    );

    const recommendedQty = hasHistory
      ? Math.max(0, Math.round(finiteOr(forecast.optimalQuantity, 0)))
      : 0;
    const expectedProfit = hasHistory
      ? roundTo2Decimals(finiteOr(forecast.economics?.expectedProfit, 0))
      : 0;
    const expectedRevenue = hasHistory
      ? roundTo2Decimals(finiteOr(forecast.economics?.expectedRevenue, 0))
      : 0;
    const expectedCost = hasHistory
      ? roundTo2Decimals(finiteOr(forecast.economics?.expectedCost, 0))
      : 0;
    const expectedWaste = hasHistory
      ? roundTo2Decimals(Math.max(0, finiteOr(forecast.economics?.expectedWaste, 0)))
      : 0;
    const confidenceLevel: ProductionVariantPlan['confidenceLevel'] = hasHistory
      ? forecast.confidenceLevel || 'low'
      : 'none';

    const reasonText = hasHistory
      ? buildHumanReason({
          forecast,
          weatherCondition,
          targetDate,
          marginTier,
          marginPercent,
        })
      : 'ยังไม่มีประวัติขายตลาดนี้';

    return {
      itemId: variant ? variant.id : product.id,
      productId: product.id,
      ...(variant ? { variantId: variant.id } : {}),
      name: variant ? variant.name : product.name,
      recommendedQty,
      expectedProfit,
      expectedRevenue,
      expectedCost,
      expectedWaste,
      unitPrice,
      unitCost,
      marginPercent,
      marginTier,
      marginLabel,
      reasonText,
      hasHistory,
      confidenceLevel,
    };
  };

  const groups: ProductionMenuGroupPlan[] = [];
  const weather = normalizeWeather(weatherCondition);

  for (const product of eligibleProducts) {
    const activeVariants = (product.variants || []).filter((v) => v.isActive !== false);
    const hasVariants = activeVariants.length > 0;
    const variantPlans: ProductionVariantPlan[] = [];

    if (hasVariants) {
      for (const variant of activeVariants) {
        const entry = resultMap.get(variant.id);
        if (!entry) continue;
        variantPlans.push(buildVariantPlan(product, entry, variant));
      }
    } else {
      const entry = resultMap.get(product.id);
      if (entry) {
        variantPlans.push(buildVariantPlan(product, entry));
      }
    }

    if (variantPlans.length === 0) continue;

    // Sort variants: items with history first, then expectedProfit desc, recommendedQty desc, name asc
    variantPlans.sort((a, b) => {
      if (a.hasHistory !== b.hasHistory) return a.hasHistory ? -1 : 1;
      if (b.expectedProfit !== a.expectedProfit) return b.expectedProfit - a.expectedProfit;
      if (b.recommendedQty !== a.recommendedQty) return b.recommendedQty - a.recommendedQty;
      return a.name.localeCompare(b.name, 'th');
    });

    const totalRecommendedQty = variantPlans.reduce((sum, v) => sum + v.recommendedQty, 0);
    const totalExpectedProfit = roundTo2Decimals(
      variantPlans.reduce((sum, v) => sum + v.expectedProfit, 0)
    );
    const totalExpectedRevenue = roundTo2Decimals(
      variantPlans.reduce((sum, v) => sum + v.expectedRevenue, 0)
    );
    const totalExpectedCost = roundTo2Decimals(
      variantPlans.reduce((sum, v) => sum + v.expectedCost, 0)
    );
    const groupHasHistory = variantPlans.some((v) => v.hasHistory);

    const avgMarginPercent = roundTo1Decimal(
      totalRecommendedQty > 0
        ? variantPlans.reduce((sum, v) => sum + v.marginPercent * v.recommendedQty, 0) /
            totalRecommendedQty
        : variantPlans.reduce((sum, v) => sum + v.marginPercent, 0) / variantPlans.length
    );

    const { tier: marginTier, label: marginLabel } = tierFromMarginPercent(avgMarginPercent);

    let summaryReason: string;
    if (!groupHasHistory) {
      summaryReason = 'ยังไม่มีประวัติขายตลาดนี้';
    } else if (!hasVariants) {
      summaryReason = variantPlans[0].reasonText;
    } else {
      const topVariant = variantPlans.find((v) => v.hasHistory) || variantPlans[0];
      const actionText = MARGIN_REASON_ACTIONS[marginTier];
      if (weather === 'storm') {
        summaryReason = `พายุเข้าลดยอดลง • ${topVariant.name} นำ ${topVariant.recommendedQty} ชิ้น`;
      } else if (weather === 'rain') {
        summaryReason = `ฝนตกลดยอดลง • ${topVariant.name} นำ ${topVariant.recommendedQty} ชิ้น`;
      } else {
        summaryReason = `${topVariant.name} ขายดีสุด ${topVariant.recommendedQty} ชิ้น • ${actionText}`;
      }
    }

    groups.push({
      productId: product.id,
      productName: product.name,
      category: product.category || '',
      totalRecommendedQty,
      totalExpectedProfit,
      totalExpectedRevenue,
      totalExpectedCost,
      avgMarginPercent,
      marginTier,
      marginLabel,
      summaryReason,
      hasVariants,
      variants: variantPlans,
      hasHistory: groupHasHistory,
    });
  }

  // Sort groups: menus with history first, then totalExpectedProfit desc, totalRecommendedQty desc, name asc
  groups.sort((a, b) => {
    if (a.hasHistory !== b.hasHistory) return a.hasHistory ? -1 : 1;
    if (b.totalExpectedProfit !== a.totalExpectedProfit) {
      return b.totalExpectedProfit - a.totalExpectedProfit;
    }
    if (b.totalRecommendedQty !== a.totalRecommendedQty) {
      return b.totalRecommendedQty - a.totalRecommendedQty;
    }
    return a.productName.localeCompare(b.productName, 'th');
  });

  const totalQty = groups.reduce((sum, g) => sum + g.totalRecommendedQty, 0);
  const totalExpectedProfit = roundTo2Decimals(
    groups.reduce((sum, g) => sum + g.totalExpectedProfit, 0)
  );
  const totalExpectedRevenue = roundTo2Decimals(
    groups.reduce((sum, g) => sum + g.totalExpectedRevenue, 0)
  );
  const totalExpectedCost = roundTo2Decimals(
    groups.reduce((sum, g) => sum + g.totalExpectedCost, 0)
  );
  const activeMenuCount = groups.filter((g) => g.hasHistory).length;
  const noDataMenuCount = groups.filter((g) => !g.hasHistory).length;

  return {
    groups,
    totalQty,
    totalExpectedProfit,
    totalExpectedRevenue,
    totalExpectedCost,
    activeMenuCount,
    noDataMenuCount,
  };
}

export function resolveScheduledMarketForDate(
  dateStr: string,
  marketSchedules: MarketSchedule[],
  markets: Market[]
): Market | null {
  const dayOfWeek = parseDayOfWeek(dateStr);
  if (dayOfWeek === null || !marketSchedules?.length || !markets?.length) {
    return null;
  }

  const activeRegularMarkets = new Map<string, Market>();
  for (const market of markets) {
    if (market.isActive !== false && (market.type === 'market' || !market.type)) {
      activeRegularMarkets.set(market.id, market);
    }
  }

  const matchedSchedule = marketSchedules.find(
    (schedule) =>
      schedule.dayOfWeek === dayOfWeek &&
      schedule.isActive !== false &&
      activeRegularMarkets.has(schedule.marketId)
  );

  if (!matchedSchedule) {
    return null;
  }

  return activeRegularMarkets.get(matchedSchedule.marketId) ?? null;
}

export function isMarketSkippedOnDate(
  dateStr: string,
  marketId: string,
  marketTripLogs: MarketTripLog[]
): boolean {
  if (!dateStr || !marketId || !marketTripLogs || marketTripLogs.length === 0) {
    return false;
  }

  const matchingLogs = marketTripLogs.filter(
    (log) => log.date === dateStr && log.marketId === marketId
  );

  if (matchingLogs.length === 0) {
    return false;
  }

  if (matchingLogs.length === 1) {
    return matchingLogs[0].status === 'skipped';
  }

  // If multiple logs exist for the same date+market, use the latest one by createdAt
  const latest = matchingLogs.reduce((best, current) => {
    const bestTime = best.createdAt ? Date.parse(best.createdAt) : Number.NaN;
    const currentTime = current.createdAt ? Date.parse(current.createdAt) : Number.NaN;
    if (Number.isFinite(bestTime) && Number.isFinite(currentTime)) {
      return currentTime >= bestTime ? current : best;
    }
    return current;
  });

  return latest.status === 'skipped';
}
