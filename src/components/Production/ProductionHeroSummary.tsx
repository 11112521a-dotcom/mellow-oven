import React, { useId, useMemo } from 'react';
import {
  AlertTriangle,
  Calendar,
  CalendarOff,
  CheckCircle2,
  Cloud,
  CloudLightning,
  CloudRain,
  Loader2,
  RotateCcw,
  Snowflake,
  Store,
  Sun,
  Wind,
} from 'lucide-react';
import type { Market } from '@/types';
import type { WeatherForecast } from '@/src/lib/forecasting/weatherAPI';
import type {
  MarketHistorySummary,
  TripOverheadBreakEven,
} from '@/src/lib/forecasting/profitPlanBuilder';
import type { OptimizationMode } from '@/src/lib/forecasting/profitMaxEngine';

export interface ProductionHeroSummaryProps {
  selectedDate: string;
  onDateChange: (date: string) => void;
  selectedMarketId: string;
  onMarketChange: (marketId: string) => void;
  markets: Market[];
  scheduledMarketName?: string | null;
  selectedWeather: string;
  onWeatherChange: (weather: string) => void;
  smartWeather?: WeatherForecast | null;
  isFetchingWeather: boolean;
  isCalculating: boolean;
  isSkipped: boolean;
  onToggleSkip: () => void;
  totalQty: number;
  totalExpectedProfit: number;
  totalExpectedRevenue: number;
  totalExpectedCost: number;
  activeMenuCount: number;
  marketHistorySummary?: MarketHistorySummary;
  totalExpectedWaste?: number;
  expectedWasteRatePercent?: number;
  optimizationMode?: OptimizationMode;
  onOptimizationModeChange?: (mode: OptimizationMode) => void;
  tripBreakEven?: TripOverheadBreakEven;
}

const THAI_WEEKDAYS = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัส', 'ศุกร์', 'เสาร์'] as const;
const THAI_SHORT_MONTHS = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
] as const;

const WEATHER_OPTIONS = [
  { value: 'sunny', label: 'แดดดี' },
  { value: 'cloudy', label: 'เมฆมาก' },
  { value: 'rain', label: 'ฝนตก' },
  { value: 'storm', label: 'พายุฝน' },
  { value: 'wind', label: 'ลมแรง' },
  { value: 'cold', label: 'อากาศเย็น' },
] as const;

const OPTIMIZATION_MODE_OPTIONS: readonly {
  value: OptimizationMode;
  label: string;
}[] = [
  { value: 'profit', label: 'ทำกำไรสูงสุด' },
  { value: 'balanced', label: 'สมดุล' },
  { value: 'low_waste', label: 'เน้นหมดเกลี้ยง' },
] as const;

function parseLocalIsoDate(dateStr: string): Date | null {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return null;
  }
  const [year, month, day] = parts;
  const parsed = new Date(year, month - 1, day);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }
  return parsed;
}

function formatThaiEditorialDate(dateStr: string): string {
  const target = parseLocalIsoDate(dateStr);
  if (!target) return dateStr || 'เลือกวันที่';

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((target.getTime() - today.getTime()) / 86_400_000);

  const weekday = THAI_WEEKDAYS[target.getDay()];
  const dayNum = target.getDate();
  const monthLabel = THAI_SHORT_MONTHS[target.getMonth()];
  const baseDate = `${weekday} ${dayNum} ${monthLabel}`;

  if (diffDays === 0) return `วันนี้ • ${baseDate}`;
  if (diffDays === 1) return `พรุ่งนี้ • ${baseDate}`;
  if (diffDays === -1) return `เมื่อวาน • ${baseDate}`;
  if (diffDays === 2) return `มะรืน • ${baseDate}`;

  if (target.getFullYear() !== today.getFullYear()) {
    return `วัน${baseDate} ${target.getFullYear() + 543}`;
  }

  return `วัน${baseDate}`;
}

function formatWholeBaht(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  if (safe < 0) {
    return `-฿${Math.abs(safe).toLocaleString('th-TH')}`;
  }
  return `฿${safe.toLocaleString('th-TH')}`;
}

