import React from 'react';
import { Package, RefreshCw, Calendar, Store } from 'lucide-react';
import { Market } from '@/types';
import { AnimatedSelect } from '@/src/components/ui/AnimatedSelect';

interface Props {
    date: string;
    onDateChange: (date: string) => void;
    onRefresh: () => void;
    stats: {
        totalStock: number;
        produced: number;
        sent: number;
        waste: number;
    };
    markets: Market[];
    selectedMarketId: string;
    onMarketChange: (id: string) => void;
}

export const MenuStockHeader: React.FC<Props> = ({ date, onDateChange, onRefresh, stats, markets, selectedMarketId, onMarketChange }) => {
    return (
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-cafe-800 via-cafe-700 to-cafe-900 p-6 text-white shadow-xl mb-6">
            {/* Background Decoration */}
            <div className="absolute top-0 right-0 w-64 h-64 bg-white/5 rounded-full -translate-y-1/2 translate-x-1/2 blur-2xl" />
            <div className="absolute bottom-0 left-0 w-32 h-32 bg-white/5 rounded-full translate-y-1/2 -translate-x-1/2 blur-2xl" />

            {/* Top Row: Title & Date */}
            <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-white/10 backdrop-blur-md rounded-xl flex items-center justify-center shadow-inner border border-white/10">
                        <Package size={24} className="text-white" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold flex items-center gap-2">
                            สต็อกเมนูรายวัน
                        </h1>
                        <p className="text-cafe-200 text-sm">Daily Stock Management System</p>
                    </div>
                </div>

                <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2 bg-black/30 backdrop-blur-md rounded-xl px-3 py-2 border border-white/15 shadow-inner">
                        <Calendar size={16} className="text-amber-300" />
                        <input
                            type="date"
                            value={date}
                            onChange={(e) => onDateChange(e.target.value)}
                            className="bg-transparent border-none text-white font-semibold focus:ring-0 text-sm outline-none cursor-pointer"
                        />
                    </div>

                    {/* Desktop Market Selector - AnimatedSelect */}
                    <div className="w-56 hidden md:block">
                        <AnimatedSelect
                            value={selectedMarketId}
                            onChange={onMarketChange}
                            options={[
                                { value: '', label: '-- เลือกตลาด/สาขา --' },
                                ...(markets.filter(m => m.isActive !== false).length > 0
                                    ? markets.filter(m => m.isActive !== false)
                                    : markets).map(m => ({ value: m.id, label: m.name }))
                            ]}
                            icon={Store}
                            placeholder="-- เลือกตลาด/สาขา --"
                        />
                    </div>

                    <button
                        onClick={onRefresh}
                        type="button"
                        className="p-2.5 bg-white/15 hover:bg-white/25 active:scale-95 rounded-xl transition-all border border-white/20 shadow-sm"
                        title="รีเฟรชข้อมูล"
                        aria-label="รีเฟรชข้อมูลสต็อก"
                    >
                        <RefreshCw size={18} className="text-white" />
                    </button>
                </div>
            </div>

            {/* Mobile Market Selector - AnimatedSelect */}
            <div className="md:hidden mb-6">
                <AnimatedSelect
                    value={selectedMarketId}
                    onChange={onMarketChange}
                    options={[
                        { value: '', label: '-- เลือกตลาด/สาขา --' },
                        ...(markets.filter(m => m.isActive !== false).length > 0
                            ? markets.filter(m => m.isActive !== false)
                            : markets).map(m => ({ value: m.id, label: m.name }))
                    ]}
                    icon={Store}
                    placeholder="-- เลือกตลาด/สาขา --"
                />
            </div>

            {/* Stats Grid */}
            <div className="relative grid grid-cols-2 md:grid-cols-4 gap-3">
                <StatCard label="📦 สต็อกรวม" value={stats.totalStock} color="bg-emerald-500/20 text-emerald-100" />
                <StatCard label="🔥 ผลิตแล้ว" value={stats.produced} color="bg-blue-500/20 text-blue-100" />
                <StatCard label="🚚 ส่งแล้ว" value={stats.sent} color="bg-violet-500/20 text-violet-100" />
                <StatCard label="🗑️ ของเสีย" value={stats.waste} color="bg-red-500/20 text-red-100" />
            </div>
        </div>
    );
};

const StatCard = ({ label, value, color }: { label: string, value: number, color: string }) => (
    <div className={`backdrop-blur-sm rounded-xl p-3 border border-white/5 ${color}`}>
        <p className="text-xs opacity-80 mb-1">{label}</p>
        <p className="text-2xl font-bold">{value}</p>
    </div>
);
