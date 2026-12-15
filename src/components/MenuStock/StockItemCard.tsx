import React, { useState } from 'react';
import {
    Flame,
    Truck,
    Check,
    Edit2,
    ChevronDown,
    ChevronUp,
    UtensilsCrossed,
    Trash2,
    AlertCircle
} from 'lucide-react';
import { QuantityStepperInput } from '@/src/components/ui/QuantityStepperInput';
import { getCategoryIcon } from '@/src/lib/menu/menuUtils';

export interface StockInventoryItem {
    id: string;
    productId: string;
    variantId?: string;
    name: string;
    parentName?: string;
    category: string;
    isVariant: boolean;
}

interface StockItemCardProps {
    item: StockInventoryItem;
    isNested: boolean;
    stockYesterday: number;
    confirmedProduction: number;
    confirmedTransfer: number;
    confirmedFree: number;
    confirmedWaste: number;
    todayStock: number;
    leftover: number;
    pendingProd: number;
    pendingTrans: number;
    pendingFree: number;
    pendingWaste: number;
    onPendingProdChange: (val: number) => void;
    onConfirmProd: (val: number) => void;
    onPendingTransChange: (val: number) => void;
    onConfirmTrans: (val: number) => void;
    onSendAllSingle?: () => void;
    onPendingFreeChange: (val: number) => void;
    onConfirmFree: (val: number) => void;
    onPendingWasteChange: (val: number) => void;
    onConfirmWaste: (val: number) => void;
    onEditClick: () => void;
}

