import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Fuel,
  History,
  Loader2,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import { AllocationBatch, Jar } from '@/types';
import { formatCurrency } from '@/src/lib/utils';
import { getJarColorToken, getJarDisplayName } from '@/src/lib/finance/jarRegistry';

export interface AllocationHistoryModalProps {
  isOpen: boolean;
  batches: AllocationBatch[];
  jars: Jar[];
  onClose: () => void;
  onUndoBatch: (batchId: string) => Promise<void>;
}

function formatThaiDateTime(isoString?: string | null): string {
  if (!isoString) return '-';
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return '-';
  const datePart = new Intl.DateTimeFormat('th-TH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
  const timePart = new Intl.DateTimeFormat('th-TH', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(parsed);
  return `${datePart} เวลา ${timePart} น.`;
}

export const AllocationHistoryModal: React.FC<AllocationHistoryModalProps> = ({
  isOpen,
  batches,
  jars,
  onClose,
  onUndoBatch,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  const [confirmingBatchId, setConfirmingBatchId] = useState<string | null>(null);
  const [revertingBatchId, setRevertingBatchId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const jarMap = useMemo(() => {
    const map = new Map<string, Jar>();
    for (const jar of jars) {
      map.set(jar.id, jar);
    }
    return map;
  }, [jars]);

  const sortedBatches = useMemo(() => {
    return [...batches].sort((a, b) => {
      const tA = new Date(a.createdAt).getTime();
      const tB = new Date(b.createdAt).getTime();
      return (Number.isNaN(tB) ? 0 : tB) - (Number.isNaN(tA) ? 0 : tA);
    });
  }, [batches]);

  const activeCount = useMemo(
    () => sortedBatches.filter((batch) => !batch.isReverted).length,
    [sortedBatches]
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      setConfirmingBatchId(null);
      setErrorMessage(null);
      if (!dialog.open) {
        dialog.showModal();
      }
      requestAnimationFrame(() => {
        closeButtonRef.current?.focus();
      });
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  const handleDialogCancel = (e: React.SyntheticEvent<HTMLDialogElement, Event>) => {
    e.preventDefault();
    if (revertingBatchId) return;
    onClose();
  };

  // Pointer-position check ensures light-dismiss works reliably on Safari as well as Chromium/Firefox
  const handleDialogClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (revertingBatchId) return;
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

  const handleConfirmUndo = async (batchId: string) => {
    setErrorMessage(null);
    setRevertingBatchId(batchId);
    try {
      await onUndoBatch(batchId);
      setConfirmingBatchId(null);
    } catch (err) {
      const detail = err instanceof Error ? err.message : 'ไม่สามารถย้อนกลับรายการนี้ได้';
      setErrorMessage(detail);
    } finally {
      setRevertingBatchId(null);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={handleDialogCancel}
      onClick={handleDialogClick}
      className="bakery-dialog w-full max-w-2xl"
    >
      <div className="flex max-h-[calc(100dvh-2rem)] flex-col bg-[#FFFBF5] text-[#2C1E16]">
        {/* Header */}
        <header className="flex items-start justify-between gap-4 border-b border-[#E7DDD1] px-5 py-4 sm:px-6">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E7DDD1] bg-[#F6EFE6] text-[#B45309]">
              <History className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id={titleId} className="text-lg font-semibold text-[#2C1E16]">
                ประวัติการจัดสรรเงิน
              </h2>
              <p className="mt-0.5 text-xs text-[#6B5548]">
                {sortedBatches.length > 0
                  ? `ทั้งหมด ${sortedBatches.length} รอบ (ใช้งานอยู่ ${activeCount} รอบ)`
                  : 'ตรวจสอบและย้อนกลับรายการจัดสรรที่ผ่านมาได้ทุกเมื่อ'}
              </p>
            </div>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            autoFocus
            onClick={onClose}
            disabled={Boolean(revertingBatchId)}
            aria-label="ปิดหน้าต่างประวัติการจัดสรร"
            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl border border-transparent text-[#6B5548] transition-colors hover:border-[#E7DDD1] hover:bg-[#F6EFE6] hover:text-[#2C1E16] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] disabled:opacity-40"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        {/* Error Alert */}
        {errorMessage && (
          <div
            role="alert"
            className="mx-5 mt-4 flex items-start gap-2.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-sm text-[#991B1B] sm:mx-6"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 sm:px-6">
          {sortedBatches.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#DFD2C3] bg-[#F6EFE6]/60 px-6 py-12 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#E7DDD1] bg-[#FFFBF5] text-[#B45309]">
                <History className="h-6 w-6" aria-hidden="true" />
              </div>
              <p className="mt-4 text-base font-semibold text-[#2C1E16]">
                ยังไม่มีประวัติการจัดสรร
              </p>
              <p className="mt-1.5 max-w-sm text-sm text-[#6B5548]">
                เมื่อคุณยืนยันการจัดสรรเงินในหน้าหลัก ระบบจะบันทึกรายละเอียดแต่ละรอบไว้ที่นี่เพื่อให้ตรวจเช็กหรือย้อนกลับได้
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {sortedBatches.map((batch) => {
                const isConfirming = confirmingBatchId === batch.id;
                const isReverting = revertingBatchId === batch.id;
                const jarEntries = Object.entries(batch.jarAmounts || {}).filter(
                  ([, amount]) => Number(amount) > 0
                );

                return (
                  <li
                    key={batch.id}
                    className={`rounded-2xl border p-4 transition-colors ${
                      batch.isReverted
                        ? 'border-[#E7DDD1] bg-[#F6EFE6]/70'
                        : 'border-[#E7DDD1] bg-white'
                    }`}
                  >
                    {/* Top Metadata & Total Row */}
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-[#6B5548]">
                            <Clock className="h-3.5 w-3.5 text-[#8C7568]" aria-hidden="true" />
                            {formatThaiDateTime(batch.createdAt)}
                          </span>

                          <span
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                              batch.source === 'profit'
                                ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]'
                                : 'border-[#E7DDD1] bg-[#F6EFE6] text-[#5E4033]'
                            }`}
                          >
                            {batch.source === 'profit' ? (
                              <>
                                <Sparkles className="h-3 w-3" aria-hidden="true" />
                                กำไรรอจัดสรร
                              </>
                            ) : (
                              <>
                                <Wallet className="h-3 w-3" aria-hidden="true" />
                                เติมเงินเอง
                              </>
                            )}
                          </span>

                          {batch.profileName && (
                            <span className="inline-flex items-center rounded-md border border-[#E7DDD1] bg-[#FFFBF5] px-2 py-0.5 text-[11px] font-medium text-[#6B5548]">
                              โปรไฟล์: {batch.profileName}
                            </span>
                          )}
                        </div>

                        {batch.note && (
                          <p className="text-xs text-[#6B5548]">{batch.note}</p>
                        )}
                      </div>

                      <div className="flex items-baseline justify-between gap-3 sm:flex-col sm:items-end sm:gap-0.5">
                        <p
                          className={`text-lg font-semibold tabular-nums ${
                            batch.isReverted
                              ? 'text-[#8C7568] line-through'
                              : 'text-[#2C1E16]'
                          }`}
                        >
                          {formatCurrency(batch.totalAmount)}
                        </p>

                        {(batch.debtDeducted > 0 || (batch.fuelDeducted ?? 0) > 0) && (
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            {batch.debtDeducted > 0 && (
                              <span className="inline-flex items-center gap-1 rounded-md border border-[#F3D9A4] bg-[#FEF3C7] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#92400E]">
                                <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                                หักคืนหนี้ {formatCurrency(batch.debtDeducted)}
                              </span>
                            )}
                            {(batch.fuelDeducted ?? 0) > 0 && (
                              <span className="inline-flex items-center gap-1 rounded-md border border-[#FED7AA] bg-[#FFF7ED] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#9A3412]">
                                <Fuel className="h-3 w-3" aria-hidden="true" />
                                หักค่าน้ำมัน -{formatCurrency(batch.fuelDeducted)}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Jar Breakdown Chips */}
                    {jarEntries.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[#F0E7DC] pt-3">
                        {jarEntries.map(([jarId, amount]) => {
                          const jar = jarMap.get(jarId);
                          const colorToken = getJarColorToken(jar?.color || jarId);
                          const label = jar ? getJarDisplayName(jar) : jarId;
                          const pct = batch.allocations?.[jarId];

                          return (
                            <span
                              key={jarId}
                              className={`inline-flex items-center gap-1.5 rounded-lg border border-[#E7DDD1] px-2.5 py-1 text-xs ${
                                batch.isReverted
                                  ? 'bg-[#FFFBF5]/60 text-[#8C7568]'
                                  : 'bg-[#FFFBF5] text-[#2C1E16]'
                              }`}
                            >
                              <span
                                aria-hidden="true"
                                className="h-2 w-2 shrink-0 rounded-full"
                                style={{
                                  backgroundColor: batch.isReverted ? '#B5A598' : colorToken.hex,
                                }}
                              />
                              <span className="font-medium">{label}</span>
                              <span
                                className={`font-semibold tabular-nums ${
                                  batch.isReverted ? 'text-[#8C7568]' : 'text-[#047857]'
                                }`}
                              >
                                {formatCurrency(amount)}
                              </span>
                              {typeof pct === 'number' && (
                                <span className="tabular-nums text-[#7D6658]">({pct}%)</span>
                              )}
                            </span>
                          );
                        })}
                      </div>
                    )}

                    {/* Action / Reverted Footer */}
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#F0E7DC] pt-3">
                      {batch.isReverted ? (
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#7D6658]">
                          <span className="inline-flex items-center gap-1 rounded-md border border-[#DFD2C3] bg-[#FFFBF5] px-2 py-0.5 font-medium text-[#6B5548]">
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#7D6658]" aria-hidden="true" />
                            ย้อนกลับแล้ว
                          </span>
                          {batch.revertedAt && (
                            <span>เมื่อ {formatThaiDateTime(batch.revertedAt)}</span>
                          )}
                        </div>
                      ) : isConfirming ? (
                        <div className="flex w-full flex-col gap-2.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 sm:flex-row sm:items-center sm:justify-between">
                          <p className="text-xs font-medium text-[#991B1B]">
                            ยอดเงินในแต่ละกระเป๋าและกำไรรอจัดสรรจะถูกคืนกลับสู่ก่อนรอบนี้
                          </p>
                          <div className="flex shrink-0 items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setConfirmingBatchId(null)}
                              disabled={isReverting}
                              className="min-h-[36px] rounded-lg border border-[#E7DDD1] bg-white px-3 py-1.5 text-xs font-medium text-[#2C1E16] transition-colors hover:bg-[#F6EFE6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] disabled:opacity-50"
                            >
                              ยกเลิก
                            </button>
                            <button
                              type="button"
                              onClick={() => handleConfirmUndo(batch.id)}
                              disabled={isReverting}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#B91C1C] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#991B1B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B91C1C] disabled:opacity-60"
                            >
                              {isReverting ? (
                                <>
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                  กำลังย้อนกลับ...
                                </>
                              ) : (
                                <>
                                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                  ยืนยันย้อนกลับ?
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <span className="text-xs text-[#8C7568]">
                            รายการนี้สามารถย้อนกลับเพื่อคืนยอดได้
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setErrorMessage(null);
                              setConfirmingBatchId(batch.id);
                            }}
                            disabled={Boolean(revertingBatchId)}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#DFD2C3] bg-[#FFFBF5] px-3 py-1.5 text-xs font-medium text-[#5E4033] transition-colors hover:border-[#B91C1C]/40 hover:bg-[#FEF2F2] hover:text-[#B91C1C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] disabled:opacity-40"
                          >
                            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                            ย้อนกลับ (Undo)
                          </button>
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Footer */}
        <footer className="flex items-center justify-end border-t border-[#E7DDD1] bg-[#F6EFE6]/50 px-5 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            disabled={Boolean(revertingBatchId)}
            className="min-h-[40px] rounded-xl border border-[#DFD2C3] bg-[#FFFBF5] px-4 py-2 text-sm font-medium text-[#2C1E16] transition-colors hover:bg-[#F6EFE6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] disabled:opacity-40"
          >
            ปิดหน้าต่าง
          </button>
        </footer>
      </div>
    </dialog>
  );
};
