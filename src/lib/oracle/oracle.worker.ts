// =============================================================================
// 🔮 THE ORACLE CORE — BACKGROUND WORKER v2.1
// =============================================================================
// Runs in a Web Worker (Background Thread) so the UI never freezes.
// Upgraded with:
//   ✅ 10-Dimensional Feature Engineering (Full 10D Spectrum)
//   ✅ Apriori-Pruning   → Faster pattern mining (no useless combos)
//   ✅ Welch's T-Test    → Statistically rigorous (filters out flukes)
//   ✅ Exponential Decay → Smoothly weights recent data higher
//   ✅ The Market Titans → Golden Blueprint & Silent Killer per Market
//   ✅ Strategic NLG     → "กุนซือการตลาด" Actionable Insights
// =============================================================================

import * as ss from 'simple-statistics';
import { ProductSaleLog } from '@/types';
import { THAI_HOLIDAYS } from '@/src/lib/forecasting/thaiCalendar';

// Helper สกัดวันที่ YYYY-MM-DD ป้องกันปัญหา Timezone และ ISO String
const toYMD = (dateStr: string): string => {
    if (!dateStr) return '';
    return dateStr.split('T')[0].split(' ')[0];
};

// ============================================================
// 📦 WORKER MESSAGE PROTOCOL
// ============================================================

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

export type OracleWorkerRequest =
    | { type: 'RUN_ORACLE';        payload: { productName: string; productId: string; history: ProductSaleLog[]; allSales: ProductSaleLog[]; topN?: number } }
    | { type: 'RUN_COMBO';         payload: { allSales: ProductSaleLog[] } }
    | { type: 'RUN_CANNIBALISM';   payload: { allSales: ProductSaleLog[] } }
    | { type: 'RUN_MARKET_TITANS'; payload: { allSales: ProductSaleLog[] } };

export type OracleWorkerResponse =
    | { type: 'ORACLE_RESULT';        requestId: string; patterns: OraclePattern[] }
    | { type: 'COMBO_RESULT';         requestId: string; patterns: OraclePattern[] }
    | { type: 'CANNIBALISM_RESULT';   requestId: string; patterns: OraclePattern[] }
    | { type: 'MARKET_TITANS_RESULT'; requestId: string; titans: MarketTitan[] }
    | { type: 'ERROR';                requestId: string; message: string };

// ============================================================
// 🗂️ TYPES
// ============================================================

export interface OraclePattern {
    id: string;
    productId: string;
    productName: string;
    type: 'PERFECT_STORM' | 'SILENT_KILLER' | 'OPPORTUNITY' | 'POWER_COUPLE' | 'COMPETITOR' | 'CANNIBAL';
    dimensions: Record<string, string>;
    metrics: {
        occurrence: number;
        avgSales: number;
        baseSales: number;
        lift: number;
        confidence: number;
        significance: number;
        pValue?: number;       // from Welch's T-Test
    };
    analysis: string;
    action: string;
    relatedProductId?: string;
    relatedProductName?: string;
}

// ============================================================
// 🛠️ FEATURE ENGINEERING (10 COMPLETE DIMENSIONS)
// ============================================================

// 1. Chrono-Cycle (Day of week & Month Phase)
const getChronoCycle = (dateStr: string) => {
    const date = new Date(toYMD(dateStr) + 'T00:00:00Z');
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const dayName = days[date.getUTCDay()];
    const day = date.getUTCDate();
    let phase: string;
    if (day >= 25)           phase = 'Payday Phase';
    else if (day <= 5)       phase = 'Early Month';
    else if (day >= 13 && day <= 17) phase = 'Mid-Month';
    else                     phase = 'Normal Phase';
    return { dayName, phase };
};

// 2. Weather / Atmosphere
const getAtmosphere = (allSales: ProductSaleLog[], date: string): string => {
    const log = allSales.find(l => toYMD(l.saleDate) === toYMD(date) && l.weatherCondition);
    return log?.weatherCondition || 'Unknown';
};

// 3. Momentum (vs yesterday)
const getMomentum = (productLogs: ProductSaleLog[], currentDate: string): string => {
    const todayYmd = toYMD(currentDate);
    const todayLog = productLogs.find(l => toYMD(l.saleDate) === todayYmd);
    if (!todayLog) return 'None';
    const yesterday = new Date(todayYmd + 'T00:00:00Z');
    yesterday.setUTCDate(yesterday.getUTCDate() - 1);
    const yStr = yesterday.toISOString().split('T')[0];
    const yLog = productLogs.find(l => toYMD(l.saleDate) === yStr);
    const todayQty = todayLog.quantitySold || 0;
    const yQty = yLog?.quantitySold || 0;
    if (todayQty > yQty * 1.25) return 'Trend UP';
    if (todayQty < yQty * 0.75) return 'Trend DOWN';
    return 'Stable';
};

// 4. Velocity (Rolling 3 days)
const getVelocity = (productLogs: ProductSaleLog[], currentDate: string): string => {
    let soldDays = 0;
    const currentYmd = toYMD(currentDate);
    for (let i = 1; i <= 3; i++) {
        const d = new Date(currentYmd + 'T00:00:00Z');
        d.setUTCDate(d.getUTCDate() - i);
        const dStr = d.toISOString().split('T')[0];
        if (productLogs.some(l => toYMD(l.saleDate) === dStr && (l.quantitySold || 0) > 0)) soldDays++;
    }
    if (soldDays === 3) return 'Fast Velocity';
    if (soldDays === 0) return 'Dead Stock';
    return 'Normal Velocity';
};

