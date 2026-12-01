import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Jar } from '@/types';
import { formatCurrency } from '@/src/lib/utils';
import {
  getJarColorToken,
  getJarDisplayName,
  getJarIconComponent,
} from '@/src/lib/finance/jarRegistry';
import { JarManageModal } from './JarManageModal';
import {
  Box,
  Pencil,
  SlidersHorizontal,
  Trash2,
  Plus,
  X,
  Check,
} from 'lucide-react';
import { useStore } from '@/src/store';
import { useShallow } from 'zustand/react/shallow';

interface JarsSectionProps {
  jars: Jar[];
  onJarClick: (jarId: string) => void;
}

export const JarsSection: React.FC<JarsSectionProps> = ({ jars, onJarClick }) => {
  const {
    addTransaction,
    addJar,
    updateJar,
    deleteJar,
    allocationProfiles,
    defaultProfileId,
  } = useStore(
    useShallow((state) => ({
      addTransaction: state.addTransaction,
      addJar: state.addJar,
      updateJar: state.updateJar,
      deleteJar: state.deleteJar,
      allocationProfiles: state.allocationProfiles,
      defaultProfileId: state.defaultProfileId,
    }))
  );

  const activeJars = useMemo(
    () => jars.filter((jar) => jar.isActive !== false),
    [jars]
  );

  const defaultProfile = useMemo(
    () =>
      allocationProfiles.find((p) => p.id === defaultProfileId) ??
      allocationProfiles[0] ??
      null,
    [allocationProfiles, defaultProfileId]
  );

  const [editingBalanceJar, setEditingBalanceJar] = useState<Jar | null>(null);
  const [newBalance, setNewBalance] = useState('');
  const [jarModal, setJarModal] = useState<{
    isOpen: boolean;
    mode: 'create' | 'edit' | 'delete';
    targetJar: Jar | null;
  }>({ isOpen: false, mode: 'create', targetJar: null });

  const balanceDialogRef = useRef<HTMLDialogElement>(null);
  const balanceInputRef = useRef<HTMLInputElement>(null);
  const balanceTitleId = useId();

  useEffect(() => {
    const dialog = balanceDialogRef.current;
    if (!dialog) return;

    if (editingBalanceJar) {
      if (!dialog.open) {
        dialog.showModal();
      }
      requestAnimationFrame(() => {
        balanceInputRef.current?.focus();
        balanceInputRef.current?.select();
      });
    } else if (dialog.open) {
      dialog.close();
    }
  }, [editingBalanceJar]);

  const getDisplayPercent = (jar: Jar): number => {
    const profilePct = defaultProfile?.allocations?.[jar.id];
    if (typeof profilePct === 'number' && Number.isFinite(profilePct)) {
      return profilePct;
    }
    const raw = Number(jar.allocationPercent) || 0;
    return raw > 0 && raw < 1 ? Math.round(raw * 100) : raw;
  };

  const handleOpenBalanceEdit = (jar: Jar) => {
    setEditingBalanceJar(jar);
    setNewBalance(String(jar.balance));
  };

  const handleSaveBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBalanceJar) return;

    const newBalanceNum = parseFloat(newBalance);
    if (!Number.isFinite(newBalanceNum)) return;

    const difference = newBalanceNum - editingBalanceJar.balance;
    if (difference === 0) {
      setEditingBalanceJar(null);
      return;
    }

    await addTransaction({
      id: `adj-${Date.now().toString(36)}`,
      date: new Date().toISOString(),
      amount: Math.abs(difference),
      type: difference > 0 ? 'INCOME' : 'EXPENSE',
      toJar: difference > 0 ? editingBalanceJar.id : undefined,
      fromJar: difference < 0 ? editingBalanceJar.id : undefined,
      description: `ปรับยอด ${getJarDisplayName(editingBalanceJar)}: ${formatCurrency(editingBalanceJar.balance)} → ${formatCurrency(newBalanceNum)}`,
      category: 'ADJUSTMENT',
    });

    setEditingBalanceJar(null);
    setNewBalance('');
  };

  const handleBalanceDialogClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    const dialog = balanceDialogRef.current;
    if (!dialog || e.target !== dialog) return;
    if (e.clientX === 0 && e.clientY === 0) return;

    const rect = dialog.getBoundingClientRect();
    const isOutside =
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom;
    if (isOutside) {
      setEditingBalanceJar(null);
    }
  };

  const parsedNewBalance = parseFloat(newBalance);
  const hasBalanceDiff =
    editingBalanceJar !== null &&
    Number.isFinite(parsedNewBalance) &&
    parsedNewBalance !== editingBalanceJar.balance;

  return (
    <section className="mt-2">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <h2 className="text-xl font-black text-[#2C1E16] flex items-center gap-3">
          <div className="p-2 bg-[#F6EFE6] border border-[#E7DDD1] rounded-xl text-[#B45309]">
            <Box size={20} aria-hidden="true" />
          </div>
          <span>กระเป๋าเงิน (Cloud Pockets)</span>
          <span className="text-xs font-semibold tabular-nums px-2.5 py-0.5 rounded-full bg-[#F6EFE6] border border-[#E7DDD1] text-[#6B5548]">
            {activeJars.length} กระเป๋า
          </span>
        </h2>

        <button
          type="button"
          onClick={() =>
            setJarModal({ isOpen: true, mode: 'create', targetJar: null })
          }
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#B45309] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#92400E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309]"
        >
          <Plus size={16} aria-hidden="true" />
          เพิ่มกระเป๋า
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
        {activeJars.map((jar) => {
          const colorToken = getJarColorToken(jar.color || jar.id);
          const JarIcon = getJarIconComponent(jar.icon || jar.id);
          const displayName = getJarDisplayName(jar);
          const displayPercent = getDisplayPercent(jar);
          const canDelete = activeJars.length > 1;

          return (
            <article
              key={jar.id}
              className="relative overflow-hidden rounded-[1.75rem] border border-[#E7DDD1] bg-[#FFFBF5] shadow-xs hover:shadow-lg hover:border-[#D9C7B4] transition-all duration-200 flex flex-col justify-between group"
            >
              {/* Top Color Accent Strip */}
              <span
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-1"
                style={{ backgroundColor: colorToken.hex }}
              />

              {/* Main Interactive Area (Accessible <button>) */}
              <button
                type="button"
                onClick={() => onJarClick(jar.id)}
                className="w-full text-left p-5 pb-4 flex-1 flex flex-col justify-between focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#B45309]"
              >
                <div className="flex justify-between items-start gap-3 mb-5 w-full">
                  <div
                    className={`w-12 h-12 rounded-2xl border flex items-center justify-center transition-transform group-hover:scale-105 ${colorToken.surfaceBg} ${colorToken.borderClass} ${colorToken.textClass}`}
                  >
                    <JarIcon size={22} aria-hidden="true" />
                  </div>
                  <div className="text-right min-w-0">
                    <p className="text-[11px] font-medium text-[#7D6658]">ยอดคงเหลือ</p>
                    <p
                      className={`text-2xl font-black tabular-nums tracking-tight ${colorToken.textClass}`}
                    >
                      {formatCurrency(jar.balance)}
                    </p>
                  </div>
                </div>

                <div className="flex justify-between items-end gap-2 w-full">
                  <div className="min-w-0">
                    <h3 className="font-bold text-[#2C1E16] text-base truncate">
                      {displayName}
                    </h3>
                    <p className="text-xs text-[#6B5548] font-medium line-clamp-1 mt-0.5">
                      {jar.description || 'กระเป๋าจัดสรรเงิน'}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 text-xs font-bold tabular-nums px-2.5 py-1 rounded-xl ${colorToken.badgeBg}`}
                  >
                    {displayPercent.toFixed(1).replace(/\.0$/, '')}%
                  </span>
                </div>
              </button>

              {/* Footer Action Bar */}
              <div className="flex items-center justify-between gap-1.5 border-t border-[#EFE6DA] bg-[#F6EFE6]/55 px-4 py-2.5">
                <button
                  type="button"
                  onClick={() => handleOpenBalanceEdit(jar)}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#5E4033] hover:bg-white hover:text-[#2C1E16] transition-colors focus-visible:outline-2 focus-visible:outline-[#B45309]"
                  title={`ปรับยอดเงินในกระเป๋า ${displayName}`}
                >
                  <SlidersHorizontal size={13} aria-hidden="true" />
                  ปรับยอด
                </button>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      setJarModal({ isOpen: true, mode: 'edit', targetJar: jar })
                    }
                    aria-label={`แก้ไขกระเป๋า ${displayName}`}
                    title="แก้ไขชื่อ / สี / ไอคอน"
                    className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-lg text-[#6B5548] hover:bg-white hover:text-[#2C1E16] transition-colors focus-visible:outline-2 focus-visible:outline-[#B45309]"
                  >
                    <Pencil size={14} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setJarModal({ isOpen: true, mode: 'delete', targetJar: jar })
                    }
                    disabled={!canDelete}
                    aria-label={`ลบกระเป๋า ${displayName}`}
                    title={canDelete ? 'ลบกระเป๋า' : 'ไม่สามารถลบกระเป๋าใบสุดท้ายได้'}
                    className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-lg text-[#6B5548] hover:bg-rose-50 hover:text-rose-700 transition-colors focus-visible:outline-2 focus-visible:outline-[#B45309] disabled:opacity-35 disabled:cursor-not-allowed"
                  >
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Jar Create / Edit / Safe Delete Modal */}
      <JarManageModal
        isOpen={jarModal.isOpen}
        mode={jarModal.mode}
        targetJar={jarModal.targetJar}
        allJars={activeJars}
        onClose={() => setJarModal((prev) => ({ ...prev, isOpen: false }))}
        onCreate={async (input) => {
          await addJar(input);
        }}
        onUpdate={async (id, updates) => {
          await updateJar(id, updates);
        }}
        onDelete={async (id, transferToJarId) => {
          await deleteJar(id, transferToJarId);
        }}
      />

      {/* Edit Balance Native Dialog */}
      <dialog
        ref={balanceDialogRef}
        aria-labelledby={balanceTitleId}
        onCancel={(e) => {
          e.preventDefault();
          setEditingBalanceJar(null);
        }}
        onClick={handleBalanceDialogClick}
        className="bakery-dialog w-full max-w-sm"
      >
        {editingBalanceJar && (
          <form
            onSubmit={handleSaveBalance}
            className="bg-[#FFFBF5] text-[#2C1E16] flex flex-col"
          >
            <header className="flex items-center justify-between border-b border-[#E7DDD1] px-5 py-4">
              <h3 id={balanceTitleId} className="text-base font-bold text-[#2C1E16]">
                ปรับยอด {getJarDisplayName(editingBalanceJar)}
              </h3>
              <button
                type="button"
                onClick={() => setEditingBalanceJar(null)}
                aria-label="ปิดหน้าต่างปรับยอด"
                className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl text-[#6B5548] hover:bg-[#F6EFE6]"
              >
                <X size={18} />
              </button>
            </header>

            <div className="p-5 space-y-4">
              <div>
                <p className="text-xs text-[#6B5548] mb-1">ยอดปัจจุบัน</p>
                <p className="text-xl font-bold tabular-nums text-[#7D6658]">
                  {formatCurrency(editingBalanceJar.balance)}
                </p>
              </div>

              <div>
                <label
                  htmlFor="jar-balance-adjust-input"
                  className="text-sm font-medium text-[#2C1E16] mb-1.5 block"
                >
                  ยอดใหม่ (บาท)
                </label>
                <input
                  ref={balanceInputRef}
                  id="jar-balance-adjust-input"
                  type="number"
                  step="any"
                  value={newBalance}
                  onChange={(e) => setNewBalance(e.target.value)}
                  className="w-full px-4 py-3 bg-white border border-[#DFD2C3] rounded-xl text-xl font-bold tabular-nums focus:border-[#B45309] focus:outline-none focus:ring-2 focus:ring-[#B45309]/20"
                  placeholder="0.00"
                />
              </div>

              {hasBalanceDiff && (
                <div
                  className={`p-3 rounded-xl text-sm font-medium tabular-nums ${
                    parsedNewBalance > editingBalanceJar.balance
                      ? 'bg-emerald-50 text-[#047857] border border-emerald-200'
                      : 'bg-rose-50 text-rose-700 border border-rose-200'
                  }`}
                >
                  {parsedNewBalance > editingBalanceJar.balance ? 'เพิ่มขึ้น' : 'ลดลง'}{' '}
                  {formatCurrency(Math.abs(parsedNewBalance - editingBalanceJar.balance))}
                </div>
              )}
            </div>

            <footer className="flex gap-2.5 border-t border-[#E7DDD1] bg-[#F6EFE6]/50 px-5 py-3.5">
              <button
                type="button"
                onClick={() => setEditingBalanceJar(null)}
                className="flex-1 px-4 py-2.5 bg-white border border-[#DFD2C3] hover:bg-[#F6EFE6] rounded-xl font-semibold text-sm transition-colors flex items-center justify-center gap-1.5"
              >
                <X size={16} /> ยกเลิก
              </button>
              <button
                type="submit"
                className="flex-1 px-4 py-2.5 bg-[#B45309] hover:bg-[#92400E] text-white rounded-xl font-semibold text-sm transition-colors flex items-center justify-center gap-1.5"
              >
                <Check size={16} /> บันทึก
              </button>
            </footer>
          </form>
        )}
      </dialog>
    </section>
  );
};
