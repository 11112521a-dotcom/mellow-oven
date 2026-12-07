// 🦅 Titan Analytics Engine
// The "Data Detective" that mines hard statistical truths from sales history.
// Independent of AI Forecasting. Deterministic Logic Only.

import { Product, ProductSaleLog } from '@/types';

// ================= TYPES =================

export type AnalysisPeriod = '30_DAYS' | '60_DAYS' | '90_DAYS';

export interface TitanInsight {
    type: 'CONDITION_SENSITIVITY' | 'TREND_ALERT' | 'CORRELATION_MATCH' | 'PARETO_RANK';
    severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
    targetProduct: string;
    targetProductId: string;
    title: string;
    description: string;
    metricLabel: string;
    metricValue: number; // e.g., Slope, Correlation Coefficient, % Difference
    actionableAdvice: string;
}

interface DailySales {
    date: string;
    qty: number;
    revenue: number; // Added for Pareto
    isRainy: boolean;
    isPayday: boolean;
    isWeekend: boolean;
}

export interface WeightedTrendResult {
    visitsUsed: number;
    weightedMean: number;
    rawSlope: number;
    normalizedSlope: number;
    growthPercentPerVisit: number;
}

export interface ResidualCorrelationResult {
    correlation: number;
    commonDays: number;
}

// ================= MATH HELPERS =================

/**
 * Calculates the Pearson Correlation Coefficient (r)
 * Range: -1.0 to +1.0
 */
function calculatePearsonCorrelation(x: number[], y: number[]): number {
    const n = x.length;
    if (n !== y.length || n < 2) return 0;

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

    if (varX <= 1e-12 || varY <= 1e-12) return 0;
    const r = cov / Math.sqrt(varX * varY);
    return Math.max(-1, Math.min(1, r));
}

function calculateVisitWeightedAverage(values: number[], halfLifeVisits = 6): number {
    const n = values.length;
    if (n === 0) return 0;
    let weightedSum = 0;
    let totalWeight = 0;
    for (let i = 0; i < n; i++) {
        const w = Math.pow(0.5, (n - 1 - i) / halfLifeVisits);
        weightedSum += w * values[i];
        totalWeight += w;
    }
    return totalWeight > 0 ? weightedSum / totalWeight : 0;
}

/**
 * Calculates Visit-Weighted Least Squares (WLS) Normalized Trend.
 * Uses exponential visit decay (default half-life = 6 visits) matching profitMaxEngine v4.
 */
export function calculateWeightedTrend(
    values: number[],
    options?: { maxVisits?: number; halfLifeVisits?: number }
): WeightedTrendResult {
    const maxVisits = Math.max(1, Math.floor(options?.maxVisits ?? 16));
    const halfLifeVisits =
        options?.halfLifeVisits && Number.isFinite(options.halfLifeVisits) && options.halfLifeVisits > 0
            ? options.halfLifeVisits
            : 6;

    const slice = (values || []).filter((v) => Number.isFinite(v)).slice(-maxVisits);
    const n = slice.length;

    if (n === 0) {
        return {
            visitsUsed: 0,
            weightedMean: 0,
            rawSlope: 0,
            normalizedSlope: 0,
            growthPercentPerVisit: 0,
        };
    }

    const weights = new Array<number>(n);
    let wSum = 0;
    let weightedXSum = 0;
    let weightedYSum = 0;

    for (let i = 0; i < n; i++) {
        const w = Math.pow(0.5, (n - 1 - i) / halfLifeVisits);
        weights[i] = w;
        wSum += w;
        weightedXSum += w * i;
        weightedYSum += w * slice[i];
    }

    const barX = weightedXSum / wSum;
    const weightedMean = weightedYSum / wSum;

    if (n < 2) {
        return {
            visitsUsed: n,
            weightedMean,
            rawSlope: 0,
            normalizedSlope: 0,
            growthPercentPerVisit: 0,
        };
    }

    let covXY = 0;
    let varX = 0;
    for (let i = 0; i < n; i++) {
        const dx = i - barX;
        const dy = slice[i] - weightedMean;
        covXY += weights[i] * dx * dy;
        varX += weights[i] * dx * dx;
    }

    const rawSlope = varX > 1e-12 ? covXY / varX : 0;
    const normalizedSlope = weightedMean > 0 ? rawSlope / weightedMean : 0;
    const growthPercentPerVisit = normalizedSlope * 100;

    return {
        visitsUsed: n,
        weightedMean,
        rawSlope,
        normalizedSlope,
        growthPercentPerVisit,
    };
}