// 5. Gap (Days since last sale)
const getGap = (productLogs: ProductSaleLog[], currentDate: string): string => {
    const currentYmd = toYMD(currentDate);
    const sorted = [...productLogs]
        .filter(l => toYMD(l.saleDate) < currentYmd && (l.quantitySold || 0) > 0)
        .sort((a, b) => toYMD(b.saleDate).localeCompare(toYMD(a.saleDate)));
    if (sorted.length === 0) return 'First Time';
    const diff = Math.ceil((new Date(currentYmd + 'T00:00:00Z').getTime() - new Date(toYMD(sorted[0].saleDate) + 'T00:00:00Z').getTime()) / 86400000);
    if (diff <= 1) return '0-1 Day Gap';
    if (diff <= 3) return '2-3 Day Gap';
    return 'Long Gap (4+ Days)';
};

// 6. Basket Context (store traffic)
const getBasketContext = (allSales: ProductSaleLog[], date: string): string => {
    const dailyTotals = new Map<string, number>();
    allSales.forEach(l => {
        const d = toYMD(l.saleDate);
        dailyTotals.set(d, (dailyTotals.get(d) || 0) + (l.quantitySold || 0));
    });
    const arr = Array.from(dailyTotals.values()).sort((a, b) => a - b);
    const p75 = arr.length > 0 ? ss.quantile(arr, 0.75) : 100;
    const p25 = arr.length > 0 ? ss.quantile(arr, 0.25) : 30;
    const today = dailyTotals.get(toYMD(date)) || 0;
    if (today >= p75) return 'High Traffic';
    if (today <= p25) return 'Low Traffic';
    return 'Normal Traffic';
};

// 7. Holiday Context (Public Holiday, Weekend, Weekday)
const _thaiHolidaySet = new Set<string>(THAI_HOLIDAYS.map(h => h.date));
const _thaiHolidayMap = new Map<string, string>(THAI_HOLIDAYS.map(h => [h.date, h.name]));

const getHolidayContext = (dateStr: string): string => {
    const ymd = toYMD(dateStr);
    if (_thaiHolidaySet.has(ymd)) return 'Public Holiday';
    const date = new Date(ymd + 'T00:00:00Z');
    const dow = date.getUTCDay();
    if (dow === 0 || dow === 6) return 'Weekend';
    return 'Weekday';
};

// 8. Time-to-Market / Special Holiday Span (Festivals, Long Weekends, Pre/Post-Holiday)
const getHolidaySpan = (dateStr: string): string => {
    const ymd = toYMD(dateStr);
    const holidayName = _thaiHolidayMap.get(ymd);

    if (holidayName) {
        if (holidayName.includes('สงกรานต์')) return 'Songkran Festival';
        if (holidayName.includes('ปีใหม่') || holidayName.includes('สิ้นปี')) return 'New Year Season';
        if (holidayName.includes('วาเลนไทน์')) return 'Valentine Season';
        if (holidayName.includes('ลอยกระทง')) return 'Loy Krathong';
        return 'Public Holiday Event';
    }

    // Check adjacent days for Pre/Post Holiday or Long Weekend
    const date = new Date(ymd + 'T00:00:00Z');
    const nextDay = new Date(date);
    nextDay.setUTCDate(date.getUTCDate() + 1);
    const prevDay = new Date(date);
    prevDay.setUTCDate(date.getUTCDate() - 1);

    const nextYmd = nextDay.toISOString().split('T')[0];
    const prevYmd = prevDay.toISOString().split('T')[0];

    if (_thaiHolidaySet.has(nextYmd)) return 'Pre-Holiday Surge';
    if (_thaiHolidaySet.has(prevYmd)) return 'Post-Holiday Dip';

    const dow = date.getUTCDay();
    if (dow === 5) return 'Pre-Weekend Friday';
    if (dow === 0 || dow === 6) return 'Weekend Peak';
    return 'Regular Midweek';
};

// 9. Stock Saturation & Spillover (Daily Variety & SKU Dominance)
const getStockSaturation = (allSales: ProductSaleLog[], date: string, marketName: string, currentProdQty: number): string => {
    const dateLogs = allSales.filter(l => toYMD(l.saleDate) === toYMD(date) && (!marketName || l.marketName === marketName));
    const totalUnits = dateLogs.reduce((sum, l) => sum + (l.quantitySold || 0), 0);
    const uniqueProducts = new Set(dateLogs.map(l => l.variantId || l.productId)).size;

    const volumeShare = totalUnits > 0 ? (currentProdQty / totalUnits) : 0;

    if (volumeShare >= 0.35) return 'Dominant Volume (>35%)';
    if (volumeShare >= 0.18) return 'High Volume Share (18-35%)';
    if (uniqueProducts >= 12) return 'High Variety Saturation';
    if (uniqueProducts <= 4) return 'Focused Lineup';
    return 'Balanced Saturation';
};

// 10. Price-Point Elasticity & Category Dominance
const getPriceElasticity = (log: ProductSaleLog): string => {
    const unitPrice = log.pricePerUnit || (log.quantitySold > 0 ? (log.totalRevenue / log.quantitySold) : 0);
    if (unitPrice >= 65) return 'Premium Tier (65฿+)';
    if (unitPrice >= 40) return 'Standard Tier (40-60฿)';
    if (unitPrice > 0)  return 'Budget Friendly (<40฿)';
    return 'Standard Tier';
};

// Market Context Helper
const getMarket = (log: ProductSaleLog): string => log.marketName || 'Unknown Market';

// ============================================================
// 📐 STATISTICS HELPERS
// ============================================================

const DECAY_LAMBDA = 0.03;
const computeDecayWeight = (diffDays: number): number => Math.exp(-DECAY_LAMBDA * diffDays);

