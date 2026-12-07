import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useStore } from '@/src/store';
import {
  calculateProfitMaxForecast,
  extractRealSalesFromEvidence,
  type ForecastOutput,
  type OptimizationMode,
  type ProfitMaxForecastInput,
} from '@/src/lib/forecasting';
import type { WeatherCondition } from '@/src/lib/forecasting/weatherAdjustment';
import {
  forecasterEngine,
  type BatchForecastResultItem,
} from '@/src/lib/forecasting/forecasterEngine';
import {
  fetchWeatherForecast,
  type WeatherForecast,
} from '@/src/lib/forecasting/weatherAPI';
import {
  buildDailyProfitPlan,
  calculateTripOverheadBreakEven,
  computeMarketHistorySummary,
  isMarketSkippedOnDate,
  resolveScheduledMarketForDate,
} from '@/src/lib/forecasting/profitPlanBuilder';
import { resolveFuelPriceForVehicle } from '@/src/lib/finance/fuelCalculator';
import {
  fetchThaiOilPrices,
  getCachedThaiOilPrices,
  type ThaiOilPriceData,
} from '@/src/lib/finance/thaiOilPriceService';
import { analyzeAccuracy } from '@/src/lib/forecasting/accuracyAnalytics';
import type { Product, Variant } from '@/types';
import {
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Bar,
  Legend,
  Area,
  ComposedChart,
} from 'recharts';
import {
  Loader2,
  Calendar,
  Store,
  Package,
  Target,
  ArrowUpRight,
  ArrowDownRight,
  ChevronLeft,
  ChevronsUpDown,
  Info,
  Trash2,
} from 'lucide-react';
import { AccuracyDashboard } from './AccuracyDashboard';
import { MarketScheduler } from './MarketScheduler';
import { ProductionHeroSummary } from './ProductionHeroSummary';
import { ProductionMenuGroupCard } from './ProductionMenuGroupCard';

type PlannerTab = 'plan' | 'accuracy' | 'schedule';

const OPTIMIZATION_MODE_STORAGE_KEY = 'mellow_oven_production_opt_mode';

function loadStoredOptimizationMode(): OptimizationMode {
  try {
    const raw = localStorage.getItem(OPTIMIZATION_MODE_STORAGE_KEY);
    if (raw === 'profit' || raw === 'balanced' || raw === 'low_waste') {
      return raw;
    }
  } catch {
    // Ignore storage access errors safely
  }
  return 'balanced';
}

function normalizeForecastWeather(weather: string): WeatherCondition {
  switch (weather) {
    case 'cloudy':
      return 'cloudy';
    case 'rain':
      return 'rain';
    case 'storm':
      return 'storm';
    case 'wind':
      return 'cloudy';
    case 'cold':
    case 'sunny':
    default:
      return 'sunny';
  }
}

