import React, { useId, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpDown,
  Award,
  Calendar,
  CheckCircle2,
  ChevronDown,
  CloudRain,
  Compass,
  Crown,
  DollarSign,
  Eye,
  Flame,
  Info,
  Layers,
  Loader2,
  PackageCheck,
  PackageX,
  ShieldAlert,
  Sparkles,
  Store,
  Sun,
  Timer,
  TrendingDown,
  TrendingUp,
  Zap,
} from 'lucide-react';
import type {
  MarketTitan,
  OraclePattern,
  OraclePatternType,
  OracleReliabilityTier,
} from '@/src/lib/oracle/oracleEngine';
import { translateDim } from '@/src/lib/oracle/oracleCoreV3';
import { formatCurrency } from '@/src/lib/utils';

export interface OracleInsightCardProps {
  patterns: OraclePattern[];
  marketTitans?: MarketTitan[];
  isLoading?: boolean;
  analyzedSkuCount?: number;
  verifiedCount?: number;
  earlySignalCount?: number;
}

type TierFilter = 'all' | OracleReliabilityTier;
type TypeFilter =
  | 'all'
  | 'PERFECT_STORM'
  | 'SILENT_KILLER'
  | 'SOLD_OUT_GOLDMINE'
  | 'WASTE_TRAP'
  | 'OPPORTUNITY'
  | 'COUPLE_PAIR'
  | 'CANNIBAL';
type SortBy = 'baht' | 'lift' | 'occurrence';

const HIGHLIGHT_REGEX = /(\*\*.*?\*\*)/g;

interface PatternTypeStyle {
  label: string;
  accentBar: string;
  badge: string;
  highlight: string;
  actionBg: string;
  actionIconColor: string;
  Icon: React.FC<{ size?: number; className?: string }>;
}

const PATTERN_TYPE_STYLES: Record<OraclePatternType, PatternTypeStyle> = {
  PERFECT_STORM: {
    label: 'โอกาสทอง',
    accentBar: 'bg-[#047857]',
    badge: 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]',
    highlight: 'font-bold text-[#047857]',
    actionBg: 'border-[#A7F3D0]/80 bg-[#ECFDF5]/70 text-[#065F46]',
    actionIconColor: 'text-[#047857]',
    Icon: ({ size = 14, className }) => <Zap size={size} className={className} aria-hidden="true" />,
  },
  SILENT_KILLER: {
    label: 'จุดอันตราย',
    accentBar: 'bg-[#BE123C]',
    badge: 'border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C]',
    highlight: 'font-bold text-[#BE123C]',
    actionBg: 'border-[#FECDD3]/80 bg-[#FFF1F2]/70 text-[#9F1239]',
    actionIconColor: 'text-[#BE123C]',
    Icon: ({ size = 14, className }) => (
      <ShieldAlert size={size} className={className} aria-hidden="true" />
    ),
  },
  SOLD_OUT_GOLDMINE: {
    label: 'ขุมทองขายหมด',
    accentBar: 'bg-[#047857]',
    badge: 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]',
    highlight: 'font-bold text-[#047857]',
    actionBg: 'border-[#A7F3D0]/80 bg-[#ECFDF5]/70 text-[#065F46]',
    actionIconColor: 'text-[#047857]',
    Icon: ({ size = 14, className }) => (
      <PackageCheck size={size} className={className} aria-hidden="true" />
    ),
  },
  WASTE_TRAP: {
    label: 'กับดักของเหลือ',
    accentBar: 'bg-[#BE123C]',
    badge: 'border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C]',
    highlight: 'font-bold text-[#BE123C]',
    actionBg: 'border-[#FECDD3]/80 bg-[#FFF1F2]/70 text-[#9F1239]',
    actionIconColor: 'text-[#BE123C]',
    Icon: ({ size = 14, className }) => (
      <PackageX size={size} className={className} aria-hidden="true" />
    ),
  },
  OPPORTUNITY: {
    label: 'โอกาสเติบโต',
    accentBar: 'bg-[#047857]',
    badge: 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]',
    highlight: 'font-bold text-[#047857]',
    actionBg: 'border-[#A7F3D0]/80 bg-[#ECFDF5]/70 text-[#065F46]',
    actionIconColor: 'text-[#047857]',
    Icon: ({ size = 14, className }) => (
      <TrendingUp size={size} className={className} aria-hidden="true" />
    ),
  },
  POWER_COUPLE: {
    label: 'คู่หูขายดี',
    accentBar: 'bg-[#B45309]',
    badge: 'border-[#FDE68A] bg-[#FEF3C7] text-[#B45309]',
    highlight: 'font-bold text-[#B45309]',
    actionBg: 'border-[#FDE68A]/90 bg-[#FEF3C7]/60 text-[#92400E]',
    actionIconColor: 'text-[#B45309]',
    Icon: ({ size = 14, className }) => (
      <Sparkles size={size} className={className} aria-hidden="true" />
    ),
  },
  COMPETITOR: {
    label: 'แข่งยอดกัน',
    accentBar: 'bg-[#B45309]',
    badge: 'border-[#FDE68A] bg-[#FEF3C7] text-[#92400E]',
    highlight: 'font-bold text-[#92400E]',
    actionBg: 'border-[#FDE68A]/90 bg-[#FEF3C7]/60 text-[#92400E]',
    actionIconColor: 'text-[#B45309]',
    Icon: ({ size = 14, className }) => (
      <TrendingDown size={size} className={className} aria-hidden="true" />
    ),
  },
  CANNIBAL: {
    label: 'ขโมยลูกค้า',
    accentBar: 'bg-[#BE123C]',
    badge: 'border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C]',
    highlight: 'font-bold text-[#BE123C]',
    actionBg: 'border-[#FECDD3]/80 bg-[#FFF1F2]/70 text-[#9F1239]',
    actionIconColor: 'text-[#BE123C]',
    Icon: ({ size = 14, className }) => (
      <AlertTriangle size={size} className={className} aria-hidden="true" />
    ),
  },
};