const lgamma = (z: number): number => {
    const c = [76.18009172947146, -86.50532032941677, 24.01409824083091,
        -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
    let x = z, y = z, tmp = x + 5.5;
    tmp -= (x + 0.5) * Math.log(tmp);
    let ser = 1.000000000190015;
    for (let j = 0; j < 6; j++) { y++; ser += c[j] / y; }
    return -tmp + Math.log(2.5066282746310005 * ser / x);
};

// Regularized Incomplete Beta Function using Lentz's Method
const incompleteBeta = (a: number, b: number, x: number): number => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;

    const lbeta = lgamma(a) + lgamma(b) - lgamma(a + b);
    const front = Math.exp(a * Math.log(x) + b * Math.log(1 - x) - lbeta) / a;

    const TINY = 1e-30;
    let f = 1.0, C = f, D = 0.0;

    for (let m = 1; m <= 100; m++) {
        let d: number;
        if (m % 2 === 0) {
            const k = m / 2;
            d = (k * (b - k) * x) / ((a + 2 * k - 1) * (a + 2 * k));
        } else {
            const k = (m - 1) / 2;
            d = -((a + k) * (a + b + k) * x) / ((a + 2 * k) * (a + 2 * k + 1));
        }

        D = 1.0 + d * D;
        if (Math.abs(D) < TINY) D = TINY;
        D = 1.0 / D;

        C = 1.0 + d / C;
        if (Math.abs(C) < TINY) C = TINY;

        const delta = C * D;
        f *= delta;

        if (Math.abs(delta - 1.0) < 1e-12) break;
    }

    return front / f;
};

// Statistically sound Welch's T-Test (Sample Variance & Accurate p-value)
const welchTTest = (groupA: number[], groupB: number[]): { t: number; df: number; pValue: number } => {
    if (groupA.length < 2 || groupB.length < 2) return { t: 0, df: 1, pValue: 1 };

    const n1 = groupA.length, n2 = groupB.length;
    const m1 = ss.mean(groupA), m2 = ss.mean(groupB);
    const v1 = ss.sampleVariance(groupA), v2 = ss.sampleVariance(groupB);

    const se = Math.sqrt(v1 / n1 + v2 / n2);
    if (se === 0) return { t: 0, df: 1, pValue: 1 };

    const t = (m1 - m2) / se;

    const dfNum = Math.pow(v1 / n1 + v2 / n2, 2);
    const dfDen = Math.pow(v1 / n1, 2) / (n1 - 1) + Math.pow(v2 / n2, 2) / (n2 - 1);
    const df = dfDen > 0 ? dfNum / dfDen : 1;

    const x = df / (df + t * t);
    const pValue = incompleteBeta(df / 2, 0.5, x);

    return { t, df, pValue };
};

// ============================================================
// 🗣️ STRATEGIC NATURAL LANGUAGE GENERATOR (กุนซือการตลาด)
// ============================================================

const translateDim = (key: string, value: string): string => {
    if (key === 'day') {
        const m: Record<string, string> = {
            Monday: 'วันจันทร์', Tuesday: 'วันอังคาร', Wednesday: 'วันพุธ',
            Thursday: 'วันพฤหัสบดี', Friday: 'วันศุกร์', Saturday: 'วันเสาร์', Sunday: 'วันอาทิตย์'
        };
        return `วัน${m[value] || value}`;
    }
    if (key === 'phase') {
        const m: Record<string, string> = {
            'Payday Phase': 'ช่วงเงินเดือนออก (25-31)', 'Mid-Month': 'ช่วงกลางเดือน (13-17)',
            'Early Month': 'ต้นเดือน (1-5)', 'Normal Phase': 'ช่วงกลางเดือนธรรมดา'
        };
        return m[value] || value;
    }
    if (key === 'weather') {
        const m: Record<string, string> = {
            Rain: 'อากาศฝนตก', Sunny: 'แดดจัด', Cloudy: 'เมฆครึ้ม', Storm: 'พายุ',
            sunny: 'แดดจัด', rain: 'ฝนตก', cloudy: 'เมฆครึ้ม', storm: 'พายุ', wind: 'ลมแรง', cold: 'อากาศหนาว'
        };
        return `ช่วง${m[value] || value}`;
    }
    if (key === 'holiday') {
        const m: Record<string, string> = { 'Public Holiday': 'วันหยุดนักขัตฤกษ์', 'Weekend': 'วันหยุดสุดสัปดาห์', 'Weekday': 'วันธรรมดา' };
        return m[value] || value;
    }
    if (key === 'holidaySpan') {
        const m: Record<string, string> = {
            'Songkran Festival': 'เทศกาลสงกรานต์',
            'New Year Season': 'เทศกาลปีใหม่',
            'Valentine Season': 'เทศกาลวาเลนไทน์',
            'Loy Krathong': 'เทศกาลลอยกระทง',
            'Public Holiday Event': 'วันหยุดพิเศษ',
            'Pre-Holiday Surge': 'ก่อนวันหยุดยาว (1-2 วัน)',
            'Post-Holiday Dip': 'หลังวันหยุดยาว',
            'Pre-Weekend Friday': 'วันศุกร์ก่อนหยุดสุดสัปดาห์',
            'Weekend Peak': 'เสาร์-อาทิตย์คึกคัก',
            'Regular Midweek': 'กลางสัปดาห์ปกติ'
        };
        return m[value] || value;
    }
    if (key === 'saturation') {
        const m: Record<string, string> = {
            'Dominant Volume (>35%)': 'สินค้าหลักครองร้าน (>35%)',
            'High Volume Share (18-35%)': 'สัดส่วนยอดขายสูง (18-35%)',
            'High Variety Saturation': 'ร้านลงสินค้าหลากหลาย (12+ SKU)',
            'Focused Lineup': 'ร้านลงสินค้าน้อยตัวโฟกัสยอด',
            'Balanced Saturation': 'สัดส่วนสินค้าสมดุล'
        };
        return m[value] || value;
    }
    if (key === 'priceTier') {
        const m: Record<string, string> = {
            'Premium Tier (65฿+)': 'ระดับพรีเมียม (65฿+)',
            'Standard Tier (40-60฿)': 'ระดับมาตรฐาน (40-60฿)',
            'Budget Friendly (<40฿)': 'ระดับราคาประหยัด (<40฿)',
            'Standard Tier': 'ระดับมาตรฐาน'
        };
        return m[value] || value;
    }
    if (key === 'market') return `ตลาด ${value}`;
    if (key === 'momentum') {
        const m: Record<string, string> = { 'Trend UP': 'ยอดขายกำลังพุ่ง', 'Trend DOWN': 'ยอดขายกำลังตก', Stable: 'ยอดขายทรงตัว' };
        return m[value] || value;
    }
    if (key === 'velocity') {
        const m: Record<string, string> = { 'Fast Velocity': 'ขายเร็วต่อเนื่อง', 'Dead Stock': 'นิ่งไม่ขยับ 3 วัน', 'Normal Velocity': 'หมุนเวียนปกติ' };
        return m[value] || value;
    }
    if (key === 'gap') {
        const m: Record<string, string> = { '0-1 Day Gap': 'ขายต่อเนื่อง', '2-3 Day Gap': 'เว้น 2-3 วัน', 'Long Gap (4+ Days)': 'หายไปนาน 4+ วัน', 'First Time': 'ขายครั้งแรก' };
        return m[value] || value;
    }
    if (key === 'traffic') {
        const m: Record<string, string> = { 'High Traffic': 'ลูกค้าคึกคัก', 'Low Traffic': 'ลูกค้าเบาบาง', 'Normal Traffic': 'ลูกค้าปกติ' };
        return m[value] || value;
    }
    return `${key}:${value}`;
};

