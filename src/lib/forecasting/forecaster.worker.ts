// =============================================================================
// PRODUCTION FORECASTER — BACKGROUND WORKER (Engine v4)
// =============================================================================

import {
  calculateOptimalProduction,
  type ForecastInput,
  type ForecastOutput,
} from './index';
import {
  calculateProfitMaxForecast,
  type ProfitMaxForecastInput,
} from './profitMaxEngine';
import type { Variant } from '../../../types';

export interface BatchForecastResultItem {
  productId: string;
  productName: string;
  forecast: ForecastOutput;
  error?: string;
}

export interface ForecasterWorkerRequest {
  type: 'RUN_FORECASTS';
  payload: {
    inputs: ProfitMaxForecastInput[];
    smartMode: boolean;
  };
}

export interface ForecasterWorkerResponse {
  type: 'FORECASTS_RESULT' | 'ERROR';
  requestId: string;
  forecasts?: BatchForecastResultItem[];
  message?: string;
}

function buildItemDisplayName(input: ProfitMaxForecastInput): string {
  const baseName = input.product?.name || input.productId;
  if (!input.variantId) return baseName;
  const variantName = input.product?.variants?.find(
    (v: Variant) => v.id === input.variantId
  )?.name;
  return variantName ? `${baseName} - ${variantName}` : baseName;
}

self.onmessage = async (
  event: MessageEvent<{ requestId: string } & ForecasterWorkerRequest>
) => {
  const { requestId, type, payload } = event.data;

  try {
    if (type === 'RUN_FORECASTS') {
      const forecasts: BatchForecastResultItem[] = [];

      for (const input of payload.inputs) {
        const itemId = input.variantId || input.productId;
        const itemName = buildItemDisplayName(input);

        try {
          let forecast: ForecastOutput;
          if (payload.smartMode) {
            forecast = calculateProfitMaxForecast(input);
          } else {
            const legacyInput: ForecastInput = {
              productId: input.productId,
              variantId: input.variantId,
              marketId: input.marketId,
              marketName: input.marketName,
              weatherForecast: input.weatherCondition,
              product: input.product,
              productSales: input.productSales,
              targetDate: input.targetDate,
            };
            forecast = await calculateOptimalProduction(legacyInput);
          }

          forecasts.push({
            productId: itemId,
            productName: itemName,
            forecast,
          });
        } catch (error) {
          console.error(`Failed to forecast ${input.productId}:`, error);
          forecasts.push({
            productId: itemId,
            productName: itemName,
            forecast: {} as ForecastOutput,
            error: String(error),
          });
        }
      }

      const response: ForecasterWorkerResponse = {
        type: 'FORECASTS_RESULT',
        requestId,
        forecasts,
      };
      self.postMessage(response);
    }
  } catch (err) {
    const errorResponse: ForecasterWorkerResponse = {
      type: 'ERROR',
      requestId,
      message: String(err),
    };
    self.postMessage(errorResponse);
  }
};
