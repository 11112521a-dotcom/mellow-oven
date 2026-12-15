// =============================================================================
// 🔮 ORACLE CORE v3.0 — PURE ZERO-LEAKAGE STATISTICAL PATTERN ENGINE
// =============================================================================
// 100% Pure TypeScript (no DOM / Worker / self globals).
// - Visit-level SKU aggregation (1 sale day per SKU per market = 1 visit)
// - 8 Ex-Ante Zero-Leakage dimensions (known BEFORE leaving home)
// - Visit-weighted Welch's T-Test with Kish n_eff + Exact Symmetric incompleteBeta
// - Empirical-Bayes shrinkage lift + Hedges' g + Benjamini-Hochberg FDR (qValue)
// - Stockout Goldmine & Waste Trap miners
// - Leave-Pair-Out Residual Combo & Same-Market Traffic-Normalized Cannibalism
// =============================================================================

import type { DailyInventory, Market, Product, ProductSaleLog } from '@/types';
import { logGamma } from '@/src/lib/forecasting/statisticalUtils';
import { THAI_HOLIDAYS } from '@/src/lib/forecasting/thaiCalendar';

// ============================================================
// 🗂️ EXPORTED TYPES (Exact v3 Contract)
// ============================================================

export type OracleReliabilityTier = 'verified' | 'early_signal';

export type OraclePatternType =
  | 'PERFECT_STORM'
  | 'SILENT_KILLER'
  | 'OPPORTUNITY'
  | 'SOLD_OUT_GOLDMINE'
  | 'WASTE_TRAP'
  | 'POWER_COUPLE'
  | 'COMPETITOR'
  | 'CANNIBAL';

export interface OraclePatternMetrics {
  occurrence: number;
  avgSales: number;
  baseSales: number;
  lift: number;
  confidence: number;
  significance: number;
  pValue?: number;
  totalVisits?: number;
  shrunkLift?: number;
  hedgesG?: number;
  qValue?: number;
  bahtImpactPerVisit?: number;
  soldOutRate?: number;
  wasteRate?: number;
}

export interface OraclePattern {
  id: string;
  productId: string;
  productName: string;
  variantId?: string;
  skuKey?: string;
  reliabilityTier: OracleReliabilityTier;
  marketName?: string;
  type: OraclePatternType;
  dimensions: Record<string, string>;
  metrics: OraclePatternMetrics;
  analysis: string;
  action: string;
  relatedProductId?: string;
  relatedProductName?: string;
}

export interface MarketTitan {
  marketId: string;
  marketName: string;
  totalRevenue: number;
  totalOrders: number;
  avgDailyRevenue: number;
  goldenFormula: OraclePattern | null;
  silentKiller: OraclePattern | null;
  topProduct: {
    productId: string;
    productName: string;
    avgSales: number;
    revenue: number;
  } | null;
  peakDay?: string;
  heroCategory?: string;
  strategicSummary: string;
}

export interface OracleSuiteInput {
  allSales: ProductSaleLog[];
  dailyInventory?: DailyInventory[];
  markets?: Market[];
  selectedMarketId?: string;
  products?: Product[];
  includeInactiveSkus?: boolean;
  maxInactiveDays?: number;
  referenceDate?: string; // YYYY-MM-DD
}

export interface OracleSuiteResult {
  patterns: OraclePattern[];
  marketTitans: MarketTitan[];
  analyzedSkuCount: number;
  verifiedCount: number;
  earlySignalCount: number;
  excludedInactiveSkuCount: number;
}

// ============================================================
// 🛠️ PURE HELPERS & CONSTANTS
// ============================================================

const DAY_NAMES_EN = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

const THAI_DAY_MAP: Readonly<Record<string, string>> = {
  Sunday: 'วันอาทิตย์',
  Monday: 'วันจันทร์',
  Tuesday: 'วันอังคาร',
  Wednesday: 'วันพุธ',
  Thursday: 'วันพฤหัสบดี',
  Friday: 'วันศุกร์',
  Saturday: 'วันเสาร์',
};

const THAI_HOLIDAY_MAP = new Map<string, string>(
  THAI_HOLIDAYS.map((h) => [h.date, h.name])
);

const VISIT_HALF_LIFE = 8;
const EB_SHRINKAGE_K = 4;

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

function toYMD(dateStr: string | undefined | null): string {
  if (!dateStr) return '';
  const trimmed = dateStr.trim();
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(trimmed);
  return match ? match[1] : trimmed.split('T')[0].split(' ')[0];
}