function getTomorrowIsoDate(): string {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const year = tomorrow.getFullYear();
  const month = String(tomorrow.getMonth() + 1).padStart(2, '0');
  const day = String(tomorrow.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export const ProductionPlanner: React.FC = () => {
  const products = useStore((s) => s.products);
  const markets = useStore((s) => s.markets);
  const marketSchedules = useStore((s) => s.marketSchedules);
  const marketTripLogs = useStore((s) => s.marketTripLogs);
  const fetchMarketTripLogs = useStore((s) => s.fetchMarketTripLogs);
  const toggleMarketTripStatus = useStore((s) => s.toggleMarketTripStatus);
  const productSales = useStore((s) => s.productSales);
  const productionForecasts = useStore((s) => s.productionForecasts);
  const dailyInventory = useStore((s) => s.dailyInventory);
  const vehicleConfig = useStore((s) => s.vehicleConfig);

  const [activeTab, setActiveTab] = useState<PlannerTab>('plan');
  const [selectedDate, setSelectedDate] = useState<string>(getTomorrowIsoDate);
  const [selectedWeather, setSelectedWeather] = useState<string>('sunny');
  const [selectedMarket, setSelectedMarket] = useState<string>('');
  const [viewingMarketId, setViewingMarketId] = useState<string | null>(null);

  const [isCalculating, setIsCalculating] = useState(false);
  const [results, setResults] = useState<BatchForecastResultItem[]>([]);
  const [smartWeather, setSmartWeather] = useState<WeatherForecast | null>(null);
  const [isFetchingWeather, setIsFetchingWeather] = useState(false);
  const [oilData, setOilData] = useState<ThaiOilPriceData | null>(null);
  const [cachedOilData, setCachedOilData] = useState<ThaiOilPriceData | null>(() =>
    getCachedThaiOilPrices()
  );
  const [optimizationMode, setOptimizationMode] = useState<OptimizationMode>(
    loadStoredOptimizationMode
  );
  const [expandedProductIds, setExpandedProductIds] = useState<Set<string>>(
    () => new Set()
  );

  // Non-blocking Thai oil price fetch for trip fuel overhead estimate
  useEffect(() => {
    let cancelled = false;
    void fetchThaiOilPrices()
      .then((data) => {
        if (!cancelled && data) {
          setOilData(data);
          setCachedOilData(data);
        }
      })
      .catch(() => {
        // Silently fall back to cached or reference fuel price
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Persist user optimization mode preference safely
  useEffect(() => {
    try {
      localStorage.setItem(OPTIMIZATION_MODE_STORAGE_KEY, optimizationMode);
    } catch {
      // Ignore storage quota errors safely
    }
  }, [optimizationMode]);

  // Track whether user manually picked a market for the currently selected date
  const userSelectedMarketRef = useRef(false);
  const forecastRunIdRef = useRef(0);

  // Safely load marketTripLogs on mount
  useEffect(() => {
    if (typeof fetchMarketTripLogs === 'function') {
      void fetchMarketTripLogs();
    }
  }, [fetchMarketTripLogs]);

  const activeRegularMarkets = useMemo(
    () =>
      markets.filter(
        (m) => m.isActive !== false && (m.type === 'market' || !m.type)
      ),
    [markets]
  );

  const scheduledMarket = useMemo(
    () => resolveScheduledMarketForDate(selectedDate, marketSchedules, markets),
    [selectedDate, marketSchedules, markets]
  );

  const scheduledMarketName = scheduledMarket?.name ?? null;

  const getMarketName = useCallback(
    (marketId: string) => {
      if (!marketId) return 'ทุกตลาด';
      return markets.find((m) => m.id === marketId)?.name || marketId;
    },
    [markets]
  );

  // Auto-select scheduled market for the selected date; fallback to first active regular market
  useEffect(() => {
    if (userSelectedMarketRef.current) return;

    if (scheduledMarket) {
      setSelectedMarket(scheduledMarket.id);
    } else if (activeRegularMarkets.length > 0) {
      setSelectedMarket(activeRegularMarkets[0].id);
    }
  }, [selectedDate, scheduledMarket, activeRegularMarkets]);

  const handleDateChange = useCallback((nextDate: string) => {
    userSelectedMarketRef.current = false;
    setSelectedDate(nextDate);
  }, []);

  const handleMarketChange = useCallback((nextMarketId: string) => {
    userSelectedMarketRef.current = true;
    setSelectedMarket(nextMarketId);
  }, []);

  // Non-blocking weather fetch for selected date
  useEffect(() => {
    let cancelled = false;
    setIsFetchingWeather(true);

    const loadWeather = async () => {
      try {
        const weather = await fetchWeatherForecast(selectedDate, 'sisaket');
        if (!cancelled && weather) {
          setSmartWeather(weather);
          setSelectedWeather(weather.condition);
        }
      } catch (error) {
        console.warn('Could not fetch weather:', error);
      } finally {
        if (!cancelled) {
          setIsFetchingWeather(false);
        }
      }
    };

    void loadWeather();
    return () => {
      cancelled = true;
    };
  }, [selectedDate]);

  const isSkipped = useMemo(
    () => isMarketSkippedOnDate(selectedDate, selectedMarket, marketTripLogs),
    [selectedDate, selectedMarket, marketTripLogs]
  );

  const handleToggleSkip = useCallback(() => {
    if (!selectedMarket || typeof toggleMarketTripStatus !== 'function') return;
    const nextStatus = isSkipped ? 'visited' : 'skipped';
    void toggleMarketTripStatus(
      selectedDate,
      selectedMarket,
      nextStatus,
      getMarketName(selectedMarket)
    );
  }, [
    selectedDate,
    selectedMarket,
    isSkipped,
    toggleMarketTripStatus,
    getMarketName,
  ]);

  // Instant Stochastic Profit-Max v4 Forecast Calculation (no artificial delay)
  const calculateForecasts = useCallback(async () => {
    if (products.length === 0 || isSkipped) {
      setIsCalculating(false);
      return;
    }

    const runId = ++forecastRunIdRef.current;
    setIsCalculating(true);

    const {
      productSales: latestSales,
      markets: latestMarkets,
      dailyInventory: latestDailyInventory,
    } = useStore.getState();

    // Filter out consignment sales from regular market demand forecasting
    const consignmentMarketIds = new Set(
      latestMarkets.filter((m) => m.type === 'consignment').map((m) => m.id)
    );
    const rawRegularMarketSales = latestSales.filter(
      (s) => !s.marketId || !consignmentMarketIds.has(s.marketId)
    );

    const regularMarketSales = extractRealSalesFromEvidence(
      rawRegularMarketSales,
      products,
      latestMarkets
    );

    const trimmedMarketId = selectedMarket.trim();
    const eligibleProducts = products.filter((p) => {
      if (p.isActive === false) return false;
      if (trimmedMarketId && p.marketIds && p.marketIds.length > 0) {
        return p.marketIds.includes(trimmedMarketId);
      }
      return true;
    });

    const forecastItems: {
      id: string;
      name: string;
      product: Product;
      variant?: Variant;
    }[] = [];

    eligibleProducts.forEach((p) => {
      const activeVariants = (p.variants || []).filter(
        (v) => v.isActive !== false
      );
      if (activeVariants.length > 0) {
        activeVariants.forEach((v) => {
          forecastItems.push({
            id: v.id,
            name: `${p.name} - ${v.name}`,
            product: p,
            variant: v,
          });
        });
      } else {
        forecastItems.push({ id: p.id, name: p.name, product: p });
      }
    });

    if (forecastItems.length === 0) {
      if (forecastRunIdRef.current === runId) {
        setResults([]);
        setIsCalculating(false);
      }
      return;
    }

    const marketName = getMarketName(selectedMarket);
    const normalizedWeather = normalizeForecastWeather(selectedWeather);
    const inputsToProcess: ProfitMaxForecastInput[] = forecastItems.map((item) => ({
      product: item.variant
        ? { ...item.product, price: item.variant.price, cost: item.variant.cost }
        : item.product,
      productId: item.product.id,
      variantId: item.variant?.id,
      marketId: selectedMarket,
      marketName,
      targetDate: selectedDate,
      weatherCondition: normalizedWeather,
      productSales: regularMarketSales,
      dailyInventory: latestDailyInventory,
      optimizationMode,
    }));

    try {
      const workerResults = await forecasterEngine.calculateBatchForecasts(
        inputsToProcess,
        true
      );
      if (forecastRunIdRef.current === runId) {
        setResults(workerResults);
      }
    } catch (error) {
      console.warn(
        'Worker calculation failed, falling back to main thread:',
        error
      );
      try {
        const fallbackResults: BatchForecastResultItem[] = inputsToProcess.map(
          (input, idx) => {
            const item = forecastItems[idx];
            const forecast = calculateProfitMaxForecast(input);
            return {
              productId: item.id,
              productName: item.name,
              forecast,
            };
          }
        );
        if (forecastRunIdRef.current === runId) {
          setResults(fallbackResults);
        }
      } catch (fallbackError) {
        console.error('Fallback calculation failed:', fallbackError);
        if (forecastRunIdRef.current === runId) {
          setResults(
            forecastItems.map((item) => ({
              productId: item.id,
              productName: item.name,
              forecast: {} as ForecastOutput,
              error: 'ไม่สามารถคำนวณแผนได้',
            }))
          );
        }
      }
    } finally {
      if (forecastRunIdRef.current === runId) {
        setIsCalculating(false);
      }
    }
  }, [
    products,
    selectedMarket,
    selectedWeather,
    selectedDate,
    productSales,
    dailyInventory,
    optimizationMode,
    isSkipped,
    getMarketName,
  ]);

  useEffect(() => {
    void calculateForecasts();
  }, [calculateForecasts]);

  // Compute market history depth summary for regular (non-consignment) markets
  const marketHistorySummary = useMemo(() => {
    const consignmentMarketIds = new Set(
      markets.filter((m) => m.type === 'consignment').map((m) => m.id)
    );
    const regularSales = productSales.filter(
      (s) => !s.marketId || !consignmentMarketIds.has(s.marketId)
    );
    return computeMarketHistorySummary(regularSales, selectedMarket, markets);
  }, [productSales, selectedMarket, markets]);

  // Build grouped Profit-Max daily plan
  const profitPlan = useMemo(
    () =>
      buildDailyProfitPlan({
        results,
        products,
        selectedMarketId: selectedMarket,
        weatherCondition: selectedWeather,
        targetDate: selectedDate,
      }),
    [results, products, selectedMarket, selectedWeather, selectedDate]
  );

  // Resolve fuel price & compute reactive trip overhead break-even alert
  const resolvedFuelPrice = useMemo(
    () => resolveFuelPriceForVehicle(vehicleConfig, oilData, cachedOilData),
    [vehicleConfig, oilData, cachedOilData]
  );

  const selectedMarketObj = useMemo(
    () =>
      selectedMarket
        ? markets.find((m) => m.id === selectedMarket) ?? null
        : null,
    [markets, selectedMarket]
  );

  const tripBreakEven = useMemo(
    () =>
      calculateTripOverheadBreakEven({
        totalExpectedProfit: profitPlan.totalExpectedProfit,
        market: selectedMarketObj,
        vehicleConfig,
        fuelPricePerLiter: resolvedFuelPrice.price,
        isAllMarkets: !selectedMarket,
      }),
    [
      profitPlan.totalExpectedProfit,
      selectedMarketObj,
      vehicleConfig,
      resolvedFuelPrice.price,
      selectedMarket,
    ]
  );

  // Expand/collapse helpers for multi-variant menu cards
  const expandableGroupIds = useMemo(
    () =>
      profitPlan.groups
        .filter((g) => g.hasVariants)
        .map((g) => g.productId),
    [profitPlan.groups]
  );

  const allExpanded = useMemo(
    () =>
      expandableGroupIds.length > 0 &&
      expandableGroupIds.every((id) => expandedProductIds.has(id)),
    [expandableGroupIds, expandedProductIds]
  );

  const handleToggleExpand = useCallback((productId: string) => {
    setExpandedProductIds((prev) => {
      const next = new Set(prev);
      if (next.has(productId)) {
        next.delete(productId);
      } else {
        next.add(productId);
      }
      return next;
    });
  }, []);

  const handleToggleExpandAll = useCallback(() => {
    if (allExpanded) {
      setExpandedProductIds(new Set());
    } else {
      setExpandedProductIds(new Set(expandableGroupIds));
    }
  }, [allExpanded, expandableGroupIds]);

  // Accuracy Tab Calculations (passing marketTripLogs to filter skipped/non-selling days)
  const accuracyAnalysis = useMemo(() => {
    if (activeTab !== 'accuracy') return null;
    return analyzeAccuracy(
      productionForecasts as any,
      productSales,
      products,
      dailyInventory,
      markets,
      marketTripLogs
    );
  }, [
    activeTab,
    productionForecasts,
    productSales,
    products,
    dailyInventory,
    markets,
    marketTripLogs,
  ]);

  const viewingMarketAnalysis = useMemo(() => {
    if (!viewingMarketId || !accuracyAnalysis) return null;
    const filteredForecasts = productionForecasts.filter(
      (f) => f.marketId === viewingMarketId
    );
    return analyzeAccuracy(
      filteredForecasts as any,
      productSales,
      products,
      dailyInventory,
      markets,
      marketTripLogs
    );
  }, [
    viewingMarketId,
    accuracyAnalysis,
    productionForecasts,
    productSales,
    products,
    dailyInventory,
    markets,
    marketTripLogs,
  ]);

  const tabs: { id: PlannerTab; label: string; icon: React.ReactNode }[] = [
    {
      id: 'plan',
      label: 'แผนการผลิต',
      icon: <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />,
    },
    {
      id: 'accuracy',
      label: 'ความแม่นยำ',
      icon: <Target className="h-4 w-4 shrink-0" aria-hidden="true" />,
    },
    {
      id: 'schedule',
      label: 'ตารางตลาด',
      icon: <Store className="h-4 w-4 shrink-0" aria-hidden="true" />,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Warm Bakery Header & Tabs */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-[#2C1E16]">
            แผนเตรียมขนมประจำวัน
          </h2>
          <p className="mt-0.5 text-sm text-[#6B5548]">
            คำนวณยอดผลิตที่ทำกำไรสูงสุดพร้อมลดของเหลือทิ้งในแต่ละตลาด
          </p>
        </div>

        <div
          role="tablist"
          aria-label="มุมมองแผนการผลิต"
          className="inline-flex self-start overflow-x-auto rounded-xl border border-[#E7DDD1] bg-[#F6EFE6] p-1 md:self-auto"
        >
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] ${
                  isActive
                    ? 'bg-[#FFFBF5] text-[#2C1E16] shadow-xs ring-1 ring-[#E7DDD1]'
                    : 'text-[#6B5548] hover:text-[#2C1E16]'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab 1: Daily Production Plan */}
      {activeTab === 'plan' && (
        <div className="space-y-5">
          <ProductionHeroSummary
            selectedDate={selectedDate}
            onDateChange={handleDateChange}
            selectedMarketId={selectedMarket}
            onMarketChange={handleMarketChange}
            markets={markets}
            scheduledMarketName={scheduledMarketName}
            selectedWeather={selectedWeather}
            onWeatherChange={setSelectedWeather}
            smartWeather={smartWeather}
            isFetchingWeather={isFetchingWeather}
            isCalculating={isCalculating}
            isSkipped={isSkipped}
            onToggleSkip={handleToggleSkip}
            totalQty={profitPlan.totalQty}
            totalExpectedProfit={profitPlan.totalExpectedProfit}
            totalExpectedRevenue={profitPlan.totalExpectedRevenue}
            totalExpectedCost={profitPlan.totalExpectedCost}
            totalExpectedWaste={profitPlan.totalExpectedWaste}
            expectedWasteRatePercent={profitPlan.expectedWasteRatePercent}
            activeMenuCount={profitPlan.activeMenuCount}
            marketHistorySummary={marketHistorySummary}
            tripBreakEven={tripBreakEven}
            optimizationMode={optimizationMode}
            onOptimizationModeChange={setOptimizationMode}
          />

          {/* Menu Production Ledger (hidden when market day is marked as holiday/skipped) */}
          {!isSkipped && (
            <section aria-label="รายการเมนูที่ควรเตรียม" className="space-y-3">
              {/* List Header + Expand/Collapse All */}
              {profitPlan.groups.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                  <div className="flex items-baseline gap-2">
                    <h3 className="text-base font-bold text-[#2C1E16]">
                      รายการเตรียมขนมเรียงตามกำไรคาดหวัง
                    </h3>
                    <span className="text-xs font-medium tabular-nums text-[#7D6658]">
                      {profitPlan.groups.length.toLocaleString('th-TH')} เมนู
                    </span>
                  </div>

                  {expandableGroupIds.length > 0 && (
                    <button
                      type="button"
                      onClick={handleToggleExpandAll}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#E7DDD1] bg-[#FFFBF5] px-3 py-1.5 text-xs font-semibold text-[#5E4033] transition-colors hover:border-[#D9C7B4] hover:bg-[#F6EFE6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309]"
                    >
                      <ChevronsUpDown className="h-3.5 w-3.5 text-[#B45309]" aria-hidden="true" />
                      <span>{allExpanded ? 'พับทั้งหมด' : 'กางทั้งหมด'}</span>
                    </button>
                  )}
                </div>
              )}

              {/* Loading State */}
              {isCalculating && profitPlan.groups.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-[#E7DDD1] bg-[#FFFBF5] py-12 text-[#6B5548]">
                  <Loader2 className="h-7 w-7 animate-spin text-[#B45309]" aria-hidden="true" />
                  <p className="mt-3 text-sm font-medium">
                    กำลังคำนวณยอดเตรียมขนมประจำวัน...
                  </p>
                </div>
              ) : profitPlan.groups.length > 0 ? (
                <div className="space-y-3">
                  {profitPlan.groups.map((group) => (
                    <ProductionMenuGroupCard
                      key={group.productId}
                      group={group}
                      isExpanded={expandedProductIds.has(group.productId)}
                      onToggleExpand={handleToggleExpand}
                    />
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-[#DFC9B1] bg-[#FFFBF5] py-12 text-center text-[#7D6658]">
                  <Package
                    className="mx-auto mb-3 h-10 w-10 text-[#C6B39E]"
                    aria-hidden="true"
                  />
                  <p className="text-sm font-semibold text-[#5E4033]">
                    ไม่มีรายการเมนูสำหรับตลาดนี้
                  </p>
                  <p className="mt-1 text-xs text-[#7D6658]">
                    ลองเลือกตลาดอื่นหรือตรวจสอบการตั้งค่าเมนูที่เปิดขาย
                  </p>
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* Tab 2: Accuracy Dashboard */}
      {activeTab === 'accuracy' && (
        <div className="space-y-6">
          {viewingMarketId ? (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => setViewingMarketId(null)}
                className="inline-flex items-center gap-2 rounded-xl border border-[#E7DDD1] bg-[#FFFBF5] px-4 py-2 text-sm font-semibold text-[#5E4033] transition-colors hover:bg-[#F6EFE6]"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                <span>กลับไปหน้าภาพรวม</span>
              </button>

              {viewingMarketAnalysis ? (
                <AccuracyDashboard data={viewingMarketAnalysis} />
              ) : (
                <div className="py-12 text-center">
                  <Loader2
                    className="mx-auto animate-spin text-[#B45309]"
                    size={32}
                  />
                  <p className="mt-2 text-sm text-[#6B5548]">
                    กำลังวิเคราะห์ข้อมูล...
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-6">
              {accuracyAnalysis &&
                (accuracyAnalysis.summary.skippedDaysCount ?? 0) > 0 && (
                  <div className="flex items-center gap-2.5 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-2.5 text-sm text-[#92400E]">
                    <Info className="h-4 w-4 shrink-0 text-[#B45309]" aria-hidden="true" />
                    <span>
                      ข้าม{' '}
                      <strong className="tabular-nums">
                        {accuracyAnalysis.summary.skippedDaysCount}
                      </strong>{' '}
                      วัน ที่ไม่ได้ออกขาย/วันหยุด เพื่อไม่ให้ดึงคะแนนความแม่นยำลง
                    </span>
                  </div>
                )}

              {/* Global Accuracy Scoreboard */}
              {accuracyAnalysis && accuracyAnalysis.dailyTrend.length > 0 && (
                <div className="rounded-2xl border border-[#E7DDD1] bg-white p-6 shadow-xs sm:p-8">
                  <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-center">
                    <div>
                      <h3 className="flex items-center gap-3 text-xl font-bold text-[#2C1E16]">
                        <span className="rounded-xl bg-[#FEF3C7] p-2.5 text-[#B45309]">
                          <Target size={22} aria-hidden="true" />
                        </span>
                        ภาพรวมความแม่นยำย้อนหลัง (30 วันล่าสุด)
                      </h3>
                      <p className="mt-1.5 text-sm text-[#6B5548]">
                        วัดผลรวมทุกตลาด: เส้นสีม่วงคือความแม่นยำ (%) • แท่งสีแดงคือมูลค่าของเหลือทิ้ง (฿)
                      </p>
                    </div>
                    <div className="flex items-center gap-6">
                      <div className="text-right">
                        <p className="text-xs text-[#7D6658]">ความแม่นยำเฉลี่ย</p>
                        <p className="text-3xl font-black tabular-nums text-[#2C1E16]">
                          {accuracyAnalysis.summary.overallAccuracy.toFixed(1)}
                          <span className="text-lg font-semibold text-[#7D6658]">%</span>
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs text-[#7D6658]">ต้นทุนของเหลือรวม</p>
                        <p className="text-3xl font-black tabular-nums text-[#B91C1C]">
                          ฿{accuracyAnalysis.summary.totalWasteCost.toLocaleString('th-TH')}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="h-[360px] w-full">
                    <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1}>
                      <ComposedChart
                        data={accuracyAnalysis.dailyTrend.slice(-30)}
                        margin={{ top: 16, right: 0, bottom: 16, left: 0 }}
                      >
                        <defs>
                          <linearGradient id="accuracyGradient" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.28} />
                            <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                        <XAxis
                          dataKey="date"
                          tickFormatter={(date) =>
                            new Date(date).toLocaleDateString('th-TH', {
                              day: 'numeric',
                              month: 'short',
                            })
                          }
                          tick={{ fill: '#94a3b8', fontSize: 12 }}
                          tickLine={false}
                          axisLine={false}
                          dy={12}
                        />
                        <YAxis
                          yAxisId="left"
                          domain={[0, 100]}
                          tick={{ fill: '#8b5cf6', fontSize: 12, fontWeight: 600 }}
                          tickLine={false}
                          axisLine={false}
                          unit="%"
                        />
                        <YAxis
                          yAxisId="right"
                          orientation="right"
                          tick={{ fill: '#f87171', fontSize: 12 }}
                          tickLine={false}
                          axisLine={false}
                          tickFormatter={(val) => `฿${val}`}
                        />
                        <Tooltip
                          contentStyle={{
                            borderRadius: '14px',
                            border: 'none',
                            boxShadow: '0 12px 24px -6px rgba(0,0,0,0.12)',
                          }}
                          formatter={(value: string | number, name: string) => {
                            if (name === 'Accuracy') {
                              return [`${parseFloat(String(value)).toFixed(1)}%`, 'ความแม่นยำ'];
                            }
                            if (name === 'Money Lost') {
                              return [`฿${Number(value).toLocaleString('th-TH')}`, 'มูลค่าของเหลือ'];
                            }
                            return [value, name];
                          }}
                          labelFormatter={(label) =>
                            new Date(label).toLocaleDateString('th-TH', {
                              weekday: 'long',
                              day: 'numeric',
                              month: 'long',
                              year: 'numeric',
                            })
                          }
                        />
                        <Legend iconType="circle" wrapperStyle={{ paddingTop: '16px' }} />
                        <Bar
                          yAxisId="right"
                          dataKey="totalWasteCost"
                          name="Money Lost"
                          fill="#f87171"
                          barSize={12}
                          radius={[4, 4, 4, 4]}
                          fillOpacity={0.6}
                        />
                        <Area
                          yAxisId="left"
                          type="monotone"
                          dataKey="accuracy"
                          name="Accuracy"
                          stroke="#8b5cf6"
                          strokeWidth={3.5}
                          fill="url(#accuracyGradient)"
                          dot={{ r: 3.5, strokeWidth: 2, fill: '#fff', stroke: '#8b5cf6' }}
                          activeDot={{ r: 7, strokeWidth: 0, fill: '#8b5cf6' }}
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-lg font-bold text-[#2C1E16]">
                  <Store className="h-5 w-5 text-[#B45309]" aria-hidden="true" />
                  <span>แยกตามตลาด</span>
                </h3>
                <span className="text-sm text-[#7D6658]">
                  เลือกตลาดเพื่อดูรายละเอียดรายวัน
                </span>
              </div>

              {accuracyAnalysis && accuracyAnalysis.marketAccuracy.length > 0 ? (
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                  {accuracyAnalysis.marketAccuracy.map((market, idx) => {
                    const marketId = market.marketId || '';
                    const marketName = market.marketName || marketId;
                    const accuracyValue = market.accuracy ?? 0;
                    const sampleSize = market.sampleSize ?? 0;
                    const wasteQty = market.wasteQty ?? 0;
                    const stockoutQty = market.stockoutQty ?? 0;

                    return (
                      <div
                        key={marketId || idx}
                        className="group relative overflow-hidden rounded-2xl border border-[#E7DDD1] bg-[#FFFBF5] transition-all hover:border-[#D9C7B4] hover:shadow-sm"
                      >
                        <button
                          type="button"
                          onClick={() => setViewingMarketId(marketId)}
                          className="block w-full cursor-pointer p-5 text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#B45309]"
                        >
                          <div className="mb-4 flex items-start justify-between pr-10">
                            <div>
                              <p className="text-xs font-medium text-[#7D6658]">ตลาด</p>
                              <h4 className="mt-0.5 text-lg font-bold text-[#2C1E16] group-hover:text-[#B45309]">
                                {marketName}
                              </h4>
                            </div>
                            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#F6EFE6] text-xs font-bold tabular-nums text-[#5E4033]">
                              {idx + 1}
                            </span>
                          </div>

                          <div className="mb-4 grid grid-cols-2 gap-3">
                            <div className="rounded-xl bg-[#ECFDF5] p-3 text-center">
                              <div
                                className={`text-2xl font-black tabular-nums ${
                                  accuracyValue >= 80
                                    ? 'text-[#047857]'
                                    : 'text-[#B45309]'
                                }`}
                              >
                                {accuracyValue.toFixed(0)}%
                              </div>
                              <div className="text-xs font-medium text-[#047857]">
                                ความแม่นยำ
                              </div>
                            </div>
                            <div className="rounded-xl bg-[#F6EFE6] p-3 text-center">
                              <div className="text-2xl font-black tabular-nums text-[#2C1E16]">
                                {sampleSize}
                              </div>
                              <div className="text-xs font-medium text-[#6B5548]">
                                วันที่ออกขาย
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-between border-t border-[#EFE6DC] pt-3 text-xs">
                            <span className="inline-flex items-center gap-1 font-medium text-[#B45309]">
                              <ArrowUpRight size={14} aria-hidden="true" />
                              เหลือ {wasteQty} ชิ้น
                            </span>
                            <span className="inline-flex items-center gap-1 font-medium text-[#9F1239]">
                              <ArrowDownRight size={14} aria-hidden="true" />
                              ขาด {stockoutQty} ชิ้น
                            </span>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={async (e) => {
                            e.stopPropagation();
                            if (
                              window.confirm(
                                `คุณต้องการลบประวัติการทำนายทั้งหมดของ "${marketName}" ใช่ไหม?\n(ข้อมูลจะหายไปถาวร)`
                              )
                            ) {
                              try {
                                const deleteForecasts =
                                  useStore.getState().deleteForecastsForMarket;
                                await deleteForecasts(marketId);
                                alert(
                                  `ลบประวัติการทำนายของ "${marketName}" เรียบร้อยแล้ว`
                                );
                              } catch (err) {
                                console.error('Delete failed:', err);
                                alert(
                                  'เกิดข้อผิดพลาดในการลบข้อมูล กรุณาลองใหม่อีกครั้ง'
                                );
                              }
                            }
                          }}
                          className="absolute right-4 top-4 z-10 rounded-full bg-[#F6EFE6] p-2 text-[#7D6658] transition-colors hover:bg-red-50 hover:text-red-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                          title="ลบประวัติการทำนาย"
                          aria-label={`ลบประวัติการทำนายของ ${marketName}`}
                        >
                          <Trash2 size={16} aria-hidden="true" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-[#DFC9B1] bg-[#FFFBF5] py-12 text-center">
                  <Target
                    className="mx-auto mb-3 text-[#C6B39E]"
                    size={42}
                    aria-hidden="true"
                  />
                  <p className="text-sm font-medium text-[#6B5548]">
                    ยังไม่มีข้อมูลการขายเพื่อวิเคราะห์ความแม่นยำ
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Market Schedule */}
      {activeTab === 'schedule' && <MarketScheduler />}
    </div>
  );
};
