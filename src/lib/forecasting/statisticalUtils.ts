// Statistical utility functions for forecasting

/**
 * Calculate factorial (n!)
 */
export function factorial(n: number): number {
    if (n === 0 || n === 1) return 1;
    if (n < 0) return 0;

    let result = 1;
    for (let i = 2; i <= n; i++) {
        result *= i;
    }
    return result;
}

const LANCZOS_G = 7;
const LANCZOS_COEFFS = [
    0.99999999999980993,
    676.5203681218851,
    -1259.1392167224028,
    771.32342877765313,
    -176.61502916214059,
    12.507343278686905,
    -0.13857109526572012,
    9.9843695780195716e-6,
    1.5056327351493116e-7
];
const HALF_LOG_2PI = 0.5 * Math.log(2 * Math.PI);

/**
 * Log Gamma Function using Lanczos approximation directly in log-space.
 * Numerically stable for arbitrarily large z > 0 without overflowing at z > 170.
 */
export function logGamma(z: number): number {
    if (Number.isNaN(z) || !Number.isFinite(z) || z <= 0) return Infinity;

    if (z < 0.5) {
        const sinVal = Math.sin(Math.PI * z);
        if (sinVal <= 0) return Infinity;
        return Math.log(Math.PI) - Math.log(sinVal) - logGamma(1 - z);
    }

    const zm1 = z - 1;
    let x = LANCZOS_COEFFS[0];
    for (let i = 1; i < LANCZOS_COEFFS.length; i++) {
        x += LANCZOS_COEFFS[i] / (zm1 + i);
    }
    const t = zm1 + LANCZOS_G + 0.5;
    const result = HALF_LOG_2PI + (zm1 + 0.5) * Math.log(t) - t + Math.log(x);
    return Number.isFinite(result) ? result : Infinity;
}

/**
 * Poisson Probability Mass Function in log-space: P(X = k)
 * P(X = k) = exp(k * ln(lambda) - lambda - ln(Gamma(k + 1)))
 */
export function poissonPMF(k: number, lambda: number): number {
    if (!Number.isFinite(k) || !Number.isFinite(lambda)) return 0;
    if (k < 0 || !Number.isInteger(k)) return 0;
    if (lambda < 0) return 0;
    if (lambda === 0) return k === 0 ? 1 : 0;

    const logProb = k * Math.log(lambda) - lambda - logGamma(k + 1);
    if (!Number.isFinite(logProb)) return 0;

    const prob = Math.exp(logProb);
    return Number.isFinite(prob) ? prob : 0;
}

/**
 * Poisson Cumulative Distribution Function in log-space: P(X ≤ k)
 */
export function poissonCDF(k: number, lambda: number): number {
    if (!Number.isFinite(k) || k < 0) return 0;
    if (!Number.isFinite(lambda) || lambda <= 0) return 1;

    const targetK = Math.floor(k);
    const upperTailCap = Math.ceil(lambda + 12 * Math.sqrt(lambda) + 20);
    if (targetK >= upperTailCap) return 1;

    const maxK = Math.min(targetK, upperTailCap, 20000);
    let cdf = 0;

    for (let i = 0; i <= maxK; i++) {
        const pmf = poissonPMF(i, lambda);
        cdf += pmf;
        if (i > lambda && pmf < 1e-15 && cdf > 0.999999999999) {
            break;
        }
    }

    return Math.max(0, Math.min(cdf, 1));
}

/**
 * Calculate Interquartile Range (IQR) and detect outliers
 */
export function calculateIQR(data: number[]): {
    Q1: number;
    Q3: number;
    IQR: number;
    median: number;
    lowerBound: number;
    upperBound: number;
} {
    const sorted = [...data].sort((a, b) => a - b);
    const n = sorted.length;

    const Q1 = sorted[Math.floor(n * 0.25)];
    const Q3 = sorted[Math.floor(n * 0.75)];
    const median = sorted[Math.floor(n * 0.5)];
    const IQR = Q3 - Q1;

    return {
        Q1,
        Q3,
        IQR,
        median,
        lowerBound: Q1 - 1.5 * IQR,
        upperBound: Q3 + 1.5 * IQR
    };
}

/**
 * Remove outliers using IQR method
 */
export function removeOutliers(data: number[]): {
    cleaned: number[];
    outliers: number[];
    stats: ReturnType<typeof calculateIQR>;
} {
    const stats = calculateIQR(data);
    const cleaned: number[] = [];
    const outliers: number[] = [];

    data.forEach(value => {
        if (value >= stats.lowerBound && value <= stats.upperBound) {
            cleaned.push(value);
        } else {
            outliers.push(value);
        }
    });

    return { cleaned, outliers, stats };
}

/**
 * Calculate time-decay weight for exponential smoothing
 * w_i = exp(-α × days_ago)
 */
export function timeDecayWeight(daysAgo: number, decayRate: number = 0.05): number {
    return Math.exp(-decayRate * daysAgo);
}

/**
 * Calculate weighted average with time decay
 */
export function weightedMovingAverage(
    values: number[],
    daysAgo: number[],
    decayRate: number = 0.05
): number {
    if (values.length === 0 || values.length !== daysAgo.length) return 0;

    let weightedSum = 0;
    let totalWeight = 0;

    for (let i = 0; i < values.length; i++) {
        const weight = timeDecayWeight(daysAgo[i], decayRate);
        weightedSum += values[i] * weight;
        totalWeight += weight;
    }

    return totalWeight > 0 ? weightedSum / totalWeight : 0;
}

