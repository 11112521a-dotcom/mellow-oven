import React from 'react';
import {
    Calendar,
    DollarSign,
    Gift,
    Layers,
    Package,
    Receipt,
    ShoppingBag,
    Trash2,
    TrendingDown,
    TrendingUp,
} from 'lucide-react';
import { formatCurrency } from '@/src/lib/utils';
import { PeriodGrowthResult } from '@/src/lib/salesReport/salesReportUtils';

interface SalesKpiHeaderProps {
    summary: {
        totalRevenue: number;
        totalProfit: number;
        totalCost: number;
        totalQuantity: number;
        profitMargin: number;
        avgRevenuePerDay: number;
        avgProfitPerDay: number;
        totalEatGiveaway: number;
        totalEatGiveawayCost: number;
        uniqueDays: number;
    };
    metrics: {
        avgTransactionValue: number;
        activeDays: number;
        uniqueProductCount: number;
        itemsPerTransaction: number;
    };
    wasteSummary: {
        totalWasteQty: number;
        totalWasteCost: number;
    };
    growthData: PeriodGrowthResult;
}

const GrowthBadge: React.FC<{ value: number; hasPreviousData: boolean }> = ({
    value,
    hasPreviousData,
}) => {
    if (!hasPreviousData || Math.abs(value) < 0.05) {
        return null;
    }
    const isPositive = value > 0;
    return (
        <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold tabular-nums ${
                isPositive
                    ? 'bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0]'
                    : 'bg-[#FFF1F2] text-[#BE123C] border border-[#FECDD3]'
            }`}
            title="เทียบกับช่วงเวลาก่อนหน้าที่มีความยาวเท่ากัน"
        >
            {isPositive ? <TrendingUp size={12} aria-hidden="true" /> : <TrendingDown size={12} aria-hidden="true" />}
            {isPositive ? '+' : ''}
            {value.toFixed(1)}%
        </span>
    );
};

export const SalesKpiHeader: React.FC<SalesKpiHeaderProps> = ({
    summary,
    metrics,
    wasteSummary,
    growthData,
}) => {
    const costRatio = summary.totalRevenue > 0 ? (summary.totalCost / summary.totalRevenue) * 100 : 0;
    const avgCostPerItem = summary.totalQuantity > 0 ? summary.totalCost / summary.totalQuantity : 0;
    const wasteRatio = summary.totalRevenue > 0 ? (wasteSummary.totalWasteCost / summary.totalRevenue) * 100 : 0;

    return (
        <div className="space-y-3">
            {/* Tier 1: 4 Hero KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {/* Card 1: Total Revenue */}
                <div className="bg-[#FFFBF5] border border-[#E7DDD1] rounded-2xl p-5 shadow-sm flex flex-col justify-between">
                    <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                            <div className="w-10 h-10 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] flex items-center justify-center text-[#B45309]">
                                <DollarSign size={20} aria-hidden="true" />
                            </div>
                            <span className="text-sm font-medium text-[#7A6657]">รายรับรวม</span>
                        </div>
                        <GrowthBadge
                            value={growthData.revenueGrowth}
                            hasPreviousData={growthData.hasPreviousData}
                        />
                    </div>
                    <div className="mt-4">
                        <p className="text-2xl sm:text-3xl font-bold text-[#2C1E16] tabular-nums tracking-tight">
                            {formatCurrency(summary.totalRevenue)}
                        </p>
                        <p className="text-xs text-[#7A6657] mt-1 tabular-nums">
                            เฉลี่ย {formatCurrency(summary.avgRevenuePerDay)} / วัน
                        </p>
                    </div>
                </div>

                {/* Card 2: Gross Profit & Margin */}
                <div className="bg-[#FFFBF5] border border-[#E7DDD1] rounded-2xl p-5 shadow-sm flex flex-col justify-between">
                    <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                            <div className="w-10 h-10 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] flex items-center justify-center text-[#047857]">
                                <TrendingUp size={20} aria-hidden="true" />
                            </div>
                            <span className="text-sm font-medium text-[#7A6657]">กำไรขั้นต้น</span>
                        </div>
                        <GrowthBadge
                            value={growthData.profitGrowth}
                            hasPreviousData={growthData.hasPreviousData}
                        />
                    </div>
                    <div className="mt-4">
                        <p className="text-2xl sm:text-3xl font-bold text-[#047857] tabular-nums tracking-tight">
                            {formatCurrency(summary.totalProfit)}
                        </p>
                        <p className="text-xs text-[#7A6657] mt-1 tabular-nums">
                            อัตรากำไร (Margin){' '}
                            <span className="font-semibold text-[#2C1E16]">
                                {summary.profitMargin.toFixed(1)}%
                            </span>
                        </p>
                    </div>
                </div>

                {/* Card 3: Total Quantity Sold */}
                <div className="bg-[#FFFBF5] border border-[#E7DDD1] rounded-2xl p-5 shadow-sm flex flex-col justify-between">
                    <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                            <div className="w-10 h-10 rounded-xl bg-[#F6EFE6] border border-[#DFD2C3] flex items-center justify-center text-[#2C1E16]">
                                <Package size={20} aria-hidden="true" />
                            </div>
                            <span className="text-sm font-medium text-[#7A6657]">ขายได้ทั้งหมด</span>
                        </div>
                        <GrowthBadge
                            value={growthData.quantityGrowth}
                            hasPreviousData={growthData.hasPreviousData}
                        />
                    </div>
                    <div className="mt-4">
                        <p className="text-2xl sm:text-3xl font-bold text-[#2C1E16] tabular-nums tracking-tight">
                            {summary.totalQuantity.toLocaleString()}{' '}
                            <span className="text-base font-medium text-[#7A6657]">ชิ้น</span>
                        </p>
                        <p className="text-xs text-[#7A6657] mt-1 tabular-nums">
                            ออกขาย {summary.uniqueDays || metrics.activeDays} วัน ({metrics.itemsPerTransaction.toFixed(1)} ชิ้น/รายการ)
                        </p>
                    </div>
                </div>

                {/* Card 4: Total Cost */}
                <div className="bg-[#FFFBF5] border border-[#E7DDD1] rounded-2xl p-5 shadow-sm flex flex-col justify-between">
                    <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                            <div className="w-10 h-10 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] flex items-center justify-center text-[#BE123C]">
                                <ShoppingBag size={20} aria-hidden="true" />
                            </div>
                            <span className="text-sm font-medium text-[#7A6657]">ต้นทุนรวม</span>
                        </div>
                        <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-[#F6EFE6] text-[#7A6657] border border-[#E7DDD1] tabular-nums">
                            {costRatio.toFixed(1)}% ของรายรับ
                        </span>
                    </div>
                    <div className="mt-4">
                        <p className="text-2xl sm:text-3xl font-bold text-[#2C1E16] tabular-nums tracking-tight">
                            {formatCurrency(summary.totalCost)}
                        </p>
                        <p className="text-xs text-[#7A6657] mt-1 tabular-nums">
                            เฉลี่ยต้นทุน {formatCurrency(avgCostPerItem)} / ชิ้น
                        </p>
                    </div>
                </div>
            </div>

            {/* Tier 2: Compact Secondary Metrics Strip */}
            <div className="bg-[#F6EFE6] border border-[#E7DDD1] rounded-2xl px-4 py-3">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
                    <div className="flex items-center gap-2.5">
                        <Calendar size={16} className="text-[#B45309] shrink-0" aria-hidden="true" />
                        <div className="min-w-0">
                            <p className="text-xs text-[#7A6657]">เฉลี่ยกำไร/วัน</p>
                            <p className="text-sm font-bold text-[#047857] tabular-nums truncate">
                                {formatCurrency(summary.avgProfitPerDay)}
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                        <Receipt size={16} className="text-[#B45309] shrink-0" aria-hidden="true" />
                        <div className="min-w-0">
                            <p className="text-xs text-[#7A6657]">เฉลี่ยต่อรายการ</p>
                            <p className="text-sm font-bold text-[#2C1E16] tabular-nums truncate">
                                {formatCurrency(metrics.avgTransactionValue)}
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                        <Layers size={16} className="text-[#B45309] shrink-0" aria-hidden="true" />
                        <div className="min-w-0">
                            <p className="text-xs text-[#7A6657]">เมนูที่ขายได้</p>
                            <p className="text-sm font-bold text-[#2C1E16] tabular-nums truncate">
                                {metrics.uniqueProductCount.toLocaleString()} รายการ
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                        <Gift size={16} className="text-[#B45309] shrink-0" aria-hidden="true" />
                        <div className="min-w-0">
                            <p className="text-xs text-[#7A6657]">กินเอง / แจกฟรี</p>
                            <p className="text-sm font-bold text-[#2C1E16] tabular-nums truncate">
                                {summary.totalEatGiveaway.toLocaleString()} ชิ้น{' '}
                                <span className="text-xs font-normal text-[#7A6657]">
                                    ({formatCurrency(summary.totalEatGiveawayCost)})
                                </span>
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2.5 col-span-2 sm:col-span-1">
                        <Trash2
                            size={16}
                            className={wasteSummary.totalWasteQty > 0 ? 'text-[#BE123C] shrink-0' : 'text-[#047857] shrink-0'}
                            aria-hidden="true"
                        />
                        <div className="min-w-0">
                            <p className="text-xs text-[#7A6657]">ของเสีย (Waste)</p>
                            <p
                                className={`text-sm font-bold tabular-nums truncate ${
                                    wasteSummary.totalWasteQty > 0 ? 'text-[#BE123C]' : 'text-[#047857]'
                                }`}
                            >
                                {wasteSummary.totalWasteQty.toLocaleString()} ชิ้น{' '}
                                <span className="text-xs font-normal text-[#7A6657]">
                                    ({wasteRatio.toFixed(1)}%)
                                </span>
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};
