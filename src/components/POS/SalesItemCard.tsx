import React from 'react';
import {
    AlertCircle,
    CheckCircle2,
    Package,
    Trash2,
    UtensilsCrossed,
    RotateCcw
} from 'lucide-react';
import { DailyProductionLog, Product, Variant } from '@/types';
import { QuantityStepperInput } from '@/src/components/ui/QuantityStepperInput';
import { getCategoryIcon } from '@/src/lib/menu/menuUtils';
import { computeSalesRowMetrics } from '@/src/lib/pos/stockSalesLayoutUtils';

export type SalesLogEntry = DailyProductionLog & {
    product: Product;
    variant?: Variant;
    logIndex: number;
};

interface SalesItemCardProps {
    item: SalesLogEntry;
    isNested: boolean;
    onFieldChange: (index: number, field: keyof DailyProductionLog, value: number) => void;
    onMarkSoldOut: (index: number) => void;
}

export const SalesItemCard: React.FC<SalesItemCardProps> = ({
    item,
    isNested,
    onFieldChange,
    onMarkSoldOut
}) => {
    const available = item.preparedQty || 0;
    const waste = item.wasteQty || 0;
    const leftover = item.leftoverQty || 0;
    const free = item.freeQty || 0;

    const metrics = computeSalesRowMetrics(available, waste, free, leftover);
    const displayName = item.variant ? item.variant.name : item.product.name;
    const unitPrice = item.variant ? item.variant.price : item.product.price;
    const hasNonSoldInputs = waste > 0 || free > 0 || leftover > 0;

    return (
        <article
            className={`bg-white rounded-2xl border shadow-xs transition-all flex flex-col justify-between overflow-hidden ${
                metrics.isOverflow
                    ? 'border-[#BE123C] ring-2 ring-rose-100'
                    : available === 0
                      ? 'border-[#E7DDD1] opacity-75'
                      : 'border-[#E7DDD1] hover:shadow-sm'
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
                                {getCategoryIcon(item.product.category)}
                            </span>
                        )}
                        <div className="min-w-0 flex-1">
                            <h3 className="font-bold text-sm sm:text-base text-[#2C1E16] truncate">
                                {displayName}
                            </h3>
                            <p className="text-[11px] text-stone-500 tabular-nums">
                                {!isNested && `${item.product.category} • `}฿{unitPrice.toLocaleString()}/ชิ้น
                            </p>
                        </div>
                    </div>

                    {/* Take / Sold Badges */}
                    <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                        <span className="px-2 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-800 text-[11px] font-bold">
                            เอาไป {available}
                        </span>
                        <span
                            className={`px-2 py-0.5 rounded-full border text-[11px] font-bold ${
                                metrics.isOverflow
                                    ? 'bg-rose-100 border-rose-300 text-[#BE123C]'
                                    : 'bg-emerald-50 border-emerald-200 text-[#047857]'
                            }`}
                        >
                            ขาย {metrics.soldQty}
                        </span>
                    </div>
                </div>

                {/* Status / Quick Sold-Out Row */}
                <div className="flex items-center justify-between gap-2 text-[11px]">
                    {available === 0 ? (
                        <span className="text-stone-400 font-medium">
                            ยังไม่ได้ส่งของจากหน้าสต็อกเมนู
                        </span>
                    ) : hasNonSoldInputs ? (
                        <>
                            <span className="text-stone-500 font-medium tabular-nums">
                                หักออก {metrics.nonSoldQty} ชิ้น
                            </span>
                            <button
                                type="button"
                                onClick={() => onMarkSoldOut(item.logIndex)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-emerald-200 text-[#047857] font-bold hover:bg-emerald-50 transition-colors"
                            >
                                <RotateCcw size={11} />
                                ขายหมด (ตั้ง 0)
                            </button>
                        </>
                    ) : (
                        <span className="inline-flex items-center gap-1 text-[#047857] font-semibold">
                            <CheckCircle2 size={12} />
                            ขายหมด 100%
                        </span>
                    )}
                </div>
            </div>

            {/* Overflow Alert */}
            {metrics.isOverflow && (
                <div className="mx-3.5 mt-3 px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-[#BE123C] text-xs font-semibold flex items-center gap-1.5">
                    <AlertCircle size={14} className="shrink-0" />
                    <span>ยอดรวม (เหลือ + กินแจก + เสีย) เกินจำนวนที่เอาไป!</span>
                </div>
            )}

            {/* 3 Ergonomic Stepper Rows (Full width per row — spacious on mobile & desktop) */}
            <div className="p-3.5 space-y-2.5">
                {/* 1. เหลือหน้าร้าน */}
                <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-amber-50/50 border border-amber-100">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900 min-w-0">
                        <Package size={14} className="text-[#B45309] shrink-0" />
                        <span>เหลือ (หน้าร้าน)</span>
                    </div>
                    <QuantityStepperInput
                        value={leftover}
                        tone="amber"
                        size="md"
                        ariaLabel={`เหลือหน้าร้าน ${displayName}`}
                        onChange={(val) => onFieldChange(item.logIndex, 'leftoverQty', val)}
                    />
                </div>

                {/* 2. กินแจก */}
                <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-violet-50/50 border border-violet-100">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-violet-900 min-w-0">
                        <UtensilsCrossed size={14} className="text-violet-600 shrink-0" />
                        <span>กินแจก</span>
                    </div>
                    <QuantityStepperInput
                        value={free}
                        tone="violet"
                        size="md"
                        ariaLabel={`กินแจก ${displayName}`}
                        onChange={(val) => onFieldChange(item.logIndex, 'freeQty', val)}
                    />
                </div>

                {/* 3. เสีย */}
                <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-rose-50/50 border border-rose-100">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#BE123C] min-w-0">
                        <Trash2 size={14} className="shrink-0" />
                        <span>เสีย (ทิ้ง)</span>
                    </div>
                    <QuantityStepperInput
                        value={waste}
                        tone="rose"
                        size="md"
                        ariaLabel={`ของเสียที่ร้าน ${displayName}`}
                        onChange={(val) => onFieldChange(item.logIndex, 'wasteQty', val)}
                    />
                </div>
            </div>
        </article>
    );
};