/**
 * Calculate standard deviation
 */
export function standardDeviation(data: number[]): number {
    if (data.length === 0) return 0;

    const mean = data.reduce((sum, val) => sum + val, 0) / data.length;
    const squaredDiffs = data.map(val => Math.pow(val - mean, 2));
    const variance = squaredDiffs.reduce((sum, val) => sum + val, 0) / data.length;

    return Math.sqrt(variance);
}

/**
 * Calculate Mean
 */
export function calculateMean(data: number[]): number {
    if (data.length === 0) return 0;
    return data.reduce((sum, val) => sum + val, 0) / data.length;
}

/**
 * Calculate Variance
 */
export function calculateVariance(data: number[]): number {
    if (data.length === 0) return 0;
    const mean = calculateMean(data);
    const squaredDiffs = data.map(val => Math.pow(val - mean, 2));
    return squaredDiffs.reduce((sum, val) => sum + val, 0) / data.length;
}

/**
 * Negative Binomial Probability Mass Function in log-space
 * P(X = k) = exp(lnGamma(k + r) - lnGamma(k + 1) - lnGamma(r) + r*ln(p) + k*ln(1-p))
 * SAFETY: Returns 0 for invalid parameters instead of NaN
 */
export function negativeBinomialPMF(k: number, r: number, p: number): number {
    if (k < 0 || !Number.isInteger(k)) return 0;
    if (r <= 0 || !Number.isFinite(r)) return 0;
    if (p <= 0 || p >= 1 || !Number.isFinite(p)) return 0;

    // Normal approximation guard only for extreme r > 5000
    if (r > 5000) {
        const mean = (r * (1 - p)) / p;
        const std = Math.sqrt(r * (1 - p)) / p;
        if (std <= 0 || !Number.isFinite(std)) return 0;
        const z = (k - mean) / std;
        const approx = Math.exp(-0.5 * z * z) / (std * Math.sqrt(2 * Math.PI));
        return Number.isFinite(approx) ? approx : 0;
    }

    const logProb =
        logGamma(k + r) -
        logGamma(k + 1) -
        logGamma(r) +
        r * Math.log(p) +
        k * Math.log(1 - p);

    if (!Number.isFinite(logProb)) return 0;

    const result = Math.exp(logProb);
    return Number.isFinite(result) ? result : 0;
}

/**
 * Negative Binomial Cumulative Distribution Function in log-space
 * SAFETY: Includes NaN guard, iteration cap, and right-tail convergence exit
 */
export function negativeBinomialCDF(k: number, r: number, p: number): number {
    if (!Number.isFinite(k) || k < 0) return 0;
    if (r <= 0 || !Number.isFinite(r)) return 0.5;
    if (p <= 0 || p >= 1 || !Number.isFinite(p)) return 0.5;

    const targetK = Math.floor(k);
    const mean = (r * (1 - p)) / p;
    const std = Math.sqrt(r * (1 - p)) / p;
    const upperTailCap = Math.ceil(mean + 14 * std + 25);
    if (targetK >= upperTailCap) return 1;

    const maxIterations = Math.min(targetK, upperTailCap, 20000);
    let cdf = 0;

    for (let i = 0; i <= maxIterations; i++) {
        const pmf = negativeBinomialPMF(i, r, p);
        cdf += pmf;

        if (i > mean && pmf < 1e-13 && cdf > 0.999999999) {
            break;
        }
    }

    if (!Number.isFinite(cdf)) return 0.5;
    return Math.max(0, Math.min(cdf, 1));
}

/**
 * Holt-Winters Triple Exponential Smoothing (Additive)
 * Level (L), Trend (T), Seasonality (S)
 */
export function holtWinters(
    data: number[],
    seasonLength: number = 7,
    alpha: number = 0.2, // Level smoothing
    beta: number = 0.1,  // Trend smoothing
    gamma: number = 0.1  // Seasonality smoothing
): number {
    if (data.length < seasonLength * 2) {
        // Fallback to simple average if not enough data for 2 seasons
        return calculateMean(data);
    }

    const n = data.length;
    let L = calculateMean(data.slice(0, seasonLength)); // Initial Level
    let T = (calculateMean(data.slice(seasonLength, seasonLength * 2)) - calculateMean(data.slice(0, seasonLength))) / seasonLength; // Initial Trend

    // Initial Seasonality Indices
    const S: number[] = [];
    for (let i = 0; i < seasonLength; i++) {
        S.push(data[i] - L);
    }

    // Iterative Smoothing
    for (let i = seasonLength; i < n; i++) {
        const lastL = L;
        const lastT = T;
        const seasonIdx = i % seasonLength;
        const lastS = S[seasonIdx];

        // Update Level
        L = alpha * (data[i] - lastS) + (1 - alpha) * (lastL + lastT);

        // Update Trend
        T = beta * (L - lastL) + (1 - beta) * lastT;

        // Update Seasonality
        S[seasonIdx] = gamma * (data[i] - L) + (1 - gamma) * lastS;
    }

    // Forecast for next period (m=1)
    const nextSeasonIdx = n % seasonLength;
    const forecast = L + T + S[nextSeasonIdx];

    return Math.max(0, forecast); // Ensure non-negative
}