const TYPE_FILTER_OPTIONS: readonly { key: TypeFilter; label: string }[] = [
  { key: 'all', label: 'ทั้งหมด' },
  { key: 'PERFECT_STORM', label: 'โอกาสทอง' },
  { key: 'SILENT_KILLER', label: 'จุดอันตราย' },
  { key: 'SOLD_OUT_GOLDMINE', label: 'ขุมทองขายหมด' },
  { key: 'WASTE_TRAP', label: 'กับดักของเหลือ' },
  { key: 'OPPORTUNITY', label: 'โอกาสเติบโต' },
  { key: 'COUPLE_PAIR', label: 'คู่หู/แข่งกัน' },
  { key: 'CANNIBAL', label: 'ขโมยลูกค้า' },
] as const;

const SORT_OPTIONS: readonly { key: SortBy; label: string }[] = [
  { key: 'baht', label: 'กระทบกำไร (฿/รอบ)' },
  { key: 'lift', label: 'ความแรง (%)' },
  { key: 'occurrence', label: 'ความถี่' },
] as const;

const CORE_V3_DIM_KEYS = new Set([
  'day',
  'market',
  'weather',
  'monthPhase',
  'holidayContext',
  'visitGap',
  'laggedMomentum',
  'lineupBreadth',
  'season',
]);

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

function formatShortThaiDate(ymd: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!match) return ymd;
  const yearBe = Number(match[1]) + 543;
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const monthLabel = THAI_SHORT_MONTHS[monthIdx];
  if (!monthLabel || !Number.isFinite(day)) return ymd;
  return `${day} ${monthLabel} ${String(yearBe).slice(-2)}`;
}

function formatDimensionPill(key: string, value: string): string {
  if (CORE_V3_DIM_KEYS.has(key)) {
    return translateDim(key, value);
  }
  if (key === 'phase') {
    return translateDim('monthPhase', value);
  }
  if (key === 'holidaySpan') {
    return translateDim('holidayContext', value);
  }
  if (key === 'gap') {
    return translateDim('visitGap', value);
  }
  if (key === 'pair') {
    return value;
  }
  if (key === 'newProduct') {
    return `เมนูใหม่: ${value}`;
  }
  if (key === 'affectedProduct') {
    return `กระทบ: ${value}`;
  }
  if (key === 'introDate') {
    return `เริ่มขาย ${formatShortThaiDate(value)}`;
  }
  return value;
}

function getDimensionIcon(key: string): React.ReactNode {
  switch (key) {
    case 'day':
    case 'introDate':
      return <Calendar size={11} aria-hidden="true" />;
    case 'market':
      return <Store size={11} aria-hidden="true" />;
    case 'weather':
      return <CloudRain size={11} aria-hidden="true" />;
    case 'monthPhase':
    case 'phase':
      return <DollarSign size={11} aria-hidden="true" />;
    case 'holidayContext':
    case 'holidaySpan':
      return <Compass size={11} aria-hidden="true" />;
    case 'visitGap':
    case 'gap':
      return <Timer size={11} aria-hidden="true" />;
    case 'laggedMomentum':
      return <Activity size={11} aria-hidden="true" />;
    case 'lineupBreadth':
      return <Layers size={11} aria-hidden="true" />;
    case 'season':
      return <Sun size={11} aria-hidden="true" />;
    case 'pair':
      return <Sparkles size={11} aria-hidden="true" />;
    case 'newProduct':
      return <Flame size={11} aria-hidden="true" />;
    case 'affectedProduct':
      return <AlertTriangle size={11} aria-hidden="true" />;
    default:
      return <Info size={11} aria-hidden="true" />;
  }
}

function renderHighlightedText(text: string, highlightClass: string) {
  const parts = text.split(HIGHLIGHT_REGEX);
  return (
    <span>
      {parts.map((part, idx) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          return (
            <strong key={idx} className={highlightClass}>
              {part.slice(2, -2)}
            </strong>
          );
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </span>
  );
}

function formatBahtPerVisit(value: number | undefined): {
  text: string;
  toneClass: string;
} {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return { text: '—', toneClass: 'text-[#7D6658]' };
  }
  const rounded = Math.round(value);
  if (rounded > 0) {
    return {
      text: `+฿${rounded.toLocaleString('th-TH')}/รอบ`,
      toneClass: 'text-[#047857]',
    };
  }
  if (rounded < 0) {
    return {
      text: `-฿${Math.abs(rounded).toLocaleString('th-TH')}/รอบ`,
      toneClass: 'text-[#BE123C]',
    };
  }
  return { text: '฿0/รอบ', toneClass: 'text-[#6B5548]' };
}

function formatLiftPercent(pattern: OraclePattern): {
  text: string;
  toneClass: string;
} {
  const raw =
    typeof pattern.metrics.shrunkLift === 'number' &&
    Number.isFinite(pattern.metrics.shrunkLift)
      ? pattern.metrics.shrunkLift
      : pattern.metrics.lift;
  const pct = Math.round((Number.isFinite(raw) ? raw : 0) * 100);
  if (pct > 0) {
    return { text: `+${pct}%`, toneClass: 'text-[#047857]' };
  }
  if (pct < 0) {
    return { text: `${pct}%`, toneClass: 'text-[#BE123C]' };
  }
  return { text: '0%', toneClass: 'text-[#6B5548]' };
}

function matchesTypeFilter(pattern: OraclePattern, filter: TypeFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'COUPLE_PAIR') {
    return pattern.type === 'POWER_COUPLE' || pattern.type === 'COMPETITOR';
  }
  return pattern.type === filter;
}

