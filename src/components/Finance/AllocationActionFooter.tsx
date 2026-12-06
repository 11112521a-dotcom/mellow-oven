import React from 'react';
import { AlertTriangle, Check, Loader2, Scale } from 'lucide-react';
import type { AllocationReadiness } from '@/src/lib/finance/waterfallCalculator';

export interface AllocationActionFooterProps {
  readiness: AllocationReadiness;
  allocationSource: 'manual' | 'profit';
  isAllocating: boolean;
  onAllocate: () => void;
  onQuickBalance: () => void;
  className?: string;
}

export const AllocationActionFooter: React.FC<AllocationActionFooterProps> = ({
  readiness,
  allocationSource,
  isAllocating,
  onAllocate,
  onQuickBalance,
  className = '',
}) => {
  const isOverLimit = readiness.blocker === 'percentage_over_100';
  const showBlockerBanner = !readiness.canAllocate && Boolean(readiness.message);

  return (
    <div className={`space-y-3 ${className}`.trim()}>
      {showBlockerBanner && (
        <div
          role="status"
          className={`flex flex-col gap-2.5 rounded-xl border px-3.5 py-3 text-xs sm:flex-row sm:items-center sm:justify-between ${
            isOverLimit
              ? 'border-rose-200 bg-rose-50 text-rose-800'
              : 'border-amber-200 bg-amber-50 text-amber-900'
          }`}
        >
          <div className="flex items-start gap-2 min-w-0">
            <AlertTriangle
              size={15}
              aria-hidden="true"
              className={`mt-0.5 shrink-0 ${
                isOverLimit ? 'text-rose-700' : 'text-[#B45309]'
              }`}
            />
            <p className="font-medium leading-relaxed tabular-nums">
              {readiness.message}
            </p>
          </div>

          {readiness.canQuickBalance && (
            <button
              type="button"
              onClick={onQuickBalance}
              className={`inline-flex min-h-[36px] shrink-0 items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] ${
                isOverLimit
                  ? 'border-rose-300 bg-white text-rose-700 hover:bg-rose-100/70'
                  : 'border-amber-300 bg-white text-[#B45309] hover:bg-amber-100/70'
              }`}
            >
              <Scale size={14} aria-hidden="true" />
              <span>เกลี่ยให้ครบ 100%</span>
            </button>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={onAllocate}
        disabled={!readiness.canAllocate || isAllocating}
        className={`flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#047857] ${
          readiness.canAllocate && !isAllocating
            ? 'cursor-pointer bg-[#047857] text-[#FFFBF5] shadow-sm hover:bg-[#065F46]'
            : 'cursor-not-allowed border border-[#DFD2C3] bg-[#F6EFE6] text-[#9A8577]'
        }`}
      >
        {isAllocating ? (
          <>
            <Loader2 size={16} className="animate-spin" aria-hidden="true" />
            <span>กำลังจัดสรรเงินเข้ากระเป๋า...</span>
          </>
        ) : (
          <>
            <Check size={16} aria-hidden="true" />
            <span>
              ยืนยันการจัดสรร
              {allocationSource === 'profit' ? ' (จากกำไร)' : ' (ระบุเอง)'}
            </span>
          </>
        )}
      </button>
    </div>
  );
};