/**
 * Calculates Leave-Pair-Out Residual Pearson Correlation on pairwise-complete days.
 * Removes common market traffic shocks (rain, payday, crowd) using rest-of-shop baseline.
 */
export function calculateResidualCorrelation(
    targetMap: Map<string, number>,
    otherMap: Map<string, number>,
    shopDailyTotals: Map<string, number>,
    minCoOccurrence = 8
): ResidualCorrelationResult | null {
    const commonDates = Array.from(targetMap.keys()).filter((date) => otherMap.has(date));
    if (commonDates.length < minCoOccurrence) {
        return null;
    }

    const n = commonDates.length;
    const qtyA = new Array<number>(n);
    const qtyB = new Array<number>(n);
    const shopTotals = new Array<number>(n);
    const restOfShop = new Array<number>(n);

    let sumA = 0;
    let sumB = 0;
    let sumRest = 0;
    let sumShop = 0;

    for (let i = 0; i < n; i++) {
        const d = commonDates[i];
        const a = targetMap.get(d) ?? 0;
        const b = otherMap.get(d) ?? 0;
        const total = shopDailyTotals.get(d) ?? 0;
        const rest = Math.max(0, total - a - b);

        qtyA[i] = a;
        qtyB[i] = b;
        shopTotals[i] = total;
        restOfShop[i] = rest;

        sumA += a;
        sumB += b;
        sumRest += rest;
        sumShop += total;
    }

    const traffic = sumRest > 0 ? restOfShop : shopTotals;
    const sumTraffic = sumRest > 0 ? sumRest : sumShop;

    const resA = new Array<number>(n);
    const resB = new Array<number>(n);

    if (sumTraffic > 0) {
        const ratioA = sumA / sumTraffic;
        const ratioB = sumB / sumTraffic;
        for (let i = 0; i < n; i++) {
            resA[i] = qtyA[i] - ratioA * traffic[i];
            resB[i] = qtyB[i] - ratioB * traffic[i];
        }
    } else {
        for (let i = 0; i < n; i++) {
            resA[i] = qtyA[i];
            resB[i] = qtyB[i];
        }
    }

    const meanResA = resA.reduce((acc, v) => acc + v, 0) / n;
    const meanResB = resB.reduce((acc, v) => acc + v, 0) / n;

    let cov = 0;
    let varA = 0;
    let varB = 0;
    for (let i = 0; i < n; i++) {
        const da = resA[i] - meanResA;
        const db = resB[i] - meanResB;
        cov += da * db;
        varA += da * da;
        varB += db * db;
    }

    if (varA <= 1e-12 || varB <= 1e-12) {
        return null;
    }

    const correlation = Math.max(-1, Math.min(1, cov / Math.sqrt(varA * varB)));
    if (!Number.isFinite(correlation)) {
        return null;
    }

    return {
        correlation,
        commonDays: n,
    };
}

// ================= MODULES =================

/**
 * 👑 Module D: Pareto Principle (The Vital Few)
 * Identifies the 20% of products driving 80% of the revenue.
 */
/**
 * 🕵️‍♀️ Module E: Contextual Trio (The "Beer & Diapers" Engine)
 * Finds products that have a HIDDEN relationship only in specific contexts.
 * e.g., "Beer & Diapers don't usually sell together, but on FRIDAY EVENINGS they do."
 */
