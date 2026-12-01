import React, { useState, useMemo } from 'react';
import { OraclePattern, MarketTitan } from '@/src/lib/oracle/oracleEngine';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Sparkles, Zap, AlertTriangle, TrendingUp, TrendingDown, CloudRain,
    Calendar, DollarSign, Store, Users, Timer, Activity,
    ChevronDown, ChevronUp, Filter, ArrowUpDown, Info, Package, Flame, Skull,
    Crown, ShieldAlert, Compass, Layers, Award
} from 'lucide-react';
import { formatCurrency } from '@/src/lib/utils';

interface OracleInsightCardProps {
    patterns: OraclePattern[];
    marketTitans?: MarketTitan[];
    isLoading?: boolean;
}

// ============================================================
// Constants
// ============================================================
const HIGHLIGHT_REGEX = /(\*\*.*?\*\*)/g;

type TypeFilter = 'all' | 'PERFECT_STORM' | 'SILENT_KILLER' | 'OPPORTUNITY' | 'POWER_COUPLE' | 'COMPETITOR' | 'CANNIBAL';
type SortBy = 'lift' | 'confidence' | 'occurrence';

const TYPE_CONFIG: Record<string, {
    label: string; emoji: string; color: string; bg: string; border: string;
    iconBg: string; title: string; badge: string; actionBg: string;
    Icon: React.FC<{ size?: number }>;
}> = {
    PERFECT_STORM: {
        label: 'โอกาสทำยอด', emoji: '🌟', color: 'indigo',
        bg: 'bg-gradient-to-br from-indigo-50/70 via-white to-amber-50/40',
        border: 'border-indigo-100/80 shadow-[0_4px_20px_-4px_rgba(79,70,229,0.08)]', iconBg: 'bg-indigo-100 text-indigo-700',
        title: 'text-transparent bg-clip-text bg-gradient-to-r from-indigo-800 to-purple-800',
        badge: 'bg-indigo-50/90 text-indigo-800 border-indigo-200/80 shadow-sm',
        actionBg: 'bg-gradient-to-r from-indigo-600 via-indigo-700 to-purple-600 text-white shadow-md shadow-indigo-200/60',
        Icon: ({ size = 16 }) => <Zap size={size} fill="currentColor" className="text-indigo-500" />,
    },
    SILENT_KILLER: {
        label: 'จุดอันตราย', emoji: '🔴', color: 'rose',
        bg: 'bg-gradient-to-br from-rose-50/70 via-white to-orange-50/30',
        border: 'border-rose-100/80 shadow-[0_4px_20px_-4px_rgba(225,29,72,0.08)]', iconBg: 'bg-rose-100 text-rose-700',
        title: 'text-transparent bg-clip-text bg-gradient-to-r from-rose-800 to-red-700',
        badge: 'bg-rose-50/90 text-rose-800 border-rose-200/80 shadow-sm',
        actionBg: 'bg-gradient-to-r from-rose-600 via-rose-700 to-red-600 text-white shadow-md shadow-rose-200/60',
        Icon: ({ size = 16 }) => <Skull size={size} className="text-rose-500" />,
    },
    OPPORTUNITY: {
        label: 'โอกาสเติบโต', emoji: '💡', color: 'emerald',
        bg: 'bg-gradient-to-br from-emerald-50/70 via-white to-teal-50/30',
        border: 'border-emerald-100/80 shadow-[0_4px_20px_-4px_rgba(16,185,129,0.08)]', iconBg: 'bg-emerald-100 text-emerald-700',
        title: 'text-transparent bg-clip-text bg-gradient-to-r from-emerald-800 to-teal-800',
        badge: 'bg-emerald-50/90 text-emerald-800 border-emerald-200/80 shadow-sm',
        actionBg: 'bg-gradient-to-r from-emerald-600 via-emerald-700 to-teal-600 text-white shadow-md shadow-emerald-200/60',
        Icon: ({ size = 16 }) => <TrendingUp size={size} className="text-emerald-500" />,
    },
    POWER_COUPLE: {
        label: 'คู่หูขายดี', emoji: '💑', color: 'fuchsia',
        bg: 'bg-gradient-to-br from-fuchsia-50/70 via-white to-pink-50/30',
        border: 'border-fuchsia-100/80 shadow-[0_4px_20px_-4px_rgba(217,70,239,0.08)]', iconBg: 'bg-fuchsia-100 text-fuchsia-700',
        title: 'text-transparent bg-clip-text bg-gradient-to-r from-fuchsia-800 to-pink-700',
        badge: 'bg-fuchsia-50/90 text-fuchsia-800 border-fuchsia-200/80 shadow-sm',
        actionBg: 'bg-gradient-to-r from-fuchsia-600 via-fuchsia-700 to-pink-600 text-white shadow-md shadow-fuchsia-200/60',
        Icon: ({ size = 16 }) => <Sparkles size={size} className="text-fuchsia-500" />,
    },
    COMPETITOR: {
        label: 'แข่งยอดกัน', emoji: '⚔️', color: 'amber',
        bg: 'bg-gradient-to-br from-amber-50/70 via-white to-yellow-50/30',
        border: 'border-amber-100/80 shadow-[0_4px_20px_-4px_rgba(245,158,11,0.08)]', iconBg: 'bg-amber-100 text-amber-700',
        title: 'text-transparent bg-clip-text bg-gradient-to-r from-amber-800 to-orange-700',
        badge: 'bg-amber-50/90 text-amber-800 border-amber-200/80 shadow-sm',
        actionBg: 'bg-gradient-to-r from-amber-500 via-amber-600 to-orange-500 text-white shadow-md shadow-amber-200/60',
        Icon: ({ size = 16 }) => <TrendingDown size={size} className="text-amber-500" />,
    },
    CANNIBAL: {
        label: 'ขโมยลูกค้า', emoji: '🤼', color: 'red',
        bg: 'bg-gradient-to-br from-red-50/70 via-white to-rose-50/30',
        border: 'border-red-100/80 shadow-[0_4px_20px_-4px_rgba(239,68,68,0.08)]', iconBg: 'bg-red-100 text-red-700',
        title: 'text-transparent bg-clip-text bg-gradient-to-r from-red-800 to-rose-800',
        badge: 'bg-red-50/90 text-red-800 border-red-200/80 shadow-sm',
        actionBg: 'bg-gradient-to-r from-red-600 via-red-700 to-rose-600 text-white shadow-md shadow-red-200/60',
        Icon: ({ size = 16 }) => <AlertTriangle size={size} className="text-red-500" />,
    },
};

