// ============================================================
// Market Manager — Warm Bakery Operations Hub
// ============================================================
// Manage markets, travel distance, estimated fuel cost,
// stall fees, operating hours, schedules & quick actions
// ============================================================

import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { useStore } from '@/src/store';
import type { Market, MarketSchedule, VehicleConfig } from '@/types';
import {
  Plus,
  Edit2,
  Trash2,
  MapPin,
  Store,
  X,
  AlertTriangle,
  Search,
  Fuel,
  Clock,
  Coins,
  TrendingUp,
  Phone,
  Navigation,
  Eye,
  Route,
} from 'lucide-react';
import { Modal } from '@/src/components/ui/Modal';
import { MarketFormModal } from './MarketFormModal';
import { MarketDetailModal } from './MarketDetailModal';
import {
  calculateFuelCost,
  resolveFuelPriceForVehicle,
} from '@/src/lib/finance/fuelCalculator';
import {
  fetchThaiOilPrices,
  getCachedThaiOilPrices,
  type ThaiOilPriceData,
} from '@/src/lib/finance/thaiOilPriceService';

interface MarketStats {
  revenue: number;
  orders: number;
  lastSaleDate: string | null;
}

const WEEKDAY_ITEMS = [
  { label: 'จ', num: 1, name: 'วันจันทร์' },
  { label: 'อ', num: 2, name: 'วันอังคาร' },
  { label: 'พ', num: 3, name: 'วันพุธ' },
  { label: 'พฤ', num: 4, name: 'วันพฤหัสบดี' },
  { label: 'ศ', num: 5, name: 'วันศุกร์' },
  { label: 'ส', num: 6, name: 'วันเสาร์' },
  { label: 'อา', num: 0, name: 'วันอาทิตย์' },
] as const;

function sanitizePhoneHref(phone?: string): string | null {
  if (!phone) return null;
  const cleaned = phone.replace(/[^\d+]/g, '');
  return cleaned.length >= 6 ? `tel:${cleaned}` : null;
}

function sanitizeMapsHref(url?: string): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!/^https?:\/\//i.test(trimmed)) return null;
  return trimmed;
}

function formatOperatingHours(openTime?: string, closeTime?: string): string | null {
  const open = openTime?.trim();
  const close = closeTime?.trim();
  if (open && close) return `${open} – ${close} น.`;
  if (open) return `เปิด ${open} น.`;
  if (close) return `ปิด ${close} น.`;
  return null;
}

// ============================================================
// Market Card Component
// ============================================================

interface MarketCardProps {
  market: Market;
  stats: MarketStats;
  marketSchedules: MarketSchedule[];
  vehicleConfig: VehicleConfig;
  fuelPricePerLiter: number;
  onViewDetail: (market: Market) => void;
  onEdit: (market: Market) => void;
  onDelete: (market: Market) => void;
  onToggleActive: (market: Market) => void;
  onToggleDay: (marketId: string, dayNum: number) => void;
}

