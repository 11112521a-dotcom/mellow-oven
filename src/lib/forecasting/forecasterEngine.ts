import type { ProfitMaxForecastInput } from './profitMaxEngine';
import type {
  BatchForecastResultItem,
  ForecasterWorkerRequest,
  ForecasterWorkerResponse,
} from './forecaster.worker';

export type { BatchForecastResultItem };

interface PendingCallback {
  resolve: (val: BatchForecastResultItem[]) => void;
  reject: (err: unknown) => void;
  timeoutId: ReturnType<typeof setTimeout>;
}

class ForecasterEngine {
  private worker: Worker | null = null;
  private callbacks: Map<string, PendingCallback> = new Map();

  private ensureWorker(): Worker {
    if (!this.worker) {
      this.worker = new Worker(
        new URL('./forecaster.worker.ts', import.meta.url),
        { type: 'module' }
      );

      this.worker.onmessage = (e: MessageEvent<ForecasterWorkerResponse>) => {
        const { requestId, type, forecasts, message } = e.data;
        const callback = this.callbacks.get(requestId);

        if (!callback) return;

        clearTimeout(callback.timeoutId);
        this.callbacks.delete(requestId);

        if (type === 'ERROR') {
          callback.reject(new Error(message || 'Worker Error'));
        } else if (type === 'FORECASTS_RESULT') {
          callback.resolve(forecasts ?? []);
        }
      };

      this.worker.onerror = (err) => {
        console.error('[Forecaster Worker Error]', err);
      };
    }
    return this.worker;
  }

  public async calculateBatchForecasts(
    inputs: ProfitMaxForecastInput[],
    smartMode: boolean
  ): Promise<BatchForecastResultItem[]> {
    return new Promise((resolve, reject) => {
      const worker = this.ensureWorker();
      const requestId = crypto.randomUUID();

      // Set a timeout to prevent hanging UI
      const timeoutId = setTimeout(() => {
        if (this.callbacks.has(requestId)) {
          this.callbacks.delete(requestId);
          reject(new Error('Forecaster Worker Timeout (> 15s)'));
        }
      }, 15000);

      this.callbacks.set(requestId, { resolve, reject, timeoutId });

      try {
        // Ensure inputs are cleanly serializable object literals to prevent DataCloneError
        const cleanInputs: ProfitMaxForecastInput[] = JSON.parse(
          JSON.stringify(inputs)
        );

        const request: { requestId: string } & ForecasterWorkerRequest = {
          type: 'RUN_FORECASTS',
          requestId,
          payload: { inputs: cleanInputs, smartMode },
        };

        worker.postMessage(request);
      } catch (err) {
        clearTimeout(timeoutId);
        this.callbacks.delete(requestId);
        reject(err);
      }
    });
  }

  public terminate(): void {
    for (const [, cb] of this.callbacks) {
      clearTimeout(cb.timeoutId);
      cb.reject(new Error('Forecaster Worker Terminated'));
    }
    this.callbacks.clear();

    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }
}

export const forecasterEngine = new ForecasterEngine();
