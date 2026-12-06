import React, { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type {
  MarginTier,
  ProductionMenuGroupPlan,
  ProductionVariantPlan,
} from '@/src/lib/forecasting/profitPlanBuilder';

export interface ProductionMenuGroupCardProps {
  group: ProductionMenuGroupPlan;
  isExpanded: boolean;
  onToggleExpand: (productId: string) => void;
}

const MARGIN_TIER_STYLES: Record<
  MarginTier,
  { badge: string; accent: string }
> = {
  high: {
    badge: 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]',
    accent: 'bg-[#047857]',
  },
  balanced: {
    badge: 'border-[#FDE68A] bg-[#FEF3C7] text-[#B45309]',
    accent: 'bg-[#B45309]',
  },
  thin: {
    badge: 'border-[#FECDD3] bg-[#FFF1F2] text-[#9F1239]',
    accent: 'bg-[#BE123C]',
  },
};

function formatSignedBaht(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  if (safe < 0) {
    return `-฿${Math.abs(safe).toLocaleString('th-TH')}`;
  }
  return `+฿${safe.toLocaleString('th-TH')}`;
}

function getProfitTextClass(amount: number): string {
  if (Number.isFinite(amount) && amount < 0) {
    return 'text-[#9F1239]';
  }
  return 'text-[#047857]';
}

function formatCompactWaste(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, Math.round(value * 10) / 10) : 0;
  return safe.toLocaleString('th-TH', { maximumFractionDigits: 1 });
}

function formatTraceQty(value: number): string {
  const safe = Number.isFinite(value) ? Math.round(value * 10) / 10 : 0;
  return safe.toLocaleString('th-TH', { maximumFractionDigits: 1 });
}

function formatTraceMultiplier(value: number): string {
  const safe = Number.isFinite(value) ? value : 1;
  return safe.toFixed(2);
}

interface VariantLedgerRowProps {
  variant: ProductionVariantPlan;
}

