import React, { useEffect, useId, useState } from 'react';
import {
  Check,
  ChevronDown,
  Fuel,
  Loader2,
  Plus,
  Receipt,
  RefreshCw,
  Route,
  Save,
  SlidersHorizontal,
  Target,
  Wallet,
  X,
} from 'lucide-react';
import type {
  DebtAllocationConfig,
  Jar,
  Market,
  VehicleConfig,
} from '@/types';
import { formatCurrency } from '@/src/lib/utils';
import {
  getJarColorToken,
  getJarDisplayName,
  getJarIconComponent,
} from '@/src/lib/finance/jarRegistry';
import {
  calculateFuelCost,
  type FuelTripItem,
} from '@/src/lib/finance/fuelCalculator';
import type { FinancialWaterfallSummary } from '@/src/lib/finance/waterfallCalculator';
import { NumberInput } from '@/src/components/ui/NumberInput';

export interface ProfitDateOption {
  date: string;
  amount: number;
}

export interface ExtraFuelTripItem {
  id: string;
  marketId: string;
  marketName: string;
  roundTripDistanceKm: number;
  fuelCost: number;
  hasDistanceConfigured: boolean;
}

export interface FuelSourceBadgeInfo {
  label: string;
  className: string;
}

export interface AllocationWaterfallLedgerProps {
  allocationSource: 'manual' | 'profit';
  selectedProfitDate: string;
  onSelectProfitDate: (date: string) => void;
  availableDates: ProfitDateOption[];
  unallocatedBalance: number;

  manualAmount: number;
  onManualAmountChange: (value: number) => void;

  waterfall: FinancialWaterfallSummary;

  // Debt-First
  debtConfig: DebtAllocationConfig;
  onToggleDebt: (enabled: boolean) => void | Promise<void>;
  onSaveDebtConfig: (updates: Partial<DebtAllocationConfig>) => void | Promise<void>;
  manualStackDays: number;
  onManualStackDaysChange: (days: number) => void;

  // Fuel Deduction
  vehicleConfig: VehicleConfig;
  onToggleFuel: (enabled: boolean) => void | Promise<void>;
  fuelStationLabel: string;
  fuelTypeLabel: string;
  resolvedFuelPrice: number;
  fuelSourceBadge: FuelSourceBadgeInfo;
  isRefreshingOil: boolean;
  onRefreshOilPrices: () => void;
  activeAutoTrips: FuelTripItem[];
  excludedAutoTripCount: number;
  onExcludeAutoTrip: (tripKey: string) => void;
  onRestoreAutoTrips: () => void;
  extraTrips: ExtraFuelTripItem[];
  onRemoveExtraTrip: (tripId: string) => void;
  selectableMarkets: Market[];
  marketPickerId: string;
  onMarketPickerChange: (marketId: string) => void;
  onAddExtraTrip: () => void;
  totalTripDistanceKm: number;
  calculatedTripFuelCost: number;
  fuelOverrideInput: string | null;
  onFuelOverrideChange: (value: string | null) => void;

  // Jar Preview
  activeJars: Jar[];
  currentAllocations: Record<string, number>;
  previewAmounts: Record<string, number>;
  remainderJarId: string | null;
}

const DECIMAL_INPUT_PATTERN = /^\d*\.?\d*$/;

function formatThaiShortDate(dateStr: string): string {
  const parts = dateStr.slice(0, 10).split('-').map(Number);
  if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
    const localDate = new Date(parts[0], parts[1] - 1, parts[2]);
    if (!Number.isNaN(localDate.getTime())) {
      return localDate.toLocaleDateString('th-TH', {
        day: 'numeric',
        month: 'short',
      });
    }
  }
  const fallback = new Date(dateStr);
  if (!Number.isNaN(fallback.getTime())) {
    return fallback.toLocaleDateString('th-TH', {
      day: 'numeric',
      month: 'short',
    });
  }
  return dateStr;
}