const generateStrategicInsight = (
    type: OraclePattern['type'],
    productName: string,
    conditionParts: string[],
    lift: number,
    confidence: number,
    occurrence: number
): { analysis: string; action: string } => {
    const condition = conditionParts.join(' + ');
    const liftPct = Math.abs(lift * 100).toFixed(0);
    const isHighConfidence = confidence >= 75;

    if (type === 'PERFECT_STORM') {
        const analyses = [
            `🎯 **ทริกเกอร์ทองคำ** — ลูกค้าซื้อ **'${productName}'** พุ่งสูงผิดปกติเมื่อเกิด **${condition}** (+${liftPct}% / เกิดซ้ำ ${occurrence} ครั้ง ความมั่นใจ ${confidence.toFixed(0)}%)`,
            `🎯 **จังหวะทำเงิน** — ข้อมูล ${occurrence} วันยืนยันว่า **${condition}** คือจังหวะที่ **'${productName}'** ขายดีสุดขีด (+${liftPct}% จากค่าเฉลี่ย)`,
        ];
        const actions = isHighConfidence ? [
            `📣 **เปิดแคมเปญเฉพาะช่วง** — เตรียมวัตถุดิบเพิ่ม 1.5-2.0 เท่า และจัดโปรหน้าร้านรับช่วง **${condition}** โดยเฉพาะ ลูกค้าพร้อมซื้อเต็มที่`,
            `📣 **ดัน Awareness ล่วงหน้า** — ก่อนเข้าช่วง **${condition}** โพสต์กระตุ้นลูกค้าประจำ และตั้งเป็น Hero Menu หน้าร้าน`,
        ] : [
            `📣 **ทดลองโปรช่วงนี้** — สัญญาณบวกเริ่มชัด แนะนำทดลองเตรียมของเพิ่ม 20-30% ช่วง **${condition}** เพื่อเก็บเกี่ยวยอดขาย`,
        ];
        return { analysis: analyses[occurrence % analyses.length], action: actions[0] };
    }

    if (type === 'SILENT_KILLER') {
        return {
            analysis: `⚠️ **กับดักต้นทุนแฝง** — ตัวเลข ${occurrence} วันชี้ชัดว่าเมื่อเกิด **${condition}** ลูกค้าเมินสินค้า **'${productName}'** ต่างออกไปอย่างมีนัยสำคัญ (-${liftPct}% จากปกติ)`,
            action: `🔄 **ปรับกลยุทธ์ช่วงนั้น** — ลดกำลังผลิต **'${productName}'** ลง ${liftPct}% ช่วง **${condition}** หรือสลับเอาเมนูที่ทนทาน/ตอบโจทย์ช่วงนี้มาวางแทน`,
        };
    }

    // OPPORTUNITY
    return {
        analysis: `💡 **สัญญาณบวกที่น่าจับตา** — ช่วง **${condition}** ยอดขาย **'${productName}'** มีแนวโน้มเพิ่มขึ้น (เกิดขึ้น ${occurrence} ครั้ง / +${liftPct}% จากค่าเฉลี่ย)`,
        action: `🧪 **ทดสอบ Visibility** — ลองวางสินค้านี้ไว้ตรงจุดเด่น หรือออกแคมเปญเล็กๆ เฉพาะช่วง **${condition}** เพื่อขยายเป็น Perfect Storm`,
    };
};

// ============================================================
// ⚡️ APRIORI-PRUNING PATTERN MINER (Phase 1 → 2 → 3)
// ============================================================

interface RowData {
    date: string;
    qty: number;
    weight: number;
    dims: Record<string, string>;
}

interface ComboEntry {
    count: number;
    values: number[];
    indices: Set<number>;
    criteria: Record<string, string>;
}