function parseUtcDate(ymd: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!match) return null;
  const dt = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function addDaysYmd(ymd: string, deltaDays: number): string {
  const dt = parseUtcDate(ymd);
  if (!dt) return '';
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function diffDaysYmd(laterYmd: string, earlierYmd: string): number {
  const a = parseUtcDate(laterYmd);
  const b = parseUtcDate(earlierYmd);
  if (!a || !b) return 0;
  return Math.round((a.getTime() - b.getTime()) / 86_400_000);
}

function normalizeWeather(raw: string | undefined | null): string | null {
  const w = (raw ?? '').trim().toLowerCase();
  if (!w || w === 'unknown') return null;
  if (w === 'stormy' || w.includes('storm') || w.includes('พายุ')) return 'storm';
  if (w === 'rainy' || w.includes('rain') || w.includes('ฝน')) return 'rain';
  if (w.includes('cloud') || w.includes('ครึ้ม') || w.includes('เมฆ')) return 'cloudy';
  if (w.includes('wind') || w.includes('ลม')) return 'wind';
  if (w.includes('cold') || w.includes('หนาว')) return 'cold';
  if (w.includes('sun') || w.includes('แดด') || w.includes('ร้อน')) return 'sunny';
  return null;
}

function makeSkuKey(productId: string, variantId?: string): string {
  return variantId ? `${productId}::${variantId}` : productId;
}

function getMonthPhase(ymd: string): string {
  const dt = parseUtcDate(ymd);
  if (!dt) return 'Normal Phase';
  const day = dt.getUTCDate();
  if (day >= 25) return 'Payday Phase';
  if (day <= 5) return 'Early Month';
  if (day >= 13 && day <= 17) return 'Mid-Month';
  return 'Normal Phase';
}

function getSeason(ymd: string): string {
  const dt = parseUtcDate(ymd);
  if (!dt) return 'Hot Season';
  const month = dt.getUTCMonth() + 1; // 1..12
  if (month >= 3 && month <= 5) return 'Hot Season';
  if (month >= 6 && month <= 10) return 'Rainy Season';
  return 'Cool Season';
}

function getHolidayContext(ymd: string): string | null {
  const name = THAI_HOLIDAY_MAP.get(ymd);
  if (name) {
    if (name.includes('สงกรานต์')) return 'Songkran Festival';
    if (name.includes('ปีใหม่') || name.includes('สิ้นปี')) return 'New Year Season';
    if (name.includes('วาเลนไทน์')) return 'Valentine Season';
    if (name.includes('ลอยกระทง')) return 'Loy Krathong';
    return 'Public Holiday Event';
  }
  const nextYmd = addDaysYmd(ymd, 1);
  if (nextYmd && THAI_HOLIDAY_MAP.has(nextYmd)) return 'Pre-Holiday Surge';
  const prevYmd = addDaysYmd(ymd, -1);
  if (prevYmd && THAI_HOLIDAY_MAP.has(prevYmd)) return 'Post-Holiday Dip';
  return null;
}

function getDayNameEn(ymd: string): string {
  const dt = parseUtcDate(ymd);
  if (!dt) return 'Saturday';
  return DAY_NAMES_EN[dt.getUTCDay()];
}

function percentile(values: number[], q: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = clamp(q, 0, 1) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

// ============================================================
// 📐 EXACT STATISTICAL ENGINE (Symmetric Beta, Weighted Welch, BH-FDR)
// ============================================================

function betaContinuedFraction(a: number, b: number, x: number): number {
  const MAX_ITER = 200;
  const EPS = 3e-12;
  const FPMIN = 1e-30;

  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;

  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let h = d;

  for (let m = 1; m <= MAX_ITER; m++) {
    const m2 = 2 * m;
    // Even step
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    h *= d * c;

    // Odd step
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;

    if (Math.abs(del - 1) < EPS) break;
  }

  return h;
}

/**
 * Regularized Incomplete Beta Function I_x(a, b) with symmetry reflection.
 * Uses exact log-space logGamma from statisticalUtils.
 */
export function incompleteBeta(a: number, b: number, x: number): number {
  if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(x)) return 1;
  if (a <= 0 || b <= 0) return 1;
  if (x <= 0) return 0;
  if (x >= 1) return 1;

  // Symmetry reflection for fast and accurate convergence
  if (x > (a + 1) / (a + b + 2)) {
    return clamp(1 - incompleteBeta(b, a, 1 - x), 0, 1);
  }

  const logBt =
    logGamma(a + b) -
    logGamma(a) -
    logGamma(b) +
    a * Math.log(x) +
    b * Math.log(1 - x);

  if (!Number.isFinite(logBt)) return 0;
  const bt = Math.exp(logBt);
  return clamp((bt * betaContinuedFraction(a, b, x)) / a, 0, 1);
}

interface WeightedGroupStats {
  mean: number;
  variance: number;
  nEff: number;
}

function computeWeightedGroupStats(
  values: number[],
  weights: number[]
): WeightedGroupStats {
  let wSum = 0;
  let wSqSum = 0;
  let wValSum = 0;

  for (let i = 0; i < values.length; i++) {
    const w = weights[i];
    const v = values[i];
    if (w > 0 && Number.isFinite(v)) {
      wSum += w;
      wSqSum += w * w;
      wValSum += w * v;
    }
  }

  if (wSum <= 0 || wSqSum <= 0) {
    return { mean: 0, variance: 0, nEff: 0 };
  }

  const mean = wValSum / wSum;
  const nEff = (wSum * wSum) / wSqSum;

  let sqDiffSum = 0;
  for (let i = 0; i < values.length; i++) {
    const w = weights[i];
    const v = values[i];
    if (w > 0 && Number.isFinite(v)) {
      const d = v - mean;
      sqDiffSum += w * d * d;
    }
  }

  const denom = wSum - wSqSum / wSum;
  const variance = denom > 1e-12 ? sqDiffSum / denom : 0;

  return {
    mean,
    variance: Number.isFinite(variance) && variance >= 0 ? variance : 0,
    nEff,
  };
}

export interface WeightedWelchResult {
  t: number;
  df: number;
  pValue: number;
  meanIn: number;
  meanOut: number;
  varIn: number;
  varOut: number;
  nEffIn: number;
  nEffOut: number;
  hedgesG: number;
}

/**
 * Visit-weighted Welch's T-Test using Kish effective sample size n_eff = (sum w)^2 / sum(w^2).
 */
export function weightedWelchTTest(
  inValues: number[],
  inWeights: number[],
  outValues: number[],
  outWeights: number[]
): WeightedWelchResult {
  const sIn = computeWeightedGroupStats(inValues, inWeights);
  const sOut = computeWeightedGroupStats(outValues, outWeights);

  const n1 = inValues.length;
  const n2 = outValues.length;

  const dfPooled = Math.max(1, n1 + n2 - 2);
  const pooledVar =
    ((Math.max(0, n1 - 1) * sIn.variance) + (Math.max(0, n2 - 1) * sOut.variance)) /
    dfPooled;
  const pooledSd = Math.sqrt(Math.max(0, pooledVar));
  const jFactor = dfPooled > 1 ? 1 - 3 / (4 * dfPooled - 1) : 1;
  const hedgesG =
    pooledSd > 1e-9
      ? ((sIn.mean - sOut.mean) / pooledSd) * jFactor
      : Math.abs(sIn.mean - sOut.mean) > 1e-6
        ? Math.sign(sIn.mean - sOut.mean) * 3
        : 0;

  if (n1 < 2 || n2 < 2 || sIn.nEff <= 1.05 || sOut.nEff <= 1.05) {
    return {
      t: 0,
      df: 1,
      pValue: 1,
      meanIn: sIn.mean,
      meanOut: sOut.mean,
      varIn: sIn.variance,
      varOut: sOut.variance,
      nEffIn: sIn.nEff,
      nEffOut: sOut.nEff,
      hedgesG,
    };
  }

  const se1Sq = sIn.variance / sIn.nEff;
  const se2Sq = sOut.variance / sOut.nEff;
  const seSq = se1Sq + se2Sq;

  if (seSq <= 1e-12) {
    const diff = sIn.mean - sOut.mean;
    if (Math.abs(diff) > 1e-6) {
      return {
        t: Math.sign(diff) * 50,
        df: Math.max(1, sIn.nEff + sOut.nEff - 2),
        pValue: 1e-6,
        meanIn: sIn.mean,
        meanOut: sOut.mean,
        varIn: sIn.variance,
        varOut: sOut.variance,
        nEffIn: sIn.nEff,
        nEffOut: sOut.nEff,
        hedgesG,
      };
    }
    return {
      t: 0,
      df: 1,
      pValue: 1,
      meanIn: sIn.mean,
      meanOut: sOut.mean,
      varIn: sIn.variance,
      varOut: sOut.variance,
      nEffIn: sIn.nEff,
      nEffOut: sOut.nEff,
      hedgesG: 0,
    };
  }

  const t = (sIn.mean - sOut.mean) / Math.sqrt(seSq);
  const dfNum = seSq * seSq;
  const dfDen =
    (se1Sq * se1Sq) / Math.max(1, sIn.nEff - 1) +
    (se2Sq * se2Sq) / Math.max(1, sOut.nEff - 1);
  const df = dfDen > 0 ? Math.max(1, dfNum / dfDen) : 1;

  const x = df / (df + t * t);
  const pValue = clamp(incompleteBeta(df / 2, 0.5, x), 0, 1);

  return {
    t,
    df,
    pValue,
    meanIn: sIn.mean,
    meanOut: sOut.mean,
    varIn: sIn.variance,
    varOut: sOut.variance,
    nEffIn: sIn.nEff,
    nEffOut: sOut.nEff,
    hedgesG,
  };
}

/**
 * Benjamini-Hochberg False Discovery Rate (FDR) adjustment.
 * Returns adjusted q-values preserving input order.
 */
export function applyBenjaminiHochberg(pValues: number[]): number[] {
  const m = pValues.length;
  if (m === 0) return [];

  const indexed = pValues.map((p, idx) => ({
    idx,
    p: Number.isFinite(p) ? clamp(p, 0, 1) : 1,
  }));

  indexed.sort((a, b) => a.p - b.p);

  const qSorted = new Array<number>(m);
  qSorted[m - 1] = clamp((indexed[m - 1].p * m) / m, 0, 1);
  for (let rankIdx = m - 2; rankIdx >= 0; rankIdx--) {
    const rawQ = (indexed[rankIdx].p * m) / (rankIdx + 1);
    qSorted[rankIdx] = clamp(Math.min(qSorted[rankIdx + 1], rawQ), 0, 1);
  }

  const qValues = new Array<number>(m);
  for (let rankIdx = 0; rankIdx < m; rankIdx++) {
    qValues[indexed[rankIdx].idx] = round4(qSorted[rankIdx]);
  }
  return qValues;
}

// ============================================================
// 🗣️ CLEAN THAI DIMENSION TRANSLATION (Zero "วันวัน" Typos)
// ============================================================

export function translateDim(key: string, value: string): string {
  if (key === 'day') {
    return THAI_DAY_MAP[value] || value;
  }
  if (key === 'market') {
    return `ตลาด${value.startsWith('ตลาด') ? value.slice(4) : ` ${value}`}`;
  }
  if (key === 'weather') {
    const m: Record<string, string> = {
      sunny: 'แดดจัด',
      cloudy: 'เมฆครึ้ม',
      rain: 'ฝนตก',
      storm: 'พายุ',
      wind: 'ลมแรง',
      cold: 'อากาศเย็น',
    };
    return `ช่วง${m[value.toLowerCase()] || value}`;
  }
  if (key === 'monthPhase') {
    const m: Record<string, string> = {
      'Payday Phase': 'ช่วงเงินเดือนออก (25-31)',
      'Early Month': 'ต้นเดือน (1-5)',
      'Mid-Month': 'กลางเดือน (13-17)',
      'Normal Phase': 'ช่วงกลางเดือนปกติ',
    };
    return m[value] || value;
  }
  if (key === 'holidayContext') {
    const m: Record<string, string> = {
      'Songkran Festival': 'เทศกาลสงกรานต์',
      'New Year Season': 'เทศกาลปีใหม่',
      'Valentine Season': 'เทศกาลวาเลนไทน์',
      'Loy Krathong': 'เทศกาลลอยกระทง',
      'Public Holiday Event': 'วันหยุดนักขัตฤกษ์',
      'Pre-Holiday Surge': 'ก่อนวันหยุดยาว',
      'Post-Holiday Dip': 'หลังวันหยุดยาว',
    };
    return m[value] || value;
  }
  if (key === 'visitGap') {
    const m: Record<string, string> = {
      'Weekly Regular': 'ไปขายสม่ำเสมอรายสัปดาห์',
      'Biweekly Gap': 'เว้นช่วง 9-16 วัน',
      'Return After Break': 'กลับมาขายหลังเว้นช่วง 17+ วัน',
    };
    return m[value] || value;
  }
  if (key === 'laggedMomentum') {
    const m: Record<string, string> = {
      'Prev Hot': 'รอบก่อนหน้าขายดีเกินปกติ',
      'Prev Cool': 'รอบก่อนหน้าขายแผ่วกว่าปกติ',
      'Prev Steady': 'รอบก่อนหน้ายอดขายทรงตัว',
    };
    return m[value] || value;
  }
  if (key === 'lineupBreadth') {
    const m: Record<string, string> = {
      'Focused Lineup': 'ลงเมนูกระชับ (≤6 รายการ)',
      'Balanced Lineup': 'ลงเมนูสมดุล (7-14 รายการ)',
      'Wide Lineup': 'ลงเมนูหลากหลาย (15+ รายการ)',
    };
    return m[value] || value;
  }
  if (key === 'season') {
    const m: Record<string, string> = {
      'Hot Season': 'ฤดูร้อน (มี.ค.-พ.ค.)',
      'Rainy Season': 'ฤดูฝน (มิ.ย.-ต.ค.)',
      'Cool Season': 'ฤดูหนาว (พ.ย.-ก.พ.)',
    };
    return m[value] || value;
  }
  return `${key}:${value}`;
}

// ============================================================
// 📊 VISIT-LEVEL SKU AGGREGATION & EX-ANTE FEATURE BUILDER
// ============================================================

interface SkuVisitRow {
  skuKey: string;
  productId: string;
  variantId?: string;
  variantName?: string;
  productName: string;
  category: string;
  marketId: string;
  marketName: string;
  date: string;
  qty: number;
  wasteQty: number;
  totalRevenue: number;
  totalCost: number;
  unitPrice: number;
  unitCost: number;
  unitMargin: number;
  weather: string | null;
  weight: number;
  dims: Record<string, string>;
}

interface AggregatedContext {
  skuVisits: Map<string, SkuVisitRow[]>;
  marketDayTotals: Map<string, number>;
  marketDaySkuCounts: Map<string, number>;
  marketWeekdayDominance: Map<string, number>;
  filteredSales: ProductSaleLog[];
}

function isExcludedMarketSale(
  sale: ProductSaleLog,
  consignmentMarketIds: Set<string>
): boolean {
  if (sale.marketId && consignmentMarketIds.has(sale.marketId)) return true;
  const marketName = (sale.marketName ?? '').trim();
  if (marketName.startsWith('ฝากขาย')) return true;
  if (marketName.includes('หมอลำ')) return true;
  if (!toYMD(sale.saleDate)) return true;
  return false;
}

function buildAggregatedContext(
  allSales: ProductSaleLog[],
  markets?: Market[],
  selectedMarketId?: string
): AggregatedContext {
  const consignmentIds = new Set(
    (markets ?? []).filter((m) => m.type === 'consignment').map((m) => m.id)
  );
  const marketNameById = new Map<string, string>(
    (markets ?? []).map((m) => [m.id, m.name])
  );

  const filteredSales = (allSales ?? []).filter((sale) => {
    if (isExcludedMarketSale(sale, consignmentIds)) return false;
    if (selectedMarketId && selectedMarketId.trim()) {
      const targetId = selectedMarketId.trim();
      const targetName = (marketNameById.get(targetId) ?? '').trim().toLowerCase();
      const saleMktName = (sale.marketName ?? '').trim().toLowerCase();
      if (sale.marketId !== targetId && (!targetName || saleMktName !== targetName)) {
        return false;
      }
    }
    return true;
  });

  // Market-day aggregates across ALL SKUs (ex-ante lineup count + market totals + fallback weather)
  const marketDaySkus = new Map<string, Set<string>>();
  const marketDayTotals = new Map<string, number>();
  const marketDayWeather = new Map<string, string>();
  const marketUniqueDates = new Map<string, Set<string>>();

  interface RawVisitAcc {
    skuKey: string;
    productId: string;
    variantId?: string;
    variantName?: string;
    productName: string;
    category: string;
    marketId: string;
    marketName: string;
    date: string;
    qty: number;
    wasteQty: number;
    totalRevenue: number;
    totalCost: number;
    priceSum: number;
    costSum: number;
    priceCount: number;
    weather: string | null;
  }

  const visitMap = new Map<string, RawVisitAcc>();

  for (const sale of filteredSales) {
    const date = toYMD(sale.saleDate);
    if (!date) continue;

    const marketId = (sale.marketId || sale.marketName || 'default').trim();
    const marketName = (
      marketNameById.get(marketId) ||
      sale.marketName ||
      marketId
    ).trim();
    const skuKey = makeSkuKey(sale.productId, sale.variantId);
    const displayName =
      sale.variantName && !sale.productName.includes(sale.variantName)
        ? `${sale.productName} - ${sale.variantName}`
        : sale.productName;

    const qty = Math.max(0, Number(sale.quantitySold) || 0);
    const wasteQty = Math.max(0, Number(sale.wasteQty) || 0);
    const totalRevenue = Math.max(0, Number(sale.totalRevenue) || 0);
    const totalCost = Math.max(0, Number(sale.totalCost) || 0);
    const pricePerUnit = Math.max(0, Number(sale.pricePerUnit) || 0);
    const costPerUnit = Math.max(0, Number(sale.costPerUnit) || 0);
    const weather = normalizeWeather(sale.weatherCondition);

    const mdKey = `${marketId}::${date}`;
    if (!marketDaySkus.has(mdKey)) marketDaySkus.set(mdKey, new Set());
    marketDaySkus.get(mdKey)!.add(skuKey);
    marketDayTotals.set(mdKey, (marketDayTotals.get(mdKey) ?? 0) + qty);
    if (weather && !marketDayWeather.has(mdKey)) {
      marketDayWeather.set(mdKey, weather);
    }

    if (!marketUniqueDates.has(marketId)) marketUniqueDates.set(marketId, new Set());
    marketUniqueDates.get(marketId)!.add(date);

    const visitKey = `${skuKey}::${marketId}::${date}`;
    const existing = visitMap.get(visitKey);
    if (existing) {
      existing.qty += qty;
      existing.wasteQty += wasteQty;
      existing.totalRevenue += totalRevenue;
      existing.totalCost += totalCost;
      if (pricePerUnit > 0) {
        existing.priceSum += pricePerUnit;
        existing.costSum += costPerUnit;
        existing.priceCount += 1;
      }
      if (!existing.weather && weather) existing.weather = weather;
    } else {
      visitMap.set(visitKey, {
        skuKey,
        productId: sale.productId,
        variantId: sale.variantId,
        variantName: sale.variantName,
        productName: displayName,
        category: sale.category || '',
        marketId,
        marketName,
        date,
        qty,
        wasteQty,
        totalRevenue,
        totalCost,
        priceSum: pricePerUnit > 0 ? pricePerUnit : 0,
        costSum: pricePerUnit > 0 ? costPerUnit : 0,
        priceCount: pricePerUnit > 0 ? 1 : 0,
        weather,
      });
    }
  }

  // Compute weekday dominance per market (< 85% allows including `day` dimension)
  const marketWeekdayDominance = new Map<string, number>();
  for (const [marketId, dateSet] of marketUniqueDates.entries()) {
    const counts = new Map<string, number>();
    for (const d of dateSet) {
      const dow = getDayNameEn(d);
      counts.set(dow, (counts.get(dow) ?? 0) + 1);
    }
    let maxCount = 0;
    for (const c of counts.values()) {
      if (c > maxCount) maxCount = c;
    }
    marketWeekdayDominance.set(
      marketId,
      dateSet.size > 0 ? maxCount / dateSet.size : 1
    );
  }

  const marketDaySkuCounts = new Map<string, number>();
  for (const [mdKey, skuSet] of marketDaySkus.entries()) {
    marketDaySkuCounts.set(mdKey, skuSet.size);
  }

  // Group visits by SKU, sort chronologically, and engineer 8 Zero-Leakage Ex-Ante dims
  const groupedBySku = new Map<string, RawVisitAcc[]>();
  for (const acc of visitMap.values()) {
    if (acc.qty <= 0 && acc.wasteQty <= 0) continue;
    if (!groupedBySku.has(acc.skuKey)) groupedBySku.set(acc.skuKey, []);
    groupedBySku.get(acc.skuKey)!.push(acc);
  }

  const skuVisits = new Map<string, SkuVisitRow[]>();

  for (const [skuKey, rawRows] of groupedBySku.entries()) {
    rawRows.sort((a, b) => {
      const cmp = a.date.localeCompare(b.date);
      return cmp !== 0 ? cmp : a.marketId.localeCompare(b.marketId);
    });

    const totalN = rawRows.length;
    const lastDateByMarket = new Map<string, string>();
    const rows: SkuVisitRow[] = [];

    for (let idx = 0; idx < totalN; idx++) {
      const r = rawRows[idx];
      const visitAge = totalN - 1 - idx;
      const weight = Math.pow(0.5, visitAge / VISIT_HALF_LIFE);

      const mdKey = `${r.marketId}::${r.date}`;
      const weather = r.weather ?? marketDayWeather.get(mdKey) ?? null;
      const skuCountOnDay = marketDaySkuCounts.get(mdKey) ?? 1;
      const dominance = marketWeekdayDominance.get(r.marketId) ?? 1;

      const dims: Record<string, string> = {};
      // 1. market (+ day ONLY if market doesn't sell on a fixed single weekday < 85%)
      dims.market = r.marketName;
      if (dominance < 0.85) {
        dims.day = getDayNameEn(r.date);
      }

      // 2. weather (normalized)
      if (weather) {
        dims.weather = weather;
      }

      // 3. monthPhase
      dims.monthPhase = getMonthPhase(r.date);

      // 4. holidayContext (only when non-normal holiday/pre/post)
      const holidayCtx = getHolidayContext(r.date);
      if (holidayCtx) {
        dims.holidayContext = holidayCtx;
      }

      // 5. visitGap (days since previous visit of THIS SKU in THIS SAME market)
      const prevMarketDate = lastDateByMarket.get(r.marketId);
      if (prevMarketDate) {
        const gapDays = diffDaysYmd(r.date, prevMarketDate);
        if (gapDays <= 8) dims.visitGap = 'Weekly Regular';
        else if (gapDays <= 16) dims.visitGap = 'Biweekly Gap';
        else dims.visitGap = 'Return After Break';
      }
      lastDateByMarket.set(r.marketId, r.date);

      // 6. laggedMomentum (100% LAGGED: qty[t-1] vs mean of qty[t-5..t-2])
      if (idx >= 2) {
        const prevQty = rawRows[idx - 1].qty;
        const priorStart = Math.max(0, idx - 5);
        const priorSlice = rawRows.slice(priorStart, idx - 1);
        const priorAvg =
          priorSlice.length > 0
            ? priorSlice.reduce((s, item) => s + item.qty, 0) / priorSlice.length
            : 0;
        if (priorAvg > 0) {
          const ratio = prevQty / priorAvg;
          if (ratio > 1.2) dims.laggedMomentum = 'Prev Hot';
          else if (ratio < 0.8) dims.laggedMomentum = 'Prev Cool';
          else dims.laggedMomentum = 'Prev Steady';
        }
      }

      // 7. lineupBreadth (ex-ante SKU count brought to that market)
      if (skuCountOnDay <= 6) dims.lineupBreadth = 'Focused Lineup';
      else if (skuCountOnDay <= 14) dims.lineupBreadth = 'Balanced Lineup';
      else dims.lineupBreadth = 'Wide Lineup';

      // 8. season
      dims.season = getSeason(r.date);

      const unitPrice =
        r.qty > 0 && r.totalRevenue > 0
          ? r.totalRevenue / r.qty
          : r.priceCount > 0
            ? r.priceSum / r.priceCount
            : 0;
      const unitCost =
        r.qty > 0 && r.totalCost > 0
          ? r.totalCost / r.qty
          : r.priceCount > 0
            ? r.costSum / r.priceCount
            : 0;
      const unitMargin = Math.max(0, unitPrice - unitCost);

      rows.push({
        skuKey: r.skuKey,
        productId: r.productId,
        variantId: r.variantId,
        variantName: r.variantName,
        productName: r.productName,
        category: r.category,
        marketId: r.marketId,
        marketName: r.marketName,
        date: r.date,
        qty: r.qty,
        wasteQty: r.wasteQty,
        totalRevenue: r.totalRevenue,
        totalCost: r.totalCost,
        unitPrice,
        unitCost,
        unitMargin,
        weather,
        weight,
        dims,
      });
    }

    skuVisits.set(skuKey, rows);
  }

  return {
    skuVisits,
    marketDayTotals,
    marketDaySkuCounts,
    marketWeekdayDominance,
    filteredSales,
  };
}

// ============================================================
// 🔍 MINER 1: EX-ANTE PATTERN MINER (Weighted Welch + BH-FDR + Subsumption)
// ============================================================

interface CandidateHypothesis {
  key: string;
  criteria: Record<string, string>;
  dimCount: number;
  indices: number[];
  indexSet: Set<number>;
  occurrence: number;
  avgIn: number;
  avgOut: number;
  rawLift: number;
  shrunkLift: number;
  hedgesG: number;
  pValue: number;
  qValue: number;
  tStat: number;
  bahtImpactPerVisit: number;
}

function mineSkuExAntePatterns(
  rows: SkuVisitRow[],
  topN = 5
): OraclePattern[] {
  const totalVisits = rows.length;
  if (totalVisits < 6) return [];

  const first = rows[0];
  const avgUnitMargin =
    rows.reduce((sum, r) => sum + r.unitMargin, 0) / totalVisits;

  // Build 1D candidates
  const singleMap = new Map<string, { criteria: Record<string, string>; indices: number[] }>();
  for (let i = 0; i < totalVisits; i++) {
    const dims = rows[i].dims;
    for (const [k, v] of Object.entries(dims)) {
      const cKey = `${k}=${v}`;
      let entry = singleMap.get(cKey);
      if (!entry) {
        entry = { criteria: { [k]: v }, indices: [] };
        singleMap.set(cKey, entry);
      }
      entry.indices.push(i);
    }
  }

  // Keep valid 1D candidates: occurrence >= 3 and out-group >= 2
  const validSingles = Array.from(singleMap.entries()).filter(
    ([, e]) => e.indices.length >= 3 && totalVisits - e.indices.length >= 2
  );

  // Build 2D pairs from valid 1D candidates (skip identical index sets to parent)
  const rawHypotheses: Array<{
    key: string;
    criteria: Record<string, string>;
    dimCount: number;
    indices: number[];
  }> = [];

  const singleIndexSets = new Map<string, Set<number>>();
  for (const [cKey, entry] of validSingles) {
    singleIndexSets.set(cKey, new Set(entry.indices));
    rawHypotheses.push({
      key: cKey,
      criteria: entry.criteria,
      dimCount: 1,
      indices: entry.indices,
    });
  }

  for (let i = 0; i < validSingles.length; i++) {
    const [keyA, entryA] = validSingles[i];
    const dimA = Object.keys(entryA.criteria)[0];
    const setA = singleIndexSets.get(keyA)!;

    for (let j = i + 1; j < validSingles.length; j++) {
      const [keyB, entryB] = validSingles[j];
      const dimB = Object.keys(entryB.criteria)[0];
      if (dimA === dimB) continue;

      const intersection: number[] = [];
      for (const idx of entryB.indices) {
        if (setA.has(idx)) intersection.push(idx);
      }

      if (intersection.length < 3 || totalVisits - intersection.length < 2) {
        continue;
      }
      // Skip 2D pair that has identical membership to either 1D parent
      if (
        intersection.length === entryA.indices.length ||
        intersection.length === entryB.indices.length
      ) {
        continue;
      }

      const sortedKeys = [keyA, keyB].sort();
      rawHypotheses.push({
        key: `${sortedKeys[0]}&${sortedKeys[1]}`,
        criteria: { ...entryA.criteria, ...entryB.criteria },
        dimCount: 2,
        indices: intersection,
      });
    }
  }

  if (rawHypotheses.length === 0) return [];

  // Evaluate Weighted Welch T-Test on every hypothesis
  const evaluated: CandidateHypothesis[] = rawHypotheses.map((h) => {
    const indexSet = new Set(h.indices);
    const inVals: number[] = [];
    const inWeights: number[] = [];
    const outVals: number[] = [];
    const outWeights: number[] = [];

    for (let i = 0; i < totalVisits; i++) {
      if (indexSet.has(i)) {
        inVals.push(rows[i].qty);
        inWeights.push(rows[i].weight);
      } else {
        outVals.push(rows[i].qty);
        outWeights.push(rows[i].weight);
      }
    }

    const welch = weightedWelchTTest(inVals, inWeights, outVals, outWeights);
    const safeBase = welch.meanOut > 0 ? welch.meanOut : 0.1;
    const rawLift = (welch.meanIn - welch.meanOut) / safeBase;
    const nIn = inVals.length;
    const shrunkLift = (nIn / (nIn + EB_SHRINKAGE_K)) * rawLift;
    const bahtImpactPerVisit = round2((welch.meanIn - welch.meanOut) * avgUnitMargin);

    return {
      key: h.key,
      criteria: h.criteria,
      dimCount: h.dimCount,
      indices: h.indices,
      indexSet,
      occurrence: nIn,
      avgIn: welch.meanIn,
      avgOut: welch.meanOut,
      rawLift,
      shrunkLift,
      hedgesG: welch.hedgesG,
      pValue: welch.pValue,
      qValue: 1,
      tStat: welch.t,
      bahtImpactPerVisit,
    };
  });

  // Benjamini-Hochberg FDR across ALL hypotheses tested for this SKU
  const qValues = applyBenjaminiHochberg(evaluated.map((e) => e.pValue));
  for (let i = 0; i < evaluated.length; i++) {
    evaluated[i].qValue = qValues[i];
  }

  // Classify surviving candidates into verified vs early_signal
  interface SurvivingCandidate {
    cand: CandidateHypothesis;
    tier: OracleReliabilityTier;
  }

  const survivors: SurvivingCandidate[] = [];

  for (const cand of evaluated) {
    const absDiff = Math.abs(cand.avgIn - cand.avgOut);
    const absShrunk = Math.abs(cand.shrunkLift);
    const absG = Math.abs(cand.hedgesG);

    const isVerified =
      cand.occurrence >= 4 &&
      cand.qValue <= 0.1 &&
      absShrunk >= 0.18 &&
      absG >= 0.45 &&
      absDiff >= 1.0;

    if (isVerified) {
      survivors.push({ cand, tier: 'verified' });
      continue;
    }

    const isEarlySignal =
      cand.occurrence >= 3 &&
      cand.pValue <= 0.1 &&
      absShrunk >= 0.2 &&
      absG >= 0.4 &&
      absDiff >= 1.0;

    if (isEarlySignal) {
      survivors.push({ cand, tier: 'early_signal' });
    }
  }

  if (survivors.length === 0) return [];

  // Subsumption Pruning: drop 2D pairs that don't add meaningful signal over a surviving 1D parent
  const surviving1D = survivors.filter((s) => s.cand.dimCount === 1);
  const pruned = survivors.filter((item) => {
    if (item.cand.dimCount === 1) return true;

    const pairKeys = Object.entries(item.cand.criteria);
    for (const parent of surviving1D) {
      const [pDim, pVal] = Object.entries(parent.cand.criteria)[0];
      const matchesParent = pairKeys.some(([k, v]) => k === pDim && v === pVal);
      if (!matchesParent) continue;

      const sameDirection =
        Math.sign(parent.cand.shrunkLift) === Math.sign(item.cand.shrunkLift);
      if (!sameDirection) continue;

      const incrementalLift =
        Math.abs(item.cand.shrunkLift) - Math.abs(parent.cand.shrunkLift);
      const nearlySameVisits =
        Math.abs(parent.cand.occurrence - item.cand.occurrence) <= 1;

      if (nearlySameVisits || incrementalLift < 0.1) {
        return false;
      }
    }
    return true;
  });

  // Sort: verified first, then |bahtImpactPerVisit|, then |shrunkLift|
  pruned.sort((a, b) => {
    if (a.tier !== b.tier) return a.tier === 'verified' ? -1 : 1;
    const bahtDiff =
      Math.abs(b.cand.bahtImpactPerVisit) - Math.abs(a.cand.bahtImpactPerVisit);
    if (Math.abs(bahtDiff) > 0.01) return bahtDiff;
    return Math.abs(b.cand.shrunkLift) - Math.abs(a.cand.shrunkLift);
  });

  // Deduplicate overlapping same-direction patterns with identical visit sets
  const finalSelected: SurvivingCandidate[] = [];
  for (const item of pruned) {
    const isDup = finalSelected.some((kept) => {
      if (Math.sign(kept.cand.shrunkLift) !== Math.sign(item.cand.shrunkLift)) {
        return false;
      }
      if (kept.cand.occurrence !== item.cand.occurrence) return false;
      return item.cand.indices.every((idx) => kept.cand.indexSet.has(idx));
    });
    if (!isDup) finalSelected.push(item);
  }

  return finalSelected.slice(0, topN).map(({ cand, tier }) => {
    const type: OraclePatternType =
      cand.shrunkLift < 0
        ? 'SILENT_KILLER'
        : cand.shrunkLift >= 0.3 && tier === 'verified'
          ? 'PERFECT_STORM'
          : 'OPPORTUNITY';

    const conditionParts = Object.entries(cand.criteria).map(([k, v]) =>
      translateDim(k, v)
    );
    const conditionText = conditionParts.join(' + ');
    const pctText = Math.round(Math.abs(cand.shrunkLift) * 100);
    const confidence = round2(clamp((1 - cand.pValue) * 100, 0, 99.9));
    const marketName = cand.criteria.market;

    let analysis: string;
    let action: string;

    if (type === 'PERFECT_STORM') {
      analysis = `🎯 **จังหวะทำเงิน** — **'${first.productName}'** ขายดีขึ้นจริง +${pctText}% เมื่อเกิด **${conditionText}** (เฉลี่ย ${cand.avgIn.toFixed(1)} vs ปกติ ${cand.avgOut.toFixed(1)} ชิ้น จาก ${cand.occurrence}/${totalVisits} รอบ)`;
      action = `📣 **เพิ่มกำลังผลิตช่วงนี้** — เตรียม **'${first.productName}'** เพิ่มราว +${pctText}% เมื่อตรงกับ **${conditionText}** เพื่อเก็บกำไรเต็มเม็ดเต็มหน่วย`;
    } else if (type === 'SILENT_KILLER') {
      analysis = `⚠️ **สัญญาณยอดแผ่ว** — **'${first.productName}'** ยอดขายลดลง -${pctText}% เมื่อเกิด **${conditionText}** (เฉลี่ย ${cand.avgIn.toFixed(1)} vs ปกติ ${cand.avgOut.toFixed(1)} ชิ้น จาก ${cand.occurrence}/${totalVisits} รอบ)`;
      action = `🔄 **ลดจำนวนผลิตล่วงหน้า** — ปรับลดสต็อก **'${first.productName}'** ลงราว ${pctText}% ในรอบ **${conditionText}** เพื่อกันของเหลือทิ้ง`;
    } else {
      analysis = `💡 **โอกาสเพิ่มยอด** — **'${first.productName}'** มีแนวโน้มขายดีขึ้น +${pctText}% เมื่อเกิด **${conditionText}** (${cand.occurrence}/${totalVisits} รอบ)`;
      action = `🧪 **เตรียมเผื่อเล็กน้อย** — ทดลองเพิ่มสต็อก **'${first.productName}'** อีกราว ${Math.min(30, Math.max(10, pctText))}% ในรอบ **${conditionText}**`;
    }

    return {
      id: `oracle-v3-${first.skuKey}-${cand.key}`,
      productId: first.productId,
      productName: first.productName,
      ...(first.variantId ? { variantId: first.variantId } : {}),
      skuKey: first.skuKey,
      reliabilityTier: tier,
      ...(marketName ? { marketName } : {}),
      type,
      dimensions: cand.criteria,
      metrics: {
        occurrence: cand.occurrence,
        totalVisits,
        avgSales: round2(cand.avgIn),
        baseSales: round2(cand.avgOut),
        lift: round4(cand.rawLift),
        shrunkLift: round4(cand.shrunkLift),
        hedgesG: round4(cand.hedgesG),
        pValue: round4(cand.pValue),
        qValue: round4(cand.qValue),
        confidence,
        significance: round2(cand.tStat),
        bahtImpactPerVisit: cand.bahtImpactPerVisit,
      },
      analysis,
      action,
    };
  });
}

// ============================================================
// 💰 MINER 2 & 3: SOLD_OUT_GOLDMINE & WASTE_TRAP
// ============================================================

function buildInventoryLookup(
  dailyInventory?: DailyInventory[]
): Map<string, { toShopQty: number; soldQty: number; unsoldShop: number }> {
  const map = new Map<
    string,
    { toShopQty: number; soldQty: number; unsoldShop: number }
  >();
  for (const inv of dailyInventory ?? []) {
    const date = toYMD(inv.businessDate);
    if (!date) continue;
    const skuKey = makeSkuKey(inv.productId, inv.variantId);
    const mkt = (inv.marketId || 'any').trim();
    const key = `${skuKey}::${mkt}::${date}`;
    const anyKey = `${skuKey}::any::${date}`;

    const toShopQty = Math.max(0, Number(inv.toShopQty) || 0);
    const soldQty = Math.max(0, Number(inv.soldQty) || 0);
    const unsoldShop = Math.max(0, Number(inv.unsoldShop) || 0);

    for (const k of mkt === 'any' ? [anyKey] : [key, anyKey]) {
      const prev = map.get(k);
      if (prev) {
        prev.toShopQty += toShopQty;
        prev.soldQty += soldQty;
        prev.unsoldShop += unsoldShop;
      } else {
        map.set(k, { toShopQty, soldQty, unsoldShop });
      }
    }
  }
  return map;
}

function mineStockAndWastePatterns(
  skuVisits: Map<string, SkuVisitRow[]>,
  dailyInventory?: DailyInventory[]
): OraclePattern[] {
  const invMap = buildInventoryLookup(dailyInventory);
  const patterns: OraclePattern[] = [];

  for (const rows of skuVisits.values()) {
    if (rows.length < 3) continue;

    // Group visits of this SKU by market
    const byMarket = new Map<string, SkuVisitRow[]>();
    for (const r of rows) {
      if (!byMarket.has(r.marketId)) byMarket.set(r.marketId, []);
      byMarket.get(r.marketId)!.push(r);
    }

    for (const marketRows of byMarket.values()) {
      if (marketRows.length < 3) continue;
      const first = marketRows[0];
      const marketP75 = percentile(
        marketRows.map((r) => r.qty),
        0.75
      );

      interface EnrichedRow {
        row: SkuVisitRow;
        isInvSoldOut: boolean;
        isSoldOut: boolean;
        effectiveWaste: number;
        effectivePrepared: number;
      }

      const enriched: EnrichedRow[] = marketRows.map((r) => {
        const inv =
          invMap.get(`${r.skuKey}::${r.marketId}::${r.date}`) ??
          invMap.get(`${r.skuKey}::any::${r.date}`);

        const isInvSoldOut = Boolean(
          inv && inv.toShopQty > 0 && r.qty >= inv.toShopQty && r.wasteQty === 0
        );
        const isFallbackSoldOut =
          !inv && r.wasteQty === 0 && r.qty > 0 && r.qty >= marketP75;
        const isSoldOut = isInvSoldOut || isFallbackSoldOut;

        const effectiveWaste = Math.max(r.wasteQty, inv ? inv.unsoldShop : 0);
        const effectivePrepared =
          inv && inv.toShopQty > 0 ? inv.toShopQty : r.qty + effectiveWaste;

        return {
          row: r,
          isInvSoldOut,
          isSoldOut,
          effectiveWaste,
          effectivePrepared,
        };
      });

      // Helper to evaluate a slice for SOLD_OUT_GOLDMINE & WASTE_TRAP
      const evaluateSlice = (
        slice: EnrichedRow[],
        dims: Record<string, string>,
        sliceSuffix: string
      ): { goldmine: OraclePattern | null; wasteTrap: OraclePattern | null } => {
        const sliceLen = slice.length;
        if (sliceLen < 3) return { goldmine: null, wasteTrap: null };

        const avgQty = slice.reduce((s, e) => s + e.row.qty, 0) / sliceLen;
        const avgMargin =
          slice.reduce((s, e) => s + e.row.unitMargin, 0) / sliceLen;
        const avgCost = slice.reduce((s, e) => s + e.row.unitCost, 0) / sliceLen;
        const condText = Object.entries(dims)
          .map(([k, v]) => translateDim(k, v))
          .join(' + ');

        // --- SOLD_OUT_GOLDMINE ---
        let goldmine: OraclePattern | null = null;
        const soldOutCount = slice.filter((e) => e.isSoldOut).length;
        const invSoldOutCount = slice.filter((e) => e.isInvSoldOut).length;
        const soldOutRate = soldOutCount / sliceLen;

        if (soldOutCount >= 3 && soldOutRate >= 0.6) {
          const isVerified =
            (invSoldOutCount >= 4 && soldOutRate >= 0.65) ||
            (soldOutCount >= 5 && soldOutRate >= 0.7);
          const tier: OracleReliabilityTier = isVerified ? 'verified' : 'early_signal';
          const bahtImpact = round2(avgQty * 0.18 * avgMargin);
          const extraUnits = Math.max(1, Math.round(avgQty * 0.18));

          goldmine = {
            id: `soldout-v3-${first.skuKey}-${first.marketId}-${sliceSuffix}`,
            productId: first.productId,
            productName: first.productName,
            ...(first.variantId ? { variantId: first.variantId } : {}),
            skuKey: first.skuKey,
            reliabilityTier: tier,
            marketName: first.marketName,
            type: 'SOLD_OUT_GOLDMINE',
            dimensions: dims,
            metrics: {
              occurrence: soldOutCount,
              totalVisits: sliceLen,
              avgSales: round2(avgQty),
              baseSales: round2(avgQty),
              lift: 0.18,
              shrunkLift: 0.18,
              confidence: round2(soldOutRate * 100),
              significance: round2(soldOutCount),
              soldOutRate: round4(soldOutRate),
              bahtImpactPerVisit: bahtImpact,
            },
            analysis: `🔥 **ขุมทรัพย์ขายหมดเกลี้ยง** — **'${first.productName}'** ขายหมดเกลี้ยง ${soldOutCount}/${sliceLen} รอบ (${Math.round(soldOutRate * 100)}%) ที่ **${condText}** โอกาสเสียยอดเพราะของหมดสูง`,
            action: `➕ **ลองเติมเพิ่ม +${extraUnits} ชิ้น/รอบ** — ขยับสต็อก **'${first.productName}'** ขึ้นอีกเล็กน้อยที่ **${condText}** คาดเพิ่มกำไรราว +฿${Math.round(bahtImpact)}/รอบ`,
          };
        }

        // --- WASTE_TRAP ---
        let wasteTrap: OraclePattern | null = null;
        const wasteVisits = slice.filter((e) => e.effectiveWaste > 0).length;
        const totalWaste = slice.reduce((s, e) => s + e.effectiveWaste, 0);
        const totalPrepared = slice.reduce((s, e) => s + e.effectivePrepared, 0);
        const wasteRate = totalPrepared > 0 ? totalWaste / totalPrepared : 0;
        const avgWasteQty = totalWaste / sliceLen;
        const avgWasteCost = avgWasteQty * avgCost;

        if (wasteVisits >= 3 && (wasteRate >= 0.12 || avgWasteCost >= 15)) {
          const isVerified = wasteVisits >= 4 && wasteRate >= 0.15;
          const tier: OracleReliabilityTier = isVerified ? 'verified' : 'early_signal';
          const bahtImpact = -round2(avgWasteQty * avgCost);
          const trimUnits = Math.max(1, Math.round(avgWasteQty * 0.8));

          wasteTrap = {
            id: `waste-v3-${first.skuKey}-${first.marketId}-${sliceSuffix}`,
            productId: first.productId,
            productName: first.productName,
            ...(first.variantId ? { variantId: first.variantId } : {}),
            skuKey: first.skuKey,
            reliabilityTier: tier,
            marketName: first.marketName,
            type: 'WASTE_TRAP',
            dimensions: dims,
            metrics: {
              occurrence: wasteVisits,
              totalVisits: sliceLen,
              avgSales: round2(avgQty),
              baseSales: round2(avgQty + avgWasteQty),
              lift: -round4(wasteRate),
              shrunkLift: -round4(wasteRate),
              confidence: round2(clamp((wasteVisits / sliceLen) * 100, 0, 100)),
              significance: round2(wasteVisits),
              wasteRate: round4(wasteRate),
              bahtImpactPerVisit: bahtImpact,
            },
            analysis: `🗑️ **จุดรั่วไหลของเหลือทิ้ง** — **'${first.productName}'** มีของเหลือทิ้ง ${wasteVisits}/${sliceLen} รอบ (เฉลี่ย ${avgWasteQty.toFixed(1)} ชิ้น/รอบ หรือ ${Math.round(wasteRate * 100)}%) ที่ **${condText}**`,
            action: `✂️ **ปรับลดลง -${trimUnits} ชิ้น/รอบ** — ลดกำลังผลิต **'${first.productName}'** ที่ **${condText}** ช่วยประหยัดต้นทุนทิ้งราว ฿${Math.round(Math.abs(bahtImpact))}/รอบ`,
          };
        }

        return { goldmine, wasteTrap };
      };

      // Base level: (SKU × market)
      const baseDims = { market: first.marketName };
      const baseEval = evaluateSlice(enriched, baseDims, 'base');
      if (baseEval.goldmine) patterns.push(baseEval.goldmine);
      if (baseEval.wasteTrap) patterns.push(baseEval.wasteTrap);

      // Sub-levels: (SKU × market × weather) and (SKU × market × monthPhase)
      const subGroups = new Map<
        string,
        { dims: Record<string, string>; items: EnrichedRow[] }
      >();
      for (const item of enriched) {
        if (item.row.weather) {
          const k = `weather=${item.row.weather}`;
          if (!subGroups.has(k)) {
            subGroups.set(k, {
              dims: { market: first.marketName, weather: item.row.weather },
              items: [],
            });
          }
          subGroups.get(k)!.items.push(item);
        }
        const phase = item.row.dims.monthPhase;
        if (phase) {
          const k = `monthPhase=${phase}`;
          if (!subGroups.has(k)) {
            subGroups.set(k, {
              dims: { market: first.marketName, monthPhase: phase },
              items: [],
            });
          }
          subGroups.get(k)!.items.push(item);
        }
      }

      for (const [subKey, sub] of subGroups.entries()) {
        // Skip sub-slice identical in size to base market slice
        if (sub.items.length === enriched.length) continue;
        const subEval = evaluateSlice(sub.items, sub.dims, subKey);

        if (subEval.goldmine) {
          const baseRate = baseEval.goldmine?.metrics.soldOutRate ?? 0;
          const subRate = subEval.goldmine.metrics.soldOutRate ?? 0;
          if (!baseEval.goldmine || subRate >= baseRate + 0.1) {
            patterns.push(subEval.goldmine);
          }
        }

        if (subEval.wasteTrap) {
          const baseRate = baseEval.wasteTrap?.metrics.wasteRate ?? 0;
          const subRate = subEval.wasteTrap.metrics.wasteRate ?? 0;
          if (!baseEval.wasteTrap || subRate >= baseRate + 0.08) {
            patterns.push(subEval.wasteTrap);
          }
        }
      }
    }
  }

  return patterns;
}

// ============================================================
// 💑 MINER 4: COMBO v3 (Leave-Pair-Out Residual Correlation)
// ============================================================

function pearsonCorrelation(x: number[], y: number[]): number | null {
  const n = x.length;
  if (n !== y.length || n < 2) return null;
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
  if (varX <= 1e-12 || varY <= 1e-12) return null;
  const r = clamp(cov / Math.sqrt(varX * varY), -1, 1);
  return Number.isFinite(r) ? r : null;
}

export function runComboV3(
  allSales: ProductSaleLog[],
  markets?: Market[],
  eligibleSkuKeys?: Set<string> | null
): OraclePattern[] {
  const MIN_COMMON = 8;
  const consignmentIds = new Set(
    (markets ?? []).filter((m) => m.type === 'consignment').map((m) => m.id)
  );

  const skuGroupQty = new Map<string, Map<string, number>>();
  const skuMeta = new Map<
    string,
    { productId: string; variantId?: string; name: string; marginSum: number; marginCount: number }
  >();
  const groupTotals = new Map<string, number>();

  for (const sale of allSales ?? []) {
    if (isExcludedMarketSale(sale, consignmentIds)) continue;
    const date = toYMD(sale.saleDate);
    if (!date) continue;

    const skuKey = makeSkuKey(sale.productId, sale.variantId);
    const saleWithReceipt = sale as ProductSaleLog & { receiptId?: string };
    const marketKey = (sale.marketId || sale.marketName || 'default').trim();
    const groupKey = saleWithReceipt.receiptId || `${marketKey}::${date}`;
    const qty = Math.max(0, Number(sale.quantitySold) || 0);
    if (qty <= 0) continue;

    if (!skuGroupQty.has(skuKey)) {
      skuGroupQty.set(skuKey, new Map());
      const displayName =
        sale.variantName && !sale.productName.includes(sale.variantName)
          ? `${sale.productName} - ${sale.variantName}`
          : sale.productName;
      skuMeta.set(skuKey, {
        productId: sale.productId,
        variantId: sale.variantId,
        name: displayName,
        marginSum: 0,
        marginCount: 0,
      });
    }

    const dm = skuGroupQty.get(skuKey)!;
    dm.set(groupKey, (dm.get(groupKey) ?? 0) + qty);
    groupTotals.set(groupKey, (groupTotals.get(groupKey) ?? 0) + qty);

    const price = Number(sale.pricePerUnit) || (qty > 0 ? (Number(sale.totalRevenue) || 0) / qty : 0);
    const cost = Number(sale.costPerUnit) || (qty > 0 ? (Number(sale.totalCost) || 0) / qty : 0);
    const meta = skuMeta.get(skuKey)!;
    meta.marginSum += Math.max(0, price - cost);
    meta.marginCount += 1;
  }

  const keys = Array.from(skuGroupQty.keys());
  const patterns: OraclePattern[] = [];

  for (let i = 0; i < keys.length; i++) {
    const idA = keys[i];
    if (eligibleSkuKeys && !eligibleSkuKeys.has(idA)) continue;

    for (let j = i + 1; j < keys.length; j++) {
      const idB = keys[j];
      if (eligibleSkuKeys && !eligibleSkuKeys.has(idB)) continue;
      const mapA = skuGroupQty.get(idA)!;
      const mapB = skuGroupQty.get(idB)!;

      // Pairwise complete observations ONLY (no zero-padding!)
      const commonKeys = Array.from(mapA.keys()).filter((k) => mapB.has(k));
      if (commonKeys.length < MIN_COMMON) continue;

      const qtyA = commonKeys.map((k) => mapA.get(k) ?? 0);
      const qtyB = commonKeys.map((k) => mapB.get(k) ?? 0);

      // Leave-Pair-Out Market Traffic Baseline
      const rest = commonKeys.map((k, idx) =>
        Math.max(0, (groupTotals.get(k) ?? 0) - qtyA[idx] - qtyB[idx])
      );
      const sumRest = rest.reduce((a, b) => a + b, 0);
      const traffic =
        sumRest > 0 ? rest : commonKeys.map((k) => groupTotals.get(k) ?? 0);
      const sumTraffic = traffic.reduce((a, b) => a + b, 0);

      let resA: number[];
      let resB: number[];
      if (sumTraffic > 0) {
        const ratioA = qtyA.reduce((a, b) => a + b, 0) / sumTraffic;
        const ratioB = qtyB.reduce((a, b) => a + b, 0) / sumTraffic;
        resA = qtyA.map((q, idx) => q - ratioA * traffic[idx]);
        resB = qtyB.map((q, idx) => q - ratioB * traffic[idx]);
      } else {
        resA = qtyA;
        resB = qtyB;
      }

      const corr = pearsonCorrelation(resA, resB);
      if (corr === null || Math.abs(corr) < 0.45) continue;

      const metaA = skuMeta.get(idA)!;
      const metaB = skuMeta.get(idB)!;
      const avgA = qtyA.reduce((a, b) => a + b, 0) / qtyA.length;
      const avgB = qtyB.reduce((a, b) => a + b, 0) / qtyB.length;
      const marginA = metaA.marginCount > 0 ? metaA.marginSum / metaA.marginCount : 0;
      const marginB = metaB.marginCount > 0 ? metaB.marginSum / metaB.marginCount : 0;

      const tier: OracleReliabilityTier =
        Math.abs(corr) >= 0.55 && commonKeys.length >= 10
          ? 'verified'
          : 'early_signal';
      const type: 'POWER_COUPLE' | 'COMPETITOR' =
        corr > 0 ? 'POWER_COUPLE' : 'COMPETITOR';
      const bahtImpact =
        type === 'POWER_COUPLE'
          ? round2(Math.min(avgA, avgB) * 0.15 * (marginA + marginB))
          : -round2(Math.min(avgA, avgB) * 0.1 * Math.min(marginA, marginB));

      const analysis =
        type === 'POWER_COUPLE'
          ? `🤝 **สินค้าคู่หู** — **'${metaA.name}'** และ **'${metaB.name}'** ขายดีคู่กันจริงหลังหักทราฟฟิกร้าน (r = ${corr.toFixed(2)} จาก ${commonKeys.length} รอบร่วม)`
          : `⚔️ **คู่แข่งในร้านเดียวกัน** — ลูกค้ามักเลือก **'${metaA.name}'** หรือ **'${metaB.name}'** อย่างใดอย่างหนึ่ง (r = ${corr.toFixed(2)} จาก ${commonKeys.length} รอบร่วม)`;

      const action =
        type === 'POWER_COUPLE'
          ? `🎁 **จัดวางคู่/ทำโปรเซ็ต** — วาง **'${metaA.name}'** คู่กับ **'${metaB.name}'** หรือจัดเซ็ตคู่ช่วยเพิ่มยอดต่อบิล`
          : `📅 **จัดสัดส่วนไม่ให้ชนกัน** — เลี่ยงผลิตเยอะพร้อมกันทั้ง 2 ตัวในรอบเดียวกัน`;

      patterns.push({
        id: `combo-v3-${idA}-${idB}`,
        productId: metaA.productId,
        productName: metaA.name,
        ...(metaA.variantId ? { variantId: metaA.variantId } : {}),
        skuKey: idA,
        reliabilityTier: tier,
        type,
        dimensions: { pair: `${metaA.name} + ${metaB.name}` },
        metrics: {
          occurrence: commonKeys.length,
          totalVisits: commonKeys.length,
          avgSales: round2(avgA),
          baseSales: round2(avgB),
          lift: round4(corr),
          shrunkLift: round4(corr),
          confidence: round2(Math.abs(corr) * 100),
          significance: round2(Math.abs(corr) * Math.sqrt(commonKeys.length)),
          bahtImpactPerVisit: bahtImpact,
        },
        analysis,
        action,
        relatedProductId: metaB.productId,
        relatedProductName: metaB.name,
      });
    }
  }

  return patterns
    .sort((a, b) => {
      if (a.reliabilityTier !== b.reliabilityTier) {
        return a.reliabilityTier === 'verified' ? -1 : 1;
      }
      return Math.abs(b.metrics.lift) - Math.abs(a.metrics.lift);
    })
    .slice(0, 8);
}

// ============================================================
// 🦈 MINER 5: SAME-MARKET TRAFFIC-NORMALIZED CANNIBALISM v3
// ============================================================

export function runCannibalismV3(
  allSales: ProductSaleLog[],
  markets?: Market[],
  eligibleSkuKeys?: Set<string> | null
): OraclePattern[] {
  const MIN_BEFORE = 5;
  const MIN_AFTER = 4;
  const DROP_THRESHOLD = 0.18;

  const consignmentIds = new Set(
    (markets ?? []).filter((m) => m.type === 'consignment').map((m) => m.id)
  );
  const marketNameById = new Map<string, string>(
    (markets ?? []).map((m) => [m.id, m.name])
  );

  // Group sales strictly by market
  const salesByMarket = new Map<
    string,
    { marketName: string; sales: ProductSaleLog[] }
  >();

  for (const sale of allSales ?? []) {
    if (isExcludedMarketSale(sale, consignmentIds)) continue;
    const date = toYMD(sale.saleDate);
    if (!date) continue;

    const marketId = (sale.marketId || sale.marketName || 'default').trim();
    const marketName = (
      marketNameById.get(marketId) ||
      sale.marketName ||
      marketId
    ).trim();

    if (!salesByMarket.has(marketId)) {
      salesByMarket.set(marketId, { marketName, sales: [] });
    }
    salesByMarket.get(marketId)!.sales.push(sale);
  }

  const patterns: OraclePattern[] = [];

  for (const [marketId, mkt] of salesByMarket.entries()) {
    const marketDailyTotals = new Map<string, number>();
    const skuDailyQty = new Map<string, Map<string, number>>();
    const skuInfo = new Map<
      string,
      {
        productId: string;
        variantId?: string;
        name: string;
        firstDate: string;
        marginSum: number;
        marginCount: number;
      }
    >();

    for (const sale of mkt.sales) {
      const date = toYMD(sale.saleDate);
      const qty = Math.max(0, Number(sale.quantitySold) || 0);
      if (!date || qty <= 0) continue;

      const skuKey = makeSkuKey(sale.productId, sale.variantId);
      marketDailyTotals.set(date, (marketDailyTotals.get(date) ?? 0) + qty);

      if (!skuDailyQty.has(skuKey)) {
        skuDailyQty.set(skuKey, new Map());
        const displayName =
          sale.variantName && !sale.productName.includes(sale.variantName)
            ? `${sale.productName} - ${sale.variantName}`
            : sale.productName;
        skuInfo.set(skuKey, {
          productId: sale.productId,
          variantId: sale.variantId,
          name: displayName,
          firstDate: date,
          marginSum: 0,
          marginCount: 0,
        });
      }

      const dm = skuDailyQty.get(skuKey)!;
      dm.set(date, (dm.get(date) ?? 0) + qty);

      const info = skuInfo.get(skuKey)!;
      if (date < info.firstDate) info.firstDate = date;
      const price =
        Number(sale.pricePerUnit) ||
        (qty > 0 ? (Number(sale.totalRevenue) || 0) / qty : 0);
      const cost =
        Number(sale.costPerUnit) ||
        (qty > 0 ? (Number(sale.totalCost) || 0) / qty : 0);
      info.marginSum += Math.max(0, price - cost);
      info.marginCount += 1;
    }

    const skuEntries = Array.from(skuInfo.entries()).sort((a, b) =>
      b[1].firstDate.localeCompare(a[1].firstDate)
    );

    for (const [newKey, newMeta] of skuEntries) {
      if (eligibleSkuKeys && !eligibleSkuKeys.has(newKey)) continue;
      const newDailyMap = skuDailyQty.get(newKey)!;
      const introDate = newMeta.firstDate;

      for (const [oldKey, oldMeta] of skuEntries) {
        if (eligibleSkuKeys && !eligibleSkuKeys.has(oldKey)) continue;
        if (oldKey === newKey || oldMeta.firstDate >= introDate) continue;

        const oldDailyMap = skuDailyQty.get(oldKey)!;
        const oldDates = Array.from(oldDailyMap.keys()).sort();

        const beforeDates = oldDates.filter((d) => d < introDate);
        const afterDates = oldDates.filter((d) => d >= introDate);

        if (beforeDates.length < MIN_BEFORE || afterDates.length < MIN_AFTER) {
          continue;
        }

        // Leave-Pair-Out Market Traffic Share normalization (removes rain/macro drop!)
        const computeShareSeries = (dates: string[]): { shares: number[]; raws: number[] } => {
          const shares: number[] = [];
          const raws: number[] = [];
          for (const d of dates) {
            const oldQty = oldDailyMap.get(d) ?? 0;
            const newQty = newDailyMap.get(d) ?? 0;
            const rest = Math.max(0, (marketDailyTotals.get(d) ?? 0) - oldQty - newQty);
            const share = oldQty + rest > 0 ? oldQty / (oldQty + rest) : 0;
            shares.push(share);
            raws.push(oldQty);
          }
          return { shares, raws };
        };

        const beforeSeries = computeShareSeries(beforeDates);
        const afterSeries = computeShareSeries(afterDates);

        const avgShareBefore =
          beforeSeries.shares.reduce((a, b) => a + b, 0) / beforeSeries.shares.length;
        const avgShareAfter =
          afterSeries.shares.reduce((a, b) => a + b, 0) / afterSeries.shares.length;

        if (avgShareBefore <= 0) continue;

        const shareChange = (avgShareAfter - avgShareBefore) / avgShareBefore;
        if (shareChange > -DROP_THRESHOLD) continue;

        // Strict Welch's T-Test on traffic-normalized shares (uniform weights)
        const welch = weightedWelchTTest(
          afterSeries.shares,
          afterSeries.shares.map(() => 1),
          beforeSeries.shares,
          beforeSeries.shares.map(() => 1)
        );

        // STRICT pValue gate: discard if p > 0.10!
        if (welch.pValue > 0.1) continue;

        const tier: OracleReliabilityTier =
          welch.pValue <= 0.05 ? 'verified' : 'early_signal';
        const avgRawBefore =
          beforeSeries.raws.reduce((a, b) => a + b, 0) / beforeSeries.raws.length;
        const avgRawAfter =
          afterSeries.raws.reduce((a, b) => a + b, 0) / afterSeries.raws.length;
        const oldMargin =
          oldMeta.marginCount > 0 ? oldMeta.marginSum / oldMeta.marginCount : 0;
        const lostUnitsPerVisit = Math.max(0, avgRawBefore * Math.abs(shareChange));
        const bahtImpact = -round2(lostUnitsPerVisit * oldMargin);
        const dropPct = Math.round(Math.abs(shareChange) * 100);

        patterns.push({
          id: `cannibal-v3-${marketId}-${newKey}-${oldKey}`,
          productId: newMeta.productId,
          productName: newMeta.name,
          ...(newMeta.variantId ? { variantId: newMeta.variantId } : {}),
          skuKey: newKey,
          reliabilityTier: tier,
          marketName: mkt.marketName,
          type: 'CANNIBAL',
          dimensions: {
            market: mkt.marketName,
            newProduct: newMeta.name,
            affectedProduct: oldMeta.name,
            introDate,
          },
          metrics: {
            occurrence: afterDates.length,
            totalVisits: beforeDates.length + afterDates.length,
            avgSales: round2(avgRawAfter),
            baseSales: round2(avgRawBefore),
            lift: round4(shareChange),
            shrunkLift: round4(shareChange),
            hedgesG: round4(welch.hedgesG),
            pValue: round4(welch.pValue),
            confidence: round2(clamp((1 - welch.pValue) * 100, 0, 99.9)),
            significance: round2(welch.t),
            bahtImpactPerVisit: bahtImpact,
          },
          analysis: `🤼 **แย่งส่วนแบ่งในตลาดเดียวกัน** — ที่ **${translateDim('market', mkt.marketName)}** ตั้งแต่เพิ่ม **'${newMeta.name}'** สัดส่วนยอดของ **'${oldMeta.name}'** ลดลงจริง -${dropPct}% หลังปรับทราฟฟิกร้านแล้ว (p = ${welch.pValue.toFixed(3)})`,
          action: `🔄 **ปรับสัดส่วนลงขาย** — ลดจำนวน **'${oldMeta.name}'** ลงให้พอดีกับส่วนแบ่งใหม่ที่ **${translateDim('market', mkt.marketName)}** หรือสลับรอบขาย`,
          relatedProductId: oldMeta.productId,
          relatedProductName: oldMeta.name,
        });
      }
    }
  }

  return patterns
    .sort((a, b) => {
      if (a.reliabilityTier !== b.reliabilityTier) {
        return a.reliabilityTier === 'verified' ? -1 : 1;
      }
      return (a.metrics.pValue ?? 1) - (b.metrics.pValue ?? 1);
    })
    .slice(0, 6);
}

// ============================================================
// 👑 MINER 6: MARKET TITANS v3 (Zero Fabricated Fallbacks, Zero "วันวัน")
// ============================================================

export function runMarketTitansV3(
  allSales: ProductSaleLog[],
  markets?: Market[],
  dailyInventory?: DailyInventory[],
  eligibleSkuKeys?: Set<string> | null
): MarketTitan[] {
  const consignmentIds = new Set(
    (markets ?? []).filter((m) => m.type === 'consignment').map((m) => m.id)
  );
  const marketNameById = new Map<string, string>(
    (markets ?? []).map((m) => [m.id, m.name])
  );

  const marketGroups = new Map<
    string,
    { name: string; sales: ProductSaleLog[] }
  >();

  for (const sale of allSales ?? []) {
    if (isExcludedMarketSale(sale, consignmentIds)) continue;
    if (!sale.marketId && !sale.marketName) continue;

    const mId = (sale.marketId || sale.marketName).trim();
    const mName = (marketNameById.get(mId) || sale.marketName || mId).trim();

    if (!marketGroups.has(mId)) {
      marketGroups.set(mId, { name: mName, sales: [] });
    }
    marketGroups.get(mId)!.sales.push(sale);
  }

  const titans: MarketTitan[] = [];

  for (const [mId, mData] of marketGroups.entries()) {
    const mSales = mData.sales;
    const uniqueDates = Array.from(
      new Set(mSales.map((s) => toYMD(s.saleDate)).filter(Boolean))
    );
    const totalOrders = uniqueDates.length;
    if (totalOrders < 3) continue;

    const totalRev = mSales.reduce(
      (sum, s) => sum + Math.max(0, Number(s.totalRevenue) || 0),
      0
    );
    const avgDailyRevenue = totalOrders > 0 ? totalRev / totalOrders : 0;

    // Aggregate per-SKU stats cleanly by visit date
    const productStats = new Map<
      string,
      {
        productId: string;
        name: string;
        totalQty: number;
        totalRev: number;
        dates: Set<string>;
      }
    >();
    const catStats = new Map<string, number>();
    const dayRevMap = new Map<string, number>();

    for (const s of mSales) {
      const date = toYMD(s.saleDate);
      const skuKey = makeSkuKey(s.productId, s.variantId);
      const displayName =
        s.variantName && !s.productName.includes(s.variantName)
          ? `${s.productName} - ${s.variantName}`
          : s.productName;
      const qty = Math.max(0, Number(s.quantitySold) || 0);
      const rev = Math.max(0, Number(s.totalRevenue) || 0);

      if (!productStats.has(skuKey)) {
        productStats.set(skuKey, {
          productId: s.productId,
          name: displayName,
          totalQty: 0,
          totalRev: 0,
          dates: new Set(),
        });
      }
      const stat = productStats.get(skuKey)!;
      stat.totalQty += qty;
      stat.totalRev += rev;
      if (date) stat.dates.add(date);

      if (s.category) {
        catStats.set(s.category, (catStats.get(s.category) ?? 0) + rev);
      }

      if (date) {
        const dayEn = getDayNameEn(date);
        dayRevMap.set(dayEn, (dayRevMap.get(dayEn) ?? 0) + rev);
      }
    }

    const sortedProducts = Array.from(productStats.entries())
      .filter(([skuKey]) => !eligibleSkuKeys || eligibleSkuKeys.has(skuKey))
      .sort((a, b) => b[1].totalRev - a[1].totalRev);
    const topEntry = sortedProducts[0];
    const topProduct = topEntry
      ? {
          productId: topEntry[1].productId,
          productName: topEntry[1].name,
          avgSales: round2(
            topEntry[1].totalQty / Math.max(1, topEntry[1].dates.size)
          ),
          revenue: round2(topEntry[1].totalRev),
        }
      : null;

    const heroCategory =
      Array.from(catStats.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ||
      'เบเกอรี่';
    const peakDay =
      Array.from(dayRevMap.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ||
      'Saturday';

    // Mine real v3 patterns strictly scoped to this market (NO fabricated fallback!)
    const ctx = buildAggregatedContext(mSales, markets);
    const marketPatterns: OraclePattern[] = [];
    const eligibleMarketSkuVisits = new Map<string, SkuVisitRow[]>();

    for (const [skuKey, rows] of ctx.skuVisits.entries()) {
      if (eligibleSkuKeys && !eligibleSkuKeys.has(skuKey)) continue;
      eligibleMarketSkuVisits.set(skuKey, rows);
      if (rows.length >= 6) {
        marketPatterns.push(...mineSkuExAntePatterns(rows, 3));
      }
    }
    marketPatterns.push(...mineStockAndWastePatterns(eligibleMarketSkuVisits, dailyInventory));

    const goldenFormula =
      marketPatterns
        .filter(
          (p) =>
            p.type === 'PERFECT_STORM' ||
            p.type === 'OPPORTUNITY' ||
            p.type === 'SOLD_OUT_GOLDMINE'
        )
        .sort((a, b) => {
          if (a.reliabilityTier !== b.reliabilityTier) {
            return a.reliabilityTier === 'verified' ? -1 : 1;
          }
          return (
            Math.abs(b.metrics.bahtImpactPerVisit ?? 0) -
            Math.abs(a.metrics.bahtImpactPerVisit ?? 0)
          );
        })[0] ?? null;

    const silentKiller =
      marketPatterns
        .filter((p) => p.type === 'SILENT_KILLER' || p.type === 'WASTE_TRAP')
        .sort((a, b) => {
          if (a.reliabilityTier !== b.reliabilityTier) {
            return a.reliabilityTier === 'verified' ? -1 : 1;
          }
          return (
            Math.abs(b.metrics.bahtImpactPerVisit ?? 0) -
            Math.abs(a.metrics.bahtImpactPerVisit ?? 0)
          );
        })[0] ?? null;

    const peakDayThai = translateDim('day', peakDay);
    const strategicSummary = `ตลาด **${mData.name}** สร้างรายรับเฉลี่ย ฿${Math.round(avgDailyRevenue).toLocaleString()}/รอบ (ขายแล้ว ${totalOrders} รอบ) — หมวดหมู่นำ: **${heroCategory}** วันที่ขายดีสุด: **${peakDayThai}**`;

    titans.push({
      marketId: mId,
      marketName: mData.name,
      totalRevenue: round2(totalRev),
      totalOrders,
      avgDailyRevenue: round2(avgDailyRevenue),
      goldenFormula,
      silentKiller,
      topProduct,
      peakDay,
      heroCategory,
      strategicSummary,
    });
  }

  return titans.sort((a, b) => b.totalRevenue - a.totalRevenue);
}

// ============================================================
// 🛡️ 2-LAYER SKU ELIGIBILITY FILTER (CATALOG + RECENCY GATE)
// ============================================================

function isSkuActiveInCatalog(
  rows: SkuVisitRow[],
  productMap: Map<string, Product>
): boolean {
  const sample = rows[0];
  if (!sample) return false;

  const product = productMap.get(sample.productId);
  if (!product) return false;
  if (product.isActive === false || product.isHidden === true) return false;

  if (sample.variantId) {
    const variant = product.variants?.find((v) => v.id === sample.variantId);
    if (!variant || variant.isActive === false) return false;
    return true;
  }

  const matchedVariantName = rows.find((r) => Boolean(r.variantName?.trim()))?.variantName?.trim();
  if (matchedVariantName && product.variants && product.variants.length > 0) {
    const normalizedTarget = matchedVariantName.toLowerCase();
    const variant = product.variants.find(
      (v) => v.name.trim().toLowerCase() === normalizedTarget
    );
    if (!variant || variant.isActive === false) return false;
    return true;
  }

  if (
    product.variants &&
    product.variants.length > 0 &&
    product.variants.every((v) => v.isActive === false)
  ) {
    return false;
  }

  return true;
}

function computeEligibleSkuKeys(
  ctx: AggregatedContext,
  input: OracleSuiteInput
): { eligibleSkuKeys: Set<string> | null; excludedInactiveSkuCount: number } {
  if (input.includeInactiveSkus === true) {
    return { eligibleSkuKeys: null, excludedInactiveSkuCount: 0 };
  }

  const shouldCheckCatalog = Array.isArray(input.products) && input.products.length > 0;
  const effectiveMaxDays = input.maxInactiveDays ?? (shouldCheckCatalog ? 60 : 0);

  if (!shouldCheckCatalog && effectiveMaxDays <= 0) {
    return { eligibleSkuKeys: null, excludedInactiveSkuCount: 0 };
  }

  const productMap = new Map<string, Product>(
    (input.products ?? []).map((p) => [p.id, p])
  );

  let latestStoreSaleDate = '';
  for (const s of ctx.filteredSales) {
    const d = toYMD(s.saleDate);
    if (d && d > latestStoreSaleDate) {
      latestStoreSaleDate = d;
    }
  }

  const cleanRefDate = toYMD(input.referenceDate);
  const effectiveReferenceDate =
    cleanRefDate && parseUtcDate(cleanRefDate) && cleanRefDate > latestStoreSaleDate
      ? cleanRefDate
      : latestStoreSaleDate;

  const eligibleSkuKeys = new Set<string>();
  let excludedInactiveSkuCount = 0;

  for (const [skuKey, rows] of ctx.skuVisits.entries()) {
    if (shouldCheckCatalog && !isSkuActiveInCatalog(rows, productMap)) {
      excludedInactiveSkuCount += 1;
      continue;
    }

    let lastSaleDate = '';
    for (const r of rows) {
      if (r.date && r.date > lastSaleDate) {
        lastSaleDate = r.date;
      }
    }

    if (
      effectiveMaxDays > 0 &&
      lastSaleDate &&
      effectiveReferenceDate &&
      diffDaysYmd(effectiveReferenceDate, lastSaleDate) > effectiveMaxDays
    ) {
      excludedInactiveSkuCount += 1;
      continue;
    }

    eligibleSkuKeys.add(skuKey);
  }

  return { eligibleSkuKeys, excludedInactiveSkuCount };
}

// ============================================================
// 🚀 FULL SUITE ORCHESTRATOR & BACKWARDS-COMPATIBLE WRAPPERS
// ============================================================

export function runOracleSuiteInternal(input: OracleSuiteInput): OracleSuiteResult {
  const ctx = buildAggregatedContext(
    input.allSales,
    input.markets,
    input.selectedMarketId
  );

  const { eligibleSkuKeys, excludedInactiveSkuCount } = computeEligibleSkuKeys(ctx, input);

  let analyzedSkuCount = 0;
  const allPatterns: OraclePattern[] = [];
  const eligibleSkuVisits = new Map<string, SkuVisitRow[]>();

  for (const [skuKey, rows] of ctx.skuVisits.entries()) {
    if (eligibleSkuKeys && !eligibleSkuKeys.has(skuKey)) continue;
    eligibleSkuVisits.set(skuKey, rows);
    if (rows.length >= 6) {
      analyzedSkuCount += 1;
      allPatterns.push(...mineSkuExAntePatterns(rows, 5));
    }
  }

  allPatterns.push(...mineStockAndWastePatterns(eligibleSkuVisits, input.dailyInventory));
  allPatterns.push(...runComboV3(ctx.filteredSales, input.markets, eligibleSkuKeys));
  allPatterns.push(...runCannibalismV3(ctx.filteredSales, input.markets, eligibleSkuKeys));

  // Deduplicate by pattern id
  const uniqueMap = new Map<string, OraclePattern>();
  for (const p of allPatterns) {
    if (!uniqueMap.has(p.id)) {
      uniqueMap.set(p.id, p);
    }
  }

  const patterns = Array.from(uniqueMap.values()).sort((a, b) => {
    if (a.reliabilityTier !== b.reliabilityTier) {
      return a.reliabilityTier === 'verified' ? -1 : 1;
    }
    const impactDiff =
      Math.abs(b.metrics.bahtImpactPerVisit ?? 0) -
      Math.abs(a.metrics.bahtImpactPerVisit ?? 0);
    if (Math.abs(impactDiff) > 0.01) return impactDiff;
    return (
      Math.abs(b.metrics.shrunkLift ?? b.metrics.lift) -
      Math.abs(a.metrics.shrunkLift ?? a.metrics.lift)
    );
  });

  const marketTitans = runMarketTitansV3(
    ctx.filteredSales,
    input.markets,
    input.dailyInventory,
    eligibleSkuKeys
  );

  let verifiedCount = 0;
  let earlySignalCount = 0;
  for (const p of patterns) {
    if (p.reliabilityTier === 'verified') verifiedCount += 1;
    else earlySignalCount += 1;
  }

  return {
    patterns,
    marketTitans,
    analyzedSkuCount,
    verifiedCount,
    earlySignalCount,
    excludedInactiveSkuCount,
  };
}

/**
 * Backwards-compatible wrapper for single-product / single-SKU mining.
 */
export function runOracleV3(
  _productName: string,
  productId: string,
  history: ProductSaleLog[],
  allSales: ProductSaleLog[],
  topN = 5,
  dailyInventory?: DailyInventory[],
  markets?: Market[]
): OraclePattern[] {
  const sourceSales = allSales && allSales.length > 0 ? allSales : history;
  const ctx = buildAggregatedContext(sourceSales, markets);

  const matchingPatterns: OraclePattern[] = [];
  for (const rows of ctx.skuVisits.values()) {
    const matchesTarget =
      rows[0].productId === productId ||
      rows[0].variantId === productId ||
      rows[0].skuKey === productId;
    if (!matchesTarget) continue;

    if (rows.length >= 6) {
      matchingPatterns.push(...mineSkuExAntePatterns(rows, topN));
    }
  }

  const filteredSkuMap = new Map<string, SkuVisitRow[]>();
  for (const [k, rows] of ctx.skuVisits.entries()) {
    if (
      rows[0].productId === productId ||
      rows[0].variantId === productId ||
      rows[0].skuKey === productId
    ) {
      filteredSkuMap.set(k, rows);
    }
  }
  matchingPatterns.push(...mineStockAndWastePatterns(filteredSkuMap, dailyInventory));

  return matchingPatterns
    .sort((a, b) => {
      if (a.reliabilityTier !== b.reliabilityTier) {
        return a.reliabilityTier === 'verified' ? -1 : 1;
      }
      return (
        Math.abs(b.metrics.bahtImpactPerVisit ?? 0) -
        Math.abs(a.metrics.bahtImpactPerVisit ?? 0)
      );
    })
    .slice(0, topN);
}