const DIMENSION_ICONS: Record<string, React.ReactNode> = {
    day: <Calendar size={11} />,
    phase: <DollarSign size={11} />,
    weather: <CloudRain size={11} />,
    momentum: <Activity size={11} />,
    velocity: <Zap size={11} />,
    gap: <Timer size={11} />,
    traffic: <Users size={11} />,
    holidaySpan: <Compass size={11} />,
    saturation: <Layers size={11} />,
    priceTier: <DollarSign size={11} />,
    market: <Store size={11} />,
    pair: <Sparkles size={11} />,
    newProduct: <Flame size={11} />,
    affectedProduct: <AlertTriangle size={11} />,
};

const DIMENSION_TRANSLATE: Record<string, Record<string, string>> = {
    day: { Monday: 'จันทร์', Tuesday: 'อังคาร', Wednesday: 'พุธ', Thursday: 'พฤหัส', Friday: 'ศุกร์', Saturday: 'เสาร์', Sunday: 'อาทิตย์' },
    phase: { 'Payday Phase': 'เงินเดือนออก', 'Mid-Month': 'กลางเดือน', 'Early Month': 'ต้นเดือน', 'Normal Phase': 'ปกติ' },
    weather: { Rain: 'ฝนตก', Sunny: 'แดดจัด', Cloudy: 'เมฆครึ้ม', rain: 'ฝนตก', sunny: 'แดดจัด', cloudy: 'เมฆครึ้ม', storm: 'พายุ', wind: 'ลมแรง', cold: 'หนาว' },
    momentum: { 'Trend UP': 'ยอดพุ่ง', 'Trend DOWN': 'ยอดตก', Stable: 'ทรงตัว' },
    velocity: { 'Fast Velocity': 'ขายเร็ว', 'Normal Velocity': 'ปกติ', 'Dead Stock': 'ค้างสต็อก' },
    gap: { '0-1 Day Gap': 'ต่อเนื่อง', '2-3 Day Gap': '2-3 วัน', 'Long Gap (4+ Days)': 'หายไปนาน', 'First Time': 'ครั้งแรก' },
    traffic: { 'High Traffic': 'คนเยอะ', 'Normal Traffic': 'ปกติ', 'Low Traffic': 'คนน้อย' },
    holidaySpan: {
        'Songkran Festival': 'สงกรานต์',
        'New Year Season': 'ปีใหม่',
        'Valentine Season': 'วาเลนไทน์',
        'Loy Krathong': 'ลอยกระทง',
        'Public Holiday Event': 'วันหยุดพิเศษ',
        'Pre-Holiday Surge': 'ก่อนหยุดยาว',
        'Post-Holiday Dip': 'หลังหยุดยาว',
        'Pre-Weekend Friday': 'วันศุกร์',
        'Weekend Peak': 'เสาร์-อาทิตย์',
        'Regular Midweek': 'กลางสัปดาห์'
    },
    saturation: {
        'Dominant Volume (>35%)': 'สินค้าหลัก (>35%)',
        'High Volume Share (18-35%)': 'สัดส่วนสูง (18-35%)',
        'High Variety Saturation': 'สต็อกแน่น 12+ SKU',
        'Focused Lineup': 'โฟกัสน้อยตัว',
        'Balanced Saturation': 'สต็อกสมดุล'
    },
    priceTier: {
        'Premium Tier (65฿+)': 'พรีเมียม 65฿+',
        'Standard Tier (40-60฿)': 'มาตรฐาน 40-60฿',
        'Budget Friendly (<40฿)': 'ประหยัด <40฿',
        'Standard Tier': 'ระดับมาตรฐาน'
    },
};

const FILTER_TABS: { key: TypeFilter; label: string; emoji: string }[] = [
    { key: 'all', label: 'ทั้งหมด', emoji: '📊' },
    { key: 'PERFECT_STORM', label: 'โอกาสทอง', emoji: '🌟' },
    { key: 'SILENT_KILLER', label: 'จุดอันตราย', emoji: '🔴' },
    { key: 'OPPORTUNITY', label: 'โอกาส', emoji: '💡' },
    { key: 'POWER_COUPLE', label: 'คู่หู', emoji: '💑' },
    { key: 'COMPETITOR', label: 'แข่งกัน', emoji: '⚔️' },
    { key: 'CANNIBAL', label: 'กินกัน', emoji: '🦈' },
];

const SORT_OPTIONS: { key: SortBy; label: string }[] = [
    { key: 'lift', label: 'Impact สูงสุด' },
    { key: 'confidence', label: 'ความเชื่อมั่น' },
    { key: 'occurrence', label: 'เกิดบ่อยสุด' },
];

// ============================================================
// Helpers
// ============================================================
function translateDimValue(key: string, value: string): string {
    return DIMENSION_TRANSLATE[key]?.[value] || value;
}

function renderHighlightedText(text: string, colorClass: string) {
    const parts = text.split(HIGHLIGHT_REGEX);
    return (
        <span className="leading-[1.8]">
            {parts.map((part, i) => {
                if (part.startsWith('**') && part.endsWith('**')) {
                    return <span key={i} className={colorClass}>{part.slice(2, -2)}</span>;
                }
                return <span key={i}>{part}</span>;
            })}
        </span>
    );
}

// ============================================================
// Sub-Components
// ============================================================