export const StockItemCard: React.FC<StockItemCardProps> = ({
    item,
    isNested,
    stockYesterday,
    confirmedProduction,
    confirmedTransfer,
    confirmedFree,
    confirmedWaste,
    todayStock,
    leftover,
    pendingProd,
    pendingTrans,
    pendingFree,
    pendingWaste,
    onPendingProdChange,
    onConfirmProd,
    onPendingTransChange,
    onConfirmTrans,
    onSendAllSingle,
    onPendingFreeChange,
    onConfirmFree,
    onPendingWasteChange,
    onConfirmWaste,
    onEditClick
}) => {
    const [showExtras, setShowExtras] = useState(false);

    const availableToSend = Math.max(0, leftover);
    const isTransferOverflow = pendingTrans > availableToSend;
    const hasExtraActivity =
        confirmedFree > 0 || confirmedWaste > 0 || pendingFree > 0 || pendingWaste > 0;

    return (
        <article
            className={`bg-white rounded-2xl border border-[#E7DDD1] shadow-xs hover:shadow-sm transition-all flex flex-col justify-between overflow-hidden ${
                isTransferOverflow ? 'border-rose-300 ring-2 ring-rose-100' : ''
            }`}
        >
            {/* Card Header */}
            <div className="px-4 py-3 bg-[#F6EFE6]/70 border-b border-[#E7DDD1] space-y-2">
                <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                        {!isNested && (
                            <span
                                className="w-8 h-8 rounded-xl bg-white border border-[#E7DDD1] flex items-center justify-center text-base shrink-0"
                                aria-hidden="true"
                            >
                                {getCategoryIcon(item.category)}
                            </span>
                        )}
                        <div className="min-w-0 flex-1">
                            <h3 className="font-bold text-sm sm:text-base text-[#2C1E16] truncate">
                                {item.name}
                            </h3>
                            {!isNested && (
                                <p className="text-[11px] text-stone-500 truncate">{item.category}</p>
                            )}
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={onEditClick}
                        aria-label={`แก้ไขข้อมูล ${item.name}`}
                        title="แก้ไขตัวเลขทั้งหมด"
                        className="p-2 min-w-[36px] min-h-[36px] rounded-xl bg-white border border-[#E7DDD1] text-stone-500 hover:text-[#B45309] hover:bg-[#FFFBF5] transition-colors flex items-center justify-center shrink-0"
                    >
                        <Edit2 size={14} />
                    </button>
                </div>

                {/* Live Stat Pills */}
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold tabular-nums">
                    <span className="px-2 py-0.5 rounded-full bg-white border border-[#E7DDD1] text-stone-600">
                        เก่า {stockYesterday}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[#047857]">
                        รวม {todayStock}
                    </span>
                    <span
                        className={`px-2 py-0.5 rounded-full border ${
                            leftover < 0
                                ? 'bg-rose-50 border-rose-200 text-[#BE123C]'
                                : 'bg-amber-50 border-amber-200 text-amber-900'
                        }`}
                    >
                        เหลือบ้าน {leftover}
                    </span>
                </div>
            </div>

            {/* Primary Controls (Production & Transfer) */}
            <div className="p-3.5 space-y-3 flex-1">
                {/* 1. Production Row */}
                <div className="p-2.5 rounded-xl bg-sky-50/60 border border-sky-100 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-sky-900 inline-flex items-center gap-1.5">
                            <Flame size={14} className="text-sky-600" />
                            ผลิตเพิ่ม
                        </span>
                        {confirmedProduction > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-white border border-sky-200 text-sky-700 font-bold text-[11px] tabular-nums">
                                ผลิตแล้ว +{confirmedProduction}
                            </span>
                        )}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                        <QuantityStepperInput
                            value={pendingProd}
                            onChange={onPendingProdChange}
                            tone="blue"
                            ariaLabel={`จำนวนผลิตเพิ่ม ${item.name}`}
                        />
                        <button
                            type="button"
                            onClick={() => onConfirmProd(pendingProd)}
                            disabled={pendingProd <= 0}
                            aria-label={`ยืนยันผลิต ${item.name}`}
                            className="min-h-[44px] px-3.5 rounded-xl bg-sky-600 text-white text-xs font-bold hover:bg-sky-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1 shrink-0"
                        >
                            <Check size={15} />
                            ยืนยัน
                        </button>
                    </div>
                </div>

                {/* 2. Transfer to Shop Row */}
                <div
                    className={`p-2.5 rounded-xl border space-y-2 ${
                        isTransferOverflow
                            ? 'bg-rose-50/70 border-rose-200'
                            : 'bg-amber-50/50 border-amber-100'
                    }`}
                >
                    <div className="flex items-center justify-between gap-2 text-xs">
                        <span
                            className={`font-bold inline-flex items-center gap-1.5 ${
                                isTransferOverflow ? 'text-[#BE123C]' : 'text-[#2C1E16]'
                            }`}
                        >
                            <Truck
                                size={14}
                                className={isTransferOverflow ? 'text-[#BE123C]' : 'text-[#B45309]'}
                            />
                            ส่งไปร้าน
                        </span>
                        <div className="flex items-center gap-1.5">
                            {confirmedTransfer > 0 && (
                                <span className="px-2 py-0.5 rounded-full bg-white border border-amber-200 text-[#B45309] font-bold text-[11px] tabular-nums">
                                    ส่งแล้ว +{confirmedTransfer}
                                </span>
                            )}
                            {onSendAllSingle && leftover > 0 && (
                                <button
                                    type="button"
                                    onClick={onSendAllSingle}
                                    className="px-2 py-0.5 rounded-full bg-[#B45309] text-white text-[11px] font-bold hover:bg-amber-800 transition-colors tabular-nums"
                                >
                                    ส่งหมด ({leftover})
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                        <QuantityStepperInput
                            value={pendingTrans}
                            onChange={onPendingTransChange}
                            tone={isTransferOverflow ? 'rose' : 'amber'}
                            ariaLabel={`จำนวนส่งไปร้าน ${item.name}`}
                        />
                        <button
                            type="button"
                            onClick={() => onConfirmTrans(pendingTrans)}
                            disabled={pendingTrans <= 0 || isTransferOverflow}
                            aria-label={`ยืนยันส่งไปร้าน ${item.name}`}
                            className={`min-h-[44px] px-3.5 rounded-xl text-white text-xs font-bold transition-colors disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1 shrink-0 ${
                                isTransferOverflow
                                    ? 'bg-[#BE123C]'
                                    : 'bg-[#B45309] hover:bg-amber-800'
                            }`}
                        >
                            <Check size={15} />
                            ยืนยัน
                        </button>
                    </div>

                    {isTransferOverflow && (
                        <p className="text-[11px] font-semibold text-[#BE123C] flex items-center gap-1 tabular-nums">
                            <AlertCircle size={12} className="shrink-0" />
                            เกินของที่เหลืออยู่ ({availableToSend} ชิ้น)
                        </p>
                    )}
                </div>
            </div>

            {/* Collapsible Secondary Row: กินแจก / ทิ้ง */}
            <div className="border-t border-[#E7DDD1] bg-[#FFFBF5]">
                <button
                    type="button"
                    aria-expanded={showExtras}
                    onClick={() => setShowExtras((prev) => !prev)}
                    className="w-full px-3.5 py-2.5 min-h-[40px] flex items-center justify-between gap-2 text-xs font-semibold text-stone-600 hover:bg-[#F6EFE6]/70 transition-colors"
                >
                    <span className="inline-flex items-center gap-1.5">
                        <span>+ กินแจก / ทิ้ง</span>
                        {hasExtraActivity && (
                            <span className="inline-flex items-center gap-1 tabular-nums">
                                {(confirmedFree > 0 || pendingFree > 0) && (
                                    <span className="px-1.5 py-0.5 rounded bg-violet-100 text-violet-800 text-[10px] font-bold">
                                        กินแจก {confirmedFree}
                                    </span>
                                )}
                                {(confirmedWaste > 0 || pendingWaste > 0) && (
                                    <span className="px-1.5 py-0.5 rounded bg-rose-100 text-[#BE123C] text-[10px] font-bold">
                                        ทิ้ง {confirmedWaste}
                                    </span>
                                )}
                            </span>
                        )}
                    </span>
                    {showExtras ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                </button>

                {showExtras && (
                    <div className="px-3.5 pb-3.5 pt-1 space-y-2.5 border-t border-dashed border-[#E7DDD1]">
                        {/* กินแจก */}
                        <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-violet-800 min-w-0">
                                <UtensilsCrossed size={13} className="text-violet-600 shrink-0" />
                                <span>กินแจก</span>
                                {confirmedFree > 0 && (
                                    <span className="text-[11px] text-violet-600 tabular-nums">
                                        ({confirmedFree})
                                    </span>
                                )}
                            </div>
                            <div className="flex items-center gap-1.5">
                                <QuantityStepperInput
                                    size="sm"
                                    tone="violet"
                                    value={pendingFree}
                                    onChange={onPendingFreeChange}
                                    ariaLabel={`กินแจก ${item.name}`}
                                />
                                <button
                                    type="button"
                                    onClick={() => onConfirmFree(pendingFree)}
                                    disabled={pendingFree <= 0}
                                    aria-label={`ยืนยันกินแจก ${item.name}`}
                                    className="min-h-[40px] min-w-[40px] rounded-xl bg-violet-600 text-white hover:bg-violet-700 disabled:opacity-40 flex items-center justify-center"
                                >
                                    <Check size={14} />
                                </button>
                            </div>
                        </div>

                        {/* ทิ้ง */}
                        <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#BE123C] min-w-0">
                                <Trash2 size={13} className="shrink-0" />
                                <span>ทิ้ง</span>
                                {confirmedWaste > 0 && (
                                    <span className="text-[11px] tabular-nums">
                                        ({confirmedWaste})
                                    </span>
                                )}
                            </div>
                            <div className="flex items-center gap-1.5">
                                <QuantityStepperInput
                                    size="sm"
                                    tone="rose"
                                    value={pendingWaste}
                                    onChange={onPendingWasteChange}
                                    ariaLabel={`ของเสียที่บ้าน ${item.name}`}
                                />
                                <button
                                    type="button"
                                    onClick={() => onConfirmWaste(pendingWaste)}
                                    disabled={pendingWaste <= 0}
                                    aria-label={`ยืนยันของเสีย ${item.name}`}
                                    className="min-h-[40px] min-w-[40px] rounded-xl bg-[#BE123C] text-white hover:bg-rose-800 disabled:opacity-40 flex items-center justify-center"
                                >
                                    <Check size={14} />
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </article>
    );
};