function analyzeContextualCorrelations(
    productName: string,
    productId: string,
    sales: DailySales[], // Target sales
    allProducts: { name: string, id: string, sales: DailySales[] }[]
): TitanInsight[] {
    const insights: TitanInsight[] = [];
    const contexts = [
        { name: 'Friday', filter: (d: DailySales) => new Date(d.date).getDay() === 5, icon: '📅' },
        { name: 'Weekend', filter: (d: DailySales) => new Date(d.date).getDay() === 0 || new Date(d.date).getDay() === 6, icon: '🏖️' },
        { name: 'Rainy Day', filter: (d: DailySales) => d.isRainy, icon: '🌧️' }
    ];

    // 1. Calculate Global Correlations first (Baseline)
    // We need a quick map of global R for comparison
    const targetMap = new Map(sales.map(s => [s.date, s.qty]));

    for (const context of contexts) {
        // Filter Target Sales by Context
        const contextSales = sales.filter(context.filter);
        if (contextSales.length < 4) continue; // Need enough data points for this context

        const contextMap = new Map(contextSales.map(s => [s.date, s.qty]));

        for (const other of allProducts) {
            if (other.id === productId) continue;

            // Align Data for CONTEXT
            const contextDates = other.sales.map(s => s.date).filter(d => contextMap.has(d));
            if (contextDates.length < 4) continue;

            const targetQtyContext = contextDates.map(d => contextMap.get(d) || 0);
            const otherQtyContext = contextDates.map(d => other.sales.find(s => s.date === d)?.qty || 0);

            const rContext = calculatePearsonCorrelation(targetQtyContext, otherQtyContext);

            // If Context Correlation is HIGH (> 0.7)
            if (rContext > 0.75) {
                // ...Check Global Correlation (Baseline)
                // Align Data for GLOBAL
                const commonDates = other.sales.map(s => s.date).filter(d => targetMap.has(d));
                const targetQtyGlobal = commonDates.map(d => targetMap.get(d) || 0);
                const otherQtyGlobal = commonDates.map(d => other.sales.find(s => s.date === d)?.qty || 0);

                const rGlobal = calculatePearsonCorrelation(targetQtyGlobal, otherQtyGlobal);

                // LIFT: Is the context correlation significantly stronger? (+0.3 lift)
                if (rContext > rGlobal + 0.3) {
                    insights.push({
                        type: 'CORRELATION_MATCH', // Reusing type but with special severity/title
                        severity: 'HIGH',
                        targetProduct: productName,
                        targetProductId: productId,
                        title: `${context.icon} ${context.name} Syndrome`,
                        description: `ปกติไม่ค่อยไปด้วยกัน (Global R ${rGlobal.toFixed(2)}) แต่พอถึง "${context.name}" กลับขายคู่กันดีมาก (Context R ${rContext.toFixed(2)}) กับสินค้า "${other.name}"`,
                        metricLabel: 'Correlation Lift',
                        metricValue: ((rContext - rGlobal) * 100), // Show % improvement
                        actionableAdvice: `ทุกๆ ${context.name} ลองจัดวางคู่กับ ${other.name} หรือทำโปรโมชั่นคู่กันเฉพาะวันนี้`
                    });
                }
            }
        }
    }

    // Limit distinct patterns (don't spam 10 friday insights)
    return insights.sort((a, b) => b.metricValue - a.metricValue).slice(0, 1);
}



/**
 * 🌪️ Module A: Contextual Sensitivity Matrix
 * Detects if a product is "Rain Sensitive" or "Payday Dependent"
 */
function analyzeSensitivity(
    productName: string,
    productId: string,
    dailySales: DailySales[]
): TitanInsight[] {
    const insights: TitanInsight[] = [];
    const avgNormal = dailySales.reduce((sum, d) => sum + d.qty, 0) / dailySales.length;

    if (avgNormal < 1) return []; // Ignore low volume items

    // 1. Weather Sensitivity (Rain vs No Rain)
    const rainyDays = dailySales.filter(d => d.isRainy);
    const sunnyDays = dailySales.filter(d => !d.isRainy);

    if (rainyDays.length >= 3 && sunnyDays.length >= 3) { // Tuned threshold
        const avgRain = rainyDays.reduce((sum, d) => sum + d.qty, 0) / rainyDays.length;
        const avgSun = sunnyDays.reduce((sum, d) => sum + d.qty, 0) / sunnyDays.length;

        // Calculate % Difference
        const diffPercent = ((avgRain - avgSun) / avgSun) * 100;

        if (diffPercent < -25) { // Tuned: -30 -> -25 (More sensitive)
            insights.push({
                type: 'CONDITION_SENSITIVITY',
                severity: diffPercent < -50 ? 'HIGH' : 'MEDIUM',
                targetProduct: productName,
                targetProductId: productId,
                title: '🌧️ โรคกลัวฝน (Rain Sensitive)',
                description: `ยอดขายตกลงเฉลี่ย ${Math.abs(diffPercent).toFixed(0)}% ในวันที่ฝนตก`,
                metricLabel: 'Impact',
                metricValue: diffPercent,
                actionableAdvice: `ลดการผลิตลง ${Math.abs(diffPercent * 0.8).toFixed(0)}% ในวันที่มีพยากรณ์ฝน`
            });
        }
    }

    // 2. Payday Boost (Payday vs Normal)
    const paydayDays = dailySales.filter(d => d.isPayday);
    const normalDays = dailySales.filter(d => !d.isPayday);

    if (paydayDays.length >= 3 && normalDays.length >= 3) { // Tuned threshold
        const avgPayday = paydayDays.reduce((sum, d) => sum + d.qty, 0) / paydayDays.length;
        const avgNormalDay = normalDays.reduce((sum, d) => sum + d.qty, 0) / normalDays.length;

        const diffPercent = ((avgPayday - avgNormalDay) / avgNormalDay) * 100;

        if (diffPercent > 15) { // Tuned: 20 -> 15 (More sensitive)
            insights.push({
                type: 'CONDITION_SENSITIVITY',
                severity: 'MEDIUM',
                targetProduct: productName,
                targetProductId: productId,
                title: '💰 ขวัญใจสิ้นเดือน (Payday Hero)',
                description: `ยอดขายพุ่งขึ้น ${diffPercent.toFixed(0)}% ช่วงเงินเดือนออก`,
                metricLabel: 'Boost',
                metricValue: diffPercent,
                actionableAdvice: `เตรียมสต็อกเพิ่ม ${diffPercent.toFixed(0)}% ช่วงวันที่ 25-5 ของเดือน`
            });
        }
    }

    return insights;
}