/** Tooltip for metric labels */
const MetricTooltip: React.FC<{ label: string; value: string; tooltip: string; color?: string }> = ({ label, value, tooltip, color }) => {
    const [show, setShow] = useState(false);
    return (
        <div className="relative">
            <div
                className="cursor-help"
                onMouseEnter={() => setShow(true)}
                onMouseLeave={() => setShow(false)}
            >
                <div className="flex items-center gap-1 text-[10px] text-stone-400 uppercase font-bold tracking-wider">
                    {label} <Info size={9} className="opacity-60" />
                </div>
                <div className={`text-base sm:text-lg font-black ${color || 'text-stone-700'}`}>{value}</div>
            </div>
            {show && (
                <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-3 py-1.5 bg-stone-900 text-stone-50 text-[11px] font-medium rounded-xl shadow-xl whitespace-nowrap z-50 animate-in fade-in zoom-in-95 duration-150">
                    {tooltip}
                    <div className="absolute top-full left-1/2 -translate-x-1/2 w-2 h-2 bg-stone-900 rotate-45 -mt-1" />
                </div>
            )}
        </div>
    );
};

/** Mini bar chart comparing base vs actual */
const MiniBar: React.FC<{ base: number; actual: number; color: string }> = ({ base, actual, color }) => {
    const max = Math.max(base, actual) || 1;
    return (
        <div className="flex items-end gap-1.5 h-8">
            <div className="flex flex-col items-center gap-0.5">
                <div className="w-4 bg-stone-200 rounded-sm" style={{ height: `${(base / max) * 100}%`, minHeight: 4 }} />
                <span className="text-[8px] text-stone-400 font-semibold">ปกติ</span>
            </div>
            <div className="flex flex-col items-center gap-0.5">
                <div className={`w-4 rounded-sm ${color}`} style={{ height: `${(actual / max) * 100}%`, minHeight: 4 }} />
                <span className="text-[8px] text-stone-400 font-semibold">จริง</span>
            </div>
        </div>
    );
};

