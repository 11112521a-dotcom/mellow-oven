import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Check,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { Jar } from '@/types';
import { formatCurrency } from '@/src/lib/utils';
import {
  JAR_COLOR_PALETTE,
  JAR_ICON_OPTIONS,
  getJarColorToken,
  getJarDisplayName,
  getJarIconComponent,
  type JarColorKey,
  type JarIconName,
} from '@/src/lib/finance/jarRegistry';

export interface JarManageModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit' | 'delete';
  targetJar?: Jar | null;
  allJars: Jar[];
  onClose: () => void;
  onCreate: (input: {
    name: string;
    description: string;
    color: string;
    icon: string;
    allocationPercent?: number;
  }) => Promise<void>;
  onUpdate: (
    id: string,
    updates: { name: string; description: string; color: string; icon: string }
  ) => Promise<void>;
  onDelete: (id: string, transferToJarId?: string) => Promise<void>;
}

const DECIMAL_INPUT_PATTERN = /^\d*\.?\d*$/;

const LEGACY_ICON_NAME_BY_ID: Record<string, JarIconName> = {
  working: 'Coins',
  capex: 'Boxes',
  opex: 'Briefcase',
  emergency: 'Shield',
  owner: 'Wallet',
};

function resolveInitialIconName(jar?: Jar | null): JarIconName {
  if (!jar) return 'PiggyBank';
  const raw = jar.icon?.trim();
  if (raw) {
    const matched = JAR_ICON_OPTIONS.find(
      (opt) => opt.name.toLowerCase() === raw.toLowerCase()
    );
    if (matched) return matched.name;
  }
  const legacy = LEGACY_ICON_NAME_BY_ID[jar.id.trim().toLowerCase()];
  return legacy ?? 'PiggyBank';
}

