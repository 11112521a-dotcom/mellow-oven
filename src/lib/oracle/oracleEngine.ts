// =============================================================================
// 🔮 ORACLE ENGINE — PROXY LAYER v3.0
// =============================================================================
// Public API for Oracle Core v3.
// Routes heavy computation to a singleton Web Worker and clears all timers cleanly.
// =============================================================================

import type { DailyInventory, Market, ProductSaleLog } from '@/types';
import type {
  OraclePattern,
  MarketTitan,
  OracleSuiteInput,
  OracleSuiteResult,
} from './oracleCoreV3';
import type { OracleWorkerRequest, OracleWorkerResponse } from './oracle.worker';

// Re-export v3 types directly from pure core
export type {
  OracleReliabilityTier,
  OraclePatternType,
  OraclePatternMetrics,
  OraclePattern,
  MarketTitan,
  OracleSuiteInput,
  OracleSuiteResult,
} from './oracleCoreV3';

type PendingRequest = {
  resolve: (result: unknown) => void;
  reject: (err: Error) => void;
  timeoutId: ReturnType<typeof setTimeout>;
};

// ─── Singleton Worker (created once, reused) ─────────────────────────────────
let _worker: Worker | null = null;
const _pending = new Map<string, PendingRequest>();

function getWorker(): Worker {
  if (!_worker) {
    _worker = new Worker(new URL('./oracle.worker.ts', import.meta.url), {
      type: 'module',
    });

    _worker.onmessage = (event: MessageEvent<OracleWorkerResponse>) => {
      const data = event.data;
      const pending = _pending.get(data.requestId);
      if (!pending) return;

      clearTimeout(pending.timeoutId);
      _pending.delete(data.requestId);

      if (data.type === 'ERROR') {
        pending.reject(new Error(data.message));
      } else if (data.type === 'MARKET_TITANS_RESULT') {
        pending.resolve(data.titans ?? []);
      } else if (data.type === 'ORACLE_SUITE_RESULT') {
        pending.resolve(data.suite);
      } else {
        pending.resolve(data.patterns ?? []);
      }
    };

    _worker.onerror = (err) => {
      console.error('[Oracle Worker] Uncaught error:', err);
      _pending.forEach((p) => {
        clearTimeout(p.timeoutId);
        p.reject(new Error(err.message || 'Oracle Worker failed'));
      });
      _pending.clear();
      _worker = null;
    };
  }
  return _worker;
}

function sendToWorker<T>(request: OracleWorkerRequest): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const requestId = `${request.type}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const timeoutId = setTimeout(() => {
      if (_pending.has(requestId)) {
        _pending.delete(requestId);
        reject(new Error(`[Oracle] Request ${requestId} timed out`));
      }
    }, 15_000);

    _pending.set(requestId, {
      resolve: (val: unknown) => resolve(val as T),
      reject,
      timeoutId,
    });

    try {
      getWorker().postMessage({ requestId, ...request });
    } catch (err) {
      clearTimeout(timeoutId);
      _pending.delete(requestId);
      reject(err instanceof Error ? err : new Error(String(err)));
    }
  });
}

// ─── PUBLIC API ───────────────────────────────────────────────────────────────

/**
 * Run Oracle v3 full suite (all SKUs, Stockout Goldmines, Waste Traps, Combos, Cannibalism, Market Titans).
 */
export async function runOracleSuite(
  input: OracleSuiteInput
): Promise<OracleSuiteResult> {
  return sendToWorker<OracleSuiteResult>({
    type: 'RUN_ORACLE_SUITE',
    payload: input,
  });
}

/**
 * Run Oracle pattern mining for a single product/SKU.
 */
export async function runOracle(
  productName: string,
  productId: string,
  history: ProductSaleLog[],
  allSales: ProductSaleLog[],
  topN = 5,
  dailyInventory?: DailyInventory[],
  markets?: Market[]
): Promise<OraclePattern[]> {
  return sendToWorker<OraclePattern[]>({
    type: 'RUN_ORACLE',
    payload: {
      productName,
      productId,
      history,
      allSales,
      topN,
      dailyInventory,
      markets,
    },
  });
}

/**
 * Run Combo (Leave-Pair-Out Residual Correlation) analysis across all SKUs.
 */
export async function runComboAnalysis(
  allSales: ProductSaleLog[],
  markets?: Market[]
): Promise<OraclePattern[]> {
  return sendToWorker<OraclePattern[]>({
    type: 'RUN_COMBO',
    payload: { allSales, markets },
  });
}

/**
 * Run Same-Market Traffic-Normalized Cannibalism detection.
 */
export async function runCannibalismCheck(
  allSales: ProductSaleLog[],
  markets?: Market[]
): Promise<OraclePattern[]> {
  return sendToWorker<OraclePattern[]>({
    type: 'RUN_CANNIBALISM',
    payload: { allSales, markets },
  });
}

/**
 * Run Market Titans Analysis — extracts verified/early Golden Formula and Silent Killer per Market (no fake fallbacks).
 */
export async function runMarketTitans(
  allSales: ProductSaleLog[],
  markets?: Market[],
  dailyInventory?: DailyInventory[]
): Promise<MarketTitan[]> {
  return sendToWorker<MarketTitan[]>({
    type: 'RUN_MARKET_TITANS',
    payload: { allSales, markets, dailyInventory },
  });
}

/**
 * Terminate the worker and clear all pending timeouts.
 */
export function terminateOracleWorker(): void {
  _pending.forEach((p) => {
    clearTimeout(p.timeoutId);
  });
  _pending.clear();
  if (_worker) {
    _worker.terminate();
    _worker = null;
  }
}