const MarketCard: React.FC<MarketCardProps> = ({
  market,
  stats,
  marketSchedules,
  vehicleConfig,
  fuelPricePerLiter,
  onViewDetail,
  onEdit,
  onDelete,
  onToggleActive,
  onToggleDay,
}) => {
  const marketColor = market.color || '#B45309';
  const isMarketActive = market.isActive !== false;
  const isConsignment = market.type === 'consignment';

  const distanceKm =
    typeof market.roundTripDistanceKm === 'number' &&
    Number.isFinite(market.roundTripDistanceKm) &&
    market.roundTripDistanceKm > 0
      ? market.roundTripDistanceKm
      : 0;

  const estimatedFuel = useMemo(() => {
    if (distanceKm <= 0) return null;
    return calculateFuelCost(distanceKm, vehicleConfig.kmPerLiter, fuelPricePerLiter);
  }, [distanceKm, vehicleConfig.kmPerLiter, fuelPricePerLiter]);

  const stallFee =
    typeof market.stallFee === 'number' &&
    Number.isFinite(market.stallFee) &&
    market.stallFee > 0
      ? market.stallFee
      : 0;

  const operatingHours = formatOperatingHours(market.openTime, market.closeTime);
  const avgDailySales = stats.orders > 0 ? Math.round(stats.revenue / stats.orders) : 0;
  const phoneHref = sanitizePhoneHref(market.contactPhone);
  const mapsHref = sanitizeMapsHref(market.googleMapsUrl);

  return (
    <article
      className={`group relative flex flex-col overflow-hidden rounded-2xl border transition-all duration-200 ${
        isMarketActive
          ? 'border-[#E7DDD1] bg-[#FFFBF5] hover:border-[#D9C7B4] hover:shadow-md'
          : 'border-stone-300 bg-stone-50/80 opacity-80'
      }`}
    >
      {/* Top Color Accent Strip */}
      <div
        className="h-1.5 w-full"
        style={{
          background: isMarketActive
            ? `linear-gradient(90deg, ${marketColor}, ${marketColor}99)`
            : '#a8a29e',
        }}
      />

      <div className="flex flex-1 flex-col p-5">
        {/* Status & Type Bar */}
        <div className="mb-3 flex items-center justify-between gap-2 text-xs">
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
              isConsignment
                ? 'border-purple-200 bg-purple-50 text-purple-700'
                : 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]'
            }`}
          >
            {isConsignment ? 'ฝากขาย / ส่งสาขา' : 'ตลาดนัด'}
          </span>

          <button
            type="button"
            onClick={() => onToggleActive(market)}
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors ${
              isMarketActive
                ? 'bg-[#047857] text-white hover:bg-[#065F46]'
                : 'bg-stone-200 text-stone-600 hover:bg-stone-300'
            }`}
            title={isMarketActive ? 'คลิกเพื่อปิดใช้งานตลาดนี้' : 'คลิกเพื่อเปิดใช้งานตลาดนี้'}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isMarketActive ? 'bg-white' : 'bg-stone-400'
              }`}
            />
            <span>{isMarketActive ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}</span>
          </button>
        </div>

        {/* Header Row */}
        <div className="mb-3.5 flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-3">
            <div
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white shadow-sm"
              style={{
                background: isMarketActive
                  ? `linear-gradient(135deg, ${marketColor}, ${marketColor}cc)`
                  : '#a8a29e',
              }}
            >
              <Store className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h4 className="truncate text-base font-bold leading-snug text-[#2C1E16]">
                {market.name}
              </h4>
              {market.location ? (
                <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-[#6B5548]">
                  <MapPin className="h-3 w-3 shrink-0 text-[#B45309]" aria-hidden="true" />
                  <span className="truncate">{market.location}</span>
                </p>
              ) : (
                <p className="mt-0.5 text-xs text-[#9A8577]">ยังไม่ระบุที่ตั้ง</p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => onEdit(market)}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E7DDD1] bg-white text-[#6B5548] transition-colors hover:border-[#B45309] hover:text-[#B45309]"
              title="แก้ไขตลาด"
              aria-label={`แก้ไข ${market.name}`}
            >
              <Edit2 size={14} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onDelete(market)}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E7DDD1] bg-white text-[#6B5548] transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-600"
              title="ลบตลาด"
              aria-label={`ลบ ${market.name}`}
            >
              <Trash2 size={14} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Key Operational Metrics Grid */}
        <div className="mb-3.5 grid grid-cols-2 gap-2">
          {/* Distance & Fuel */}
          <div className="rounded-xl border border-[#EFE6DC] bg-white px-3 py-2">
            <div className="flex items-center gap-1 text-[11px] font-medium text-[#7D6658]">
              <Route className="h-3 w-3 text-[#B45309]" aria-hidden="true" />
              <span>ระยะไป-กลับ</span>
            </div>
            {distanceKm > 0 ? (
              <div className="mt-0.5">
                <p className="text-sm font-bold tabular-nums text-[#2C1E16]">
                  {distanceKm.toLocaleString('th-TH')} กม.
                </p>
                {estimatedFuel && estimatedFuel.roundedCost > 0 && (
                  <p className="flex items-center gap-1 text-[11px] font-semibold tabular-nums text-[#B45309]">
                    <Fuel className="h-3 w-3 shrink-0" aria-hidden="true" />
                    ~฿{estimatedFuel.roundedCost.toLocaleString('th-TH')}/ทริป
                  </p>
                )}
              </div>
            ) : (
              <p className="mt-0.5 text-xs text-[#9A8577]">ยังไม่ระบุ</p>
            )}
          </div>

          {/* Stall Fee */}
          <div className="rounded-xl border border-[#EFE6DC] bg-white px-3 py-2">
            <div className="flex items-center gap-1 text-[11px] font-medium text-[#7D6658]">
              <Coins className="h-3 w-3 text-[#B45309]" aria-hidden="true" />
              <span>ค่าเช่าที่/ล็อก</span>
            </div>
            {stallFee > 0 ? (
              <p className="mt-0.5 text-sm font-bold tabular-nums text-[#2C1E16]">
                ฿{stallFee.toLocaleString('th-TH')}
                <span className="text-[11px] font-normal text-[#7D6658]">/วัน</span>
              </p>
            ) : (
              <p className="mt-0.5 text-xs text-[#9A8577]">ไม่มี / ยังไม่ระบุ</p>
            )}
          </div>

          {/* Operating Hours */}
          <div className="rounded-xl border border-[#EFE6DC] bg-white px-3 py-2">
            <div className="flex items-center gap-1 text-[11px] font-medium text-[#7D6658]">
              <Clock className="h-3 w-3 text-[#B45309]" aria-hidden="true" />
              <span>เวลาเปิด-ปิด</span>
            </div>
            <p className="mt-0.5 truncate text-xs font-semibold tabular-nums text-[#2C1E16]">
              {operatingHours || <span className="font-normal text-[#9A8577]">ยังไม่ระบุ</span>}
            </p>
          </div>

          {/* Average Sales */}
          <div className="rounded-xl border border-[#EFE6DC] bg-white px-3 py-2">
            <div className="flex items-center gap-1 text-[11px] font-medium text-[#7D6658]">
              <TrendingUp className="h-3 w-3 text-[#047857]" aria-hidden="true" />
              <span>ยอดขายเฉลี่ย</span>
            </div>
            {avgDailySales > 0 ? (
              <p className="mt-0.5 text-sm font-bold tabular-nums text-[#047857]">
                ฿{avgDailySales.toLocaleString('th-TH')}
                <span className="text-[11px] font-normal text-[#7D6658]">/วัน</span>
              </p>
            ) : (
              <p className="mt-0.5 text-xs text-[#9A8577]">ยังไม่มีประวัติ</p>
            )}
          </div>
        </div>

        {/* Day-of-Week Schedule */}
        <div className="border-t border-[#EFE6DC] pt-3">
          <span className="mb-2 block text-[11px] font-semibold text-[#7D6658]">
            ตารางเปิดขาย (จ–อา)
          </span>
          <div className="flex flex-wrap gap-1.5">
            {WEEKDAY_ITEMS.map((d) => {
              const sched = marketSchedules.find(
                (s) => s.marketId === market.id && s.dayOfWeek === d.num
              );
              const isDayActive = sched ? sched.isActive : false;
              return (
                <button
                  key={d.num}
                  type="button"
                  onClick={() => onToggleDay(market.id, d.num)}
                  aria-pressed={isDayActive}
                  className={`flex h-7 w-7 items-center justify-center rounded-lg border text-[11px] font-bold transition-colors ${
                    isDayActive
                      ? 'border-[#B45309] bg-[#B45309] text-white shadow-xs'
                      : 'border-[#E7DDD1] bg-white text-[#9A8577] hover:border-[#D9C7B4] hover:bg-[#F6EFE6] hover:text-[#5E4033]'
                  }`}
                  title={`คลิกเพื่อเปิด/ปิด ${d.name}`}
                >
                  {d.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Quick Actions Bar */}
        <div className="mt-auto pt-3.5">
          <div className="flex flex-wrap items-center gap-2 border-t border-[#EFE6DC] pt-3">
            <button
              type="button"
              onClick={() => onViewDetail(market)}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#DFC9B1] bg-[#F6EFE6] px-3 py-2 text-xs font-semibold text-[#2C1E16] transition-colors hover:border-[#B45309] hover:bg-[#EFE4D6]"
            >
              <Eye size={14} className="text-[#B45309]" aria-hidden="true" />
              <span>ดูรายละเอียด</span>
            </button>

            {phoneHref && (
              <a
                href={phoneHref}
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-2 text-xs font-semibold text-[#047857] transition-colors hover:bg-[#D1FAE5]"
                title={
                  market.contactName
                    ? `โทรหา ${market.contactName} (${market.contactPhone})`
                    : `โทร ${market.contactPhone}`
                }
              >
                <Phone size={13} aria-hidden="true" />
                <span>โทร</span>
              </a>
            )}

            {mapsHref && (
              <a
                href={mapsHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#FDE68A] bg-[#FEF3C7] px-3 py-2 text-xs font-semibold text-[#92400E] transition-colors hover:bg-[#FDE68A]/70"
                title="เปิดนำทางใน Google Maps"
              >
                <Navigation size={13} aria-hidden="true" />
                <span>แผนที่</span>
              </a>
            )}
          </div>
        </div>
      </div>
    </article>
  );
};

// ============================================================
// Main MarketManager Component
// ============================================================

export const MarketManager: React.FC = () => {
  const {
    markets,
    addMarket,
    updateMarket,
    removeMarket,
    dailyReports,
    marketSchedules,
    fetchMarketSchedules,
    addMarketSchedule,
    updateMarketSchedule,
    vehicleConfig,
  } = useStore();

  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingMarket, setEditingMarket] = useState<Market | null>(null);
  const [detailMarket, setDetailMarket] = useState<Market | null>(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [marketToDelete, setMarketToDelete] = useState<Market | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTab, setFilterTab] = useState<'all' | 'market' | 'consignment' | 'inactive'>('all');

  const [oilData, setOilData] = useState<ThaiOilPriceData | null>(null);
  const cachedOilData = useMemo(() => getCachedThaiOilPrices(), []);

  useEffect(() => {
    fetchMarketSchedules();
  }, [fetchMarketSchedules]);

  useEffect(() => {
    let cancelled = false;
    void fetchThaiOilPrices().then((data) => {
      if (!cancelled && data) {
        setOilData(data);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const resolvedFuelPrice = useMemo(
    () => resolveFuelPriceForVehicle(vehicleConfig, oilData, cachedOilData),
    [vehicleConfig, oilData, cachedOilData]
  );

  const handleToggleDay = useCallback(
    async (marketId: string, dayNum: number) => {
      const existing = marketSchedules.find(
        (s) => s.marketId === marketId && s.dayOfWeek === dayNum
      );
      if (existing) {
        await updateMarketSchedule(existing.id, { isActive: !existing.isActive });
      } else {
        await addMarketSchedule({
          marketId,
          dayOfWeek: dayNum,
          isActive: true,
        });
      }
    },
    [marketSchedules, updateMarketSchedule, addMarketSchedule]
  );

  const handleToggleActive = useCallback(
    async (market: Market) => {
      const nextActive = !(market.isActive !== false);
      await updateMarket(market.id, { isActive: nextActive });
    },
    [updateMarket]
  );

  const marketStats = useMemo(() => {
    const statsMap = new Map<string, MarketStats>();
    markets.forEach((m) => {
      statsMap.set(m.id, { revenue: 0, orders: 0, lastSaleDate: null });
    });

    dailyReports.forEach((report) => {
      const existing = statsMap.get(report.marketId);
      if (existing) {
        existing.revenue += report.revenue || 0;
        existing.orders += 1;
        if (!existing.lastSaleDate || report.date > existing.lastSaleDate) {
          existing.lastSaleDate = report.date;
        }
      }
    });

    return statsMap;
  }, [markets, dailyReports]);

  const filteredMarkets = useMemo(() => {
    let list = markets;
    if (filterTab === 'market') {
      list = list.filter((m) => m.isActive !== false && (m.type === 'market' || !m.type));
    } else if (filterTab === 'consignment') {
      list = list.filter((m) => m.isActive !== false && m.type === 'consignment');
    } else if (filterTab === 'inactive') {
      list = list.filter((m) => m.isActive === false);
    }

    if (!searchQuery.trim()) return list;
    const q = searchQuery.toLowerCase();
    return list.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        (m.location || '').toLowerCase().includes(q) ||
        (m.description || '').toLowerCase().includes(q) ||
        (m.contactName || '').toLowerCase().includes(q) ||
        (m.zoneSlot || '').toLowerCase().includes(q)
    );
  }, [markets, searchQuery, filterTab]);

  const marketCounts = useMemo(
    () => ({
      all: markets.length,
      market: markets.filter((m) => m.isActive !== false && (m.type === 'market' || !m.type))
        .length,
      consignment: markets.filter((m) => m.isActive !== false && m.type === 'consignment').length,
      inactive: markets.filter((m) => m.isActive === false).length,
    }),
    [markets]
  );

  const handleOpenAdd = useCallback(() => {
    setEditingMarket(null);
    setIsFormModalOpen(true);
  }, []);

  const handleOpenEdit = useCallback((market: Market) => {
    setEditingMarket(market);
    setIsFormModalOpen(true);
  }, []);

  const handleSaveMarket = useCallback(
    async (data: Omit<Market, 'id'>, editingId?: string) => {
      if (editingId) {
        await updateMarket(editingId, data);
      } else {
        await addMarket({
          id: crypto.randomUUID(),
          ...data,
        } as Market);
      }
      setIsFormModalOpen(false);
      setEditingMarket(null);
    },
    [addMarket, updateMarket]
  );

  const handleDeleteClick = useCallback((market: Market) => {
    setMarketToDelete(market);
    setIsDeleteModalOpen(true);
  }, []);

  const handleConfirmDelete = useCallback(async () => {
    if (!marketToDelete) return;
    setIsDeleting(true);
    try {
      await removeMarket(marketToDelete.id);
      if (detailMarket?.id === marketToDelete.id) {
        setDetailMarket(null);
      }
      setIsDeleteModalOpen(false);
      setMarketToDelete(null);
    } finally {
      setIsDeleting(false);
    }
  }, [marketToDelete, removeMarket, detailMarket]);

  // Keep detail modal synced with latest market record from store
  const activeDetailMarket = useMemo(() => {
    if (!detailMarket) return null;
    return markets.find((m) => m.id === detailMarket.id) ?? detailMarket;
  }, [detailMarket, markets]);

  return (
    <div className="min-h-full pb-20">
      {/* ======= HEADER ======= */}
      <header className="sticky top-[56px] z-30 border-b border-[#E7DDD1] bg-[#FFFBF5]/95 px-4 py-5 shadow-xs backdrop-blur-sm md:top-0 md:px-6">
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#B45309] text-white shadow-sm">
                <Store className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <h2 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-[#2C1E16]">
                  <span>จัดการตลาด</span>
                  <span className="rounded-full border border-[#DFC9B1] bg-[#F6EFE6] px-2.5 py-0.5 text-xs font-bold tabular-nums text-[#5E4033]">
                    {markets.length} แห่ง
                  </span>
                </h2>
                <p className="mt-0.5 text-xs text-[#6B5548]">
                  ข้อมูลตลาด ระยะทางไป-กลับ ประมาณการค่าน้ำมัน ค่าล็อก และผู้ดูแลหน้างาน
                </p>
              </div>
            </div>

            <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
              <div className="relative w-full sm:w-60">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#8C7568]"
                  size={16}
                  aria-hidden="true"
                />
                <input
                  type="text"
                  placeholder="ค้นหาชื่อตลาด ที่ตั้ง ผู้ดูแล..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full rounded-xl border border-[#DFD2C3] bg-white py-2.5 pl-9 pr-4 text-sm text-[#2C1E16] outline-none transition-colors focus:border-[#B45309] focus:ring-2 focus:ring-[#B45309]/20"
                />
              </div>

              <button
                type="button"
                onClick={handleOpenAdd}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#B45309] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#92400E] sm:w-auto"
              >
                <Plus size={18} aria-hidden="true" />
                <span>เพิ่มตลาดใหม่</span>
              </button>
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#EFE6DC] pt-4">
            <button
              type="button"
              onClick={() => setFilterTab('all')}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition-colors ${
                filterTab === 'all'
                  ? 'bg-[#2C1E16] text-white'
                  : 'border border-[#E7DDD1] bg-white text-[#5E4033] hover:bg-[#F6EFE6]'
              }`}
            >
              ทั้งหมด ({marketCounts.all})
            </button>
            <button
              type="button"
              onClick={() => setFilterTab('market')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition-colors ${
                filterTab === 'market'
                  ? 'bg-[#047857] text-white'
                  : 'border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] hover:bg-[#D1FAE5]'
              }`}
            >
              <span>ตลาดนัด</span>
              <span className="tabular-nums opacity-85">({marketCounts.market})</span>
            </button>
            <button
              type="button"
              onClick={() => setFilterTab('consignment')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition-colors ${
                filterTab === 'consignment'
                  ? 'bg-purple-700 text-white'
                  : 'border border-purple-200 bg-purple-50 text-purple-700 hover:bg-purple-100'
              }`}
            >
              <span>ฝากขาย / ส่งสาขา</span>
              <span className="tabular-nums opacity-85">({marketCounts.consignment})</span>
            </button>
            <button
              type="button"
              onClick={() => setFilterTab('inactive')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition-colors ${
                filterTab === 'inactive'
                  ? 'bg-[#B45309] text-white'
                  : 'border border-[#FDE68A] bg-[#FEF3C7] text-[#92400E] hover:bg-[#FDE68A]/70'
              }`}
            >
              <span>ปิดใช้งาน</span>
              <span className="tabular-nums opacity-85">({marketCounts.inactive})</span>
            </button>
          </div>
        </div>
      </header>

      {/* ======= MAIN CONTENT ======= */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        {filteredMarkets.length > 0 ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filteredMarkets.map((market) => (
              <MarketCard
                key={market.id}
                market={market}
                stats={
                  marketStats.get(market.id) || {
                    revenue: 0,
                    orders: 0,
                    lastSaleDate: null,
                  }
                }
                marketSchedules={marketSchedules}
                vehicleConfig={vehicleConfig}
                fuelPricePerLiter={resolvedFuelPrice.price}
                onViewDetail={setDetailMarket}
                onEdit={handleOpenEdit}
                onDelete={handleDeleteClick}
                onToggleActive={handleToggleActive}
                onToggleDay={handleToggleDay}
              />
            ))}

            {/* Add New Market Card (Semantic Button) */}
            <button
              type="button"
              onClick={handleOpenAdd}
              className="group flex min-h-[260px] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#DFC9B1] bg-[#FFFBF5] p-8 text-[#7D6658] transition-all hover:border-[#B45309] hover:bg-[#F6EFE6] hover:text-[#B45309]"
            >
              <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full border border-[#E7DDD1] bg-white transition-colors group-hover:border-[#B45309]/40">
                <Plus size={26} aria-hidden="true" />
              </div>
              <span className="text-sm font-bold text-[#2C1E16] group-hover:text-[#B45309]">
                เพิ่มตลาดใหม่
              </span>
              <span className="mt-1 text-xs">กดเพื่อเพิ่มช่องทางขายและรายละเอียดหน้างาน</span>
            </button>
          </div>
        ) : markets.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#DFC9B1] bg-[#FFFBF5] py-20 text-center">
            <div className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-2xl bg-[#F6EFE6] text-[#B45309]">
              <Store size={40} aria-hidden="true" />
            </div>
            <h3 className="mb-2 text-xl font-bold text-[#2C1E16]">ยังไม่มีตลาดในระบบ</h3>
            <p className="mb-6 text-sm text-[#6B5548]">
              เพิ่มช่องทางขายของคุณ เช่น ตลาดนัด หน้าร้าน หรือจุดฝากขาย
            </p>
            <button
              type="button"
              onClick={handleOpenAdd}
              className="inline-flex items-center gap-2 rounded-xl bg-[#B45309] px-7 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#92400E]"
            >
              <Plus size={18} aria-hidden="true" />
              <span>เพิ่มตลาดแรกของคุณ</span>
            </button>
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-[#DFC9B1] bg-[#FFFBF5] py-16 text-center text-[#7D6658]">
            <Search size={42} className="mx-auto mb-3 opacity-40" aria-hidden="true" />
            <p className="text-base font-bold text-[#2C1E16]">ไม่พบตลาดที่ค้นหา</p>
            <p className="mt-1 text-sm">ลองค้นหาด้วยคำอื่นหรือเปลี่ยนตัวกรอง</p>
          </div>
        )}
      </main>

      {/* ======= ADD / EDIT MODAL (Warm Bakery Native Dialog) ======= */}
      <MarketFormModal
        isOpen={isFormModalOpen}
        editingMarket={editingMarket}
        onClose={() => {
          setIsFormModalOpen(false);
          setEditingMarket(null);
        }}
        onSave={handleSaveMarket}
      />

      {/* ======= MARKET DETAIL MODAL (Warm Bakery Native Dialog) ======= */}
      <MarketDetailModal
        isOpen={Boolean(activeDetailMarket)}
        market={activeDetailMarket}
        marketSchedules={marketSchedules}
        stats={
          activeDetailMarket
            ? marketStats.get(activeDetailMarket.id) ?? null
            : null
        }
        vehicleConfig={vehicleConfig}
        fuelPricePerLiter={resolvedFuelPrice.price}
        onClose={() => setDetailMarket(null)}
        onEdit={(market) => {
          setDetailMarket(null);
          handleOpenEdit(market);
        }}
      />

      {/* ======= DELETE CONFIRMATION MODAL ======= */}
      <Modal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        title="⚠️ ยืนยันการลบตลาด"
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-red-200 bg-red-50 p-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-100">
                <AlertTriangle className="text-red-500" size={20} aria-hidden="true" />
              </div>
              <div>
                <p className="mb-1 font-medium text-stone-800">ต้องการลบตลาดนี้ใช่ไหม?</p>
                {marketToDelete && (
                  <div className="mt-2 flex items-center gap-3 rounded-lg bg-white p-3">
                    <div
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-white"
                      style={{ backgroundColor: marketToDelete.color || '#B45309' }}
                    >
                      <Store size={16} aria-hidden="true" />
                    </div>
                    <div>
                      <p className="font-bold text-stone-800">{marketToDelete.name}</p>
                      {marketToDelete.location && (
                        <p className="text-xs text-stone-500">{marketToDelete.location}</p>
                      )}
                    </div>
                  </div>
                )}
                <p className="mt-3 text-sm text-red-600">
                  ข้อมูลยอดขายเก่าจะยังคงอยู่ แต่ตลาดนี้จะไม่แสดงในรายการอีกต่อไป
                </p>
              </div>
            </div>
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setIsDeleteModalOpen(false)}
              disabled={isDeleting}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-stone-100 py-3 font-bold text-stone-800 transition-colors hover:bg-stone-200 disabled:opacity-50"
            >
              <X size={18} aria-hidden="true" />
              <span>ยกเลิก</span>
            </button>
            <button
              type="button"
              onClick={handleConfirmDelete}
              disabled={isDeleting}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-red-600 py-3 font-bold text-white transition-colors hover:bg-red-700 disabled:opacity-50"
            >
              <Trash2 size={18} aria-hidden="true" />
              <span>{isDeleting ? 'กำลังลบ...' : 'ยืนยันการลบ'}</span>
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