/**
 * 📉 Module B: Visit-Weighted Normalized Trend Detection (v4.2)
 * Detects "Dying Stars" (Consistent decline) and "Rising Stars" (Consistent growth)
 * Uses WLS slope normalized by weighted mean + minimum 6-visit guard.
 */
function analyzeTrend(
    productName: string,
    productId: string,
    dailySales: DailySales[]
): TitanInsight[] {
    const insights: TitanInsight[] = [];

    // Sort by date ascending
    const sortedSales = [...dailySales].sort((a, b) => a.date.localeCompare(b.date));

    // Minimum Visits Guard: protect new/sparse products from premature labeling
    if (sortedSales.length < 6) return [];

    const quantities = sortedSales.map(d => d.qty);
    const trend = calculateWeightedTrend(quantities, { maxVisits: 16, halfLifeVisits: 6 });

    // Weighted average of last 4 visits vs preceding 4-8 visits
    const recentPeriod = sortedSales.slice(-4);
    const previousPeriod = sortedSales.slice(-12, -4);
    if (previousPeriod.length === 0) return [];

    const avgRecent = calculateVisitWeightedAverage(recentPeriod.map(d => d.qty), 6);
    const avgPrev = calculateVisitWeightedAverage(previousPeriod.map(d => d.qty), 6);

    if (avgPrev <= 0) return [];

    const changePercent = ((avgRecent - avgPrev) / avgPrev) * 100;

    // Dying Star: WLS normalizedSlope < -4%/visit AND weighted recent drop > 15%
    if (trend.normalizedSlope < -0.04 && changePercent < -15) {
        insights.push({
            type: 'TREND_ALERT',
            severity: changePercent < -40 ? 'CRITICAL' : 'HIGH',
            targetProduct: productName,
            targetProductId: productId,
            title: '📉 ดาวร่วง (Dying Star)',
            description: `ยอดขายลดลง ${Math.abs(changePercent).toFixed(0)}% ใน 4 รอบล่าสุด (เฉลี่ย ${trend.growthPercentPerVisit.toFixed(1)}%/รอบ)`,
            metricLabel: 'Drop',
            metricValue: changePercent,
            actionableAdvice: 'พิจารณาจัดโปรโมชั่นกระตุ้นด่วน หรือลดจำนวนการผลิตให้สอดคล้องยอดจริง'
        });
    } else if (trend.normalizedSlope > 0.04 && changePercent > 15) {
        // Rising Star: WLS normalizedSlope > +4%/visit AND weighted recent growth > 15%
        insights.push({
            type: 'TREND_ALERT',
            severity: 'MEDIUM',
            targetProduct: productName,
            targetProductId: productId,
            title: '🚀 ดาวรุ่ง (Rising Star)',
            description: `ยอดขายโตขึ้น +${changePercent.toFixed(0)}% ใน 4 รอบล่าสุด (เฉลี่ย +${trend.growthPercentPerVisit.toFixed(1)}%/รอบ)`,
            metricLabel: 'Growth',
            metricValue: changePercent,
            actionableAdvice: 'อย่าให้ของขาด! โอกาสทองกำลังมา เตรียมสต็อกเพิ่มให้ทันความต้องการ'
        });
    }

    return insights;
}

/**
 * 🔗 Module C: Daily Leave-Pair-Out Residual Correlation (v4.2)
 * Finds true Soulmates and Cannibals after removing common market traffic shocks.
 */