/** Single Pattern Card */
const PatternCard: React.FC<{ pattern: OraclePattern; isHero?: boolean; index?: number }> = ({ pattern, isHero, index = 0 }) => {
    const [expanded, setExpanded] = useState(false);
    const config = TYPE_CONFIG[pattern.type] || TYPE_CONFIG.OPPORTUNITY;
    const highlightClass = `${config.title} font-black mx-0.5`;

    return (
        <motion.div
            layout
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.2 } }}
            transition={{ duration: 0.4, delay: index * 0.05, type: "spring", bounce: 0.3 }}
            whileHover={{ y: -4, boxShadow: "0 20px 25px -5px rgb(0 0 0 / 0.08), 0 8px 10px -6px rgb(0 0 0 / 0.04)" }}
            className={`relative overflow-hidden rounded-3xl border shadow-sm group backdrop-blur-xl flex flex-col h-full bg-white transition-all duration-300
                ${config.bg} ${config.border} ${isHero ? 'col-span-full border-amber-200/90 shadow-md' : 'hover:border-violet-300'}`}
        >
            {/* Decorative soft glow */}
            <div className="absolute top-0 right-0 w-32 h-32 bg-white/40 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2 pointer-events-none" />

            {/* Top / Main Content Area */}
            <div className={`px-5 pt-5 pb-4 flex flex-col flex-1 relative z-10 w-full ${isHero ? 'md:flex-row md:items-start md:gap-6' : ''}`}>
                <div className={isHero ? 'flex-1' : 'flex-1 flex flex-col'}>
                    {/* Type Header */}
                    <div className="flex items-center justify-between mb-3.5">
                        <span className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold tracking-wide border shadow-sm ${config.badge}`}>
                            <config.Icon size={14} />
                            {config.emoji} {config.label}
                        </span>
                        <button
                            onClick={() => setExpanded(!expanded)}
                            className="w-8 h-8 rounded-full bg-white/80 shadow-sm border border-stone-200/80 flex items-center justify-center hover:bg-stone-50 hover:border-stone-300 transition-colors shrink-0 cursor-pointer text-stone-500"
                        >
                            {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                        </button>
                    </div>

                    {/* Product Name */}
                    <h3 className={`text-xl font-black leading-tight mb-3 ${config.title}`}>
                        {pattern.productName}
                        {pattern.relatedProductName && (
                            <span className="text-[13px] font-bold opacity-80 block mt-1">+ {pattern.relatedProductName}</span>
                        )}
                    </h3>

                    {/* Dimension Tags */}
                    <div className="flex flex-wrap gap-1.5 mb-4">
                        {Object.entries(pattern.dimensions).map(([key, value]) => (
                            <span
                                key={key}
                                className="text-[11px] px-2.5 py-1 rounded-xl border border-stone-200/70 font-medium flex items-center gap-1.5 bg-stone-50/90 text-stone-700 shadow-sm"
                            >
                                <span className="text-stone-500">{DIMENSION_ICONS[key] || <Info size={11} />}</span>
                                {translateDimValue(key, value)}
                            </span>
                        ))}
                    </div>

                    {/* Analysis */}
                    <div className="bg-white/70 backdrop-blur-sm rounded-2xl p-4 border border-stone-200/60 mb-auto group-hover:bg-white/90 transition-colors shadow-sm">
                        <p className="text-[13px] text-stone-700 leading-[1.75] font-medium">
                            {renderHighlightedText(pattern.analysis, highlightClass)}
                        </p>
                    </div>
                </div>
            </div>

            {/* Metrics Strip */}
            <div className="px-5 py-3.5 bg-stone-50/80 border-t border-stone-200/60 flex items-center justify-between relative z-10 w-full shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]">
                <MetricTooltip
                    label="Lift"
                    value={`${pattern.metrics.lift > 0 ? '+' : ''}${(pattern.metrics.lift * 100).toFixed(0)}%`}
                    tooltip={`ยอดขาย${pattern.metrics.lift > 0 ? 'เพิ่มขึ้น' : 'ลดลง'} ${Math.abs(pattern.metrics.lift * 100).toFixed(0)}% เทียบกับวันปกติ`}
                    color={pattern.metrics.lift > 0 ? 'text-emerald-600' : 'text-rose-600'}
                />
                <div className="w-px h-8 bg-stone-200/70" />
                <MetricTooltip
                    label="Conf."
                    value={`${pattern.metrics.confidence.toFixed(0)}%`}
                    tooltip={`ความสม่ำเสมอ ${pattern.metrics.confidence.toFixed(0)}% — ยิ่งสูงยิ่งเชื่อถือได้`}
                    color="text-stone-800"
                />
                <div className="w-px h-8 bg-stone-200/70" />
                <MetricTooltip
                    label="เกิดขึ้น"
                    value={`${pattern.metrics.occurrence} ครั้ง`}
                    tooltip={`รูปแบบนี้เกิดขึ้น ${pattern.metrics.occurrence} ครั้ง จากข้อมูลทั้งหมด`}
                    color="text-stone-800"
                />
                {isHero && (
                    <>
                        <div className="w-px h-8 bg-stone-200/70 hidden md:block" />
                        <div className="hidden md:flex items-center justify-center -my-2">
                            <MiniBar
                                base={pattern.metrics.baseSales}
                                actual={pattern.metrics.avgSales}
                                color={pattern.metrics.lift > 0 ? 'bg-emerald-500' : 'bg-rose-500'}
                            />
                        </div>
                    </>
                )}
            </div>

            {/* Action Footer */}
            <div className={`px-5 py-4 text-[13px] font-bold flex items-start gap-3 border-t relative z-10 w-full shrink-0 border-transparent shadow-[inset_0_1px_1px_rgba(255,255,255,0.3)] ${config.actionBg}`}>
                <div className="p-1.5 bg-white/20 rounded-xl shrink-0 backdrop-blur-sm shadow-[inset_0_1px_1px_rgba(255,255,255,0.4)]">
                    <Zap size={14} fill="currentColor" className="text-white drop-shadow-sm" />
                </div>
                <div className="leading-relaxed pt-0.5">{renderHighlightedText(pattern.action, 'bg-black/25 text-white font-bold px-2 py-0.5 rounded-lg mx-0.5 shadow-sm border border-white/20 inline-block')}</div>
            </div>

            {/* Expanded Detail */}
            <AnimatePresence>
                {expanded && (
                    <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="px-5 border-t border-stone-200/60 overflow-hidden bg-stone-50/60 backdrop-blur-md relative z-10 w-full"
                    >
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs py-4">
                            <div className="bg-white rounded-2xl p-3.5 border border-stone-200/70 shadow-sm flex flex-col justify-center">
                                <span className="text-stone-400 text-[10px] font-bold block mb-1">ค่าเฉลี่ยปกติ</span>
                                <span className="font-black text-stone-800 text-sm">{pattern.metrics.baseSales.toFixed(1)} <span className="text-[10px] text-stone-400 font-medium">ชิ้น</span></span>
                            </div>
                            <div className="bg-white rounded-2xl p-3.5 border border-stone-200/70 shadow-sm flex flex-col justify-center">
                                <span className="text-stone-400 text-[10px] font-bold block mb-1">ค่าเฉลี่ยจริง</span>
                                <span className="font-black text-stone-800 text-sm">{pattern.metrics.avgSales.toFixed(1)} <span className="text-[10px] text-stone-400 font-medium">ชิ้น</span></span>
                            </div>
                            <div className="bg-white rounded-2xl p-3.5 border border-stone-200/70 shadow-sm flex flex-col justify-center">
                                <span className="text-stone-400 text-[10px] font-bold block mb-1">Z-Score</span>
                                <span className="font-black text-stone-800 text-sm">{pattern.metrics.significance.toFixed(2)}</span>
                            </div>
                            <div className="bg-white rounded-2xl p-3.5 border border-stone-200/70 shadow-sm flex flex-col justify-center">
                                <span className="text-stone-400 text-[10px] font-bold block mb-1">ประเภท</span>
                                <span className={`font-black text-xs ${config.title.split(' ')[0]}`}>{config.label}</span>
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </motion.div>
    );
};

// ============================================================
// 👑 THE MARKET TITANS SHOWCASE — Boutique Luxury Edition
// ============================================================
const MarketTitansShowcase: React.FC<{ titans: MarketTitan[] }> = ({ titans }) => {
    const [selectedMarketId, setSelectedMarketId] = useState<string>(titans[0]?.marketId || '');

    const currentTitan = useMemo(() => {
        return titans.find(t => t.marketId === selectedMarketId) || titans[0];
    }, [titans, selectedMarketId]);

    if (!titans || titans.length === 0) return null;

    return (
        <div className="relative rounded-3xl overflow-hidden mb-8 shadow-sm border border-stone-200/80 bg-white">
            {/* ══════════ HEADER AREA ══════════ */}
            <div className="px-6 sm:px-8 pt-7 pb-5 bg-gradient-to-r from-stone-50/80 via-amber-50/30 to-stone-50/50 border-b border-stone-100">
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-5">
                    {/* Title cluster */}
                    <div className="flex items-start gap-4">
                        {/* Crown icon — warm gold gradient */}
                        <div className="relative shrink-0 mt-0.5">
                            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-400 via-amber-500 to-amber-600 flex items-center justify-center shadow-lg shadow-amber-400/25 ring-[3px] ring-amber-200/50">
                                <Crown size={26} className="text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.3)]" />
                            </div>
                            <div className="absolute -top-1 -right-1 w-5 h-5 bg-emerald-500 rounded-full flex items-center justify-center ring-2 ring-white shadow-sm">
                                <span className="text-[9px] text-white font-black">{titans.length}</span>
                            </div>
                        </div>
                        <div>
                            <div className="flex items-center gap-2 mb-1">
                                <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-[0.12em] bg-gradient-to-r from-amber-500 to-amber-600 text-white shadow-sm">
                                    👑 The Golden Blueprint
                                </span>
                            </div>
                            <h2 className="text-[22px] sm:text-[26px] font-black text-stone-800 tracking-tight leading-tight">
                                The Market Titans
                            </h2>
                            <p className="text-[13px] text-stone-500 font-medium mt-0.5">
                                สรุปสุดยอดสูตรลับ — วิเคราะห์เจาะลึก {titans.length} ตลาด
                            </p>
                        </div>
                    </div>

                    {/* ── Market Selector Tabs ── */}
                    <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar md:pt-1">
                        {titans.map(t => {
                            const isActive = currentTitan?.marketId === t.marketId;
                            return (
                                <motion.button
                                    key={t.marketId}
                                    onClick={() => setSelectedMarketId(t.marketId)}
                                    whileTap={{ scale: 0.96 }}
                                    className={`relative px-4 py-2.5 rounded-2xl text-[12px] font-bold transition-all duration-300 shrink-0 cursor-pointer flex items-center gap-2 ${
                                        isActive
                                            ? 'bg-stone-800 text-amber-50 shadow-md shadow-stone-400/20 font-black'
                                            : 'bg-white hover:bg-stone-50 text-stone-600 border border-stone-200/80 hover:border-stone-300 shadow-sm'
                                    }`}
                                >
                                    <Store size={14} className={isActive ? 'text-amber-400' : 'text-stone-400'} />
                                    <span>{t.marketName}</span>
                                    {isActive && (
                                        <motion.div
                                            layoutId="market-active-dot"
                                            className="absolute -top-1 -right-1 w-3 h-3 bg-amber-400 rounded-full ring-2 ring-white shadow-sm"
                                            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                                        />
                                    )}
                                </motion.button>
                            );
                        })}
                    </div>
                </div>
            </div>

            {/* ══════════ CONTENT AREA ══════════ */}
            <AnimatePresence mode="wait">
                {currentTitan && (
                    <motion.div
                        key={currentTitan.marketId}
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -8 }}
                        transition={{ duration: 0.3, ease: [0.4, 0, 0.2, 1] }}
                        className="px-6 sm:px-8 py-6 space-y-5"
                    >
                        {/* ── Metrics Row ── */}
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                            {[
                                {
                                    icon: <Store size={15} className="text-amber-600" />,
                                    label: 'ตลาด',
                                    value: currentTitan.marketName,
                                    color: 'text-stone-900',
                                    accent: 'from-amber-50/80 via-white to-amber-100/30 border-amber-200/60',
                                },
                                {
                                    icon: <DollarSign size={15} className="text-emerald-600" />,
                                    label: 'ยอดขายรวม',
                                    value: formatCurrency(currentTitan.totalRevenue),
                                    color: 'text-emerald-700',
                                    accent: 'from-emerald-50/80 via-white to-emerald-100/30 border-emerald-200/60',
                                },
                                {
                                    icon: <Award size={15} className="text-amber-600" />,
                                    label: 'สินค้าดาวเด่น',
                                    value: currentTitan.topProduct?.productName || 'ไม่ระบุ',
                                    color: 'text-stone-800',
                                    accent: 'from-orange-50/80 via-white to-orange-100/30 border-orange-200/60',
                                },
                                {
                                    icon: <Zap size={15} className="text-blue-600" />,
                                    label: 'ความถี่ลงตลาด',
                                    value: `${currentTitan.totalOrders} วัน`,
                                    color: 'text-stone-800',
                                    accent: 'from-blue-50/80 via-white to-blue-100/30 border-blue-200/60',
                                },
                            ].map((m, i) => (
                                <motion.div
                                    key={i}
                                    initial={{ opacity: 0, y: 10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    transition={{ delay: i * 0.06 }}
                                    className={`bg-gradient-to-br ${m.accent} rounded-2xl p-4 border shadow-sm`}
                                >
                                    <div className="flex items-center gap-1.5 mb-1.5">
                                        {m.icon}
                                        <span className="text-[11px] text-stone-500 font-semibold tracking-wide">{m.label}</span>
                                    </div>
                                    <div className={`text-[15px] font-black ${m.color} truncate leading-snug`}>{m.value}</div>
                                </motion.div>
                            ))}
                        </div>

                        {/* ── Twin Strategy Cards ── */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">

                            {/* ✦ GOLDEN FORMULA CARD ✦ */}
                            <motion.div
                                initial={{ opacity: 0, x: -20 }}
                                animate={{ opacity: 1, x: 0 }}
                                transition={{ delay: 0.15, type: 'spring', stiffness: 200, damping: 25 }}
                                className="group relative rounded-3xl overflow-hidden shadow-sm hover:shadow-md transition-all duration-300 border border-amber-200/80 bg-gradient-to-br from-amber-50/70 via-white to-orange-50/30 flex flex-col h-full"
                            >
                                {/* Accent bar top */}
                                <div className="h-1.5 bg-gradient-to-r from-amber-400 via-yellow-400 to-orange-400" />

                                <div className="p-5 sm:p-6 flex flex-col h-full">
                                    {/* Badge row */}
                                    <div className="flex items-center justify-between mb-4">
                                        <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-300/60 shadow-sm tracking-wide">
                                            <Crown size={13} className="text-amber-600" />
                                            สูตรทองคำ (Golden Formula)
                                        </span>
                                        {currentTitan.goldenFormula && (
                                            <span className="text-[11px] font-bold px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80 shadow-sm flex items-center gap-1">
                                                <TrendingUp size={12} />
                                                +{((currentTitan.goldenFormula.metrics.lift || 0) * 100).toFixed(0)}%
                                            </span>
                                        )}
                                    </div>

                                    {/* Product Name */}
                                    <h3 className="text-lg sm:text-xl font-black text-stone-800 leading-tight mb-2.5 tracking-tight">
                                        {currentTitan.goldenFormula?.productName || currentTitan.topProduct?.productName || 'สินค้าเด่นประจำตลาด'}
                                    </h3>

                                    {/* Dimension pills */}
                                    {currentTitan.goldenFormula?.dimensions && (
                                        <div className="flex flex-wrap gap-1.5 mb-4">
                                            {Object.entries(currentTitan.goldenFormula.dimensions).map(([k, v]) => (
                                                <span key={k} className="text-[11px] px-2.5 py-1 rounded-xl bg-white text-stone-700 border border-amber-200/80 font-medium flex items-center gap-1.5 shadow-sm">
                                                    <span className="text-amber-600">{DIMENSION_ICONS[k] || <Info size={11} />}</span>
                                                    {translateDimValue(k, v)}
                                                </span>
                                            ))}
                                        </div>
                                    )}

                                    {/* Analysis text */}
                                    <div className="flex-1 mb-4">
                                        <p className="text-[13px] text-stone-700 leading-[1.75] font-medium">
                                            {currentTitan.goldenFormula ? (
                                                renderHighlightedText(currentTitan.goldenFormula.analysis, 'text-amber-800 font-bold')
                                            ) : (
                                                'สถิติบ่งชี้ว่าสินค้านี้ทำผลงานได้อย่างยอดเยี่ยมในตลาดนี้ ควรตั้งเป็นสินค้าชูโรงประจำรอบ'
                                            )}
                                        </p>
                                    </div>

                                    {/* Action box */}
                                    <div className="p-4 bg-gradient-to-br from-amber-100/60 to-orange-50/50 rounded-2xl border border-amber-200/80 shadow-sm">
                                        <div className="font-bold flex items-center gap-1.5 text-amber-800 text-[11px] uppercase tracking-wider mb-1.5">
                                            <Zap size={13} fill="currentColor" className="text-amber-600" /> Blueprint คำแนะนำ
                                        </div>
                                        <div className="text-[12px] text-stone-700 leading-relaxed font-medium">
                                            {currentTitan.goldenFormula?.action ? (
                                                renderHighlightedText(currentTitan.goldenFormula.action, 'text-stone-900 font-bold')
                                            ) : (
                                                'เตรียมสต็อกล่วงหน้าและจัดวางสินค้าในตำแหน่งที่เห็นเด่นชัดที่สุด'
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </motion.div>

                            {/* ✦ SILENT KILLER CARD ✦ */}
                            <motion.div
                                initial={{ opacity: 0, x: 20 }}
                                animate={{ opacity: 1, x: 0 }}
                                transition={{ delay: 0.2, type: 'spring', stiffness: 200, damping: 25 }}
                                className="group relative rounded-3xl overflow-hidden shadow-sm hover:shadow-md transition-all duration-300 border border-rose-200/80 bg-gradient-to-br from-rose-50/70 via-white to-orange-50/30 flex flex-col h-full"
                            >
                                {/* Accent bar top */}
                                <div className="h-1.5 bg-gradient-to-r from-rose-400 via-red-400 to-pink-400" />

                                <div className="p-5 sm:p-6 flex flex-col h-full">
                                    {/* Badge row */}
                                    <div className="flex items-center justify-between mb-4">
                                        <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-300/60 shadow-sm tracking-wide">
                                            <ShieldAlert size={13} className="text-rose-600" />
                                            จุดอันตราย (Silent Killer)
                                        </span>
                                        {currentTitan.silentKiller && (
                                            <span className="text-[11px] font-bold px-3 py-1.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200/80 shadow-sm flex items-center gap-1">
                                                <TrendingDown size={12} />
                                                {((currentTitan.silentKiller.metrics.lift || 0) * 100).toFixed(0)}%
                                            </span>
                                        )}
                                    </div>

                                    {currentTitan.silentKiller ? (
                                        <>
                                            {/* Product Name */}
                                            <h3 className="text-lg sm:text-xl font-black text-stone-800 leading-tight mb-2.5 tracking-tight">
                                                {currentTitan.silentKiller.productName}
                                            </h3>

                                            {/* Dimension pills */}
                                            <div className="flex flex-wrap gap-1.5 mb-4">
                                                {Object.entries(currentTitan.silentKiller.dimensions).map(([k, v]) => (
                                                    <span key={k} className="text-[11px] px-2.5 py-1 rounded-xl bg-white text-stone-700 border border-rose-200/80 font-medium flex items-center gap-1.5 shadow-sm">
                                                        <span className="text-rose-600">{DIMENSION_ICONS[k] || <Info size={11} />}</span>
                                                        {translateDimValue(k, v)}
                                                    </span>
                                                ))}
                                            </div>

                                            {/* Analysis text */}
                                            <div className="flex-1 mb-4">
                                                <p className="text-[13px] text-stone-700 leading-[1.75] font-medium">
                                                    {renderHighlightedText(currentTitan.silentKiller.analysis, 'text-rose-800 font-bold')}
                                                </p>
                                            </div>
                                        </>
                                    ) : (
                                        <div className="flex-1 flex flex-col items-center justify-center py-8">
                                            <div className="w-14 h-14 rounded-2xl bg-emerald-50 flex items-center justify-center mb-3 border border-emerald-200/60">
                                                <ShieldAlert size={28} className="text-emerald-500" />
                                            </div>
                                            <h4 className="text-sm font-black text-emerald-800 mb-1">ไม่พบจุดอันตรายรุนแรง</h4>
                                            <p className="text-[12px] text-stone-500 text-center max-w-[200px] leading-relaxed">
                                                การขายในตลาดนี้มีความเสถียร ไม่พบปัจจัยที่ทำให้ยอดตกวูบอย่างมีนัยสำคัญ
                                            </p>
                                        </div>
                                    )}

                                    {/* Action box */}
                                    <div className="p-4 bg-gradient-to-br from-rose-100/60 to-orange-50/50 rounded-2xl border border-rose-200/80 shadow-sm">
                                        <div className="font-bold flex items-center gap-1.5 text-rose-800 text-[11px] uppercase tracking-wider mb-1.5">
                                            <ShieldAlert size={13} className="text-rose-600" /> กลยุทธ์รับมือ
                                        </div>
                                        <div className="text-[12px] text-stone-700 leading-relaxed font-medium">
                                            {currentTitan.silentKiller?.action ? (
                                                renderHighlightedText(currentTitan.silentKiller.action, 'text-stone-900 font-bold')
                                            ) : (
                                                'รักษาระดับการผลิตมาตรฐาน และติดตามสภาพอากาศก่อนลงตลาดอย่างสม่ำเสมอ'
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </motion.div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

// ============================================================
// Main Component
// ============================================================
export const OracleInsightCard: React.FC<OracleInsightCardProps> = ({ patterns, marketTitans, isLoading }) => {
    const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
    const [sortBy, setSortBy] = useState<SortBy>('lift');

    // Summary stats
    const summary = useMemo(() => {
        const storms = patterns.filter(p => p.type === 'PERFECT_STORM').length;
        const killers = patterns.filter(p => p.type === 'SILENT_KILLER').length;
        const opps = patterns.filter(p => p.type === 'OPPORTUNITY').length;
        const combos = patterns.filter(p => p.type === 'POWER_COUPLE' || p.type === 'COMPETITOR').length;
        const cannibals = patterns.filter(p => p.type === 'CANNIBAL').length;
        const topPattern = patterns.length > 0 ? patterns.reduce((a, b) => Math.abs(a.metrics.lift) > Math.abs(b.metrics.lift) ? a : b) : null;
        return { storms, killers, opps, combos, cannibals, total: patterns.length, topPattern };
    }, [patterns]);

    // Filter + Sort
    const filteredPatterns = useMemo(() => {
        let result = [...patterns];
        if (typeFilter !== 'all') {
            result = result.filter(p => p.type === typeFilter);
        }
        result.sort((a, b) => {
            switch (sortBy) {
                case 'lift': return Math.abs(b.metrics.lift) - Math.abs(a.metrics.lift);
                case 'confidence': return b.metrics.confidence - a.metrics.confidence;
                case 'occurrence': return b.metrics.occurrence - a.metrics.occurrence;
                default: return 0;
            }
        });
        return result;
    }, [patterns, typeFilter, sortBy]);

    // Available type filters (only show tabs that have data)
    const availableFilters = useMemo(() => {
        const typesInData = new Set(patterns.map(p => p.type));
        return FILTER_TABS.filter(f => f.key === 'all' || typesInData.has(f.key as OraclePattern['type']));
    }, [patterns]);

    // Grouped patterns for sectioned view
    const sections = useMemo(() => {
        if (typeFilter !== 'all') return null;
        const groups: { title: string; emoji: string; items: OraclePattern[] }[] = [];

        const storms = filteredPatterns.filter(p => p.type === 'PERFECT_STORM');
        const killers = filteredPatterns.filter(p => p.type === 'SILENT_KILLER');
        const opps = filteredPatterns.filter(p => p.type === 'OPPORTUNITY');
        const combos = filteredPatterns.filter(p => p.type === 'POWER_COUPLE' || p.type === 'COMPETITOR');
        const cannibals = filteredPatterns.filter(p => p.type === 'CANNIBAL');

        if (storms.length) groups.push({ title: 'โอกาสทองที่ค้นพบ', emoji: '🌟', items: storms });
        if (killers.length) groups.push({ title: 'สัญญาณอันตราย', emoji: '🔴', items: killers });
        if (opps.length) groups.push({ title: 'โอกาสเล็กๆ ที่ซ่อนอยู่', emoji: '💡', items: opps });
        if (combos.length) groups.push({ title: 'ความสัมพันธ์ระหว่างสินค้า', emoji: '💑', items: combos });
        if (cannibals.length) groups.push({ title: 'สินค้ากินกันเอง', emoji: '🦈', items: cannibals });

        return groups;
    }, [filteredPatterns, typeFilter]);

    // ============================================================
    // Loading State
    // ============================================================
    if (isLoading) {
        const dims = [
            'Chrono-Cycle',
            'Atmosphere',
            'Momentum',
            'Velocity',
            'Gap',
            'Basket Traffic',
            'Holiday Context',
            'Holiday Span',
            'Stock Saturation',
            'Price Elasticity'
        ];
        return (
            <div className="mb-8">
                <div className="bg-gradient-to-r from-amber-50/80 via-stone-50 to-violet-50/60 rounded-3xl p-8 border border-amber-200/60 text-center shadow-sm">
                    <div className="inline-flex items-center gap-3 mb-4">
                        <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-500 text-white flex items-center justify-center shadow-md shadow-amber-200 animate-pulse">
                            <Zap size={22} fill="currentColor" />
                        </div>
                        <h3 className="text-lg font-black text-stone-800 tracking-tight">กำลังวิเคราะห์สถิติอัจฉริยะ 10 มิติ...</h3>
                    </div>
                    <div className="flex flex-wrap justify-center gap-2 mb-5 max-w-2xl mx-auto">
                        {dims.map((d, i) => (
                            <span
                                key={d}
                                className="px-3 py-1 bg-white/90 rounded-full text-xs font-bold text-stone-700 border border-stone-200/80 animate-pulse shadow-sm"
                                style={{ animationDelay: `${i * 100}ms` }}
                            >
                                {d}
                            </span>
                        ))}
                    </div>
                    <div className="w-48 h-2 bg-stone-200 rounded-full mx-auto overflow-hidden">
                        <div
                            className="h-full bg-gradient-to-r from-amber-500 via-orange-500 to-violet-500 rounded-full"
                            style={{ width: '60%', animation: 'shimmer 1.5s ease-in-out infinite alternate' }}
                        />
                    </div>
                    <style>{`@keyframes shimmer { 0% { width: 20%; margin-left: 0; } 100% { width: 60%; margin-left: 40%; } }`}</style>
                </div>
            </div>
        );
    }

    // ============================================================
    // Empty State
    // ============================================================
    if (patterns.length === 0 && (!marketTitans || marketTitans.length === 0)) {
        return (
            <div className="mb-8">
                <div className="bg-gradient-to-br from-stone-50 to-amber-50/30 rounded-3xl p-10 border border-stone-200/80 text-center shadow-sm">
                    <Package size={48} className="mx-auto text-stone-300 mb-4" />
                    <h3 className="text-lg font-bold text-stone-700 mb-2">ยังไม่พบรูปแบบที่ชัดเจน</h3>
                    <p className="text-sm text-stone-400 max-w-md mx-auto leading-relaxed">
                        Oracle ต้องการข้อมูลการขายอย่างน้อย 5-10 วันขึ้นไปต่อสินค้า<br />
                        เพื่อวิเคราะห์รูปแบบที่มีนัยสำคัญทางสถิติ
                    </p>
                </div>
            </div>
        );
    }

    // ============================================================
    // Render
    // ============================================================
    return (
        <div className="mb-8 animate-in fade-in duration-700 space-y-6">
            {/* 👑 THE MARKET TITANS SHOWCASE (Top of Oracle) */}
            {marketTitans && marketTitans.length > 0 && (
                <MarketTitansShowcase titans={marketTitans} />
            )}

            {/* Executive Summary */}
            <div className="bg-white rounded-3xl border border-stone-200/80 shadow-sm overflow-hidden">
                <div className="p-6 border-b border-stone-100 bg-gradient-to-r from-stone-50/80 via-violet-50/30 to-amber-50/30">
                    <div className="flex items-center justify-between flex-wrap gap-3">
                        <div className="flex items-center gap-3.5">
                            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-violet-600 to-fuchsia-600 text-white flex items-center justify-center shadow-md shadow-violet-200/60 ring-2 ring-violet-100">
                                <Zap size={22} fill="currentColor" />
                            </div>
                            <div>
                                <h2 className="text-lg font-black text-stone-800 tracking-tight">พบ {summary.total} รูปแบบพฤติกรรมสินค้า</h2>
                                <div className="flex flex-wrap items-center gap-1.5 text-xs text-stone-500 mt-1">
                                    {summary.storms > 0 && (
                                        <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/60 font-semibold">
                                            🌟 {summary.storms} โอกาสทอง
                                        </span>
                                    )}
                                    {summary.killers > 0 && (
                                        <span className="px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200/60 font-semibold">
                                            🔴 {summary.killers} จุดอันตราย
                                        </span>
                                    )}
                                    {summary.opps > 0 && (
                                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/60 font-semibold">
                                            💡 {summary.opps} โอกาสเติบโต
                                        </span>
                                    )}
                                    {summary.combos > 0 && (
                                        <span className="px-2.5 py-0.5 rounded-full bg-fuchsia-50 text-fuchsia-700 border border-fuchsia-200/60 font-semibold">
                                            💑 {summary.combos} คู่สินค้า
                                        </span>
                                    )}
                                    {summary.cannibals > 0 && (
                                        <span className="px-2.5 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200/60 font-semibold">
                                            🦈 {summary.cannibals} กินกันเอง
                                        </span>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Hero Card — Most Impactful */}
                {summary.topPattern && (
                    <div className="p-5 sm:p-6 bg-stone-50/40">
                        <div className="text-[11px] uppercase tracking-wider text-amber-700 font-bold mb-3 flex items-center gap-1.5">
                            <motion.div animate={{ rotate: 360 }} transition={{ duration: 4, repeat: Infinity, ease: "linear" }}>
                                <Sparkles size={14} className="text-amber-500" />
                            </motion.div>
                            <span className="px-3 py-1 rounded-full bg-amber-100/80 border border-amber-300/60 text-amber-800 shadow-sm font-extrabold">
                                ข้อค้นพบที่สำคัญที่สุด (Top Impact)
                            </span>
                        </div>
                        <PatternCard pattern={summary.topPattern} isHero />
                    </div>
                )}
            </div>

            {/* Filter Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                {/* Type Filter */}
                <div className="flex flex-wrap gap-2 flex-1">
                    {availableFilters.map(f => (
                        <button
                            key={f.key}
                            onClick={() => setTypeFilter(f.key)}
                            className={`px-4 py-2 rounded-full text-xs font-bold transition-all duration-200 cursor-pointer flex items-center gap-1.5 ${
                                typeFilter === f.key
                                    ? 'bg-violet-600 text-white shadow-md shadow-violet-200/60'
                                    : 'bg-white text-stone-600 border border-stone-200/80 hover:border-stone-300 hover:bg-stone-50 shadow-sm'
                            }`}
                        >
                            <span>{f.emoji}</span>
                            <span>{f.label}</span>
                            {f.key === 'all' && <span className="opacity-80">({patterns.length})</span>}
                        </button>
                    ))}
                </div>

                {/* Sort */}
                <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-2xl border border-stone-200/80 shadow-sm">
                    <ArrowUpDown size={14} className="text-stone-400" />
                    <span className="text-xs text-stone-400 font-medium hidden sm:inline">จัดเรียง:</span>
                    <select
                        value={sortBy}
                        onChange={e => setSortBy(e.target.value as SortBy)}
                        className="text-xs bg-transparent text-stone-700 outline-none font-semibold cursor-pointer"
                    >
                        {SORT_OPTIONS.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}
                    </select>
                </div>
            </div>

            {/* Pattern Cards */}
            {sections ? (
                // Grouped view
                <div className="space-y-8">
                    {sections.map(section => (
                        <div key={section.title}>
                            <div className="flex items-center gap-2.5 mb-4">
                                <span className="text-xl">{section.emoji}</span>
                                <h3 className="text-base font-black text-stone-800 tracking-tight">{section.title}</h3>
                                <span className="text-xs bg-stone-100 text-stone-600 px-2.5 py-0.5 rounded-full font-bold border border-stone-200/60">{section.items.length}</span>
                                <div className="flex-1 h-px bg-stone-200/70" />
                            </div>
                            <motion.div layout className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                                <AnimatePresence mode="popLayout">
                                    {section.items.map((p, idx) => <PatternCard key={p.id} pattern={p} index={idx} />)}
                                </AnimatePresence>
                            </motion.div>
                        </div>
                    ))}
                </div>
            ) : (
                // Flat filtered view
                <motion.div layout className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    <AnimatePresence mode="popLayout">
                        {filteredPatterns.map((p, idx) => <PatternCard key={p.id} pattern={p} index={idx} />)}
                    </AnimatePresence>
                </motion.div>
            )}

            {filteredPatterns.length === 0 && (
                <div className="text-center py-10 bg-white rounded-3xl border border-stone-200/80 shadow-sm">
                    <Filter size={32} className="mx-auto text-stone-300 mb-2" />
                    <p className="text-sm font-semibold text-stone-500">ไม่พบรูปแบบในหมวดนี้</p>
                </div>
            )}
        </div>
    );
};

export default OracleInsightCard;
