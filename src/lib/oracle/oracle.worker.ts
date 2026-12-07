// =============================================================================
// 🔮 THE ORACLE CORE — THIN WEB WORKER WRAPPER v3.0
// =============================================================================
// Routes heavy Oracle Core v3 statistical mining to a background Web Worker.
// Pure logic lives in ./oracleCoreV3.ts for direct unit testing & reuse.
// =============================================================================

import type { DailyInventory, Market, ProductSaleLog } from '@/types';
import {
  runOracleV3,
  runComboV3,
  runCannibalismV3,
  runMarketTitansV3,
  runOracleSuiteInternal,
  type OraclePattern,
  type MarketTitan,
  type OracleSuiteInput,
  type OracleSuiteResult,
} from './oracleCoreV3';

export type {
  OraclePattern,
  OraclePatternType,
  OraclePatternMetrics,
  OracleReliabilityTier,
  MarketTitan,
  OracleSuiteInput,
  OracleSuiteResult,
} from './oracleCoreV3';

export type OracleWorkerRequest =
  | {
      type: 'RUN_ORACLE';
      payload: {
        productName: string;
        productId: string;
        history: ProductSaleLog[];
        allSales: ProductSaleLog[];
        topN?: number;
        dailyInventory?: DailyInventory[];
        markets?: Market[];
      };
    }
  | {
      type: 'RUN_COMBO';
      payload: {
        allSales: ProductSaleLog[];
        markets?: Market[];
      };
    }
  | {
      type: 'RUN_CANNIBALISM';
      payload: {
        allSales: ProductSaleLog[];
        markets?: Market[];
      };
    }
  | {
      type: 'RUN_MARKET_TITANS';
      payload: {
        allSales: ProductSaleLog[];
        markets?: Market[];
        dailyInventory?: DailyInventory[];
      };
    }
  | {
      type: 'RUN_ORACLE_SUITE';
      payload: OracleSuiteInput;
    };

export type OracleWorkerResponse =
  | { type: 'ORACLE_RESULT'; requestId: string; patterns: OraclePattern[] }
  | { type: 'COMBO_RESULT'; requestId: string; patterns: OraclePattern[] }
  | { type: 'CANNIBALISM_RESULT'; requestId: string; patterns: OraclePattern[] }
  | { type: 'MARKET_TITANS_RESULT'; requestId: string; titans: MarketTitan[] }
  | { type: 'ORACLE_SUITE_RESULT'; requestId: string; suite: OracleSuiteResult }
  | { type: 'ERROR'; requestId: string; message: string };

self.onmessage = (
  event: MessageEvent<{ requestId: string } & OracleWorkerRequest>
) => {
  const { requestId, type, payload } = event.data;

  try {
    if (type === 'RUN_ORACLE') {
      const patterns = runOracleV3(
        payload.productName,
        payload.productId,
        payload.history,
        payload.allSales,
        payload.topN ?? 5,
        payload.dailyInventory,
        payload.markets
      );
      const response: OracleWorkerResponse = {
        type: 'ORACLE_RESULT',
        requestId,
        patterns,
      };
      self.postMessage(response);
      return;
    }

    if (type === 'RUN_COMBO') {
      const patterns = runComboV3(payload.allSales, payload.markets);
      const response: OracleWorkerResponse = {
        type: 'COMBO_RESULT',
        requestId,
        patterns,
      };
      self.postMessage(response);
      return;
    }

    if (type === 'RUN_CANNIBALISM') {
      const patterns = runCannibalismV3(payload.allSales, payload.markets);
      const response: OracleWorkerResponse = {
        type: 'CANNIBALISM_RESULT',
        requestId,
        patterns,
      };
      self.postMessage(response);
      return;
    }

    if (type === 'RUN_MARKET_TITANS') {
      const titans = runMarketTitansV3(
        payload.allSales,
        payload.markets,
        payload.dailyInventory
      );
      const response: OracleWorkerResponse = {
        type: 'MARKET_TITANS_RESULT',
        requestId,
        titans,
      };
      self.postMessage(response);
      return;
    }

    if (type === 'RUN_ORACLE_SUITE') {
      const suite = runOracleSuiteInternal(payload);
      const response: OracleWorkerResponse = {
        type: 'ORACLE_SUITE_RESULT',
        requestId,
        suite,
      };
      self.postMessage(response);
      return;
    }
  } catch (err) {
    const response: OracleWorkerResponse = {
      type: 'ERROR',
      requestId,
      message: err instanceof Error ? err.message : String(err),
    };
    self.postMessage(response);
  }
};
