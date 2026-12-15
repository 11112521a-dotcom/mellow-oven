import React from 'react';
import {
    Activity,
    Calendar,
    Download,
    FileDown,
    FileText,
    Store,
} from 'lucide-react';
import { ExternalShop, Market } from '@/types';
import { parseLocalDate, SaleTypeFilter } from '@/src/lib/salesReport/salesReportUtils';

export type DatePreset =
    | 'today'
    | 'yesterday'
    | 'thisWeek'
    | 'lastWeek'
    | 'thisMonth'
    | 'lastMonth'
    | '3months'
    | '6months'
    | 'thisYear'
    | 'custom';

interface SalesReportFilterBarProps {
    datePreset: DatePreset;
    onApplyPreset: (preset: DatePreset) => void;
    startDate: string;
    endDate: string;
    onStartDateChange: (date: string) => void;
    onEndDateChange: (date: string) => void;
    saleTypeFilter: SaleTypeFilter;
    onSaleTypeChange: (type: SaleTypeFilter) => void;
    selectedMarket: string;
    onMarketChange: (marketId: string) => void;
    markets: Market[];
    externalShops: ExternalShop[];
    recordCount: number;
    onExportCSV: () => void;
    onExportPDF: () => void;
    onOpenDetailedReport: () => void;
}

const QUICK_PRESETS: Array<{ id: DatePreset; label: string }> = [
    { id: 'today', label: 'วันนี้' },
    { id: 'yesterday', label: 'เมื่อวาน' },
    { id: 'thisWeek', label: 'สัปดาห์นี้' },
    { id: 'thisMonth', label: 'เดือนนี้' },
    { id: '3months', label: '3 เดือน' },
    { id: 'thisYear', label: 'ปีนี้' },
    { id: 'custom', label: 'กำหนดเอง' },
];

const CHANNEL_OPTIONS: Array<{ id: SaleTypeFilter; label: string }> = [
    { id: 'all', label: 'ทั้งหมด' },
    { id: 'market', label: 'ตลาด' },
    { id: 'consignment', label: 'ฝากขาย' },
];

function formatThaiRange(startDate: string, endDate: string): string {
    const start = parseLocalDate(startDate);
    const end = parseLocalDate(endDate);
    const opts: Intl.DateTimeFormatOptions = {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    };
    if (startDate === endDate) {
        return start.toLocaleDateString('th-TH', opts);
    }
    return `${start.toLocaleDateString('th-TH', { day: 'numeric', month: 'short' })} – ${end.toLocaleDateString('th-TH', opts)}`;
}