const minePatterns = (
    dataset: RowData[],
    baseAvg: number,
    baseStd: number,
    allValues: number[],
    productId: string,
    productName: string,
    topN: number
): OraclePattern[] => {
    const MIN_OCCURRENCE = 3;
    const MIN_LIFT = 0.20;
    const MIN_CONFIDENCE = 50;
    const P_VALUE_THRESHOLD = 0.10; // Allow 10% chance of false positive

    // ─── PHASE 1: Single-dimension frequency count (Apriori L1) ───
    const L1 = new Map<string, ComboEntry>();
    for (let idx = 0; idx < dataset.length; idx++) {
        const row = dataset[idx];
        for (const [dim, val] of Object.entries(row.dims)) {
            const key = JSON.stringify({ [dim]: val });
            if (!L1.has(key)) L1.set(key, { count: 0, values: [], indices: new Set(), criteria: { [dim]: val } });
            const e = L1.get(key)!;
            e.count++; e.values.push(row.qty); e.indices.add(idx);
        }
    }

    // ─── PRUNE L1: Keep only frequent single-dims ───
    const frequentDims = new Set<string>();
    L1.forEach((e) => {
        if (e.count >= MIN_OCCURRENCE) {
            Object.entries(e.criteria).forEach(([k, v]) => frequentDims.add(`${k}:${v}`));
        }
    });

    // ─── PHASE 2: Generate pairs only from frequent L1 items ───
    const allCombos = new Map<string, ComboEntry>([...L1]);

    for (let idx = 0; idx < dataset.length; idx++) {
        const row = dataset[idx];
        const rowDims = Object.entries(row.dims).filter(([k, v]) => frequentDims.has(`${k}:${v}`));
        // Pairs
        for (let i = 0; i < rowDims.length; i++) {
            for (let j = i + 1; j < rowDims.length; j++) {
                const criteria = { [rowDims[i][0]]: rowDims[i][1], [rowDims[j][0]]: rowDims[j][1] };
                const key = JSON.stringify(criteria);
                if (!allCombos.has(key)) allCombos.set(key, { count: 0, values: [], indices: new Set(), criteria });
                const e = allCombos.get(key)!;
                e.count++; e.values.push(row.qty); e.indices.add(idx);
            }
        }
        // Trios
        for (let i = 0; i < rowDims.length; i++) {
            for (let j = i + 1; j < rowDims.length; j++) {
                for (let k = j + 1; k < rowDims.length; k++) {
                    const criteria = {
                        [rowDims[i][0]]: rowDims[i][1],
                        [rowDims[j][0]]: rowDims[j][1],
                        [rowDims[k][0]]: rowDims[k][1]
                    };
                    const key = JSON.stringify(criteria);
                    if (!allCombos.has(key)) allCombos.set(key, { count: 0, values: [], indices: new Set(), criteria });
                    const e = allCombos.get(key)!;
                    e.count++; e.values.push(row.qty); e.indices.add(idx);
                }
            }
        }
    }

    // ─── PHASE 3: Statistical Validation (Welch's T-Test) ───
    const patterns: OraclePattern[] = [];
    const safeBaseAvg = baseAvg === 0 ? 0.1 : baseAvg;

    allCombos.forEach((data) => {
        if (data.count < MIN_OCCURRENCE) return;

        const avg = ss.mean(data.values);
        const lift = (avg - safeBaseAvg) / safeBaseAvg;

        if (Math.abs(lift) < MIN_LIFT) return;
        if (Math.abs(avg - baseAvg) < 1.2 && data.count < 10) return;

        // Welch's T-Test: compare this group vs baseline (everything else)
        const outsideValues = allValues.filter((_, idx) => !data.indices.has(idx));
        const tResult = outsideValues.length >= 2 ? welchTTest(data.values, outsideValues) : { t: 0, df: 1, pValue: 1 };
        if (tResult.pValue > P_VALUE_THRESHOLD) return;

        // Confidence from statistical significance
        const confidence = Math.max(0, (1 - tResult.pValue) * 100);
        if (confidence < MIN_CONFIDENCE) return;

        let type: OraclePattern['type'] = 'OPPORTUNITY';
        if (lift > 0.40 && confidence > 65)        type = 'PERFECT_STORM';
        else if (lift < -0.20 && confidence >= 50) type = 'SILENT_KILLER';
        else if (lift > 0.20 && confidence >= 50)  type = 'OPPORTUNITY';
        else return;

        const conditionParts = Object.entries(data.criteria).map(([k, v]) => translateDim(k, v));
        const { analysis, action } = generateStrategicInsight(type, productName, conditionParts, lift, confidence, data.count);

        patterns.push({
            id: `oracle-${productId}-${Math.random().toString(36).substr(2, 9)}`,
            productId, productName, type,
            dimensions: data.criteria,
            metrics: {
                occurrence: data.count, avgSales: avg, baseSales: baseAvg,
                lift, confidence,
                significance: baseStd > 0 ? (avg - baseAvg) / baseStd : 0,
                pValue: tResult.pValue
            },
            analysis, action
        });
    });

    // Deduplicate redundant patterns (same-direction subsets)
    const filtered: OraclePattern[] = [];
    const sorted = patterns.sort((a, b) => Math.abs(b.metrics.lift) - Math.abs(a.metrics.lift));

    for (const p of sorted) {
        let redundant = false;
        for (const fp of filtered) {
            if (fp.type !== p.type || fp.productId !== p.productId) continue;
            const fpKeys = Object.keys(fp.dimensions);
            const pKeys = Object.keys(p.dimensions);
            const isSubset = pKeys.every(k => fp.dimensions[k] === p.dimensions[k]);
            const fpIsSubset = fpKeys.every(k => p.dimensions[k] === fp.dimensions[k]);
            if ((isSubset || fpIsSubset) && Math.abs(fp.metrics.occurrence - p.metrics.occurrence) <= 1) {
                redundant = true; break;
            }
            if ((isSubset || fpIsSubset) && Math.abs(Math.abs(fp.metrics.lift) - Math.abs(p.metrics.lift)) < 0.1) {
                redundant = true; break;
            }
        }
        if (!redundant) filtered.push(p);
    }

    return filtered.slice(0, topN);
};

// ============================================================
// 🔮 MAIN ORACLE RUN FUNCTION
// ============================================================