function analyzeCorrelations(
    targetProduct: { name: string, id: string, sales: DailySales[] },
    allProducts: { name: string, id: string, sales: DailySales[] }[],
    shopDailyTotals: Map<string, number>
): TitanInsight[] {
    const insights: TitanInsight[] = [];

    const targetMap = new Map(targetProduct.sales.map(s => [s.date, s.qty]));

    for (const other of allProducts) {
        if (other.id === targetProduct.id) continue;

        const otherMap = new Map(other.sales.map(s => [s.date, s.qty]));
        const residualResult = calculateResidualCorrelation(
            targetMap,
            otherMap,
            shopDailyTotals,
            8
        );

        if (!residualResult) continue;
        const r = residualResult.correlation;

        if (r > 0.55) {
            insights.push({
                type: 'CORRELATION_MATCH',
                severity: 'MEDIUM',
                targetProduct: targetProduct.name,
                targetProductId: targetProduct.id,
                title: '💞 คู่แท้ (Soulmate)',
                description: `ขายดีพร้อมกับ "${other.name}" อย่างสม่ำเสมอหลังหักปัจจัยทราฟฟิกร้าน (r = ${r.toFixed(2)}, ${residualResult.commonDays} วันร่วม)`,
                metricLabel: 'Correlation',
                metricValue: r,
                actionableAdvice: `ลองจัดโปรคู่ หรือวางขายใกล้กันกับ ${other.name}`
            });
        } else if (r < -0.45) {
            insights.push({
                type: 'CORRELATION_MATCH',
                severity: 'HIGH',
                targetProduct: targetProduct.name,
                targetProductId: targetProduct.id,
                title: '🥊 คู่กัด (Cannibal)',
                description: `มักจะแย่งยอดขายกันเองกับ "${other.name}" (r = ${r.toFixed(2)}, ${residualResult.commonDays} วันร่วม)`,
                metricLabel: 'Correlation',
                metricValue: r,
                actionableAdvice: `เลี่ยงการผลิตเยอะพร้อมกันกับ ${other.name} หรือจัดโปรแยกกลุ่มลูกค้า`
            });
        }
    }

    // Limit to top 1 correlation per product to avoid noise
    return insights.sort((a, b) => Math.abs(b.metricValue) - Math.abs(a.metricValue)).slice(0, 1);
}

// ================= MAIN FUNCTION =================

export function runTitanAnalytics(
    salesHistory: ProductSaleLog[],
    products: Product[],
    _daysToAnalyze = 60
): TitanInsight[] {
    const insights: TitanInsight[] = [];

    // 1. Preprocess Data: Group by Product & Date + build Shop Daily Totals
    const productSalesMap = new Map<string, DailySales[]>();
    const shopDailyTotals = new Map<string, number>();

    const isPayday = (dateStr: string) => {
        const d = new Date(dateStr).getDate();
        return d >= 25 || d <= 5;
    };
    const isWeekend = (dateStr: string) => {
        const day = new Date(dateStr).getDay();
        return day === 0 || day === 6;
    };

    salesHistory.forEach(log => {
        const dateKey = (log.saleDate || '').trim().slice(0, 10);
        if (!dateKey) return;
        const qty = Number(log.quantitySold) || 0;
        const rev = Number(log.totalRevenue) || 0;

        shopDailyTotals.set(dateKey, (shopDailyTotals.get(dateKey) || 0) + qty);

        if (!productSalesMap.has(log.productId)) {
            productSalesMap.set(log.productId, []);
        }

        const dayRecord = productSalesMap.get(log.productId)!.find(d => d.date === dateKey);
        if (dayRecord) {
            dayRecord.qty += qty;
            dayRecord.revenue += rev;
        } else {
            productSalesMap.get(log.productId)!.push({
                date: dateKey,
                qty,
                revenue: rev,
                isRainy: log.weatherCondition === 'rain' || log.weatherCondition === 'storm',
                isPayday: isPayday(dateKey),
                isWeekend: isWeekend(dateKey)
            });
        }
    });

    // 2. Run Modules
    const productList = Array.from(productSalesMap.entries()).map(([id, sales]) => ({
        id,
        name: products.find(p => p.id === id)?.name || 'Unknown',
        sales
    }));

    productList.forEach(p => {
        // Module A: Sensitivity
        insights.push(...analyzeSensitivity(p.name, p.id, p.sales));

        // Module B: WLS Normalized Trend
        insights.push(...analyzeTrend(p.name, p.id, p.sales));

        // Module C: Leave-Pair-Out Residual Correlation
        insights.push(...analyzeCorrelations(p, productList, shopDailyTotals));

        // Module E: Contextual Trio (Friday/Rain/Weekend)
        insights.push(...analyzeContextualCorrelations(p.name, p.id, p.sales, productList));
    });

    // Sort by Severity (Critical First)
    const severityScore = { 'CRITICAL': 4, 'HIGH': 3, 'MEDIUM': 2, 'LOW': 1 };
    return insights.sort((a, b) => severityScore[b.severity] - severityScore[a.severity]);
}