function parseNonNegativeDecimal(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '.') return 0;
  const parsed = Number.parseFloat(trimmed);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export const AllocationWaterfallLedger: React.FC<AllocationWaterfallLedgerProps> = ({
  allocationSource,
  selectedProfitDate,
  onSelectProfitDate,
  availableDates,
  unallocatedBalance,
  manualAmount,
  onManualAmountChange,
  waterfall,
  debtConfig,
  onToggleDebt,
  onSaveDebtConfig,
  manualStackDays,
  onManualStackDaysChange,
  vehicleConfig,
  onToggleFuel,
  fuelStationLabel,
  fuelTypeLabel,
  resolvedFuelPrice,
  fuelSourceBadge,
  isRefreshingOil,
  onRefreshOilPrices,
  activeAutoTrips,
  excludedAutoTripCount,
  onExcludeAutoTrip,
  onRestoreAutoTrips,
  extraTrips,
  onRemoveExtraTrip,
  selectableMarkets,
  marketPickerId,
  onMarketPickerChange,
  onAddExtraTrip,
  totalTripDistanceKm,
  calculatedTripFuelCost,
  fuelOverrideInput,
  onFuelOverrideChange,
  activeJars,
  currentAllocations,
  previewAmounts,
  remainderJarId,
}) => {
  const dateSelectId = useId();
  const manualAmountId = useId();
  const costPanelId = useId();
  const debtPanelId = useId();
  const fuelPanelId = useId();
  const jarPreviewPanelId = useId();
  const marketSelectId = useId();
  const fuelOverrideId = useId();

  const fixedAmountId = useId();
  const safetyThresholdId = useId();
  const safetyRatioId = useId();
  const targetAmountId = useId();
  const accumulatedAmountId = useId();

  // Collapsible drawers — all collapsed by default
  const [showCostDetails, setShowCostDetails] = useState(false);
  const [showDebtDrawer, setShowDebtDrawer] = useState(false);
  const [showFuelDrawer, setShowFuelDrawer] = useState(false);
  const [showJarPreview, setShowJarPreview] = useState(false);

  // String draft state for Debt-First 5 numeric fields (Zero Sticky Zero)
  const [debtDraft, setDebtDraft] = useState({
    fixedAmount: String(debtConfig.fixedAmount ?? 0),
    safetyThreshold: String(debtConfig.safetyThreshold ?? 0),
    safetyRatioPct: String(Math.round((debtConfig.safetyRatio ?? 0) * 10000) / 100),
    targetAmount: String(debtConfig.targetAmount ?? 0),
    accumulatedAmount: String(debtConfig.accumulatedAmount ?? 0),
  });
  const [isSavingDebt, setIsSavingDebt] = useState(false);
  const [debtSavedFeedback, setDebtSavedFeedback] = useState(false);

  useEffect(() => {
    setDebtDraft({
      fixedAmount: String(debtConfig.fixedAmount ?? 0),
      safetyThreshold: String(debtConfig.safetyThreshold ?? 0),
      safetyRatioPct: String(Math.round((debtConfig.safetyRatio ?? 0) * 10000) / 100),
      targetAmount: String(debtConfig.targetAmount ?? 0),
      accumulatedAmount: String(debtConfig.accumulatedAmount ?? 0),
    });
  }, [debtConfig]);

  const handleDebtFieldChange =
    (field: keyof typeof debtDraft) =>
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const raw = e.target.value.replace(/,/g, '');
      if (raw !== '' && !DECIMAL_INPUT_PATTERN.test(raw)) return;
      setDebtDraft((prev) => ({ ...prev, [field]: raw }));
    };

  const handleSaveDebt = async () => {
    if (isSavingDebt) return;
    setIsSavingDebt(true);
    setDebtSavedFeedback(false);
    try {
      const ratioPct = Math.min(100, parseNonNegativeDecimal(debtDraft.safetyRatioPct));
      await onSaveDebtConfig({
        fixedAmount: parseNonNegativeDecimal(debtDraft.fixedAmount),
        safetyThreshold: parseNonNegativeDecimal(debtDraft.safetyThreshold),
        safetyRatio: Math.round(ratioPct * 100) / 10000,
        targetAmount: parseNonNegativeDecimal(debtDraft.targetAmount),
        accumulatedAmount: parseNonNegativeDecimal(debtDraft.accumulatedAmount),
      });
      setDebtSavedFeedback(true);
      setTimeout(() => setDebtSavedFeedback(false), 2500);
    } finally {
      setIsSavingDebt(false);
    }
  };

  const debtProgressPct =
    debtConfig.targetAmount > 0
      ? Math.min(100, Math.max(0, (debtConfig.accumulatedAmount / debtConfig.targetAmount) * 100))
      : 0;

  const totalTripCount = activeAutoTrips.length + extraTrips.length;
  const vehicleNameLabel = vehicleConfig.vehicleName?.trim() || 'รถร้าน';

  const debtSubtitle = (() => {
    const accStr = formatCurrency(debtConfig.accumulatedAmount);
    const targetStr = formatCurrency(debtConfig.targetAmount);
    if (!debtConfig.isEnabled) {
      return `ปิดการหักหนี้ชั่วคราว • สะสม ${accStr} / ${targetStr}`;
    }
    if (waterfall.debtDays > 1) {
      return `หัก ${waterfall.debtDays} วัน × ${formatCurrency(waterfall.debtPerDay)}${
        waterfall.debtIsBelowThreshold ? ' (กันสำรอง)' : ''
      } • สะสม ${accStr} / ${targetStr}`;
    }
    const perDayDisplay =
      waterfall.debtDeducted > 0 ? waterfall.debtPerDay : debtConfig.fixedAmount;
    return `หักรายวัน ${formatCurrency(perDayDisplay)}${
      waterfall.debtIsBelowThreshold ? ' (กันสำรอง)' : ''
    } • สะสม ${accStr} / ${targetStr}`;
  })();

  const fuelSubtitle = (() => {
    const base = `${vehicleNameLabel} • ${fuelStationLabel} ${fuelTypeLabel} ฿${resolvedFuelPrice.toFixed(2)}/ลิตร`;
    if (vehicleConfig.isFuelDeductionEnabled && totalTripCount > 0) {
      const kmPart =
        totalTripDistanceKm > 0
          ? ` (${totalTripDistanceKm.toLocaleString('th-TH')} กม.)`
          : '';
      return `${base} • ${totalTripCount} ทริป${kmPart}`;
    }
    return base;
  })();

  const showReconciliationNote =
    allocationSource === 'profit' &&
    waterfall.showRevenueAndCost &&
    Math.abs(waterfall.reconciliationDelta) >= 1;

  return (
    <section
      aria-label="ใบสรุปการเงินก่อนแบ่งเข้ากระเป๋า"
      className="overflow-hidden rounded-2xl border border-[#E7DDD1] bg-[#FFFBF5] text-[#2C1E16] shadow-xs"
    >
      {/* Top Date Selector (Profit mode only) */}
      {allocationSource === 'profit' && (
        <div className="border-b border-[#E7DDD1] bg-[#F6EFE6] px-4 py-3.5 sm:px-5">
          <label
            htmlFor={dateSelectId}
            className="mb-1.5 block text-xs font-semibold text-[#047857]"
          >
            เลือกวันที่ของกำไรรอจัดสรร
          </label>
          <select
            id={dateSelectId}
            value={selectedProfitDate}
            onChange={(e) => onSelectProfitDate(e.target.value)}
            className="min-h-[42px] w-full cursor-pointer rounded-xl border border-[#DFD2C3] bg-[#FFFBF5] px-3.5 py-2 text-sm font-bold tabular-nums text-[#2C1E16] outline-none transition-colors focus:border-[#047857] focus:ring-2 focus:ring-[#047857]/20"
          >
            <option value="all">
              ยอดรวมทั้งหมด ({formatCurrency(unallocatedBalance)})
            </option>
            {availableDates.map((item) => (
              <option key={item.date} value={item.date}>
                {formatThaiShortDate(item.date)} — {formatCurrency(item.amount)}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Card Header */}
      <div className="flex items-center justify-between gap-2 border-b border-[#E7DDD1] px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2 min-w-0">
          <Receipt size={16} className="shrink-0 text-[#B45309]" aria-hidden="true" />
          <h3 className="truncate text-sm font-bold text-[#2C1E16]">
            ใบสรุปการเงินก่อนแบ่งเข้ากระเป๋า
          </h3>
        </div>
        {waterfall.showRevenueAndCost && waterfall.matchedMarketNames.length > 0 && (
          <span className="max-w-[45%] truncate rounded-full border border-[#E7DDD1] bg-[#F6EFE6] px-2.5 py-0.5 text-[11px] font-medium text-[#6B5548]">
            {waterfall.matchedMarketNames.join(', ')}
          </span>
        )}
      </div>

      {/* Receipt Ledger Rows */}
      <div className="divide-y divide-[#EFE6DC]">
        {/* Row 1: รายได้วันนี้ (Only when showRevenueAndCost) */}
        {waterfall.showRevenueAndCost && (
          <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#2C1E16]">รายได้วันนี้</p>
              <p className="text-[11px] text-[#7D6658]">
                ยอดขายหน้าร้านก่อนหักต้นทุน
              </p>
            </div>
            <p className="shrink-0 text-base font-bold tabular-nums text-[#2C1E16]">
              {formatCurrency(waterfall.grossRevenue)}
            </p>
          </div>
        )}

        {/* Row 2: ต้นทุน (Only when showRevenueAndCost) */}
        {waterfall.showRevenueAndCost && (
          <div className="px-4 py-3 sm:px-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <p className="text-sm font-semibold text-[#2C1E16]">ต้นทุน</p>
                <button
                  type="button"
                  onClick={() => setShowCostDetails((prev) => !prev)}
                  aria-expanded={showCostDetails}
                  aria-controls={costPanelId}
                  className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-[#E7DDD1] bg-[#F6EFE6] px-2 py-0.5 text-[11px] font-semibold text-[#6B5548] transition-colors hover:border-[#DFD2C3] hover:text-[#2C1E16] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309]"
                >
                  <span>รายละเอียด</span>
                  <ChevronDown
                    size={13}
                    aria-hidden="true"
                    className={`transition-transform duration-200 ${
                      showCostDetails ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              </div>
              <p className="shrink-0 text-base font-bold tabular-nums text-[#B45309]">
                -{formatCurrency(waterfall.totalCost)}
              </p>
            </div>

            {showCostDetails && (
              <div
                id={costPanelId}
                className="mt-2.5 space-y-1.5 rounded-xl border border-[#E7DDD1] bg-[#F6EFE6] px-3.5 py-2.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#6B5548]">ต้นทุนขาย (COGS)</span>
                  <span className="font-semibold tabular-nums text-[#2C1E16]">
                    -{formatCurrency(waterfall.cogsCost)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={
                      waterfall.wasteCost > 0
                        ? 'font-semibold text-rose-700'
                        : 'text-[#6B5548]'
                    }
                  >
                    ต้นทุนของเสีย
                  </span>
                  <span
                    className={`font-semibold tabular-nums ${
                      waterfall.wasteCost > 0 ? 'text-rose-700' : 'text-[#7D6658]'
                    }`}
                  >
                    -{formatCurrency(waterfall.wasteCost)}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Row 3: กำไรสุทธิ / ยอดสุทธิ */}
        <div
          className={`px-4 py-3.5 sm:px-5 ${
            waterfall.showRevenueAndCost ? 'border-t-2 border-t-[#DFD2C3] bg-[#F6EFE6]/45' : ''
          }`}
        >
          {allocationSource === 'profit' ? (
            <div>
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#2C1E16]">
                    {waterfall.showRevenueAndCost ? 'กำไรสุทธิ' : 'ยอดกำไรรอจัดสรร'}
                  </p>
                  <p className="text-[11px] text-[#7D6658]">
                    {waterfall.showRevenueAndCost
                      ? 'ยอดสุทธิก่อนหักภาระคงที่และค่าน้ำมัน'
                      : 'ยอดสุทธิพร้อมจัดสรรจากรอบที่เลือก'}
                  </p>
                </div>
                <p className="shrink-0 text-lg font-extrabold tabular-nums text-[#047857]">
                  {formatCurrency(waterfall.netProfit)}
                </p>
              </div>

              {showReconciliationNote && (
                <p className="mt-2 rounded-lg border border-amber-200/80 bg-amber-50/80 px-2.5 py-1.5 text-[11px] leading-snug tabular-nums text-amber-900">
                  หมายเหตุ: ยอดขายบางตลาดยังไม่เชื่อม POS หรือปรับยอดต่างจาก POS{' '}
                  {formatCurrency(Math.abs(waterfall.reconciliationDelta))}
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <label
                htmlFor={manualAmountId}
                className="block text-xs font-bold text-[#5E4033]"
              >
                ยอดเงินที่จะจัดสรร (บาท)
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xl font-black text-[#B45309]">
                  ฿
                </span>
                <NumberInput
                  id={manualAmountId}
                  value={manualAmount}
                  onChange={onManualAmountChange}
                  allowDecimals
                  placeholder="0"
                  className="min-h-[52px] w-full rounded-xl border-2 border-[#DFD2C3] bg-white py-3 pl-10 pr-4 text-right text-2xl font-black tabular-nums text-[#2C1E16] outline-none transition-colors focus:border-[#B45309] focus:ring-2 focus:ring-[#B45309]/20"
                />
              </div>
            </div>
          )}
        </div>

        {/* Row 4: หักเข้ากองทุนหนี้ (Debt-First) — Always shown */}
        <div className="px-4 py-3.5 sm:px-5">
          <div className="flex items-start justify-between gap-2.5">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2C1E16]">
                  <Target
                    size={15}
                    aria-hidden="true"
                    className={debtConfig.isEnabled ? 'text-rose-700' : 'text-[#9A8577]'}
                  />
                  <span>หักเข้ากองทุนหนี้</span>
                </span>

                <button
                  type="button"
                  role="switch"
                  aria-checked={debtConfig.isEnabled}
                  aria-label="เปิดหรือปิดการหักเข้ากองทุนหนี้"
                  onClick={() => void onToggleDebt(!debtConfig.isEnabled)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] ${
                    debtConfig.isEnabled ? 'bg-rose-700' : 'bg-[#D6C7B6]'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 rounded-full bg-[#FFFBF5] shadow-xs transition-transform ${
                      debtConfig.isEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => setShowDebtDrawer((prev) => !prev)}
                  aria-expanded={showDebtDrawer}
                  aria-controls={debtPanelId}
                  className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-[#E7DDD1] bg-[#F6EFE6] px-2 py-0.5 text-[11px] font-semibold text-[#5E4033] transition-colors hover:border-[#DFD2C3] hover:text-[#2C1E16] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309]"
                >
                  <SlidersHorizontal size={11} aria-hidden="true" />
                  <span>ตั้งค่า</span>
                  <ChevronDown
                    size={12}
                    aria-hidden="true"
                    className={`transition-transform duration-200 ${
                      showDebtDrawer ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              </div>

              <p className="mt-1 text-[11px] leading-snug tabular-nums text-[#7D6658]">
                {debtSubtitle}
              </p>
            </div>

            <div className="shrink-0 text-right">
              {debtConfig.isEnabled ? (
                <p
                  className={`text-base font-bold tabular-nums ${
                    waterfall.debtDeducted > 0 ? 'text-rose-700' : 'text-[#9A8577]'
                  }`}
                >
                  {waterfall.debtDeducted > 0
                    ? `-${formatCurrency(waterfall.debtDeducted)}`
                    : formatCurrency(0)}
                </p>
              ) : (
                <p className="text-xs font-medium text-[#9A8577]">ปิดใช้งาน</p>
              )}
            </div>
          </div>

          {showDebtDrawer && (
            <div
              id={debtPanelId}
              className="mt-3 space-y-3 rounded-xl border border-[#DFD2C3] bg-[#F6EFE6] p-3.5"
            >
              {/* Debt Progress Bar */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-[#5E4033]">ความคืบหน้ากองทุนหนี้</span>
                  <span className="font-bold tabular-nums text-rose-700">
                    {debtProgressPct.toFixed(1)}%
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#E7DDD1]">
                  <div
                    className="h-full rounded-full bg-rose-700 transition-all duration-300"
                    style={{ width: `${debtProgressPct}%` }}
                  />
                </div>
                <div className="flex justify-between text-[11px] tabular-nums text-[#7D6658]">
                  <span>สะสม {formatCurrency(debtConfig.accumulatedAmount)}</span>
                  <span>เป้า {formatCurrency(debtConfig.targetAmount)}</span>
                </div>
              </div>

              {/* Manual stack days stepper (manual mode only) */}
              {allocationSource === 'manual' && (
                <div className="flex items-center justify-between rounded-xl border border-[#E7DDD1] bg-[#FFFBF5] px-3 py-2">
                  <span className="text-xs font-semibold text-[#5E4033]">
                    จำนวนวันหักหนี้สะสม
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onManualStackDaysChange(Math.max(1, manualStackDays - 1))
                      }
                      aria-label="ลดจำนวนวันหักหนี้สะสม"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#DFD2C3] bg-[#F6EFE6] text-sm font-bold text-[#2C1E16] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309]"
                    >
                      -
                    </button>
                    <span className="w-8 text-center text-sm font-bold tabular-nums text-[#2C1E16]">
                      {manualStackDays}
                    </span>
                    <button
                      type="button"
                      onClick={() => onManualStackDaysChange(manualStackDays + 1)}
                      aria-label="เพิ่มจำนวนวันหักหนี้สะสม"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#DFD2C3] bg-[#F6EFE6] text-sm font-bold text-[#2C1E16] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309]"
                    >
                      +
                    </button>
                  </div>
                </div>
              )}

              {/* 5 Debt Config Numeric Fields (String drafts — Zero Sticky Zero) */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor={fixedAmountId}
                    className="mb-1 block text-[11px] font-semibold text-[#5E4033]"
                  >
                    หักคงที่ต่อวัน (฿)
                  </label>
                  <input
                    id={fixedAmountId}
                    type="text"
                    inputMode="decimal"
                    value={debtDraft.fixedAmount}
                    onChange={handleDebtFieldChange('fixedAmount')}
                    placeholder="0"
                    className="min-h-[38px] w-full rounded-lg border border-[#DFD2C3] bg-white px-2.5 py-1.5 text-xs font-bold tabular-nums text-[#2C1E16] outline-none focus:border-[#B45309]"
                  />
                </div>

                <div>
                  <label
                    htmlFor={safetyThresholdId}
                    className="mb-1 block text-[11px] font-semibold text-[#5E4033]"
                  >
                    เกณฑ์กันสำรอง (฿)
                  </label>
                  <input
                    id={safetyThresholdId}
                    type="text"
                    inputMode="decimal"
                    value={debtDraft.safetyThreshold}
                    onChange={handleDebtFieldChange('safetyThreshold')}
                    placeholder="0"
                    className="min-h-[38px] w-full rounded-lg border border-[#DFD2C3] bg-white px-2.5 py-1.5 text-xs font-bold tabular-nums text-[#2C1E16] outline-none focus:border-[#B45309]"
                  />
                </div>

                <div>
                  <label
                    htmlFor={safetyRatioId}
                    className="mb-1 block text-[11px] font-semibold text-[#5E4033]"
                  >
                    สัดส่วนกันสำรอง (%)
                  </label>
                  <input
                    id={safetyRatioId}
                    type="text"
                    inputMode="decimal"
                    value={debtDraft.safetyRatioPct}
                    onChange={handleDebtFieldChange('safetyRatioPct')}
                    placeholder="0"
                    className="min-h-[38px] w-full rounded-lg border border-[#DFD2C3] bg-white px-2.5 py-1.5 text-xs font-bold tabular-nums text-[#2C1E16] outline-none focus:border-[#B45309]"
                  />
                </div>

                <div>
                  <label
                    htmlFor={targetAmountId}
                    className="mb-1 block text-[11px] font-semibold text-[#5E4033]"
                  >
                    เป้าหมายหนี้รวม (฿)
                  </label>
                  <input
                    id={targetAmountId}
                    type="text"
                    inputMode="decimal"
                    value={debtDraft.targetAmount}
                    onChange={handleDebtFieldChange('targetAmount')}
                    placeholder="0"
                    className="min-h-[38px] w-full rounded-lg border border-[#DFD2C3] bg-white px-2.5 py-1.5 text-xs font-bold tabular-nums text-[#2C1E16] outline-none focus:border-[#B45309]"
                  />
                </div>

                <div className="col-span-2">
                  <label
                    htmlFor={accumulatedAmountId}
                    className="mb-1 block text-[11px] font-semibold text-[#5E4033]"
                  >
                    ยอดหักสะสมแล้ว (฿)
                  </label>
                  <input
                    id={accumulatedAmountId}
                    type="text"
                    inputMode="decimal"
                    value={debtDraft.accumulatedAmount}
                    onChange={handleDebtFieldChange('accumulatedAmount')}
                    placeholder="0"
                    className="min-h-[38px] w-full rounded-lg border border-[#DFD2C3] bg-white px-2.5 py-1.5 text-xs font-bold tabular-nums text-[#2C1E16] outline-none focus:border-[#B45309]"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => void handleSaveDebt()}
                disabled={isSavingDebt}
                className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl bg-rose-700 px-3.5 py-2 text-xs font-bold text-[#FFFBF5] transition-colors hover:bg-rose-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700 disabled:opacity-60"
              >
                {isSavingDebt ? (
                  <>
                    <Loader2 size={13} className="animate-spin" aria-hidden="true" />
                    <span>กำลังบันทึก...</span>
                  </>
                ) : debtSavedFeedback ? (
                  <>
                    <Check size={13} aria-hidden="true" />
                    <span>บันทึกการตั้งค่าหนี้แล้ว</span>
                  </>
                ) : (
                  <>
                    <Save size={13} aria-hidden="true" />
                    <span>บันทึกการตั้งค่าหนี้</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Row 5: หักค่าน้ำมันไป-กลับตลาด — Always shown */}
        <div className="px-4 py-3.5 sm:px-5">
          <div className="flex items-start justify-between gap-2.5">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2C1E16]">
                  <Fuel
                    size={15}
                    aria-hidden="true"
                    className={
                      vehicleConfig.isFuelDeductionEnabled
                        ? 'text-[#C2410C]'
                        : 'text-[#9A8577]'
                    }
                  />
                  <span>หักค่าน้ำมันไป-กลับตลาด</span>
                </span>

                <button
                  type="button"
                  role="switch"
                  aria-checked={vehicleConfig.isFuelDeductionEnabled}
                  aria-label="เปิดหรือปิดการหักค่าน้ำมันไป-กลับตลาด"
                  onClick={() => void onToggleFuel(!vehicleConfig.isFuelDeductionEnabled)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C2410C] ${
                    vehicleConfig.isFuelDeductionEnabled ? 'bg-[#C2410C]' : 'bg-[#D6C7B6]'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 rounded-full bg-[#FFFBF5] shadow-xs transition-transform ${
                      vehicleConfig.isFuelDeductionEnabled
                        ? 'translate-x-5'
                        : 'translate-x-0'
                    }`}
                  />
                </button>

                {vehicleConfig.isFuelDeductionEnabled && (
                  <button
                    type="button"
                    onClick={() => setShowFuelDrawer((prev) => !prev)}
                    aria-expanded={showFuelDrawer}
                    aria-controls={fuelPanelId}
                    className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-[#E7DDD1] bg-[#F6EFE6] px-2 py-0.5 text-[11px] font-semibold text-[#5E4033] transition-colors hover:border-[#DFD2C3] hover:text-[#2C1E16] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C2410C]"
                  >
                    <Route size={11} aria-hidden="true" />
                    <span>ปรับทริป</span>
                    <ChevronDown
                      size={12}
                      aria-hidden="true"
                      className={`transition-transform duration-200 ${
                        showFuelDrawer ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                )}
              </div>

              <p className="mt-1 text-[11px] leading-snug tabular-nums text-[#7D6658]">
                {fuelSubtitle}
              </p>
            </div>

            <div className="shrink-0 text-right">
              {vehicleConfig.isFuelDeductionEnabled ? (
                <p
                  className={`text-base font-bold tabular-nums ${
                    waterfall.fuelDeducted > 0 ? 'text-[#C2410C]' : 'text-[#9A8577]'
                  }`}
                >
                  {waterfall.fuelDeducted > 0
                    ? `-${formatCurrency(waterfall.fuelDeducted)}`
                    : formatCurrency(0)}
                </p>
              ) : (
                <p className="text-xs font-medium text-[#9A8577]">ปิดใช้งาน</p>
              )}
            </div>
          </div>

          {vehicleConfig.isFuelDeductionEnabled && showFuelDrawer && (
            <div
              id={fuelPanelId}
              className="mt-3 space-y-3 rounded-xl border border-[#DFD2C3] bg-[#F6EFE6] p-3.5"
            >
              {/* Oil Price Source & Refresh */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${fuelSourceBadge.className}`}
                  >
                    {fuelSourceBadge.label}
                  </span>
                  <span className="text-[11px] font-semibold tabular-nums text-[#5E4033]">
                    ฿{resolvedFuelPrice.toFixed(2)}/ลิตร
                  </span>
                </div>

                <button
                  type="button"
                  onClick={onRefreshOilPrices}
                  disabled={isRefreshingOil}
                  aria-label="รีเฟรชราคาน้ำมันล่าสุด"
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#DFD2C3] bg-[#FFFBF5] px-2.5 py-1 text-[11px] font-semibold text-[#5E4033] transition-colors hover:border-[#C2410C] hover:text-[#C2410C] disabled:opacity-50"
                >
                  <RefreshCw
                    size={12}
                    aria-hidden="true"
                    className={isRefreshingOil ? 'animate-spin' : ''}
                  />
                  <span>รีเฟรชราคา</span>
                </button>
              </div>

              {/* Active Auto Trips & Extra Trips */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
                  <span className="font-semibold text-[#5E4033]">
                    ทริปตลาดรอบนี้
                  </span>
                  <span className="font-semibold tabular-nums text-[#7D6658]">
                    {totalTripCount > 0
                      ? `${totalTripCount} ทริป • ${totalTripDistanceKm.toLocaleString('th-TH')} กม. ≈ ${formatCurrency(calculatedTripFuelCost)}`
                      : 'ยังไม่มีทริป'}
                  </span>
                </div>

                {activeAutoTrips.length > 0 || extraTrips.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {activeAutoTrips.map((trip) => (
                      <span
                        key={trip.key}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#FED7AA] bg-[#FFF7ED] px-2 py-1 text-[11px] text-[#9A3412]"
                      >
                        <span className="font-semibold">{trip.marketName}</span>
                        {selectedProfitDate === 'all' && trip.date && (
                          <span className="text-[10px] text-[#C2410C]/85">
                            ({formatThaiShortDate(trip.date)})
                          </span>
                        )}
                        <span className="tabular-nums text-[#7D6658]">
                          {trip.hasDistanceConfigured
                            ? `${trip.roundTripDistanceKm} กม. • ${formatCurrency(trip.fuelCost)}`
                            : 'ยังไม่ระบุ กม.'}
                        </span>
                        <button
                          type="button"
                          onClick={() => onExcludeAutoTrip(trip.key)}
                          aria-label={`นำทริป ${trip.marketName} ออก`}
                          className="ml-0.5 rounded-full p-0.5 text-[#C2410C] hover:bg-[#FFEDD5]"
                        >
                          <X size={11} aria-hidden="true" />
                        </button>
                      </span>
                    ))}

                    {extraTrips.map((trip) => (
                      <span
                        key={trip.id}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#FDE68A] bg-[#FEF3C7]/80 px-2 py-1 text-[11px] text-[#92400E]"
                      >
                        <span className="font-semibold">{trip.marketName}</span>
                        <span className="tabular-nums text-[#78350F]">
                          {trip.hasDistanceConfigured
                            ? `${trip.roundTripDistanceKm} กม. • ${formatCurrency(trip.fuelCost)}`
                            : 'ยังไม่ระบุ กม.'}
                        </span>
                        <button
                          type="button"
                          onClick={() => onRemoveExtraTrip(trip.id)}
                          aria-label={`นำทริป ${trip.marketName} ออก`}
                          className="ml-0.5 rounded-full p-0.5 text-[#92400E] hover:bg-[#FDE68A]"
                        >
                          <X size={11} aria-hidden="true" />
                        </button>
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-lg border border-dashed border-[#DFD2C3] bg-[#FFFBF5] px-2.5 py-2 text-[11px] text-[#7D6658]">
                    {allocationSource === 'profit'
                      ? 'ไม่พบทริปที่จับคู่อัตโนมัติ — เลือกตลาดเพิ่มหรือกรอกยอดเองด้านล่างได้'
                      : 'เลือกตลาดที่วิ่งไปขายหรือกรอกยอดค่าน้ำมันเองด้านล่าง'}
                  </p>
                )}

                {excludedAutoTripCount > 0 && (
                  <button
                    type="button"
                    onClick={onRestoreAutoTrips}
                    className="text-[11px] font-semibold text-[#B45309] underline hover:text-[#92400E]"
                  >
                    คืนค่าทริปอัตโนมัติทั้งหมด ({excludedAutoTripCount})
                  </button>
                )}
              </div>

              {/* Add Market Trip Picker */}
              <div className="space-y-1.5 border-t border-[#E7DDD1] pt-2.5">
                <label
                  htmlFor={marketSelectId}
                  className="block text-[11px] font-semibold text-[#5E4033]"
                >
                  เพิ่มตลาดสำหรับคำนวณค่าน้ำมัน
                </label>
                <div className="flex gap-1.5">
                  <select
                    id={marketSelectId}
                    value={marketPickerId || selectableMarkets[0]?.id || ''}
                    onChange={(e) => onMarketPickerChange(e.target.value)}
                    className="min-h-[38px] min-w-0 flex-1 rounded-xl border border-[#DFD2C3] bg-[#FFFBF5] px-2.5 py-1.5 text-xs font-medium text-[#2C1E16] outline-none focus:border-[#C2410C]"
                  >
                    {selectableMarkets.length === 0 ? (
                      <option value="">ยังไม่มีตลาดนัดในระบบ</option>
                    ) : (
                      selectableMarkets.map((market) => {
                        const km = market.roundTripDistanceKm || 0;
                        const est =
                          km > 0
                            ? calculateFuelCost(
                                km,
                                vehicleConfig.kmPerLiter,
                                resolvedFuelPrice
                              ).roundedCost
                            : 0;
                        return (
                          <option key={market.id} value={market.id}>
                            {market.name}
                            {km > 0 ? ` (${km} กม. • ~฿${est})` : ' (ยังไม่ระบุ กม.)'}
                          </option>
                        );
                      })
                    )}
                  </select>
                  <button
                    type="button"
                    onClick={onAddExtraTrip}
                    disabled={selectableMarkets.length === 0}
                    className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl border border-[#C2410C] bg-[#FFF7ED] px-3 py-1.5 text-xs font-bold text-[#C2410C] transition-colors hover:bg-[#FFEDD5] disabled:opacity-40"
                  >
                    <Plus size={13} aria-hidden="true" />
                    <span>เพิ่ม</span>
                  </button>
                </div>
              </div>

              {/* On-the-spot Fuel Override Input (Zero Sticky Zero) */}
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor={fuelOverrideId}
                    className="text-[11px] font-semibold text-[#5E4033]"
                  >
                    แก้ยอดค่าน้ำมันหน้างาน (บาท)
                  </label>
                  {fuelOverrideInput !== null && (
                    <button
                      type="button"
                      onClick={() => onFuelOverrideChange(null)}
                      className="text-[11px] font-semibold text-[#B45309] underline hover:text-[#92400E]"
                    >
                      ใช้ยอดอัตโนมัติ
                    </button>
                  )}
                </div>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-[#C2410C]">
                    ฿
                  </span>
                  <input
                    id={fuelOverrideId}
                    type="text"
                    inputMode="decimal"
                    value={
                      fuelOverrideInput !== null
                        ? fuelOverrideInput
                        : calculatedTripFuelCost > 0
                          ? String(calculatedTripFuelCost)
                          : ''
                    }
                    onChange={(e) => {
                      const next = e.target.value.replace(/,/g, '');
                      if (next === '' || DECIMAL_INPUT_PATTERN.test(next)) {
                        onFuelOverrideChange(next);
                      }
                    }}
                    placeholder="0"
                    className="min-h-[38px] w-full rounded-xl border border-[#DFD2C3] bg-white py-1.5 pl-7 pr-3 text-sm font-bold tabular-nums text-[#2C1E16] outline-none focus:border-[#C2410C]"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Row 6: Hero Footer Row — จำนวนเงินแบ่งเข้ากระเป๋า */}
      <div className="border-t-2 border-[#DFD2C3] bg-gradient-to-b from-emerald-50/60 to-[#FFFBF5] px-4 py-4 sm:px-5">
        <div className="flex items-baseline justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Wallet size={18} className="shrink-0 text-[#047857]" aria-hidden="true" />
            <p className="text-sm font-bold text-[#2C1E16]">
              จำนวนเงินแบ่งเข้ากระเป๋า
            </p>
          </div>
          <p className="shrink-0 text-2xl font-black tracking-tight tabular-nums text-[#047857] sm:text-[26px]">
            {formatCurrency(waterfall.distributableAmount)}
          </p>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium tabular-nums text-[#6B5548]">
            แบ่งเข้า {activeJars.length} กระเป๋า
          </span>

          {activeJars.length > 0 && (
            <button
              type="button"
              onClick={() => setShowJarPreview((prev) => !prev)}
              aria-expanded={showJarPreview}
              aria-controls={jarPreviewPanelId}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-emerald-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#047857] transition-colors hover:bg-emerald-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#047857]"
            >
              <span>ดูตัวอย่างรายกระเป๋า</span>
              <ChevronDown
                size={13}
                aria-hidden="true"
                className={`transition-transform duration-200 ${
                  showJarPreview ? 'rotate-180' : ''
                }`}
              />
            </button>
          )}
        </div>

        {showJarPreview && activeJars.length > 0 && (
          <div
            id={jarPreviewPanelId}
            className="mt-3 divide-y divide-[#EFE6DC] rounded-xl border border-[#E7DDD1] bg-[#FFFBF5]"
          >
            {activeJars.map((jar) => {
              const displayName = getJarDisplayName(jar);
              const colorToken = getJarColorToken(jar.color || jar.id);
              const IconComponent = getJarIconComponent(jar.icon || jar.id);
              const pct = Number(currentAllocations[jar.id]) || 0;
              const amount = previewAmounts[jar.id] ?? 0;
              const isRemainder = jar.id === remainderJarId;

              return (
                <div
                  key={jar.id}
                  className="flex items-center justify-between gap-2.5 px-3 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      aria-hidden="true"
                      className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${colorToken.surfaceBg} ${colorToken.borderClass} ${colorToken.textClass}`}
                    >
                      <IconComponent size={14} />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-semibold text-[#2C1E16]">
                          {displayName}
                        </span>
                        {isRemainder && (
                          <span className="inline-flex shrink-0 items-center rounded border border-[#F3D9A4] bg-[#FEF3C7] px-1.5 py-0.5 text-[10px] font-semibold text-[#92400E]">
                            รับเศษ
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-baseline gap-2.5 text-right tabular-nums">
                    <span className="text-[11px] font-medium text-[#7D6658]">
                      {pct % 1 === 0 ? pct.toFixed(0) : pct.toFixed(1)}%
                    </span>
                    <span className="min-w-[76px] text-xs font-bold text-[#2C1E16]">
                      {formatCurrency(amount)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