function ReliabilityBadge({ tier }: { tier: OracleReliabilityTier }) {
  if (tier === 'verified') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-semibold text-[#047857]">
        <CheckCircle2 size={12} aria-hidden="true" />
        <span>ยืนยันทางสถิติ</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[#FDE68A] bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-semibold text-[#B45309]">
      <Eye size={12} aria-hidden="true" />
      <span>สัญญาณน่าจับตา</span>
    </span>
  );
}

// ============================================================
// Pattern Card — Warm Bakery Ledger
// ============================================================

const PatternCard: React.FC<{ pattern: OraclePattern }> = ({ pattern }) => {
  const [expanded, setExpanded] = useState(false);
  const detailPanelId = useId();

  const style = PATTERN_TYPE_STYLES[pattern.type] ?? PATTERN_TYPE_STYLES.OPPORTUNITY;
  const bahtDisplay = formatBahtPerVisit(pattern.metrics.bahtImpactPerVisit);
  const liftDisplay = formatLiftPercent(pattern);

  const occurrenceText =
    typeof pattern.metrics.totalVisits === 'number' &&
    pattern.metrics.totalVisits > 0
      ? `${pattern.metrics.occurrence.toLocaleString('th-TH')}/${pattern.metrics.totalVisits.toLocaleString('th-TH')} รอบ`
      : `${pattern.metrics.occurrence.toLocaleString('th-TH')} รอบ`;

  const dimensionEntries = Object.entries(pattern.dimensions ?? {}).filter(
    ([, val]) => Boolean(val && String(val).trim())
  );

  return (
    <article className="relative flex h-full flex-col overflow-hidden rounded-2xl border border-[#E7DDD1] bg-[#FFFBF5] text-[#2C1E16]">
      {/* Left semantic hairline bar */}
      <span
        aria-hidden="true"
        className={`absolute inset-y-0 left-0 w-1 ${style.accentBar}`}
      />

      {/* Card Body */}
      <div className="flex flex-1 flex-col gap-3.5 py-4 pl-5 pr-4 sm:pl-6 sm:pr-5">
        {/* Top Badges Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style.badge}`}
          >
            <style.Icon size={13} />
            <span>{style.label}</span>
          </span>

          <ReliabilityBadge tier={pattern.reliabilityTier} />
        </div>

        {/* Product Title */}
        <div>
          <h3 className="text-base font-bold leading-snug text-[#2C1E16] sm:text-[17px]">
            {pattern.productName}
          </h3>
          {pattern.relatedProductName && (
            <p className="mt-0.5 text-xs font-semibold text-[#6B5548]">
              {pattern.type === 'POWER_COUPLE'
                ? `คู่กับ ${pattern.relatedProductName}`
                : pattern.type === 'COMPETITOR'
                  ? `แข่งยอดกับ ${pattern.relatedProductName}`
                  : `กระทบ ${pattern.relatedProductName}`}
            </p>
          )}
        </div>

        {/* Dimension Pills */}
        {dimensionEntries.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {dimensionEntries.map(([key, value]) => (
              <span
                key={key}
                className="inline-flex items-center gap-1 rounded-lg border border-[#E7DDD1] bg-[#F6EFE6] px-2.5 py-1 text-[11px] font-medium text-[#5E4033]"
              >
                <span className="text-[#B45309]">{getDimensionIcon(key)}</span>
                <span>{formatDimensionPill(key, value)}</span>
              </span>
            ))}
          </div>
        )}

        {/* Analysis Box */}
        <div className="rounded-xl border border-[#E7DDD1] bg-[#F6EFE6]/70 px-3.5 py-3 text-[13px] leading-relaxed text-[#5E4033]">
          {renderHighlightedText(pattern.analysis, style.highlight)}
        </div>

        {/* Action Recommendation */}
        <div
          className={`mt-auto flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed ${style.actionBg}`}
        >
          <Zap
            size={14}
            aria-hidden="true"
            className={`mt-0.5 shrink-0 ${style.actionIconColor}`}
          />
          <div>{renderHighlightedText(pattern.action, 'font-bold')}</div>
        </div>
      </div>

      {/* Metrics Strip (Zero hover-only tooltips — clean tabular-nums) */}
      <div className="grid grid-cols-3 divide-x divide-[#E7DDD1] border-t border-[#E7DDD1] bg-[#F6EFE6]/60 px-2 py-3 pl-3">
        <div className="px-2 text-center">
          <p className="text-[11px] font-medium text-[#7D6658]">ผลกระทบกำไร</p>
          <p className={`mt-0.5 text-sm font-bold tabular-nums ${bahtDisplay.toneClass}`}>
            {bahtDisplay.text}
          </p>
        </div>

        <div className="px-2 text-center">
          <p className="text-[11px] font-medium text-[#7D6658]">ความแรง (Lift)</p>
          <p className={`mt-0.5 text-sm font-bold tabular-nums ${liftDisplay.toneClass}`}>
            {liftDisplay.text}
          </p>
        </div>

        <div className="px-2 text-center">
          <p className="text-[11px] font-medium text-[#7D6658]">เกิดซ้ำ</p>
          <p className="mt-0.5 text-sm font-bold tabular-nums text-[#2C1E16]">
            {occurrenceText}
          </p>
        </div>
      </div>

      {/* Tap-to-Expand Statistical Details Footer */}
      <div className="border-t border-[#E7DDD1] bg-[#FFFBF5] pl-1">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          aria-controls={detailPanelId}
          className="flex min-h-[42px] w-full cursor-pointer items-center justify-between px-4 py-2 text-xs font-semibold text-[#5E4033] transition-colors hover:bg-[#F6EFE6]/70 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#B45309] sm:px-5"
        >
          <span>รายละเอียดสถิติ</span>
          <ChevronDown
            size={15}
            aria-hidden="true"
            className={`text-[#7D6658] transition-transform duration-150 ${
              expanded ? 'rotate-180' : ''
            }`}
          />
        </button>

        {expanded && (
          <div
            id={detailPanelId}
            className="border-t border-[#EFE6DC] bg-[#F6EFE6]/50 px-4 py-3.5 sm:px-5"
          >
            <div className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-3">
              <div className="rounded-xl border border-[#E7DDD1] bg-[#FFFBF5] px-3 py-2">
                <p className="text-[11px] text-[#7D6658]">ค่าเฉลี่ยปกติ</p>
                <p className="mt-0.5 font-bold tabular-nums text-[#2C1E16]">
                  {pattern.metrics.baseSales.toFixed(1)}{' '}
                  <span className="font-normal text-[#7D6658]">ชิ้น</span>
                </p>
              </div>

              <div className="rounded-xl border border-[#E7DDD1] bg-[#FFFBF5] px-3 py-2">
                <p className="text-[11px] text-[#7D6658]">ค่าเฉลี่ยจริง</p>
                <p className="mt-0.5 font-bold tabular-nums text-[#2C1E16]">
                  {pattern.metrics.avgSales.toFixed(1)}{' '}
                  <span className="font-normal text-[#7D6658]">ชิ้น</span>
                </p>
              </div>

              {typeof pattern.metrics.qValue === 'number' && (
                <div className="rounded-xl border border-[#E7DDD1] bg-[#FFFBF5] px-3 py-2">
                  <p className="text-[11px] text-[#7D6658]">FDR q-value</p>
                  <p className="mt-0.5 font-bold tabular-nums text-[#2C1E16]">
                    {pattern.metrics.qValue < 0.001
                      ? '< 0.001'
                      : pattern.metrics.qValue.toFixed(3)}
                  </p>
                </div>
              )}

              {typeof pattern.metrics.pValue === 'number' && (
                <div className="rounded-xl border border-[#E7DDD1] bg-[#FFFBF5] px-3 py-2">
                  <p className="text-[11px] text-[#7D6658]">p-value</p>
                  <p className="mt-0.5 font-bold tabular-nums text-[#2C1E16]">
                    {pattern.metrics.pValue < 0.001
                      ? '< 0.001'
                      : pattern.metrics.pValue.toFixed(3)}
                  </p>
                </div>
              )}

              {typeof pattern.metrics.hedgesG === 'number' && (
                <div className="rounded-xl border border-[#E7DDD1] bg-[#FFFBF5] px-3 py-2">
                  <p className="text-[11px] text-[#7D6658]">Hedges&apos; g</p>
                  <p className="mt-0.5 font-bold tabular-nums text-[#2C1E16]">
                    {pattern.metrics.hedgesG.toFixed(2)}
                  </p>
                </div>
              )}

              {typeof pattern.metrics.soldOutRate === 'number' && (
                <div className="rounded-xl border border-[#E7DDD1] bg-[#FFFBF5] px-3 py-2">
                  <p className="text-[11px] text-[#7D6658]">อัตราขายหมดเกลี้ยง</p>
                  <p className="mt-0.5 font-bold tabular-nums text-[#047857]">
                    {Math.round(pattern.metrics.soldOutRate * 100)}%
                  </p>
                </div>
              )}

              {typeof pattern.metrics.wasteRate === 'number' && (
                <div className="rounded-xl border border-[#E7DDD1] bg-[#FFFBF5] px-3 py-2">
                  <p className="text-[11px] text-[#7D6658]">อัตราของเหลือทิ้ง</p>
                  <p className="mt-0.5 font-bold tabular-nums text-[#BE123C]">
                    {Math.round(pattern.metrics.wasteRate * 100)}%
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </article>
  );
};

// ============================================================
// Market Titans Showcase — Warm Bakery Edition (100% Honest)
// ============================================================

const MarketTitansShowcase: React.FC<{ titans: MarketTitan[] }> = ({ titans }) => {
  const [selectedMarketId, setSelectedMarketId] = useState<string>(
    titans[0]?.marketId || ''
  );

  const currentTitan = useMemo(() => {
    return titans.find((t) => t.marketId === selectedMarketId) ?? titans[0] ?? null;
  }, [titans, selectedMarketId]);

  if (!titans || titans.length === 0 || !currentTitan) return null;

  const golden = currentTitan.goldenFormula;
  const killer = currentTitan.silentKiller;
  const goldenLift = golden ? formatLiftPercent(golden) : null;
  const goldenBaht = golden ? formatBahtPerVisit(golden.metrics.bahtImpactPerVisit) : null;
  const killerLift = killer ? formatLiftPercent(killer) : null;
  const killerBaht = killer ? formatBahtPerVisit(killer.metrics.bahtImpactPerVisit) : null;

  return (
    <section
      aria-label="สรุปเจาะลึกรายตลาด"
      className="overflow-hidden rounded-2xl border border-[#E7DDD1] bg-[#FFFBF5] text-[#2C1E16]"
    >
      {/* Header & Market Tabs */}
      <div className="border-b border-[#E7DDD1] bg-[#F6EFE6]/70 px-5 py-4 sm:px-6 sm:py-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#F3D9A4] bg-[#FEF3C7] text-[#B45309]">
              <Crown size={20} aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-lg font-bold tracking-tight text-[#2C1E16] sm:text-xl">
                เจาะลึกสูตรขายดีรายตลาด
              </h2>
              <p className="mt-0.5 text-xs text-[#6B5548] sm:text-sm">
                สรุปผลงานจริงและแพทเทิร์นที่ผ่านเกณฑ์สถิติจาก{' '}
                <span className="font-semibold tabular-nums">
                  {titans.length.toLocaleString('th-TH')}
                </span>{' '}
                ตลาด
              </p>
            </div>
          </div>

          <div
            role="group"
            aria-label="เลือกตลาดที่ต้องการดู"
            className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0"
          >
            {titans.map((titan) => {
              const isActive = currentTitan.marketId === titan.marketId;
              return (
                <button
                  key={titan.marketId}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setSelectedMarketId(titan.marketId)}
                  className={`inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] ${
                    isActive
                      ? 'border-[#2C1E16] bg-[#2C1E16] text-[#FFFBF5]'
                      : 'border-[#E7DDD1] bg-[#FFFBF5] text-[#5E4033] hover:bg-[#EFE4D6]'
                  }`}
                >
                  <Store
                    size={13}
                    aria-hidden="true"
                    className={isActive ? 'text-[#FDE68A]' : 'text-[#B45309]'}
                  />
                  <span>{titan.marketName}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Selected Market Body */}
      <div className="space-y-5 p-5 sm:p-6">
        {/* 4 Summary Metrics */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-[#E7DDD1] bg-[#F6EFE6]/70 p-3.5">
            <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#7D6658]">
              <Store size={13} className="text-[#B45309]" aria-hidden="true" />
              <span>ตลาด</span>
            </p>
            <p className="mt-1 truncate text-sm font-bold text-[#2C1E16]">
              {currentTitan.marketName}
            </p>
            {currentTitan.peakDay && (
              <p className="mt-0.5 text-[11px] text-[#6B5548]">
                วันเด่น: {currentTitan.peakDay}
              </p>
            )}
          </div>

          <div className="rounded-xl border border-[#E7DDD1] bg-[#F6EFE6]/70 p-3.5">
            <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#7D6658]">
              <DollarSign size={13} className="text-[#047857]" aria-hidden="true" />
              <span>ยอดขายรวม</span>
            </p>
            <p className="mt-1 truncate text-sm font-bold tabular-nums text-[#047857]">
              {formatCurrency(currentTitan.totalRevenue)}
            </p>
            <p className="mt-0.5 text-[11px] tabular-nums text-[#6B5548]">
              เฉลี่ย {formatCurrency(currentTitan.avgDailyRevenue)}/วัน
            </p>
          </div>

          <div className="rounded-xl border border-[#E7DDD1] bg-[#F6EFE6]/70 p-3.5">
            <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#7D6658]">
              <Award size={13} className="text-[#B45309]" aria-hidden="true" />
              <span>สินค้าดาวเด่น</span>
            </p>
            <p className="mt-1 truncate text-sm font-bold text-[#2C1E16]">
              {currentTitan.topProduct?.productName || 'ยังไม่ระบุ'}
            </p>
            {currentTitan.topProduct && (
              <p className="mt-0.5 text-[11px] tabular-nums text-[#6B5548]">
                เฉลี่ย {currentTitan.topProduct.avgSales.toFixed(1)} ชิ้น/วัน
              </p>
            )}
          </div>

          <div className="rounded-xl border border-[#E7DDD1] bg-[#F6EFE6]/70 p-3.5">
            <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#7D6658]">
              <Calendar size={13} className="text-[#B45309]" aria-hidden="true" />
              <span>ความถี่ลงตลาด</span>
            </p>
            <p className="mt-1 text-sm font-bold tabular-nums text-[#2C1E16]">
              {currentTitan.totalOrders.toLocaleString('th-TH')} วันขาย
            </p>
            {currentTitan.heroCategory && (
              <p className="mt-0.5 truncate text-[11px] text-[#6B5548]">
                หมวดเด่น: {currentTitan.heroCategory}
              </p>
            )}
          </div>
        </div>

        {/* Twin Honest Strategy Cards */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Golden Formula Card */}
          <div className="flex flex-col overflow-hidden rounded-2xl border border-[#E7DDD1] bg-[#FFFBF5]">
            <div className="h-1 w-full bg-[#047857]" aria-hidden="true" />
            <div className="flex flex-1 flex-col gap-3 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F3D9A4] bg-[#FEF3C7] px-2.5 py-0.5 text-xs font-semibold text-[#92400E]">
                  <Crown size={13} aria-hidden="true" />
                  <span>สูตรทองคำ</span>
                </span>
                {golden && (
                  <div className="flex items-center gap-1.5">
                    <ReliabilityBadge tier={golden.reliabilityTier} />
                    {goldenLift && (
                      <span className="rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#047857]">
                        {goldenLift.text}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {golden ? (
                <>
                  <div>
                    <h3 className="text-base font-bold text-[#2C1E16]">
                      {golden.productName}
                    </h3>
                    {goldenBaht && goldenBaht.text !== '—' && (
                      <p className={`mt-0.5 text-xs font-bold tabular-nums ${goldenBaht.toneClass}`}>
                        ผลกระทบกำไร {goldenBaht.text}
                      </p>
                    )}
                  </div>

                  {Object.keys(golden.dimensions ?? {}).length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {Object.entries(golden.dimensions).map(([k, v]) => (
                        <span
                          key={k}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#E7DDD1] bg-[#F6EFE6] px-2 py-0.5 text-[11px] font-medium text-[#5E4033]"
                        >
                          <span className="text-[#B45309]">{getDimensionIcon(k)}</span>
                          <span>{formatDimensionPill(k, v)}</span>
                        </span>
                      ))}
                    </div>
                  )}

                  <p className="text-[13px] leading-relaxed text-[#5E4033]">
                    {renderHighlightedText(golden.analysis, 'font-bold text-[#047857]')}
                  </p>

                  <div className="mt-auto rounded-xl border border-[#A7F3D0]/80 bg-[#ECFDF5]/60 px-3.5 py-2.5 text-xs leading-relaxed text-[#065F46]">
                    {renderHighlightedText(golden.action, 'font-bold')}
                  </div>
                </>
              ) : (
                <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-[#DFD2C3] bg-[#F6EFE6]/50 px-4 py-7 text-center">
                  <Crown size={24} className="mb-2 text-[#B3A195]" aria-hidden="true" />
                  <p className="text-sm font-bold text-[#5E4033]">
                    ยังไม่พบสูตรทองคำที่ผ่านเกณฑ์ยืนยัน
                  </p>
                  <p className="mt-1 max-w-xs text-xs leading-relaxed text-[#7D6658]">
                    ข้อมูลในตลาดนี้ยังไม่พบเงื่อนไขที่ดันยอดสูงขึ้นอย่างมีนัยสำคัญทางสถิติ
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Silent Killer Card */}
          <div className="flex flex-col overflow-hidden rounded-2xl border border-[#E7DDD1] bg-[#FFFBF5]">
            <div className="h-1 w-full bg-[#BE123C]" aria-hidden="true" />
            <div className="flex flex-1 flex-col gap-3 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FECDD3] bg-[#FFF1F2] px-2.5 py-0.5 text-xs font-semibold text-[#BE123C]">
                  <ShieldAlert size={13} aria-hidden="true" />
                  <span>จุดอันตราย</span>
                </span>
                {killer && (
                  <div className="flex items-center gap-1.5">
                    <ReliabilityBadge tier={killer.reliabilityTier} />
                    {killerLift && (
                      <span className="rounded-full border border-[#FECDD3] bg-[#FFF1F2] px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#BE123C]">
                        {killerLift.text}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {killer ? (
                <>
                  <div>
                    <h3 className="text-base font-bold text-[#2C1E16]">
                      {killer.productName}
                    </h3>
                    {killerBaht && killerBaht.text !== '—' && (
                      <p className={`mt-0.5 text-xs font-bold tabular-nums ${killerBaht.toneClass}`}>
                        ผลกระทบกำไร {killerBaht.text}
                      </p>
                    )}
                  </div>

                  {Object.keys(killer.dimensions ?? {}).length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {Object.entries(killer.dimensions).map(([k, v]) => (
                        <span
                          key={k}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#E7DDD1] bg-[#F6EFE6] px-2 py-0.5 text-[11px] font-medium text-[#5E4033]"
                        >
                          <span className="text-[#BE123C]">{getDimensionIcon(k)}</span>
                          <span>{formatDimensionPill(k, v)}</span>
                        </span>
                      ))}
                    </div>
                  )}

                  <p className="text-[13px] leading-relaxed text-[#5E4033]">
                    {renderHighlightedText(killer.analysis, 'font-bold text-[#BE123C]')}
                  </p>

                  <div className="mt-auto rounded-xl border border-[#FECDD3]/80 bg-[#FFF1F2]/60 px-3.5 py-2.5 text-xs leading-relaxed text-[#9F1239]">
                    {renderHighlightedText(killer.action, 'font-bold')}
                  </div>
                </>
              ) : (
                <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-[#DFD2C3] bg-[#F6EFE6]/50 px-4 py-7 text-center">
                  <ShieldAlert
                    size={24}
                    className="mb-2 text-[#047857]/70"
                    aria-hidden="true"
                  />
                  <p className="text-sm font-bold text-[#5E4033]">
                    ยังไม่พบจุดอันตรายที่ผ่านเกณฑ์ยืนยัน
                  </p>
                  <p className="mt-1 max-w-xs text-xs leading-relaxed text-[#7D6658]">
                    ยังไม่พบเงื่อนไขที่ทำให้ยอดขายตกฮวบอย่างมีนัยสำคัญในตลาดนี้
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Strategic Summary Footer */}
        {currentTitan.strategicSummary && (
          <div className="rounded-xl border border-[#E7DDD1] bg-[#F6EFE6] px-4 py-3 text-xs leading-relaxed text-[#5E4033]">
            {renderHighlightedText(currentTitan.strategicSummary, 'font-bold text-[#2C1E16]')}
          </div>
        )}
      </div>
    </section>
  );
};

// ============================================================
// Main Component — OracleInsightCard (v3 Warm Bakery Ledger)
// ============================================================

export const OracleInsightCard: React.FC<OracleInsightCardProps> = ({
  patterns,
  marketTitans = [],
  isLoading = false,
  analyzedSkuCount,
  verifiedCount,
  earlySignalCount,
}) => {
  const [tierFilter, setTierFilter] = useState<TierFilter>('all');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [selectedProduct, setSelectedProduct] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortBy>('baht');

  const productSelectId = useId();
  const sortSelectId = useId();

  const resolvedVerifiedCount = useMemo(() => {
    if (typeof verifiedCount === 'number' && Number.isFinite(verifiedCount)) {
      return verifiedCount;
    }
    return patterns.filter((p) => p.reliabilityTier === 'verified').length;
  }, [patterns, verifiedCount]);

  const resolvedEarlySignalCount = useMemo(() => {
    if (typeof earlySignalCount === 'number' && Number.isFinite(earlySignalCount)) {
      return earlySignalCount;
    }
    return patterns.filter((p) => p.reliabilityTier === 'early_signal').length;
  }, [patterns, earlySignalCount]);

  const uniqueProductNames = useMemo(() => {
    const names = new Set<string>();
    for (const p of patterns) {
      if (p.productName && p.productName.trim()) {
        names.add(p.productName.trim());
      }
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'th'));
  }, [patterns]);

  // Compute counts per type within the active tier + product filter
  const typeCounts = useMemo(() => {
    const base = patterns.filter((p) => {
      if (tierFilter !== 'all' && p.reliabilityTier !== tierFilter) return false;
      if (selectedProduct !== 'all' && p.productName.trim() !== selectedProduct) return false;
      return true;
    });

    const counts: Record<TypeFilter, number> = {
      all: base.length,
      PERFECT_STORM: 0,
      SILENT_KILLER: 0,
      SOLD_OUT_GOLDMINE: 0,
      WASTE_TRAP: 0,
      OPPORTUNITY: 0,
      COUPLE_PAIR: 0,
      CANNIBAL: 0,
    };

    for (const p of base) {
      if (p.type === 'POWER_COUPLE' || p.type === 'COMPETITOR') {
        counts.COUPLE_PAIR += 1;
      } else if (p.type in counts) {
        counts[p.type as Exclude<TypeFilter, 'all' | 'COUPLE_PAIR'>] += 1;
      }
    }

    return counts;
  }, [patterns, tierFilter, selectedProduct]);

  const visiblePatterns = useMemo(() => {
    const filtered = patterns.filter((p) => {
      if (tierFilter !== 'all' && p.reliabilityTier !== tierFilter) return false;
      if (!matchesTypeFilter(p, typeFilter)) return false;
      if (selectedProduct !== 'all' && p.productName.trim() !== selectedProduct) return false;
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'baht') {
        const diff =
          Math.abs(b.metrics.bahtImpactPerVisit ?? 0) -
          Math.abs(a.metrics.bahtImpactPerVisit ?? 0);
        if (Math.abs(diff) > 0.01) return diff;
      } else if (sortBy === 'lift') {
        const liftA = Math.abs(a.metrics.shrunkLift ?? a.metrics.lift ?? 0);
        const liftB = Math.abs(b.metrics.shrunkLift ?? b.metrics.lift ?? 0);
        if (Math.abs(liftB - liftA) > 0.0001) return liftB - liftA;
      } else if (sortBy === 'occurrence') {
        if (b.metrics.occurrence !== a.metrics.occurrence) {
          return b.metrics.occurrence - a.metrics.occurrence;
        }
      }
      // Tie-breaker: verified first, then baht impact
      if (a.reliabilityTier !== b.reliabilityTier) {
        return a.reliabilityTier === 'verified' ? -1 : 1;
      }
      return (
        Math.abs(b.metrics.bahtImpactPerVisit ?? 0) -
        Math.abs(a.metrics.bahtImpactPerVisit ?? 0)
      );
    });
  }, [patterns, tierFilter, typeFilter, selectedProduct, sortBy]);

  if (isLoading) {
    return (
      <section
        aria-label="กำลังวิเคราะห์ข้อมูล Oracle Core v3"
        className="rounded-2xl border border-[#E7DDD1] bg-[#FFFBF5] px-6 py-10 text-center text-[#2C1E16]"
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#F3D9A4] bg-[#FEF3C7] text-[#B45309]">
          <Loader2 size={24} className="animate-spin" aria-hidden="true" />
        </div>
        <h3 className="mt-3 text-base font-bold text-[#2C1E16]">
          กำลังวิเคราะห์แพทเทิร์นขายด้วย Oracle Core v3
        </h3>
        <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[#6B5548] sm:text-sm">
          ตรวจสอบ 8 มิติจริงก่อนออกจากบ้าน (Zero-Leakage) พร้อมวิเคราะห์ขุมทองวันขายหมดและกับดักของเหลือทิ้ง
        </p>
      </section>
    );
  }

  if (patterns.length === 0 && marketTitans.length === 0) {
    return (
      <section
        aria-label="ยังไม่พบแพทเทิร์นที่ผ่านเกณฑ์"
        className="rounded-2xl border border-[#E7DDD1] bg-[#FFFBF5] px-6 py-10 text-center text-[#2C1E16]"
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#E7DDD1] bg-[#F6EFE6] text-[#B45309]">
          <Sparkles size={22} aria-hidden="true" />
        </div>
        <h3 className="mt-3 text-base font-bold text-[#2C1E16]">
          ยังไม่พบแพทเทิร์นที่ผ่านเกณฑ์ยืนยัน
        </h3>
        <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[#6B5548] sm:text-sm">
          ระบบต้องใช้ประวัติการขายอย่างน้อย 6 รอบต่อเมนู/รสชาติ เพื่อคัดกรองสัญญาณจริงและป้องกันสัญญาณหลอก
        </p>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      {/* Market Titans Showcase */}
      {marketTitans.length > 0 && <MarketTitansShowcase titans={marketTitans} />}

      {/* Patterns Section */}
      {patterns.length > 0 && (
        <section
          aria-label="รายการแพทเทิร์นและสัญญาณขาย"
          className="space-y-4"
        >
          {/* Editorial Header + 4-Axis Control Bar */}
          <div className="overflow-hidden rounded-2xl border border-[#E7DDD1] bg-[#FFFBF5]">
            {/* Title & Summary Counts */}
            <div className="flex flex-col gap-3 border-b border-[#E7DDD1] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div>
                <h2 className="text-lg font-bold text-[#2C1E16]">
                  การค้นพบเชิงสถิติ (Oracle Core v3)
                </h2>
                <p className="mt-0.5 text-xs tabular-nums text-[#6B5548]">
                  พบทั้งหมด {patterns.length.toLocaleString('th-TH')} รูปแบบ
                  {typeof analyzedSkuCount === 'number' && analyzedSkuCount > 0
                    ? ` จากการวิเคราะห์ ${analyzedSkuCount.toLocaleString('th-TH')} เมนู/รสชาติ`
                    : ''}
                  {' • '}ยืนยันทางสถิติ {resolvedVerifiedCount.toLocaleString('th-TH')}
                  {' • '}สัญญาณน่าจับตา {resolvedEarlySignalCount.toLocaleString('th-TH')}
                </p>
              </div>

              {/* Axis 1: Reliability Tier Segmented Filter */}
              <div
                role="group"
                aria-label="กรองตามระดับความน่าเชื่อถือ"
                className="flex flex-wrap items-center gap-1.5"
              >
                {(
                  [
                    { key: 'all' as const, label: 'ทั้งหมด', count: patterns.length },
                    {
                      key: 'verified' as const,
                      label: 'ยืนยันทางสถิติ',
                      count: resolvedVerifiedCount,
                    },
                    {
                      key: 'early_signal' as const,
                      label: 'สัญญาณน่าจับตา',
                      count: resolvedEarlySignalCount,
                    },
                  ] as const
                ).map((item) => {
                  const isActive = tierFilter === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => setTierFilter(item.key)}
                      className={`inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] ${
                        isActive
                          ? 'border-[#2C1E16] bg-[#2C1E16] text-[#FFFBF5]'
                          : 'border-[#E7DDD1] bg-[#F6EFE6] text-[#5E4033] hover:bg-[#EFE4D6]'
                      }`}
                    >
                      <span>{item.label}</span>
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                          isActive
                            ? 'bg-white/15 text-[#FFFBF5]'
                            : 'bg-[#FFFBF5] text-[#6B5548]'
                        }`}
                      >
                        {item.count.toLocaleString('th-TH')}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Filter & Sort Controls Strip */}
            <div className="space-y-3 bg-[#F6EFE6] px-5 py-3.5 sm:px-6">
              {/* Axis 2: Pattern Type Filter Pills */}
              <div
                role="group"
                aria-label="กรองตามหมวดแพทเทิร์น"
                className="flex flex-wrap gap-1.5"
              >
                {TYPE_FILTER_OPTIONS.filter(
                  (opt) => opt.key === 'all' || typeCounts[opt.key] > 0 || typeFilter === opt.key
                ).map((opt) => {
                  const isActive = typeFilter === opt.key;
                  const count = typeCounts[opt.key];
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => setTypeFilter(opt.key)}
                      className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] ${
                        isActive
                          ? 'border-[#B45309] bg-[#B45309] text-[#FFFBF5]'
                          : 'border-[#E7DDD1] bg-[#FFFBF5] text-[#5E4033] hover:border-[#DFD2C3] hover:bg-[#EFE4D6]'
                      }`}
                    >
                      <span>{opt.label}</span>
                      <span
                        className={`text-[11px] ${
                          isActive ? 'text-[#FEF3C7]' : 'text-[#7D6658]'
                        }`}
                      >
                        {count.toLocaleString('th-TH')}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Axis 3 (Product/Flavor Picker) & Axis 4 (Sort Selector) */}
              <div className="grid grid-cols-1 gap-2.5 border-t border-[#E7DDD1] pt-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor={productSelectId}
                    className="text-[11px] font-semibold text-[#6B5548]"
                  >
                    เจาะจงเมนู / รสชาติ
                  </label>
                  <select
                    id={productSelectId}
                    value={selectedProduct}
                    onChange={(e) => setSelectedProduct(e.target.value)}
                    className="min-h-[40px] w-full cursor-pointer rounded-xl border border-[#E7DDD1] bg-[#FFFBF5] px-3 py-1.5 text-xs font-semibold text-[#2C1E16] outline-none focus:border-[#B45309] focus:ring-2 focus:ring-[#B45309]/20"
                  >
                    <option value="all">
                      ทุกเมนู/รสชาติ ({uniqueProductNames.length.toLocaleString('th-TH')} รายการ)
                    </option>
                    {uniqueProductNames.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label
                    htmlFor={sortSelectId}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6B5548]"
                  >
                    <ArrowUpDown size={12} className="text-[#B45309]" aria-hidden="true" />
                    <span>เรียงลำดับตาม</span>
                  </label>
                  <select
                    id={sortSelectId}
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortBy)}
                    className="min-h-[40px] w-full cursor-pointer rounded-xl border border-[#E7DDD1] bg-[#FFFBF5] px-3 py-1.5 text-xs font-semibold text-[#2C1E16] outline-none focus:border-[#B45309] focus:ring-2 focus:ring-[#B45309]/20"
                  >
                    {SORT_OPTIONS.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Filtered Patterns Grid */}
          {visiblePatterns.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {visiblePatterns.map((pattern) => (
                <PatternCard key={pattern.id} pattern={pattern} />
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-[#DFD2C3] bg-[#FFFBF5] px-5 py-8 text-center">
              <p className="text-sm font-semibold text-[#5E4033]">
                ไม่พบแพทเทิร์นที่ตรงกับตัวกรองที่เลือก
              </p>
              <button
                type="button"
                onClick={() => {
                  setTierFilter('all');
                  setTypeFilter('all');
                  setSelectedProduct('all');
                }}
                className="mt-3 inline-flex min-h-[38px] cursor-pointer items-center justify-center rounded-xl border border-[#DFD2C3] bg-[#F6EFE6] px-4 py-1.5 text-xs font-semibold text-[#5E4033] transition-colors hover:bg-[#EFE4D6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309]"
              >
                ล้างตัวกรองทั้งหมด
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
