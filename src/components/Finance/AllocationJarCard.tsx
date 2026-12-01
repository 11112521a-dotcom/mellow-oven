import React, { useEffect, useState } from 'react';
import { Lock, Pencil, Pin, Trash2 } from 'lucide-react';
import { Jar } from '@/types';
import { formatCurrency } from '@/src/lib/utils';
import {
  getJarColorToken,
  getJarDisplayName,
  getJarIconComponent,
} from '@/src/lib/finance/jarRegistry';

export interface AllocationJarCardProps {
  jar: Jar;
  percentage: number;
  amountInputValue: string;
  previewAmount: number;
  totalInputAmount: number;
  inputMode: 'percentage' | 'amount';
  isGlobalLocked: boolean;
  isPinned: boolean;
  isRemainderJar: boolean;
  canDelete: boolean;
  onPercentageChange: (jarId: string, rawValue: string) => void;
  onAmountChange: (jarId: string, rawValue: string) => void;
  onTogglePin: (jarId: string) => void;
  onEditJar: (jar: Jar) => void;
  onDeleteJar: (jar: Jar) => void;
}

const DECIMAL_INPUT_PATTERN = /^\d*\.?\d*$/;

export const AllocationJarCard: React.FC<AllocationJarCardProps> = React.memo(
  ({
    jar,
    percentage,
    amountInputValue,
    previewAmount,
    totalInputAmount,
    inputMode,
    isGlobalLocked,
    isPinned,
    isRemainderJar,
    canDelete,
    onPercentageChange,
    onAmountChange,
    onTogglePin,
    onEditJar,
    onDeleteJar,
  }) => {
    const colorToken = getJarColorToken(jar.color || jar.id);
    const IconComponent = getJarIconComponent(jar.icon || jar.id);
    const displayName = getJarDisplayName(jar);

    const isPercentDisabled = isGlobalLocked || isPinned;
    const isAmountDisabled = isGlobalLocked;

    // Local draft states prevent "Sticky Zero" so users can clear an input to ""
    // while typing and have it cleanly normalize to "0" on blur.
    const [isPercentFocused, setIsPercentFocused] = useState(false);
    const [percentDraft, setPercentDraft] = useState<string>(String(percentage));

    const [isAmountFocused, setIsAmountFocused] = useState(false);
    const [amountDraft, setAmountDraft] = useState<string>(amountInputValue);

    useEffect(() => {
      if (!isPercentFocused) {
        setPercentDraft(String(percentage));
      }
    }, [percentage, isPercentFocused]);

    useEffect(() => {
      if (!isAmountFocused) {
        setAmountDraft(amountInputValue);
      }
    }, [amountInputValue, isAmountFocused]);

    const clampedPercent = Math.min(100, Math.max(0, Number.isFinite(percentage) ? percentage : 0));
    const effectivePercent =
      totalInputAmount > 0 ? Math.min(100, Math.max(0, (previewAmount / totalInputAmount) * 100)) : 0;

    const handlePercentFocus = (e: React.FocusEvent<HTMLInputElement>) => {
      setIsPercentFocused(true);
      setPercentDraft(String(percentage));
      e.currentTarget.select();
    };

    const handlePercentInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const raw = e.target.value.replace(/,/g, '');
      if (raw !== '' && !DECIMAL_INPUT_PATTERN.test(raw)) return;
      setPercentDraft(raw);
      onPercentageChange(jar.id, raw);
    };

    const handlePercentBlur = () => {
      setIsPercentFocused(false);
      const trimmed = percentDraft.trim();
      if (trimmed === '' || trimmed === '.') {
        setPercentDraft('0');
        onPercentageChange(jar.id, '0');
      } else {
        const parsed = parseFloat(trimmed);
        const normalized = Number.isFinite(parsed) ? String(Math.min(100, Math.max(0, parsed))) : '0';
        setPercentDraft(normalized);
        onPercentageChange(jar.id, normalized);
      }
    };

    const handleAmountFocus = (e: React.FocusEvent<HTMLInputElement>) => {
      setIsAmountFocused(true);
      setAmountDraft(amountInputValue);
      e.currentTarget.select();
    };

    const handleAmountInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const raw = e.target.value.replace(/,/g, '');
      if (raw !== '' && !DECIMAL_INPUT_PATTERN.test(raw)) return;
      setAmountDraft(raw);
      onAmountChange(jar.id, raw);
    };

    const handleAmountBlur = () => {
      setIsAmountFocused(false);
      const trimmed = amountDraft.trim();
      if (trimmed === '' || trimmed === '.') {
        setAmountDraft('0');
        onAmountChange(jar.id, '0');
      } else {
        const parsed = parseFloat(trimmed);
        const normalized = Number.isFinite(parsed) ? String(Math.max(0, parsed)) : '0';
        setAmountDraft(normalized);
        onAmountChange(jar.id, normalized);
      }
    };

    const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const nextVal = e.target.value;
      setPercentDraft(nextVal);
      onPercentageChange(jar.id, nextVal);
    };

    const sliderStyle = {
      '--slider-fill-color': colorToken.hex,
      '--slider-track-bg': '#E7DDD1',
      '--slider-progress': `${clampedPercent}%`,
    } as React.CSSProperties;

    return (
      <article
        className={`relative overflow-hidden rounded-2xl border transition-colors ${
          isPinned
            ? 'border-[#D9C7B4] bg-[#F6EFE6]'
            : 'border-[#E7DDD1] bg-[#FFFBF5] hover:border-[#D9C7B4]'
        }`}
      >
        {/* Subtle vertical ledger color rule */}
        <span
          aria-hidden="true"
          className="absolute inset-y-0 left-0 w-1"
          style={{ backgroundColor: colorToken.hex }}
        />

        <div className="pl-4 pr-3.5 py-3.5 sm:pl-5 sm:pr-4 sm:py-4">
          {/* Primary Ledger Row */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            {/* Left: Identity & Current Balance */}
            <div className="flex min-w-0 flex-1 items-start gap-3">
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${colorToken.surfaceBg} ${colorToken.borderClass} ${colorToken.textClass}`}
              >
                <IconComponent className="h-5 w-5" aria-hidden="true" />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h4 className="truncate text-[15px] font-semibold text-[#2C1E16]">
                    {displayName}
                  </h4>

                  {isRemainderJar && (
                    <span className="inline-flex items-center rounded-md border border-[#F3D9A4] bg-[#FEF3C7] px-1.5 py-0.5 text-[11px] font-medium text-[#92400E]">
                      รับเศษ
                    </span>
                  )}

                  {isPinned && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-[#DCCBB8] bg-[#FFFBF5] px-1.5 py-0.5 text-[11px] font-medium text-[#5E4033]">
                      <Pin className="h-3 w-3 text-[#B45309]" aria-hidden="true" />
                      ปักหมุด
                    </span>
                  )}
                </div>

                {jar.description && (
                  <p className="mt-0.5 truncate text-xs text-[#6B5548]">{jar.description}</p>
                )}

                <p className="mt-1 text-xs text-[#7D6658]">
                  คงเหลือ{' '}
                  <span className="font-medium tabular-nums text-[#2C1E16]">
                    {formatCurrency(jar.balance)}
                  </span>
                </p>
              </div>
            </div>

            {/* Right: Actions + Numeric Input & Preview */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 sm:flex-nowrap sm:justify-end sm:gap-3">
              {/* Row Action Controls */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onTogglePin(jar.id)}
                  aria-pressed={isPinned}
                  aria-label={
                    isPinned ? `ปลดปักหมุดกระเป๋า ${displayName}` : `ปักหมุดสัดส่วนกระเป๋า ${displayName}`
                  }
                  title={isPinned ? 'ปลดปักหมุดสัดส่วน' : 'ปักหมุดสัดส่วนนี้ไว้'}
                  className={`inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] ${
                    isPinned
                      ? 'border-[#B45309]/40 bg-[#B45309]/10 text-[#B45309] hover:bg-[#B45309]/15'
                      : 'border-transparent text-[#7D6658] hover:border-[#E7DDD1] hover:bg-[#F6EFE6] hover:text-[#2C1E16]'
                  }`}
                >
                  <Pin className={`h-4 w-4 ${isPinned ? 'fill-current' : ''}`} aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => onEditJar(jar)}
                  aria-label={`แก้ไขกระเป๋า ${displayName}`}
                  title="แก้ไขกระเป๋า"
                  className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-transparent text-[#7D6658] transition-colors hover:border-[#E7DDD1] hover:bg-[#F6EFE6] hover:text-[#2C1E16] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309]"
                >
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => onDeleteJar(jar)}
                  disabled={!canDelete}
                  aria-label={`ลบกระเป๋า ${displayName}`}
                  title={canDelete ? 'ลบกระเป๋า' : 'ไม่สามารถลบกระเป๋าใบสุดท้ายได้'}
                  className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-transparent text-[#7D6658] transition-colors hover:border-[#FECACA] hover:bg-[#FEF2F2] hover:text-[#B91C1C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:border-transparent disabled:hover:bg-transparent disabled:hover:text-[#7D6658]"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {/* Divider on wider viewports */}
              <span
                aria-hidden="true"
                className="hidden h-8 w-px bg-[#E7DDD1] sm:inline-block"
              />

              {/* Numeric Input + Incoming Amount Readout */}
              <div className="flex items-center gap-2.5">
                {inputMode === 'percentage' ? (
                  <>
                    <div className="relative w-[84px]">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={isPercentFocused ? percentDraft : String(percentage)}
                        onFocus={handlePercentFocus}
                        onChange={handlePercentInputChange}
                        onBlur={handlePercentBlur}
                        disabled={isPercentDisabled}
                        aria-label={`สัดส่วนเปอร์เซ็นต์ของกระเป๋า ${displayName}`}
                        className="w-full rounded-xl border border-[#DFD2C3] bg-white py-2 pl-3 pr-7 text-right text-sm font-semibold tabular-nums text-[#2C1E16] transition-colors placeholder:text-[#A89688] focus:border-[#B45309] focus:outline-none focus:ring-2 focus:ring-[#B45309]/20 disabled:cursor-not-allowed disabled:bg-[#F6EFE6] disabled:text-[#7D6658]"
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-medium text-[#7D6658]"
                      >
                        %
                      </span>
                    </div>

                    <div className="min-w-[96px] text-right">
                      <p
                        className={`text-sm font-semibold tabular-nums sm:text-[15px] ${
                          previewAmount > 0 ? 'text-[#047857]' : 'text-[#8C7568]'
                        }`}
                      >
                        {previewAmount > 0 ? `+${formatCurrency(previewAmount)}` : formatCurrency(0)}
                      </p>
                      <p className="text-[11px] text-[#7D6658]">ยอดที่จะได้รับ</p>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="relative w-[124px]">
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-medium text-[#7D6658]"
                      >
                        ฿
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={isAmountFocused ? amountDraft : amountInputValue}
                        onFocus={handleAmountFocus}
                        onChange={handleAmountInputChange}
                        onBlur={handleAmountBlur}
                        disabled={isAmountDisabled}
                        placeholder="0"
                        aria-label={`จำนวนเงินสำหรับกระเป๋า ${displayName}`}
                        className="w-full rounded-xl border border-[#DFD2C3] bg-white py-2 pl-7 pr-3 text-right text-sm font-semibold tabular-nums text-[#2C1E16] transition-colors placeholder:text-[#A89688] focus:border-[#B45309] focus:outline-none focus:ring-2 focus:ring-[#B45309]/20 disabled:cursor-not-allowed disabled:bg-[#F6EFE6] disabled:text-[#7D6658]"
                      />
                    </div>

                    <div className="min-w-[64px] text-right">
                      <p
                        className={`text-sm font-semibold tabular-nums ${
                          previewAmount > 0 ? 'text-[#047857]' : 'text-[#8C7568]'
                        }`}
                      >
                        {effectivePercent.toFixed(1)}%
                      </p>
                      <p className="text-[11px] text-[#7D6658]">สัดส่วน</p>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Native Range Slider Row (Percentage Mode Only) */}
          {inputMode === 'percentage' && (
            <div className="mt-2 flex items-center gap-3">
              <div className="flex-1">
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={clampedPercent}
                  disabled={isPercentDisabled}
                  onChange={handleSliderChange}
                  style={sliderStyle}
                  aria-label={`ปรับสัดส่วนของกระเป๋า ${displayName}`}
                  aria-valuetext={`${percentage}% (${formatCurrency(previewAmount)})`}
                  className="bakery-slider"
                />
              </div>

              {isPercentDisabled && (
                <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-[#7D6658]">
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  {isGlobalLocked ? 'ล็อกสัดส่วน' : 'ปักหมุดอยู่'}
                </span>
              )}
            </div>
          )}
        </div>
      </article>
    );
  }
);

AllocationJarCard.displayName = 'AllocationJarCard';