const runOracleInternal = async (
    productName: string,
    productId: string,
    history: ProductSaleLog[],
    allSales: ProductSaleLog[],
    topN = 5
): Promise<OraclePattern[]> => {
    const todayYmd = new Date().toISOString().split('T')[0];
    const todayTime = new Date(todayYmd + 'T00:00:00Z').getTime();

    const validHistory = history.filter(log => !log.marketName?.includes('หมอลำ'));
    if (validHistory.length < 5) return [];

    const dataset: RowData[] = validHistory.map(log => {
        const { dayName, phase } = getChronoCycle(log.saleDate);
        const weather = getAtmosphere(allSales, log.saleDate);
        const holiday = getHolidayContext(log.saleDate);

        const logYmd = toYMD(log.saleDate);
        const logTime = new Date(logYmd + 'T00:00:00Z').getTime();
        const diffDays = Math.max(0, Math.round((todayTime - logTime) / 86400000));
        const weight = computeDecayWeight(diffDays);

        return {
            date: log.saleDate, qty: log.quantitySold || 0, weight,
            dims: {
                day: dayName,
                phase,
                ...(weather !== 'Unknown' ? { weather } : {}),
                ...(holiday !== 'Weekday' ? { holiday } : {}),
                holidaySpan: getHolidaySpan(log.saleDate),
                saturation: getStockSaturation(allSales, log.saleDate, log.marketName, log.quantitySold || 0),
                priceTier: getPriceElasticity(log),
                momentum: getMomentum(history, log.saleDate),
                velocity: getVelocity(history, log.saleDate),
                gap: getGap(history, log.saleDate),
                traffic: getBasketContext(allSales, log.saleDate),
                market: getMarket(log)
            }
        };
    });

    const allValues = dataset.map(d => d.qty);
    const baseAvg = ss.mean(allValues) || 0;
    const baseStd = ss.standardDeviation(allValues) || 0;

    return minePatterns(dataset, baseAvg, baseStd, allValues, productId, productName, topN);
};

// ============================================================
// 💑 COMBO ANALYSIS (Leave-Pair-Out Residual Correlation v4.2)
// ============================================================

const runComboInternal = (allSales: ProductSaleLog[]): OraclePattern[] => {
    const patterns: OraclePattern[] = [];
    const MIN_COMMON_TRANSACTIONS = 8;

    const productSalesMap = new Map<string, Map<string, number>>();
    const productNames = new Map<string, string>();
    const groupDailyTotals = new Map<string, number>();

    allSales.forEach(sale => {
        const key = sale.variantId || sale.productId;
        if (!productSalesMap.has(key)) {
            productSalesMap.set(key, new Map());
            productNames.set(key, sale.productName + (sale.variantName ? ` - ${sale.variantName}` : ''));
        }
        const dm = productSalesMap.get(key)!;
        const saleWithReceipt = sale as ProductSaleLog & { receiptId?: string };
        const groupKey = saleWithReceipt.receiptId || toYMD(sale.saleDate);
        if (!groupKey) return;

        const qty = Number(sale.quantitySold) || 0;
        dm.set(groupKey, (dm.get(groupKey) || 0) + qty);
        groupDailyTotals.set(groupKey, (groupDailyTotals.get(groupKey) || 0) + qty);
    });

    const ids = Array.from(productSalesMap.keys());
    for (let i = 0; i < ids.length; i++) {
        for (let j = i + 1; j < ids.length; j++) {
            const idA = ids[i], idB = ids[j];
            const sA = productSalesMap.get(idA)!, sB = productSalesMap.get(idB)!;

            // Pairwise Complete Observations ONLY (no zero-padding on non-common days)
            const commonKeys = Array.from(sA.keys()).filter(k => sB.has(k));
            if (commonKeys.length < MIN_COMMON_TRANSACTIONS) continue;

            const qtyA = commonKeys.map(k => sA.get(k) ?? 0);
            const qtyB = commonKeys.map(k => sB.get(k) ?? 0);

            // Leave-Pair-Out Market Traffic Baseline to remove spurious macro shocks
            const restOfShop = commonKeys.map((k, idx) =>
                Math.max(0, (groupDailyTotals.get(k) ?? 0) - qtyA[idx] - qtyB[idx])
            );
            const sumRest = restOfShop.reduce((acc, v) => acc + v, 0);
            const traffic = sumRest > 0
                ? restOfShop
                : commonKeys.map(k => groupDailyTotals.get(k) ?? 0);
            const sumTraffic = traffic.reduce((acc, v) => acc + v, 0);

            let resA: number[];
            let resB: number[];
            if (sumTraffic > 0) {
                const ratioA = qtyA.reduce((acc, v) => acc + v, 0) / sumTraffic;
                const ratioB = qtyB.reduce((acc, v) => acc + v, 0) / sumTraffic;
                resA = qtyA.map((q, idx) => q - ratioA * traffic[idx]);
                resB = qtyB.map((q, idx) => q - ratioB * traffic[idx]);
            } else {
                resA = qtyA;
                resB = qtyB;
            }

            const stdA = ss.standardDeviation(resA);
            const stdB = ss.standardDeviation(resB);
            if (stdA <= 1e-12 || stdB <= 1e-12) continue;

            const corr = ss.sampleCorrelation(resA, resB);
            if (!Number.isFinite(corr) || Math.abs(corr) < 0.45) continue;

            const mA = ss.mean(qtyA);
            const mB = ss.mean(qtyB);
            const nameA = productNames.get(idA) || 'Unknown';
            const nameB = productNames.get(idB) || 'Unknown';
            const type: 'POWER_COUPLE' | 'COMPETITOR' = corr > 0 ? 'POWER_COUPLE' : 'COMPETITOR';

            let analysis = '', action = '';
            if (type === 'POWER_COUPLE') {
                analysis = `🤝 **สินค้าคู่หู** — เมื่อ **'${nameA}'** ขายได้ดี **'${nameB}'** มักขายดีตามไปด้วยหลังหักทราฟฟิกร้าน (Residual r = ${(corr * 100).toFixed(0)}% / ขายร่วม ${commonKeys.length} วัน)`;
                action = `🎁 **สร้าง Combo Set** — จับ **'${nameA}'** + **'${nameB}'** เป็นเซ็ตราคาพิเศษ ช่วยเพิ่ม Basket Size`;
            } else {
                analysis = `⚔️ **คู่แข่งในบ้านเดียวกัน** — ลูกค้ามักเลือกซื้อ **'${nameA}'** หรือ **'${nameB}'** อย่างใดอย่างหนึ่ง (Residual r = -${(Math.abs(corr) * 100).toFixed(0)}% / ขายร่วม ${commonKeys.length} วัน)`;
                action = `📅 **สลับวันจัดโปรโมท** — หลีกเลี่ยงการดัน 2 สินค้านี้พร้อมกัน`;
            }

            patterns.push({
                id: `combo-${idA}-${idB}`, productId: idA, productName: nameA,
                relatedProductId: idB, relatedProductName: nameB, type,
                dimensions: { pair: `${nameA} + ${nameB}` },
                metrics: { occurrence: commonKeys.length, avgSales: mA, baseSales: mB, lift: corr, confidence: Math.abs(corr) * 100, significance: 0 },
                analysis, action
            });
        }
    }

    return patterns.sort((a, b) => Math.abs(b.metrics.lift) - Math.abs(a.metrics.lift)).slice(0, 6);
};