const VariantLedgerRow: React.FC<VariantLedgerRowProps> = ({ variant }) => {
  const [showTrace, setShowTrace] = useState(false);
  const traceId = useId();

  const safeQty = Number.isFinite(variant.recommendedQty)
    ? Math.max(0, Math.round(variant.recommendedQty))
    : 0;

  const diag = variant.hasHistory ? variant.diagnostics : undefined;
  const maxWastePct = diag ? Math.round(diag.maxWasteRate * 1000) / 10 : 0;

  return (
    <div className="grid grid-cols-1 gap-2 px-4 py-3 sm:grid-cols-12 sm:items-center sm:gap-3 sm:px-6">
      {/* Flavor Name */}
      <div className="min-w-0 sm:col-span-3">
        <p className="truncate text-sm font-semibold text-[#2C1E16]">
          {variant.name}
        </p>
      </div>

      {/* Short Human Reason */}
      <div className="min-w-0 sm:col-span-5">
        <p className="text-xs leading-relaxed text-[#6B5548] sm:text-[13px]">
          {variant.reasonText}
        </p>
        {variant.hasHistory && (
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] tabular-nums text-[#7D6658]">
            <span>
              จาก {variant.sampleVisits.toLocaleString('th-TH')} ครั้ง
              {variant.stockoutVisits > 0
                ? ` • หมดเกลี้ยง ${variant.stockoutVisits.toLocaleString('th-TH')} ครั้ง`
                : ''}
              {` • คาดเหลือ ~${formatCompactWaste(variant.expectedWaste)} ชิ้น`}
            </span>

            {diag && (
              <button
                type="button"
                onClick={() => setShowTrace((v) => !v)}
                aria-expanded={showTrace}
                aria-controls={traceId}
                className="inline-flex min-h-[26px] cursor-pointer items-center gap-0.5 rounded-md border border-[#E7DDD1] bg-[#F6EFE6] px-2 py-0.5 text-[11px] font-medium text-[#5E4033] transition-colors hover:border-[#D9C7B4] hover:bg-[#EFE4D6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309]"
              >
                <span>ดูวิธีคิด</span>
                <ChevronDown
                  aria-hidden="true"
                  className={`h-3 w-3 transition-transform duration-150 ${
                    showTrace ? 'rotate-180' : ''
                  }`}
                />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Qty & Expected Profit */}
      <div className="flex items-baseline justify-between gap-4 border-t border-[#F1E8DD] pt-2 sm:col-span-4 sm:justify-end sm:border-t-0 sm:pt-0">
        <div className="text-left sm:w-28 sm:text-right">
          {variant.hasHistory ? (
            <span className="text-sm font-bold tabular-nums text-[#2C1E16]">
              {safeQty.toLocaleString('th-TH')}{' '}
              <span className="text-xs font-medium text-[#6B5548]">ชิ้น</span>
            </span>
          ) : (
            <span className="text-xs font-medium text-[#7D6658]">
              รอข้อมูลขาย
            </span>
          )}
        </div>

        <div className="text-right sm:w-24">
          {variant.hasHistory ? (
            <span
              className={`text-sm font-semibold tabular-nums ${getProfitTextClass(
                variant.expectedProfit
              )}`}
            >
              {formatSignedBaht(variant.expectedProfit)}
            </span>
          ) : (
            <span className="text-xs tabular-nums text-[#9A8577]">—</span>
          )}
        </div>
      </div>

      {/* Plain-Thai Trace Drawer (Collapsed by default) */}
      {diag && showTrace && (
        <div
          id={traceId}
          className="rounded-xl border border-[#E7DDD1] bg-[#F6EFE6] px-3.5 py-2.5 text-xs leading-relaxed text-[#5E4033] tabular-nums sm:col-span-12"
        >
          <ul className="space-y-1.5">
            <li>
              <span className="font-semibold text-[#2C1E16]">ฐานยอดขาย:</span>{' '}
              ค่าเฉลี่ยถ่วงน้ำหนักล่าสุด {formatTraceQty(diag.rawWeightedMean)} ชิ้น
              {diag.emUplift > 0.05 && (
                <>
                  {' '}
                  → ชดเชยวันขายหมด +{formatTraceQty(diag.emUplift)} ชิ้น (เป็น{' '}
                  {formatTraceQty(diag.emAdjustedMean)} ชิ้น)
                </>
              )}
            </li>

            <li>
              <span className="font-semibold text-[#2C1E16]">
                ตัวคูณสถานการณ์รวม ×{formatTraceMultiplier(diag.mCtx)}:
              </span>{' '}
              อากาศ ×{formatTraceMultiplier(diag.mWeather)} • วันเงินเดือนออก ×
              {formatTraceMultiplier(diag.mPaydayEffective)} • แนวโน้มล่าสุด ×
              {formatTraceMultiplier(diag.mTrendEffective)}
              {diag.adverseWeatherDamping < 0.99 && ' (ลดแรงบวกช่วงฝน/พายุแล้ว)'}
            </li>

            <li>
              <span className="font-semibold text-[#2C1E16]">
                จุดเหมาะสมทำกำไร &amp; คุมของเหลือ:
              </span>{' '}
              จุดกำไรสูงสุด {diag.unconstrainedProfitQ.toLocaleString('th-TH')} ชิ้น
              {diag.hitWasteGuardrail ? (
                <>
                  {' '}
                  → ปรับลดเหลือ {diag.finalQ.toLocaleString('th-TH')} ชิ้น
                  เพื่อคุมเพดานของเหลือ ≤{' '}
                  {maxWastePct.toLocaleString('th-TH', { maximumFractionDigits: 1 })}%
                </>
              ) : (
                <>
                  {' '}
                  → อยู่ในเกณฑ์ของเหลือ ≤{' '}
                  {maxWastePct.toLocaleString('th-TH', { maximumFractionDigits: 1 })}%
                </>
              )}
            </li>
          </ul>
        </div>
      )}
    </div>
  );
};

export const ProductionMenuGroupCard: React.FC<ProductionMenuGroupCardProps> = ({
  group,
  isExpanded,
  onToggleExpand,
}) => {
  const panelId = useId();
  const tierStyle = MARGIN_TIER_STYLES[group.marginTier] ?? MARGIN_TIER_STYLES.balanced;
  const safeTotalQty = Number.isFinite(group.totalRecommendedQty)
    ? Math.max(0, Math.round(group.totalRecommendedQty))
    : 0;

  const headerContent = (
    <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      {/* Left: Menu Name, Badges, 1-line Reason */}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="text-base font-bold text-[#2C1E16]">
            {group.productName}
          </h4>

          {group.hasVariants && (
            <span className="inline-flex items-center rounded-full border border-[#E7DDD1] bg-[#F6EFE6] px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[#5E4033]">
              {group.variants.length.toLocaleString('th-TH')} รส
            </span>
          )}

          {group.marginLabel && (
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${tierStyle.badge}`}
            >
              {group.marginLabel}
            </span>
          )}

          {group.hasHistory && group.sampleVisits > 0 && (
            <span className="inline-flex items-center rounded-full border border-[#E7DDD1] bg-[#FFFBF5] px-2.5 py-0.5 text-xs font-medium tabular-nums text-[#7D6658]">
              จาก {group.sampleVisits.toLocaleString('th-TH')} ครั้ง
            </span>
          )}
        </div>

        {group.summaryReason && (
          <p className="mt-1.5 text-sm leading-snug text-[#6B5548]">
            {group.summaryReason}
          </p>
        )}
      </div>

      {/* Right: Recommended Quantity + Expected Profit + Chevron */}
      <div className="flex shrink-0 items-center justify-between gap-4 border-t border-[#EFE6DC] pt-3 sm:justify-end sm:border-t-0 sm:pt-0">
        <div className="text-left sm:text-right">
          {group.hasHistory ? (
            <>
              <div className="flex items-baseline gap-1.5 sm:justify-end">
                <span className="text-xs font-medium text-[#7D6658]">
                  ควรเตรียม
                </span>
                <span className="text-xl font-bold tabular-nums text-[#2C1E16]">
                  {safeTotalQty.toLocaleString('th-TH')}
                </span>
                <span className="text-sm font-semibold text-[#5E4033]">
                  ชิ้น
                </span>
              </div>
              <p
                className={`mt-0.5 text-sm font-semibold tabular-nums ${getProfitTextClass(
                  group.totalExpectedProfit
                )}`}
              >
                กำไร {formatSignedBaht(group.totalExpectedProfit)}
              </p>
            </>
          ) : (
            <div className="flex flex-col sm:items-end">
              <span className="inline-flex items-center rounded-lg border border-[#E7DDD1] bg-[#F6EFE6] px-2.5 py-1 text-xs font-semibold text-[#7D6658]">
                รอข้อมูลขาย
              </span>
            </div>
          )}
        </div>

        {group.hasVariants && (
          <span
            aria-hidden="true"
            className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E7DDD1] bg-[#F6EFE6] text-[#5E4033] transition-transform duration-200 ${
              isExpanded ? 'rotate-180 border-[#D9C7B4] bg-[#EFE4D6]' : ''
            }`}
          >
            <ChevronDown className="h-4 w-4" />
          </span>
        )}
      </div>
    </div>
  );

  return (
    <article className="relative overflow-hidden rounded-2xl border border-[#E7DDD1] bg-[#FFFBF5]">
      {/* Subtle Left Margin Accent Rule */}
      <span
        aria-hidden="true"
        className={`absolute inset-y-0 left-0 w-1 ${
          group.hasHistory ? tierStyle.accent : 'bg-[#D6C7B6]'
        }`}
      />

      {group.hasVariants ? (
        <button
          type="button"
          onClick={() => onToggleExpand(group.productId)}
          aria-expanded={isExpanded}
          aria-controls={panelId}
          className="block min-h-[72px] w-full cursor-pointer py-4 pl-5 pr-4 text-left transition-colors hover:bg-[#F6EFE6]/70 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#B45309] sm:py-4 sm:pl-6 sm:pr-5"
        >
          {headerContent}
        </button>
      ) : (
        <div className="min-h-[72px] py-4 pl-5 pr-4 sm:py-4 sm:pl-6 sm:pr-5">
          {headerContent}
        </div>
      )}

      {group.hasVariants && isExpanded && (
        <div
          id={panelId}
          className="border-t border-[#E7DDD1] bg-[#FFFBF5] pl-1"
        >
          {/* Desktop Ledger Column Headers */}
          <div className="hidden grid-cols-12 gap-3 border-b border-[#EFE6DC] bg-[#F6EFE6]/75 px-6 py-2 text-xs font-semibold text-[#7D6658] sm:grid">
            <div className="col-span-3">รสชาติ</div>
            <div className="col-span-5">เหตุผลสั้นๆ</div>
            <div className="col-span-4 flex justify-end gap-4">
              <span className="w-28 text-right">ควรเตรียม</span>
              <span className="w-24 text-right">กำไรคาดหวัง</span>
            </div>
          </div>

          {/* Variant Rows */}
          <div className="divide-y divide-[#EFE6DC]">
            {group.variants.map((variant) => (
              <VariantLedgerRow key={variant.itemId} variant={variant} />
            ))}
          </div>
        </div>
      )}
    </article>
  );
};
