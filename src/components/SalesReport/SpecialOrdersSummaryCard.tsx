import React, { useMemo } from 'react';
import { ShoppingBag } from 'lucide-react';
import { SpecialOrder, SpecialOrderStatus } from '@/types';
import { formatCurrency } from '@/src/lib/utils';

interface SpecialOrdersSummaryCardProps {
    specialOrders: SpecialOrder[];
    startDate: string;
    endDate: string;
}

const STATUS_BADGE: Record<Exclude<SpecialOrderStatus, 'cancelled'>, { label: string; className: string }> = {
    delivered: {
        label: 'ส่งแล้ว',
        className: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]',
    },
    producing: {
        label: 'กำลังผลิต',
        className: 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]',
    },
    confirmed: {
        label: 'ยืนยันแล้ว',
        className: 'bg-[#F6EFE6] text-[#2C1E16] border-[#DFD2C3]',
    },
    pending: {
        label: 'รอยืนยัน',
        className: 'bg-[#FFF1F2] text-[#BE123C] border-[#FECDD3]',
    },
};

export const SpecialOrdersSummaryCard: React.FC<SpecialOrdersSummaryCardProps> = ({
    specialOrders,
    startDate,
    endDate,
}) => {
    const activeOrders = useMemo(() => {
        return specialOrders
            .filter((o) => {
                if (o.status === 'cancelled') return false;
                const refDate = o.deliveryDate || o.orderDate;
                return refDate >= startDate && refDate <= endDate;
            })
            .sort((a, b) => (b.deliveryDate || b.orderDate).localeCompare(a.deliveryDate || a.orderDate));
    }, [specialOrders, startDate, endDate]);

    if (activeOrders.length === 0) {
        return null;
    }

    const totalRevenue = activeOrders.reduce((sum, o) => sum + o.totalRevenue, 0);
    const totalProfit = activeOrders.reduce((sum, o) => sum + o.grossProfit, 0);
    const totalQty = activeOrders.reduce((sum, o) => sum + o.totalQuantity, 0);
    const previewOrders = activeOrders.slice(0, 5);

    return (
        <section
            aria-label="สรุปออเดอร์พิเศษในช่วงเวลาที่เลือก"
            className="bg-[#FFFBF5] border border-[#E7DDD1] rounded-2xl p-5 shadow-sm space-y-4"
        >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#F6EFE6] border border-[#DFD2C3] flex items-center justify-center text-[#B45309] shrink-0">
                        <ShoppingBag size={20} aria-hidden="true" />
                    </div>
                    <div>
                        <h3 className="text-base sm:text-lg font-bold text-[#2C1E16]">
                            ออเดอร์พิเศษในช่วงเวลานี้
                        </h3>
                        <p className="text-xs text-[#7A6657]">
                            แยกจากยอดขายหน้าร้านปกติ และไม่รวมในการคำนวณพยากรณ์ตลาด
                        </p>
                    </div>
                </div>

                {/* Inline Totals */}
                <div className="flex flex-wrap items-center gap-4 text-sm tabular-nums bg-white px-4 py-2 rounded-xl border border-[#E7DDD1]">
                    <div>
                        <span className="text-xs text-[#7A6657] block">จำนวน</span>
                        <span className="font-bold text-[#2C1E16]">
                            {activeOrders.length} ออเดอร์ ({totalQty.toLocaleString()} ชิ้น)
                        </span>
                    </div>
                    <div className="h-6 w-px bg-[#E7DDD1]" />
                    <div>
                        <span className="text-xs text-[#7A6657] block">รายรับ</span>
                        <span className="font-bold text-[#2C1E16]">{formatCurrency(totalRevenue)}</span>
                    </div>
                    <div className="h-6 w-px bg-[#E7DDD1]" />
                    <div>
                        <span className="text-xs text-[#7A6657] block">กำไร</span>
                        <span className="font-bold text-[#047857]">{formatCurrency(totalProfit)}</span>
                    </div>
                </div>
            </div>

            <div className="space-y-2">
                {previewOrders.map((order) => {
                    const statusInfo =
                        STATUS_BADGE[order.status as Exclude<SpecialOrderStatus, 'cancelled'>] ||
                        STATUS_BADGE.pending;
                    return (
                        <div
                            key={order.id}
                            className="bg-white border border-[#E7DDD1] rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                            <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-mono text-xs font-bold text-[#B45309]">
                                        {order.orderNumber}
                                    </span>
                                    <span
                                        className={`text-xs px-2 py-0.5 rounded-full border font-medium ${statusInfo.className}`}
                                    >
                                        {statusInfo.label}
                                    </span>
                                    {order.customerName && (
                                        <span className="text-xs text-[#7A6657] truncate">
                                            · {order.customerName}
                                        </span>
                                    )}
                                </div>
                                <p className="text-sm text-[#2C1E16] mt-1 truncate">
                                    {order.items.map((i) => `${i.productName} ×${i.quantity}`).join(', ')}
                                </p>
                            </div>
                            <div className="text-left sm:text-right shrink-0 tabular-nums">
                                <p className="text-sm font-bold text-[#047857]">
                                    {formatCurrency(order.totalRevenue)}
                                </p>
                                <p className="text-xs text-[#7A6657]">
                                    ส่ง {order.deliveryDate}
                                </p>
                            </div>
                        </div>
                    );
                })}
                {activeOrders.length > 5 && (
                    <p className="text-xs text-center text-[#7A6657] pt-1">
                        แสดง 5 รายการล่าสุด จากทั้งหมด {activeOrders.length} ออเดอร์ในช่วงนี้
                    </p>
                )}
            </div>
        </section>
    );
};