function formatThaiShortDayMonth(dateStr: string | null | undefined): string | null {
  if (!dateStr) return null;
  const parsed = parseLocalIsoDate(dateStr.slice(0, 10));
  if (!parsed) return null;
  return `${parsed.getDate()} ${THAI_SHORT_MONTHS[parsed.getMonth()]}`;
}

function formatCompactDecimal(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, Math.round(value * 10) / 10) : 0;
  return safe.toLocaleString('th-TH', { maximumFractionDigits: 1 });
}

function WeatherGlyph({ condition }: { condition: string }) {
  const iconClass = 'h-4 w-4 shrink-0 text-[#B45309]';
  switch (condition) {
    case 'cloudy':
      return <Cloud className={iconClass} aria-hidden="true" />;
    case 'rain':
      return <CloudRain className={iconClass} aria-hidden="true" />;
    case 'storm':
      return <CloudLightning className={iconClass} aria-hidden="true" />;
    case 'wind':
      return <Wind className={iconClass} aria-hidden="true" />;
    case 'cold':
      return <Snowflake className={iconClass} aria-hidden="true" />;
    case 'sunny':
    default:
      return <Sun className={iconClass} aria-hidden="true" />;
  }
}

export const ProductionHeroSummary: React.FC<ProductionHeroSummaryProps> = ({
  selectedDate,
  onDateChange,
  selectedMarketId,
  onMarketChange,
  markets,
  scheduledMarketName,
  selectedWeather,
  onWeatherChange,
  smartWeather,
  isFetchingWeather,
  isCalculating,
  isSkipped,
  onToggleSkip,
  totalQty,
  totalExpectedProfit,
  totalExpectedRevenue,
  totalExpectedCost,
  activeMenuCount,
  marketHistorySummary,
  totalExpectedWaste,
  expectedWasteRatePercent,
  optimizationMode = 'balanced',
  onOptimizationModeChange,
  tripBreakEven,
}) => {
  const dateInputId = useId();
  const marketSelectId = useId();
  const weatherSelectId = useId();

  const selectableMarkets = useMemo(() => {
    const regularMarkets = markets.filter(
      (m) => m.isActive !== false && (m.type === 'market' || !m.type)
    );
    if (
      selectedMarketId &&
      !regularMarkets.some((m) => m.id === selectedMarketId)
    ) {
      const matched = markets.find((m) => m.id === selectedMarketId);
      if (matched) {
        return [matched, ...regularMarkets];
      }
    }
    return regularMarkets;
  }, [markets, selectedMarketId]);

  const currentMarketName = useMemo(() => {
    if (!selectedMarketId) return 'ทุกตลาด (รวมทั้งหมด)';
    return markets.find((m) => m.id === selectedMarketId)?.name || selectedMarketId;
  }, [markets, selectedMarketId]);

  const formattedDateHeading = useMemo(
    () => formatThaiEditorialDate(selectedDate),
    [selectedDate]
  );

  const scheduleStatus = useMemo(() => {
    if (!scheduledMarketName) {
      return {
        label: 'ไม่ได้อยู่ในตาราง',
        tone: 'neutral' as const,
      };
    }
    if (!selectedMarketId || currentMarketName === scheduledMarketName) {
      return {
        label: 'ตามตารางตลาด',
        tone: 'matched' as const,
      };
    }
    return {
      label: `ตารางวันนี้: ${scheduledMarketName}`,
      tone: 'override' as const,
    };
  }, [scheduledMarketName, selectedMarketId, currentMarketName]);

  const safeTotalQty = Number.isFinite(totalQty) ? Math.max(0, Math.round(totalQty)) : 0;
  const safeActiveMenuCount = Number.isFinite(activeMenuCount)
    ? Math.max(0, Math.round(activeMenuCount))
    : 0;
  const isNegativeProfit = Number.isFinite(totalExpectedProfit) && totalExpectedProfit < 0;

  const historyPill = useMemo(() => {
    if (!marketHistorySummary) return null;
    const { visitCount, lastSoldDate, isAllMarkets } = marketHistorySummary;
    const lastDateLabel = formatThaiShortDayMonth(lastSoldDate);
    const lastDateSuffix = lastDateLabel ? ` • ล่าสุด ${lastDateLabel}` : '';

    if (visitCount <= 0) {
      return {
        label: 'ยังไม่มีประวัติขายตลาดนี้',
        className: 'border-[#E7DDD1] bg-[#F6EFE6] text-[#7D6658]',
      };
    }
    if (visitCount < 5) {
      return {
        label: `อ้างอิง ${visitCount.toLocaleString('th-TH')} ครั้ง (ข้อมูลยังน้อย)${lastDateSuffix}`,
        className: 'border-[#FDE68A] bg-[#FEF3C7] text-[#92400E]',
      };
    }
    const baseText = isAllMarkets
      ? `รวมทุกตลาด ${visitCount.toLocaleString('th-TH')} วันขาย`
      : `อ้างอิง ${visitCount.toLocaleString('th-TH')} ครั้งในตลาดนี้`;
    return {
      label: `${baseText}${lastDateSuffix}`,
      className: 'border-[#E7DDD1] bg-[#F6EFE6] text-[#5E4033]',
    };
  }, [marketHistorySummary]);

  const wasteSummaryText = useMemo(() => {
    if (typeof totalExpectedWaste !== 'number' || !Number.isFinite(totalExpectedWaste)) {
      return null;
    }
    const safeWaste = Math.max(0, totalExpectedWaste);
    const wasteQtyLabel =
      safeWaste >= 10
        ? Math.round(safeWaste).toLocaleString('th-TH')
        : formatCompactDecimal(safeWaste);
    const computedRate =
      typeof expectedWasteRatePercent === 'number' && Number.isFinite(expectedWasteRatePercent)
        ? Math.max(0, expectedWasteRatePercent)
        : safeTotalQty > 0
          ? Math.round((safeWaste / safeTotalQty) * 1000) / 10
          : 0;
    return `คาดเหลือ ~${wasteQtyLabel} ชิ้น (${formatCompactDecimal(computedRate)}%)`;
  }, [totalExpectedWaste, expectedWasteRatePercent, safeTotalQty]);

  const showTripBreakEven =
    !isSkipped && Boolean(tripBreakEven?.hasOverheadData) && safeActiveMenuCount > 0;
  const isBreakEvenHealthy = showTripBreakEven && tripBreakEven?.status === 'healthy';
  const isBreakEvenAlert =
    showTripBreakEven &&
    (tripBreakEven?.status === 'loss' || tripBreakEven?.status === 'thin');

  const overheadPartsText = useMemo(() => {
    if (!tripBreakEven) return '';
    const parts: string[] = [];
    if (tripBreakEven.stallFee > 0) {
      parts.push(`ค่าที่ ${formatWholeBaht(tripBreakEven.stallFee)}`);
    }
    if (tripBreakEven.estimatedFuelCost > 0) {
      parts.push(`ค่าน้ำมัน ~${formatWholeBaht(tripBreakEven.estimatedFuelCost)}`);
    }
    return parts.join(' + ');
  }, [tripBreakEven]);

  return (
    <section
      aria-label="สรุปแผนเตรียมขนมประจำวัน"
      className="overflow-hidden rounded-2xl border border-[#E7DDD1] bg-[#FFFBF5] text-[#2C1E16]"
    >
      {/* Top Editorial Header Row */}
      <div className="flex flex-col gap-3 border-b border-[#E7DDD1] px-5 py-4 sm:flex-row sm:items-start sm:justify-between sm:px-6 sm:py-5">
        <div className="min-w-0">
          <h3 className="text-2xl font-bold tracking-tight text-[#2C1E16] sm:text-[26px]">
            {formattedDateHeading}
          </h3>

          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#5E4033]">
              <Store className="h-4 w-4 shrink-0 text-[#B45309]" aria-hidden="true" />
              <span className="truncate">{currentMarketName}</span>
            </span>

            {scheduleStatus.tone === 'matched' && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-0.5 text-xs font-medium text-[#047857]">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {scheduleStatus.label}
              </span>
            )}

            {scheduleStatus.tone === 'neutral' && (
              <span className="inline-flex items-center rounded-full border border-[#E7DDD1] bg-[#F6EFE6] px-2.5 py-0.5 text-xs font-medium text-[#7D6658]">
                {scheduleStatus.label}
              </span>
            )}

            {scheduleStatus.tone === 'override' && (
              <span className="inline-flex items-center rounded-full border border-[#FDE68A] bg-[#FEF3C7] px-2.5 py-0.5 text-xs font-medium text-[#92400E]">
                {scheduleStatus.label}
              </span>
            )}

            {historyPill && (
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium tabular-nums ${historyPill.className}`}
              >
                {historyPill.label}
              </span>
            )}
          </div>
        </div>

        {/* Compact Holiday / Skip Toggle */}
        <div className="flex shrink-0 items-center self-start sm:self-center">
          <button
            type="button"
            onClick={onToggleSkip}
            aria-pressed={isSkipped}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] sm:text-sm ${
              isSkipped
                ? 'border-[#B45309] bg-[#B45309] text-[#FFFBF5] hover:bg-[#92400E]'
                : 'border-[#E7DDD1] bg-[#F6EFE6] text-[#5E4033] hover:border-[#D9C7B4] hover:bg-[#EFE4D6]'
            }`}
          >
            {isSkipped ? (
              <>
                <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>ยกเลิกวันหยุด</span>
              </>
            ) : (
              <>
                <CalendarOff className="h-4 w-4 shrink-0 text-[#B45309]" aria-hidden="true" />
                <span>หยุดวันนี้</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main Summary Body: Holiday Banner OR Two Scannable KPI Blocks */}
      {isSkipped ? (
        <div className="px-5 py-6 sm:px-6 sm:py-7">
          <div
            role="status"
            className="flex flex-col gap-4 rounded-xl border border-[#DFC9B1] bg-[#F6EFE6] p-5 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#DFC9B1] bg-[#FFFBF5] text-[#B45309]">
                <CalendarOff className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-base font-semibold text-[#2C1E16]">
                  วันหยุดตลาดนี้ — ไม่ต้องเตรียมขนม
                </p>
                <p className="mt-1 text-sm text-[#6B5548]">
                  ระบบจะไม่นับวันนี้ในคะแนนความแม่นยำ
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onToggleSkip}
              className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#B45309] bg-[#FFFBF5] px-4 py-2 text-sm font-semibold text-[#B45309] transition-colors hover:bg-[#FEF3C7]/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309]"
            >
              <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>ยกเลิกวันหยุด</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 divide-y divide-[#E7DDD1] sm:grid-cols-2 sm:divide-x sm:divide-y-0">
          {/* KPI 1: Total Pieces to Prepare */}
          <div className="px-5 py-5 sm:px-6 sm:py-6">
            <p className="text-sm font-medium text-[#6B5548]">ยอดที่ควรเตรียมไปขาย</p>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-3xl font-bold tracking-tight tabular-nums text-[#2C1E16] sm:text-4xl">
                {safeTotalQty.toLocaleString('th-TH')}
              </span>
              <span className="text-lg font-semibold text-[#5E4033]">ชิ้น</span>
              {isCalculating && (
                <span className="ml-1 inline-flex items-center gap-1 text-xs font-medium text-[#B45309]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  กำลังอัปเดต
                </span>
              )}
            </div>
            <p className="mt-1.5 text-sm tabular-nums text-[#7D6658]">
              {safeActiveMenuCount.toLocaleString('th-TH')} เมนูที่แนะนำให้เตรียม
            </p>
          </div>

          {/* KPI 2: Expected Net Profit */}
          <div className="px-5 py-5 sm:px-6 sm:py-6">
            <p className="text-sm font-medium text-[#6B5548]">กำไรคาดหวังจริง</p>
            <div className="mt-2 flex items-baseline gap-2">
              <span
                className={`text-3xl font-bold tracking-tight tabular-nums sm:text-4xl ${
                  isNegativeProfit ? 'text-[#9F1239]' : 'text-[#047857]'
                }`}
              >
                {formatWholeBaht(totalExpectedProfit)}
              </span>
            </div>
            <p className="mt-1.5 text-sm tabular-nums text-[#7D6658]">
              ยอดขายคาด ~{formatWholeBaht(totalExpectedRevenue)} • ต้นทุน ~
              {formatWholeBaht(totalExpectedCost)}
              {wasteSummaryText ? ` • ${wasteSummaryText}` : ''}
            </p>
            {isBreakEvenHealthy && tripBreakEven && (
              <p className="mt-1 text-xs tabular-nums text-[#5E4033]">
                หักค่าที่+น้ำมัน ~{formatWholeBaht(tripBreakEven.fixedDailyOverhead)} → สุทธิคาด{' '}
                <span className="font-semibold text-[#047857]">
                  {formatWholeBaht(tripBreakEven.netProfitAfterOverhead)}
                </span>
              </p>
            )}
          </div>
        </div>
      )}

      {/* Break-Even Alert Banner (Only when loss or thin net profit) */}
      {isBreakEvenAlert && tripBreakEven && (
        <div className="border-t border-[#E7DDD1] px-5 py-3.5 sm:px-6">
          <div
            role="status"
            className={`flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
              tripBreakEven.status === 'loss'
                ? 'border-[#FECDD3] bg-[#FFF1F2] text-[#9F1239]'
                : 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]'
            }`}
          >
            <div className="flex min-w-0 items-start gap-3">
              <AlertTriangle
                className="mt-0.5 h-5 w-5 shrink-0"
                aria-hidden="true"
              />
              <div className="min-w-0 space-y-1">
                <p className="text-sm font-bold">
                  {tripBreakEven.status === 'loss'
                    ? 'แจ้งเตือนจุดคุ้มทุน: กำไรคาดหวังต่ำกว่าต้นทุนออกตลาด'
                    : 'กำไรสุทธิหลังหักต้นทุนออกตลาดเหลือน้อยมาก'}
                </p>
                <p className="text-xs leading-relaxed tabular-nums">
                  ต้นทุนออกตลาด {formatWholeBaht(tripBreakEven.fixedDailyOverhead)}
                  {overheadPartsText ? ` (${overheadPartsText})` : ''} เทียบกำไรคาดหวัง{' '}
                  {formatWholeBaht(tripBreakEven.expectedGrossProfit)} →{' '}
                  <strong className="font-bold">
                    สุทธิคาด {formatWholeBaht(tripBreakEven.netProfitAfterOverhead)}
                  </strong>
                </p>
                {optimizationMode === 'low_waste' && (
                  <p className="text-[11px] opacity-85">
                    คำนวณภายใต้โหมดเน้นหมดเกลี้ยงแล้ว
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
              {optimizationMode !== 'low_waste' && onOptimizationModeChange && (
                <button
                  type="button"
                  onClick={() => onOptimizationModeChange('low_waste')}
                  className={`inline-flex min-h-[38px] cursor-pointer items-center justify-center rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] ${
                    tripBreakEven.status === 'loss'
                      ? 'border-[#FDA4AF] bg-white text-[#9F1239] hover:bg-[#FFE4E6]'
                      : 'border-[#FCD34D] bg-white text-[#92400E] hover:bg-[#FEF3C7]'
                  }`}
                >
                  สลับเป็นเน้นหมดเกลี้ยง
                </button>
              )}

              <button
                type="button"
                onClick={onToggleSkip}
                className={`inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] ${
                  tripBreakEven.status === 'loss'
                    ? 'border-[#9F1239] bg-[#9F1239] text-[#FFFBF5] hover:bg-[#881337]'
                    : 'border-[#B45309] bg-[#B45309] text-[#FFFBF5] hover:bg-[#92400E]'
                }`}
              >
                <CalendarOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>หยุดตลาดวันนี้</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Compact Adjustment Bar (Date, Market, Weather) */}
      <div className="border-t border-[#E7DDD1] bg-[#F6EFE6] px-5 py-3.5 sm:px-6">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {/* Date Picker */}
          <div className="flex flex-col gap-1">
            <label
              htmlFor={dateInputId}
              className="text-xs font-medium text-[#6B5548]"
            >
              วันที่ขาย
            </label>
            <div className="relative flex min-h-[42px] items-center rounded-xl border border-[#E7DDD1] bg-[#FFFBF5] px-3 focus-within:border-[#B45309] focus-within:ring-2 focus-within:ring-[#B45309]/20">
              <Calendar
                className="mr-2 h-4 w-4 shrink-0 text-[#B45309]"
                aria-hidden="true"
              />
              <input
                id={dateInputId}
                type="date"
                value={selectedDate}
                onChange={(e) => onDateChange(e.target.value)}
                className="w-full bg-transparent py-2 text-sm font-medium tabular-nums text-[#2C1E16] outline-none"
              />
            </div>
          </div>

          {/* Market Selector */}
          <div className="flex flex-col gap-1">
            <label
              htmlFor={marketSelectId}
              className="text-xs font-medium text-[#6B5548]"
            >
              ตลาด
            </label>
            <div className="relative flex min-h-[42px] items-center rounded-xl border border-[#E7DDD1] bg-[#FFFBF5] px-3 focus-within:border-[#B45309] focus-within:ring-2 focus-within:ring-[#B45309]/20">
              <Store
                className="mr-2 h-4 w-4 shrink-0 text-[#B45309]"
                aria-hidden="true"
              />
              <select
                id={marketSelectId}
                value={selectedMarketId}
                onChange={(e) => onMarketChange(e.target.value)}
                className="w-full cursor-pointer bg-transparent py-2 pr-1 text-sm font-medium text-[#2C1E16] outline-none"
              >
                <option value="">ทุกตลาด (รวมทั้งหมด)</option>
                {selectableMarkets.map((market) => (
                  <option key={market.id} value={market.id}>
                    {market.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Weather Selector + Live Temperature */}
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor={weatherSelectId}
                className="text-xs font-medium text-[#6B5548]"
              >
                สภาพอากาศ
              </label>
              {isFetchingWeather ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#7D6658]">
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                  เช็คอากาศ...
                </span>
              ) : smartWeather && Number.isFinite(smartWeather.temperature) ? (
                <span className="text-[11px] font-semibold tabular-nums text-[#B45309]">
                  {Math.round(smartWeather.temperature)}°C
                </span>
              ) : null}
            </div>
            <div className="relative flex min-h-[42px] items-center rounded-xl border border-[#E7DDD1] bg-[#FFFBF5] px-3 focus-within:border-[#B45309] focus-within:ring-2 focus-within:ring-[#B45309]/20">
              <WeatherGlyph condition={selectedWeather} />
              <select
                id={weatherSelectId}
                value={selectedWeather}
                onChange={(e) => onWeatherChange(e.target.value)}
                className="ml-2 w-full cursor-pointer bg-transparent py-2 pr-1 text-sm font-medium text-[#2C1E16] outline-none"
              >
                {WEATHER_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {onOptimizationModeChange && (
          <div className="mt-3 flex flex-col gap-1.5 border-t border-[#E7DDD1] pt-3 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-xs font-medium text-[#6B5548]">
              แนวทางการเตรียมของ
            </span>
            <div
              role="group"
              aria-label="เลือกแนวทางการเตรียมของ"
              className="grid grid-cols-3 gap-1.5 sm:inline-flex"
            >
              {OPTIMIZATION_MODE_OPTIONS.map((option) => {
                const isSelected = optimizationMode === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onOptimizationModeChange(option.value)}
                    className={`min-h-[38px] cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] ${
                      isSelected
                        ? 'border-[#2C1E16] bg-[#2C1E16] text-[#FFFBF5]'
                        : 'border-[#E7DDD1] bg-[#FFFBF5] text-[#5E4033] hover:bg-[#EFE4D6]'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