export const SalesReportFilterBar: React.FC<SalesReportFilterBarProps> = ({
    datePreset,
    onApplyPreset,
    startDate,
    endDate,
    onStartDateChange,
    onEndDateChange,
    saleTypeFilter,
    onSaleTypeChange,
    selectedMarket,
    onMarketChange,
    markets,
    externalShops,
    recordCount,
    onExportCSV,
    onExportPDF,
    onOpenDetailedReport,
}) => {
    const activeRangeText = formatThaiRange(startDate, endDate);

    return (
        <section
            aria-label="แถบควบคุมรายงานการขาย"
            className="bg-[#FFFBF5] border border-[#E7DDD1] rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm"
        >
            {/* Top Row: Title, Date Range Badge & Export Actions */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-start sm:items-center gap-3.5">
                    <div className="w-12 h-12 shrink-0 rounded-2xl bg-[#F6EFE6] border border-[#DFD2C3] flex items-center justify-center text-[#B45309]">
                        <Activity size={24} aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <h1 className="text-xl sm:text-2xl font-bold text-[#2C1E16] tracking-tight">
                                รายงานการขาย
                            </h1>
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-[#F6EFE6] text-[#7A6657] border border-[#E7DDD1] tabular-nums">
                                <Calendar size={12} className="text-[#B45309]" aria-hidden="true" />
                                {activeRangeText}
                            </span>
                        </div>
                        <p className="text-xs sm:text-sm text-[#7A6657] mt-0.5">
                            สรุปยอดขาย กำไรขั้นต้น ต้นทุน และสถิติเชิงลึก ({recordCount.toLocaleString()} รายการ)
                        </p>
                    </div>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={onExportCSV}
                        disabled={recordCount === 0}
                        className="min-h-[44px] px-3.5 py-2 rounded-xl text-sm font-medium inline-flex items-center gap-2 border border-[#DFD2C3] bg-white text-[#2C1E16] hover:bg-[#F6EFE6] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                        title="ส่งออกไฟล์ CSV สำหรับ Microsoft Excel"
                    >
                        <Download size={16} className="text-[#047857]" aria-hidden="true" />
                        ส่งออก CSV
                    </button>

                    <button
                        type="button"
                        onClick={onExportPDF}
                        className="min-h-[44px] px-3.5 py-2 rounded-xl text-sm font-medium inline-flex items-center gap-2 border border-[#DFD2C3] bg-white text-[#2C1E16] hover:bg-[#F6EFE6] transition-colors"
                        title="ส่งออกรายงาน PDF ตามตลาด"
                    >
                        <FileDown size={16} className="text-[#B45309]" aria-hidden="true" />
                        ส่งออก PDF
                    </button>

                    <button
                        type="button"
                        onClick={onOpenDetailedReport}
                        className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium inline-flex items-center gap-2 bg-[#B45309] text-white hover:bg-[#92400E] shadow-sm transition-colors"
                    >
                        <FileText size={16} aria-hidden="true" />
                        รายงานละเอียด
                    </button>
                </div>
            </div>

            {/* Divider */}
            <div className="h-px bg-[#E7DDD1]" />

            {/* Middle & Bottom Rows: Quick 1-Tap Period Pills + Channel & Market Filters */}
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                {/* 1-Tap Quick Date Preset Pills */}
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="เลือกช่วงเวลาด่วน">
                    {QUICK_PRESETS.map((preset) => {
                        const active = datePreset === preset.id;
                        return (
                            <button
                                key={preset.id}
                                type="button"
                                onClick={() => onApplyPreset(preset.id)}
                                aria-pressed={active}
                                className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                                    active
                                        ? 'bg-[#2C1E16] text-[#FFFBF5] shadow-sm'
                                        : 'bg-white text-[#6B5548] border border-[#E7DDD1] hover:bg-[#F6EFE6] hover:text-[#2C1E16]'
                                }`}
                            >
                                {preset.label}
                            </button>
                        );
                    })}

                    {/* Previous week / month / 6m shortcuts remain reachable if currently active */}
                    {(datePreset === 'lastWeek' || datePreset === 'lastMonth' || datePreset === '6months') && (
                        <span className="px-2.5 py-1 rounded-lg text-xs font-medium bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]">
                            {datePreset === 'lastWeek'
                                ? 'สัปดาห์ที่แล้ว'
                                : datePreset === 'lastMonth'
                                ? 'เดือนที่แล้ว'
                                : '6 เดือนล่าสุด'}
                        </span>
                    )}
                </div>

                {/* Right Controls: Channel Segmented Pill + Market Dropdown */}
                <div className="flex flex-wrap items-center gap-2.5">
                    <div
                        className="inline-flex rounded-xl bg-[#F6EFE6] p-1 border border-[#E7DDD1]"
                        role="group"
                        aria-label="กรองตามช่องทางการขาย"
                    >
                        {CHANNEL_OPTIONS.map((ch) => {
                            const active = saleTypeFilter === ch.id;
                            return (
                                <button
                                    key={ch.id}
                                    type="button"
                                    onClick={() => onSaleTypeChange(ch.id)}
                                    aria-pressed={active}
                                    className={`min-h-[36px] px-3 py-1 rounded-lg text-xs sm:text-sm font-medium transition-colors ${
                                        active
                                            ? 'bg-white text-[#2C1E16] shadow-sm border border-[#E7DDD1]'
                                            : 'text-[#7A6657] hover:text-[#2C1E16]'
                                    }`}
                                >
                                    {ch.label}
                                </button>
                            );
                        })}
                    </div>

                    <label className="relative inline-flex items-center">
                        <Store
                            size={15}
                            className="absolute left-3 text-[#7A6657] pointer-events-none"
                            aria-hidden="true"
                        />
                        <select
                            aria-label="เลือกตลาดหรือร้านฝากขาย"
                            value={selectedMarket}
                            onChange={(e) => onMarketChange(e.target.value)}
                            className="min-h-[44px] pl-9 pr-8 py-2 rounded-xl bg-white border border-[#E7DDD1] text-sm font-medium text-[#2C1E16] focus:outline-none focus:ring-2 focus:ring-[#B45309]/30 focus:border-[#B45309]"
                        >
                            <option value="all">ทุกตลาดและร้านฝากขาย</option>
                            {saleTypeFilter !== 'consignment' && markets.length > 0 && (
                                <optgroup label="ตลาด / หน้าร้าน">
                                    {markets.map((m) => (
                                        <option key={m.id} value={m.id}>
                                            {m.name}
                                        </option>
                                    ))}
                                </optgroup>
                            )}
                            {saleTypeFilter !== 'market' && externalShops.length > 0 && (
                                <optgroup label="ร้านฝากขาย">
                                    {externalShops.map((s) => (
                                        <option key={s.id} value={s.id}>
                                            ฝากขาย: {s.name}
                                        </option>
                                    ))}
                                </optgroup>
                            )}
                        </select>
                    </label>
                </div>
            </div>

            {/* Inline Custom Date Inputs when custom preset is selected */}
            {datePreset === 'custom' && (
                <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#E7DDD1] bg-white/70 rounded-xl p-3">
                    <span className="text-xs font-medium text-[#7A6657] flex items-center gap-1.5">
                        <Calendar size={14} className="text-[#B45309]" aria-hidden="true" />
                        ระบุช่วงวันที่:
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                        <input
                            type="date"
                            aria-label="วันที่เริ่มต้น"
                            value={startDate}
                            onChange={(e) => onStartDateChange(e.target.value)}
                            className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[#DFD2C3] bg-white text-sm text-[#2C1E16] focus:outline-none focus:border-[#B45309]"
                        />
                        <span className="text-xs text-[#7A6657]">ถึง</span>
                        <input
                            type="date"
                            aria-label="วันที่สิ้นสุด"
                            value={endDate}
                            onChange={(e) => onEndDateChange(e.target.value)}
                            className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[#DFD2C3] bg-white text-sm text-[#2C1E16] focus:outline-none focus:border-[#B45309]"
                        />
                    </div>
                </div>
            )}
        </section>
    );
};