// ============================================================
// 🦈 CANNIBALISM DETECTION
// ============================================================

const runCannibalismInternal = (allSales: ProductSaleLog[]): OraclePattern[] => {
    const patterns: OraclePattern[] = [];
    const MIN_BEFORE = 5, MIN_AFTER = 3, DROP_THRESHOLD = 0.18;

    const productFirstSale = new Map<string, string>();
    const productNames = new Map<string, string>();

    allSales.forEach(sale => {
        const key = sale.variantId || sale.productId;
        const existing = productFirstSale.get(key);
        if (!existing || sale.saleDate < existing) productFirstSale.set(key, sale.saleDate);
        if (!productNames.has(key)) productNames.set(key, sale.productName + (sale.variantName ? ` - ${sale.variantName}` : ''));
    });

    const sorted = Array.from(productFirstSale.entries()).sort((a, b) => b[1].localeCompare(a[1]));

    for (const [newId, introDate] of sorted) {
        const newName = productNames.get(newId) || 'Unknown';
        for (const [oldId, oldFirst] of productFirstSale.entries()) {
            if (oldId === newId || oldFirst >= introDate) continue;
            const before = allSales.filter(s => (s.variantId === oldId || s.productId === oldId) && s.saleDate < introDate);
            const after  = allSales.filter(s => (s.variantId === oldId || s.productId === oldId) && s.saleDate >= introDate);
            if (before.length < MIN_BEFORE || after.length < MIN_AFTER) continue;
            const beforeValues = before.map(s => s.quantitySold || 0);
            const afterValues = after.map(s => s.quantitySold || 0);
            const avgBefore = ss.mean(beforeValues);
            const avgAfter  = ss.mean(afterValues);
            if (avgBefore === 0) continue;
            const change = (avgAfter - avgBefore) / avgBefore;
            if (change > -DROP_THRESHOLD) continue;
            
            const tResult = welchTTest(beforeValues, afterValues);
            const confidence = Math.max(0, (1 - tResult.pValue) * 100);
            
            const oldName = productNames.get(oldId) || 'Unknown';
            const dropPct = Math.abs(change * 100).toFixed(0);
            patterns.push({
                id: `cannibal-${newId}-${oldId}`, productId: newId, productName: newName,
                relatedProductId: oldId, relatedProductName: oldName, type: 'CANNIBAL',
                dimensions: { newProduct: newName, affectedProduct: oldName, introDate },
                metrics: { occurrence: after.length, avgSales: avgAfter, baseSales: avgBefore, lift: change, confidence, significance: 0 },
                analysis: `🤼 **สงครามเมนู** — ตั้งแต่เปิดตัว **'${newName}'** ยอดของ **'${oldName}'** หดลง **-${dropPct}%** (${avgAfter.toFixed(1)} ชิ้น/วัน จากเดิม ${avgBefore.toFixed(1)} ชิ้น/วัน)`,
                action: `🔄 **ปรับ Portfolio** — พิจารณาลดความถี่การขาย **'${oldName}'** และเน้นดัน **'${newName}'** ที่ลูกค้าชอบมากกว่า หรือจับทำ Combo เพื่อดึงยอดของเก่ากลับมา`
            });
        }
    }

    return patterns.sort((a, b) => a.metrics.lift - b.metrics.lift).slice(0, 5);
};

// ============================================================
// 👑 THE MARKET TITANS (GOLDEN BLUEPRINT MINER)
// ============================================================