export const JarManageModal: React.FC<JarManageModalProps> = ({
  isOpen,
  mode,
  targetJar,
  allJars,
  onClose,
  onCreate,
  onUpdate,
  onDelete,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const cancelDeleteBtnRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const nameFieldId = useId();
  const descFieldId = useId();
  const percentFieldId = useId();

  const colorList = useMemo(() => Object.values(JAR_COLOR_PALETTE), []);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState<JarColorKey>('amber');
  const [icon, setIcon] = useState<JarIconName>('PiggyBank');
  const [allocationPercentText, setAllocationPercentText] = useState('0');
  const [transferToJarId, setTransferToJarId] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const otherJars = useMemo(() => {
    if (!targetJar) return allJars;
    return allJars.filter((j) => j.id !== targetJar.id);
  }, [allJars, targetJar]);

  const isLastJar = allJars.length <= 1;
  const requiresTransfer =
    mode === 'delete' && Boolean(targetJar && targetJar.balance > 0) && !isLastJar;

  const selectedTransferJar = useMemo(
    () => otherJars.find((j) => j.id === transferToJarId) ?? null,
    [otherJars, transferToJarId]
  );

  // Reset form state whenever modal opens or mode/targetJar changes
  useEffect(() => {
    if (!isOpen) return;

    setErrorMessage(null);
    setIsSubmitting(false);

    if (mode === 'edit' && targetJar) {
      setName(getJarDisplayName(targetJar));
      setDescription(targetJar.description || '');
      setColor(getJarColorToken(targetJar.color || targetJar.id).key);
      setIcon(resolveInitialIconName(targetJar));
      setAllocationPercentText(String(targetJar.allocationPercent ?? 0));
    } else if (mode === 'create') {
      setName('');
      setDescription('');
      setColor('amber');
      setIcon('PiggyBank');
      setAllocationPercentText('0');
    } else if (mode === 'delete' && targetJar) {
      const remaining = allJars.filter((j) => j.id !== targetJar.id);
      const preferred =
        remaining.find((j) => j.id === 'Owner') ?? remaining[0] ?? null;
      setTransferToJarId(preferred ? preferred.id : '');
    }
  }, [isOpen, mode, targetJar, allJars]);

  // Manage native <dialog> showModal / close and deterministic initial focus
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
      requestAnimationFrame(() => {
        if (mode === 'delete') {
          cancelDeleteBtnRef.current?.focus();
        } else {
          nameInputRef.current?.focus();
        }
      });
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen, mode]);

  const handleDialogCancel = (e: React.SyntheticEvent<HTMLDialogElement, Event>) => {
    e.preventDefault();
    if (isSubmitting) return;
    onClose();
  };

  // Pointer-position check for Safari-safe backdrop light-dismiss
  const handleDialogClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (isSubmitting) return;
    const dialog = dialogRef.current;
    if (!dialog || e.target !== dialog) return;
    if (e.clientX === 0 && e.clientY === 0) return;

    const rect = dialog.getBoundingClientRect();
    const isOutside =
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom;

    if (isOutside) {
      onClose();
    }
  };

  const handlePercentChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/,/g, '');
    if (raw !== '' && !DECIMAL_INPUT_PATTERN.test(raw)) return;
    setAllocationPercentText(raw);
  };

  const handlePercentBlur = () => {
    const trimmed = allocationPercentText.trim();
    if (trimmed === '' || trimmed === '.') {
      setAllocationPercentText('0');
      return;
    }
    const parsed = parseFloat(trimmed);
    const clamped = Number.isFinite(parsed)
      ? Math.min(100, Math.max(0, parsed))
      : 0;
    setAllocationPercentText(String(clamped));
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const trimmedName = name.trim();
    if (!trimmedName) {
      setErrorMessage('กรุณาระบุชื่อกระเป๋าเงิน');
      nameInputRef.current?.focus();
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      if (mode === 'create') {
        const parsedPct = parseFloat(allocationPercentText);
        const allocationPercent = Number.isFinite(parsedPct)
          ? Math.min(100, Math.max(0, parsedPct))
          : 0;

        await onCreate({
          name: trimmedName,
          description: description.trim(),
          color,
          icon,
          allocationPercent,
        });
      } else if (mode === 'edit' && targetJar) {
        await onUpdate(targetJar.id, {
          name: trimmedName,
          description: description.trim(),
          color,
          icon,
        });
      }
      onClose();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'ไม่สามารถบันทึกข้อมูลกระเป๋าได้'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (isSubmitting || !targetJar || isLastJar) return;

    if (requiresTransfer && !transferToJarId) {
      setErrorMessage('กรุณาเลือกกระเป๋าปลายทางสำหรับโอนยอดเงินคงเหลือ');
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      await onDelete(targetJar.id, requiresTransfer ? transferToJarId : undefined);
      onClose();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'ไม่สามารถลบกระเป๋าเงินนี้ได้'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const previewColorToken = getJarColorToken(color);
  const PreviewIcon = getJarIconComponent(icon);
  const previewBalance = mode === 'edit' && targetJar ? targetJar.balance : 0;
  const previewPercentNum = parseFloat(allocationPercentText) || 0;

  const targetColorToken = targetJar
    ? getJarColorToken(targetJar.color || targetJar.id)
    : getJarColorToken('slate');
  const TargetIcon = targetJar
    ? getJarIconComponent(targetJar.icon || targetJar.id)
    : getJarIconComponent();

  const modalTitle =
    mode === 'create'
      ? 'เพิ่มกระเป๋าเงินใหม่'
      : mode === 'edit'
        ? 'แก้ไขกระเป๋าเงิน'
        : 'ลบกระเป๋าเงิน';

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={handleDialogCancel}
      onClick={handleDialogClick}
      className="bakery-dialog w-full max-w-lg"
    >
      <div className="flex max-h-[calc(100dvh-2rem)] flex-col bg-[#FFFBF5] text-[#2C1E16]">
        {/* Header */}
        <header className="flex items-center justify-between gap-3 border-b border-[#E7DDD1] px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                mode === 'delete'
                  ? 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]'
                  : 'border-[#E7DDD1] bg-[#F6EFE6] text-[#B45309]'
              }`}
            >
              {mode === 'create' && <Plus className="h-5 w-5" aria-hidden="true" />}
              {mode === 'edit' && <Pencil className="h-4 w-4" aria-hidden="true" />}
              {mode === 'delete' && <Trash2 className="h-4 w-4" aria-hidden="true" />}
            </div>
            <h2 id={titleId} className="text-lg font-semibold text-[#2C1E16]">
              {modalTitle}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="ปิดหน้าต่าง"
            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl border border-transparent text-[#6B5548] transition-colors hover:border-[#E7DDD1] hover:bg-[#F6EFE6] hover:text-[#2C1E16] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] disabled:opacity-40"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        {/* Body */}
        {mode === 'delete' ? (
          <div className="flex flex-1 flex-col overflow-hidden">
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5 sm:px-6">
              {errorMessage && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-sm text-[#991B1B]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {targetJar && (
                <div className="relative overflow-hidden rounded-2xl border border-[#E7DDD1] bg-[#F6EFE6] p-4 pl-5">
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-0 left-0 w-1"
                    style={{ backgroundColor: targetColorToken.hex }}
                  />
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${targetColorToken.surfaceBg} ${targetColorToken.borderClass} ${targetColorToken.textClass}`}
                      >
                        <TargetIcon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-base font-semibold text-[#2C1E16]">
                          {getJarDisplayName(targetJar)}
                        </p>
                        {targetJar.description && (
                          <p className="truncate text-xs text-[#6B5548]">
                            {targetJar.description}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-xs text-[#7D6658]">ยอดคงเหลือ</p>
                      <p className="text-lg font-semibold tabular-nums text-[#2C1E16]">
                        {formatCurrency(targetJar.balance)}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {isLastJar ? (
                <div
                  role="alert"
                  className="flex items-start gap-3 rounded-2xl border border-[#F3D9A4] bg-[#FEF3C7] p-4 text-sm text-[#92400E]"
                >
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                  <div>
                    <p className="font-semibold">ไม่สามารถลบกระเป๋าใบสุดท้ายได้</p>
                    <p className="mt-1 text-xs leading-relaxed text-[#78350F]">
                      ระบบต้องมีกระเป๋าเงินอย่างน้อย 1 ใบเพื่อรองรับการจัดสรรรายได้ หากต้องการเปลี่ยนรูปแบบ สามารถแก้ไขชื่อหรือสีของกระเป๋านี้แทนได้
                    </p>
                  </div>
                </div>
              ) : requiresTransfer && targetJar ? (
                <div className="space-y-3">
                  <div>
                    <p className="text-sm font-semibold text-[#2C1E16]">
                      เลือกกระเป๋าปลายทางเพื่อโอนยอดเงินคงเหลือ
                    </p>
                    <p className="mt-0.5 text-xs text-[#6B5548]">
                      กระเป๋านี้มียอดเงินคงเหลือ {formatCurrency(targetJar.balance)} ระบบจะโอนออกทั้งหมดก่อนลบให้อัตโนมัติ
                    </p>
                  </div>

                  <div
                    role="radiogroup"
                    aria-label="เลือกกระเป๋าปลายทางสำหรับโอนยอดเงิน"
                    className="space-y-2"
                  >
                    {otherJars.map((candidate) => {
                      const candColor = getJarColorToken(candidate.color || candidate.id);
                      const CandIcon = getJarIconComponent(candidate.icon || candidate.id);
                      const isSelected = transferToJarId === candidate.id;

                      return (
                        <button
                          key={candidate.id}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          onClick={() => setTransferToJarId(candidate.id)}
                          className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] ${
                            isSelected
                              ? 'border-[#B45309] bg-[#B45309]/5'
                              : 'border-[#E7DDD1] bg-white hover:border-[#D9C7B4] hover:bg-[#F6EFE6]/60'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <div
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${candColor.surfaceBg} ${candColor.borderClass} ${candColor.textClass}`}
                            >
                              <CandIcon className="h-4 w-4" aria-hidden="true" />
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-[#2C1E16]">
                                {getJarDisplayName(candidate)}
                              </p>
                              <p className="text-xs tabular-nums text-[#7D6658]">
                                คงเหลือ {formatCurrency(candidate.balance)}
                              </p>
                            </div>
                          </div>

                          <span
                            aria-hidden="true"
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                              isSelected
                                ? 'border-[#B45309] bg-[#B45309] text-white'
                                : 'border-[#CFC0B0] bg-white'
                            }`}
                          >
                            {isSelected && <Check className="h-3 w-3" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {selectedTransferJar && (
                    <div className="flex items-start gap-2.5 rounded-xl border border-[#F3D9A4] bg-[#FEF3C7]/70 px-3.5 py-3 text-sm text-[#78350F]">
                      <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" aria-hidden="true" />
                      <p className="leading-snug">
                        โอน{' '}
                        <span className="font-semibold tabular-nums">
                          {formatCurrency(targetJar.balance)}
                        </span>{' '}
                        ไปยัง{' '}
                        <span className="font-semibold">
                          {getJarDisplayName(selectedTransferJar)}
                        </span>{' '}
                        แล้วลบกระเป๋านี้
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-[#E7DDD1] bg-white px-4 py-3 text-sm text-[#5E4033]">
                  กระเป๋านี้มียอดคงเหลือ{' '}
                  <span className="font-semibold tabular-nums">{formatCurrency(0)}</span>{' '}
                  เมื่อยืนยันลบ กระเป๋าจะถูกนำออกจากหน้าจัดสรรทันที โดยประวัติธุรกรรมเก่ายังคงถูกเก็บไว้
                </div>
              )}
            </div>

            {/* Delete Footer: Cancel button intentionally gets autoFocus */}
            <footer className="flex items-center justify-end gap-2.5 border-t border-[#E7DDD1] bg-[#F6EFE6]/50 px-5 py-3.5 sm:px-6">
              <button
                ref={cancelDeleteBtnRef}
                type="button"
                autoFocus
                onClick={onClose}
                disabled={isSubmitting}
                className="min-h-[42px] rounded-xl border border-[#DFD2C3] bg-[#FFFBF5] px-4 py-2 text-sm font-medium text-[#2C1E16] transition-colors hover:bg-[#F6EFE6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] disabled:opacity-40"
              >
                ยกเลิก
              </button>

              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={
                  isSubmitting ||
                  isLastJar ||
                  !targetJar ||
                  (requiresTransfer && !transferToJarId)
                }
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#B91C1C] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#991B1B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B91C1C] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    กำลังดำเนินการ...
                  </>
                ) : (
                  <>
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    {requiresTransfer ? 'โอนยอดและลบกระเป๋า' : 'ยืนยันลบกระเป๋า'}
                  </>
                )}
              </button>
            </footer>
          </div>
        ) : (
          <form onSubmit={handleFormSubmit} className="flex flex-1 flex-col overflow-hidden">
            <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
              {errorMessage && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-sm text-[#991B1B]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* Live Preview Card */}
              <div aria-live="polite" className="space-y-1.5">
                <p className="text-xs font-medium text-[#6B5548]">ตัวอย่างกระเป๋า</p>
                <div className="relative overflow-hidden rounded-2xl border border-[#E7DDD1] bg-[#F6EFE6] p-4 pl-5">
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-0 left-0 w-1.5 transition-colors"
                    style={{ backgroundColor: previewColorToken.hex }}
                  />
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${previewColorToken.surfaceBg} ${previewColorToken.borderClass} ${previewColorToken.textClass}`}
                      >
                        <PreviewIcon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-[15px] font-semibold text-[#2C1E16]">
                          {name.trim() || 'ชื่อกระเป๋าใหม่'}
                        </p>
                        <p className="truncate text-xs text-[#6B5548]">
                          {description.trim() || 'คำอธิบายการใช้งานของกระเป๋า'}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <p className="text-base font-semibold tabular-nums text-[#2C1E16]">
                        {formatCurrency(previewBalance)}
                      </p>
                      {mode === 'create' && previewPercentNum > 0 && (
                        <span
                          className={`mt-0.5 inline-flex rounded-md px-1.5 py-0.5 text-[11px] font-medium tabular-nums ${previewColorToken.badgeBg}`}
                        >
                          {previewPercentNum}%
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Name & Description Fields */}
              <div className="space-y-3.5">
                <div>
                  <label
                    htmlFor={nameFieldId}
                    className="mb-1.5 block text-sm font-medium text-[#2C1E16]"
                  >
                    ชื่อกระเป๋า <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    ref={nameInputRef}
                    id={nameFieldId}
                    type="text"
                    autoFocus
                    required
                    maxLength={40}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="เช่น เงินภาษี, ซื้อเตาอบใหม่, โบนัสทีม"
                    className="w-full rounded-xl border border-[#DFD2C3] bg-white px-3.5 py-2.5 text-sm text-[#2C1E16] placeholder:text-[#A89688] focus:border-[#B45309] focus:outline-none focus:ring-2 focus:ring-[#B45309]/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor={descFieldId}
                    className="mb-1.5 block text-sm font-medium text-[#2C1E16]"
                  >
                    คำอธิบายสั้น
                  </label>
                  <input
                    id={descFieldId}
                    type="text"
                    maxLength={80}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="เช่น กันไว้จ่ายภาษีรายปีหรือซ่อมบำรุงอุปกรณ์"
                    className="w-full rounded-xl border border-[#DFD2C3] bg-white px-3.5 py-2.5 text-sm text-[#2C1E16] placeholder:text-[#A89688] focus:border-[#B45309] focus:outline-none focus:ring-2 focus:ring-[#B45309]/20"
                  />
                </div>

                {mode === 'create' && (
                  <div>
                    <div className="mb-1.5 flex items-baseline justify-between gap-2">
                      <label
                        htmlFor={percentFieldId}
                        className="text-sm font-medium text-[#2C1E16]"
                      >
                        สัดส่วนเริ่มต้น (ไม่บังคับ)
                      </label>
                      <span className="text-xs text-[#7D6658]">ปรับแก้ทีหลังได้เสมอ</span>
                    </div>
                    <div className="relative w-36">
                      <input
                        id={percentFieldId}
                        type="text"
                        inputMode="decimal"
                        value={allocationPercentText}
                        onFocus={(e) => e.currentTarget.select()}
                        onChange={handlePercentChange}
                        onBlur={handlePercentBlur}
                        className="w-full rounded-xl border border-[#DFD2C3] bg-white py-2 pl-3.5 pr-8 text-right text-sm font-semibold tabular-nums text-[#2C1E16] focus:border-[#B45309] focus:outline-none focus:ring-2 focus:ring-[#B45309]/20"
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-[#7D6658]"
                      >
                        %
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Color Swatches (10 Warm Bakery Tones) */}
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium text-[#2C1E16]">
                  โทนสีกระเป๋า ({colorList.length} โทน)
                </legend>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                  {colorList.map((token) => {
                    const isSelected = color === token.key;
                    return (
                      <button
                        key={token.key}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setColor(token.key)}
                        className={`flex min-h-[42px] items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] ${
                          isSelected
                            ? 'border-[#2C1E16] bg-[#F6EFE6]'
                            : 'border-[#E7DDD1] bg-white hover:border-[#D9C7B4] hover:bg-[#F6EFE6]/50'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white shadow-xs"
                          style={{ backgroundColor: token.hex }}
                        >
                          {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
                        </span>
                        <span className="truncate text-xs font-medium text-[#2C1E16]">
                          {token.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              {/* Icon Picker (12 Lucide Options) */}
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium text-[#2C1E16]">
                  ไอคอนกระเป๋า ({JAR_ICON_OPTIONS.length} แบบ)
                </legend>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {JAR_ICON_OPTIONS.map((opt) => {
                    const OptIcon = opt.icon;
                    const isSelected = icon === opt.name;
                    return (
                      <button
                        key={opt.name}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setIcon(opt.name)}
                        className={`flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] ${
                          isSelected
                            ? 'border-[#B45309] bg-[#B45309]/10 text-[#B45309]'
                            : 'border-[#E7DDD1] bg-white text-[#5E4033] hover:border-[#D9C7B4] hover:bg-[#F6EFE6]/60'
                        }`}
                      >
                        <OptIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span className="line-clamp-1 text-[11px] font-medium text-[#2C1E16]">
                          {opt.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            </div>

            {/* Footer */}
            <footer className="flex items-center justify-end gap-2.5 border-t border-[#E7DDD1] bg-[#F6EFE6]/50 px-5 py-3.5 sm:px-6">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="min-h-[42px] rounded-xl border border-[#DFD2C3] bg-[#FFFBF5] px-4 py-2 text-sm font-medium text-[#2C1E16] transition-colors hover:bg-[#F6EFE6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] disabled:opacity-40"
              >
                ยกเลิก
              </button>

              <button
                type="submit"
                disabled={isSubmitting || !name.trim()}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#B45309] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#92400E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    กำลังบันทึก...
                  </>
                ) : mode === 'create' ? (
                  <>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    สร้างกระเป๋า
                  </>
                ) : (
                  <>
                    <Check className="h-4 w-4" aria-hidden="true" />
                    บันทึกการเปลี่ยนแปลง
                  </>
                )}
              </button>
            </footer>
          </form>
        )}
      </div>
    </dialog>
  );
};