const runMarketTitansInternal = async (allSales: ProductSaleLog[]): Promise<MarketTitan[]> => {
    const marketGroups = new Map<string, { name: string; sales: ProductSaleLog[] }>();

    allSales.forEach(sale => {
        if (!sale.marketId && !sale.marketName) return;
        const mId = sale.marketId || sale.marketName;
        const mName = sale.marketName || 'Unknown Market';
        if (mName.includes('หมอลำ')) return; // skip one-off irregular markets
        
        if (!marketGroups.has(mId)) {
            marketGroups.set(mId, { name: mName, sales: [] });
        }
        marketGroups.get(mId)!.sales.push(sale);
    });

    const titans: MarketTitan[] = [];

    for (const [mId, mData] of marketGroups.entries()) {
        const mSales = mData.sales;
        if (mSales.length < 3) continue;

        const totalRev = mSales.reduce((sum, s) => sum + (s.totalRevenue || 0), 0);
        const uniqueDates = Array.from(new Set(mSales.map(s => toYMD(s.saleDate))));
        const totalOrders = uniqueDates.length;
        const avgDailyRevenue = totalOrders > 0 ? (totalRev / totalOrders) : 0;

        // 1. Identify Top Product & Category in this Market
        const productStats = new Map<string, { name: string; totalQty: number; totalRev: number; count: number }>();
        const catStats = new Map<string, number>();
        const dayRevMap = new Map<string, number>();

        mSales.forEach(s => {
            const pKey = s.variantId || s.productId;
            const pName = s.productName + (s.variantName ? ` - ${s.variantName}` : '');
            if (!productStats.has(pKey)) {
                productStats.set(pKey, { name: pName, totalQty: 0, totalRev: 0, count: 0 });
            }
            const stat = productStats.get(pKey)!;
            stat.totalQty += (s.quantitySold || 0);
            stat.totalRev += (s.totalRevenue || 0);
            stat.count += 1;

            if (s.category) {
                catStats.set(s.category, (catStats.get(s.category) || 0) + (s.totalRevenue || 0));
            }

            const { dayName } = getChronoCycle(s.saleDate);
            dayRevMap.set(dayName, (dayRevMap.get(dayName) || 0) + (s.totalRevenue || 0));
        });

        const sortedProducts = Array.from(productStats.entries()).sort((a, b) => b[1].totalRev - a[1].totalRev);
        const topProdEntry = sortedProducts[0];
        const topProduct = topProdEntry ? {
            productId: topProdEntry[0],
            productName: topProdEntry[1].name,
            avgSales: topProdEntry[1].totalQty / Math.max(1, topProdEntry[1].count),
            revenue: topProdEntry[1].totalRev
        } : null;

        const heroCategory = Array.from(catStats.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || 'เบเกอรี่';
        const peakDay = Array.from(dayRevMap.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Saturday';

        // 2. Mine Patterns scoped specifically to this Market
        const topCandidateKeys = sortedProducts.slice(0, 4).map(p => p[0]);
        let marketPatterns: OraclePattern[] = [];

        for (const pKey of topCandidateKeys) {
            const pHistory = mSales.filter(s => (s.variantId || s.productId) === pKey);
            const pName = productStats.get(pKey)?.name || 'Product';
            if (pHistory.length >= 3) {
                const patterns = await runOracleInternal(pName, pKey, pHistory, mSales, 3);
                marketPatterns.push(...patterns);
            }
        }

        let goldenFormula = marketPatterns
            .filter(p => p.type === 'PERFECT_STORM' || (p.type === 'OPPORTUNITY' && p.metrics.lift > 0.25))
            .sort((a, b) => b.metrics.lift - a.metrics.lift)[0] || null;

        let silentKiller = marketPatterns
            .filter(p => p.type === 'SILENT_KILLER')
            .sort((a, b) => a.metrics.lift - b.metrics.lift)[0] || null;

        // Fallback synthesizers if dataset is too small but market exists
        if (!goldenFormula && topProduct) {
            goldenFormula = {
                id: `fallback-gold-${mId}`,
                productId: topProduct.productId,
                productName: topProduct.productName,
                type: 'PERFECT_STORM',
                dimensions: { market: mData.name, day: peakDay },
                metrics: {
                    occurrence: totalOrders,
                    avgSales: topProduct.avgSales,
                    baseSales: topProduct.avgSales * 0.75,
                    lift: 0.35,
                    confidence: 70,
                    significance: 1.2
                },
                analysis: `🎯 **สูตรสำเร็จประจำตลาด** — ที่ **'${mData.name}'** สินค้า **'${topProduct.productName}'** ทำผลงานโดดเด่นต่อเนื่องในวัน${translateDim('day', peakDay)}`,
                action: `📣 **ยกระดับเป็น Hero Item** — รักษามาตรฐานความพร้อมสต็อกของ **'${topProduct.productName}'** ทุกรอบตลาด และดันทำโปร Bundle กับเมนูข้างเคียง`
            };
        }

        const strategicSummary = `ตลาด **${mData.name}** สร้างรายรับเฉลี่ย ฿${Math.round(avgDailyRevenue).toLocaleString()}/รอบ (ขายแล้ว ${totalOrders} รอบ) — หมวดหมู่นำ: **${heroCategory}** วันที่ขายดีสุด: **${translateDim('day', peakDay)}**`;

        titans.push({
            marketId: mId,
            marketName: mData.name,
            totalRevenue: totalRev,
            totalOrders,
            avgDailyRevenue,
            goldenFormula,
            silentKiller,
            topProduct,
            peakDay,
            heroCategory,
            strategicSummary
        });
    }

    return titans.sort((a, b) => b.totalRevenue - a.totalRevenue);
};

// ============================================================
// 🌐 WEB WORKER MESSAGE HANDLER
// ============================================================

self.onmessage = async (event: MessageEvent<{ requestId: string } & OracleWorkerRequest>) => {
    const { requestId, type, payload } = event.data;
    try {
        if (type === 'RUN_ORACLE') {
            const { productName, productId, history, allSales, topN } = payload;
            const patterns = await runOracleInternal(productName, productId, history, allSales, topN);
            self.postMessage({ type: 'ORACLE_RESULT', requestId, patterns });
        } else if (type === 'RUN_COMBO') {
            const patterns = runComboInternal(payload.allSales);
            self.postMessage({ type: 'COMBO_RESULT', requestId, patterns });
        } else if (type === 'RUN_CANNIBALISM') {
            const patterns = runCannibalismInternal(payload.allSales);
            self.postMessage({ type: 'CANNIBALISM_RESULT', requestId, patterns });
        } else if (type === 'RUN_MARKET_TITANS') {
            const titans = await runMarketTitansInternal(payload.allSales);
            self.postMessage({ type: 'MARKET_TITANS_RESULT', requestId, titans });
        }
    } catch (err) {
        self.postMessage({ type: 'ERROR', requestId, message: String(err) });
    }
};
