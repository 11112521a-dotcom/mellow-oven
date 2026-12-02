import React, { useEffect, useId, useMemo, useRef } from 'react';
import {
  CalendarDays,
  Clock,
  Coins,
  ExternalLink,
  Fuel,
  MapPin,
  Navigation,
  Pencil,
  Phone,
  StickyNote,
  Store,
  User,
  X,
} from 'lucide-react';
import { useStore } from '@/src/store';
import type { Market, MarketSchedule, VehicleConfig } from '@/types';
import {
  calculateFuelCost,
  resolveFuelPriceForVehicle,
} from '@/src/lib/finance/fuelCalculator';
import { getCachedThaiOilPrices } from '@/src/lib/finance/thaiOilPriceService';

export interface MarketDetailModalProps {
  isOpen: boolean;
  market: Market | null;
  marketSchedules?: MarketSchedule[];
  stats?: { revenue: number; orders: number; lastSaleDate: string | null } | null;
  vehicleConfig?: VehicleConfig | null;
  fuelPricePerLiter?: number | null;
  onClose: () => void;
  onEdit?: (market: Market) => void;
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

export const MarketDetailModal: React.FC<MarketDetailModalProps> = ({
  isOpen,
  market,
  marketSchedules = [],
  stats,
  vehicleConfig: vehicleConfigProp,
  fuelPricePerLiter,
  onClose,
  onEdit,
}) => {
  const storeVehicleConfig = useStore((s) => s.vehicleConfig);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  const effectiveVehicle = vehicleConfigProp ?? storeVehicleConfig;

  const effectiveFuelPrice = useMemo(() => {
    if (
      typeof fuelPricePerLiter === 'number' &&
      Number.isFinite(fuelPricePerLiter) &&
      fuelPricePerLiter > 0
    ) {
      return fuelPricePerLiter;
    }
    const cached = getCachedThaiOilPrices();
    return resolveFuelPriceForVehicle(effectiveVehicle, null, cached).price;
  }, [fuelPricePerLiter, effectiveVehicle]);

  const tripFuelEstimate = useMemo(() => {
    const distance = market?.roundTripDistanceKm ?? 0;
    if (distance <= 0) return null;
    return calculateFuelCost(
      distance,
      effectiveVehicle.kmPerLiter,
      effectiveFuelPrice
    );
  }, [market?.roundTripDistanceKm, effectiveVehicle.kmPerLiter, effectiveFuelPrice]);

  // Native <dialog> open/close lifecycle
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && market) {
      if (!dialog.open) {
        dialog.showModal();
      }
      requestAnimationFrame(() => {
        closeBtnRef.current?.focus();
      });
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen, market]);

  const handleDialogCancel = (e: React.SyntheticEvent<HTMLDialogElement, Event>) => {
    e.preventDefault();
    onClose();
  };

  // Safari-safe backdrop light-dismiss
  const handleDialogClick = (e: React.MouseEvent<HTMLDialogElement>) => {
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

  const accentColor = market?.color || '#B45309';
  const isConsignment = market?.type === 'consignment';
  const isMarketActive = market?.isActive !== false;
  const phoneHref = sanitizePhoneHref(market?.contactPhone);
  const mapsHref = sanitizeMapsHref(market?.googleMapsUrl);
  const operatingHours = formatOperatingHours(market?.openTime, market?.closeTime);

  const activeDayNumbers = useMemo(() => {
    if (!market) return new Set<number>();
    return new Set(
      marketSchedules
        .filter((s) => s.marketId === market.id && s.isActive)
        .map((s) => s.dayOfWeek)
    );
  }, [market, marketSchedules]);

  const avgRevenuePerOrder =
    stats && stats.orders > 0 ? Math.round(stats.revenue / stats.orders) : 0;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={handleDialogCancel}
      onClick={handleDialogClick}
      className="bakery-dialog w-full max-w-xl"
    >
      {market && (
        <div className="flex max-h-[calc(100dvh-2rem)] flex-col">
          {/* Subtle Top Accent Rule */}
          <div
            aria-hidden="true"
            className="h-1.5 w-full shrink-0"
            style={{ backgroundColor: isMarketActive ? accentColor : '#A8A29E' }}
          />

          {/* Sticky Header */}
          <div className="flex items-start justify-between gap-3 border-b border-[#E7DDD1] bg-[#FFFBF5] px-5 py-4 sm:px-6">
            <div className="flex min-w-0 items-start gap-3">
              <div
                aria-hidden="true"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white shadow-xs"
                style={{ backgroundColor: isMarketActive ? accentColor : '#A8A29E' }}
              >
                <Store className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                      isConsignment
                        ? 'border-[#DDD6FE] bg-[#F5F3FF] text-[#6D28D9]'
                        : 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]'
                    }`}
                  >
                    {isConsignment ? 'ฝากขาย / ส่งสาขา' : 'ตลาดนัด'}
                  </span>

                  {!isMarketActive && (
                    <span className="inline-flex items-center rounded-full border border-[#E7DDD1] bg-[#F6EFE6] px-2 py-0.5 text-[11px] font-semibold text-[#7D6658]">
                      ปิดใช้งาน
                    </span>
                  )}
                </div>

                <h2
                  id={titleId}
                  className="mt-1 text-lg font-bold leading-snug text-[#2C1E16]"
                >
                  {market.name}
                </h2>

                {market.location && (
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-[#6B5548]">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-[#B45309]" aria-hidden="true" />
                    <span>{market.location}</span>
                  </p>
                )}
              </div>
            </div>

            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label="ปิดหน้าต่างรายละเอียดตลาด"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-transparent text-[#7D6658] transition-colors hover:border-[#E7DDD1] hover:bg-[#F6EFE6] hover:text-[#2C1E16] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309]"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          {/* Scrollable Content */}
          <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
            {/* Quick Field Action Buttons */}
            {(phoneHref || mapsHref) && (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {phoneHref && (
                  <a
                    href={phoneHref}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-2.5 text-sm font-semibold text-[#047857] transition-colors hover:bg-[#D1FAE5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#047857]"
                  >
                    <Phone className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>โทรหาคนดูแล</span>
                    <span className="tabular-nums opacity-85">
                      ({market.contactPhone})
                    </span>
                  </a>
                )}

                {mapsHref && (
                  <a
                    href={mapsHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#F3D9A4] bg-[#FEF3C7] px-4 py-2.5 text-sm font-semibold text-[#92400E] transition-colors hover:bg-[#FDE68A]/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309]"
                  >
                    <Navigation className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>เปิด Google Maps นำทาง</span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  </a>
                )}
              </div>
            )}

            {/* Operational Metrics Grid */}
            <div className="grid grid-cols-2 gap-3">
              {/* Distance & Fuel Estimate */}
              <div className="col-span-2 rounded-2xl border border-[#E7DDD1] bg-[#F6EFE6] p-4 sm:col-span-1">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#6B5548]">
                  <Fuel className="h-3.5 w-3.5 text-[#B45309]" aria-hidden="true" />
                  <span>ระยะทาง & ค่าน้ำมัน/ทริป</span>
                </div>

                {market.roundTripDistanceKm && market.roundTripDistanceKm > 0 ? (
                  <div className="mt-2">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="text-xl font-bold tabular-nums text-[#2C1E16]">
                        {market.roundTripDistanceKm.toLocaleString('th-TH')} กม.
                      </span>
                      {tripFuelEstimate && (
                        <span className="text-sm font-bold tabular-nums text-[#047857]">
                          ≈ ฿{tripFuelEstimate.roundedCost.toLocaleString('th-TH')}
                        </span>
                      )}
                    </div>
                    {tripFuelEstimate && (
                      <p className="mt-1 text-xs tabular-nums text-[#7D6658]">
                        ใช้น้ำมัน ~{tripFuelEstimate.liters.toFixed(2)} ลิตร (฿
                        {effectiveFuelPrice.toFixed(2)}/ลิตร)
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="mt-2 text-sm font-medium text-[#9A8577]">
                    ยังไม่ระบุระยะทางไป-กลับ
                  </p>
                )}
              </div>

              {/* Stall Fee */}
              <div className="col-span-2 rounded-2xl border border-[#E7DDD1] bg-[#F6EFE6] p-4 sm:col-span-1">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#6B5548]">
                  <Coins className="h-3.5 w-3.5 text-[#B45309]" aria-hidden="true" />
                  <span>ค่าเช่าที่ / ค่าล็อก</span>
                </div>
                {market.stallFee && market.stallFee > 0 ? (
                  <div className="mt-2">
                    <p className="text-xl font-bold tabular-nums text-[#2C1E16]">
                      ฿{market.stallFee.toLocaleString('th-TH')}
                      <span className="ml-1 text-xs font-medium text-[#6B5548]">
                        / วัน
                      </span>
                    </p>
                  </div>
                ) : (
                  <p className="mt-2 text-sm font-medium text-[#9A8577]">
                    ยังไม่ระบุค่าล็อก
                  </p>
                )}
              </div>

              {/* Operating Hours */}
              <div className="rounded-xl border border-[#E7DDD1] bg-white p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#6B5548]">
                  <Clock className="h-3.5 w-3.5 text-[#B45309]" aria-hidden="true" />
                  <span>เวลาเปิด-ปิด</span>
                </div>
                <p
                  className={`mt-1.5 text-sm font-semibold tabular-nums ${
                    operatingHours ? 'text-[#2C1E16]' : 'text-[#9A8577]'
                  }`}
                >
                  {operatingHours || 'ยังไม่ระบุ'}
                </p>
              </div>

              {/* Zone / Slot */}
              <div className="rounded-xl border border-[#E7DDD1] bg-white p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#6B5548]">
                  <MapPin className="h-3.5 w-3.5 text-[#B45309]" aria-hidden="true" />
                  <span>โซน / ล็อก</span>
                </div>
                <p
                  className={`mt-1.5 text-sm font-semibold ${
                    market.zoneSlot ? 'text-[#2C1E16]' : 'text-[#9A8577]'
                  }`}
                >
                  {market.zoneSlot || 'ยังไม่ระบุ'}
                </p>
              </div>
            </div>

            {/* Field Contact Card */}
            {(market.contactName || market.contactPhone) && (
              <div className="rounded-xl border border-[#E7DDD1] bg-white p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#6B5548]">
                  <User className="h-3.5 w-3.5 text-[#B45309]" aria-hidden="true" />
                  <span>ผู้ดูแลหน้างาน</span>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-[#2C1E16]">
                    {market.contactName || 'ไม่ระบุชื่อ'}
                  </p>
                  {market.contactPhone && (
                    <span className="text-sm font-medium tabular-nums text-[#5E4033]">
                      {market.contactPhone}
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Schedule Days */}
            {marketSchedules.length > 0 && (
              <div className="rounded-xl border border-[#E7DDD1] bg-white p-4">
                <div className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-[#6B5548]">
                  <CalendarDays
                    className="h-3.5 w-3.5 text-[#B45309]"
                    aria-hidden="true"
                  />
                  <span>วันเปิดขายประจำสัปดาห์</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {WEEKDAY_ITEMS.map((day) => {
                    const active = activeDayNumbers.has(day.num);
                    return (
                      <span
                        key={day.num}
                        title={day.name}
                        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border text-xs font-bold ${
                          active
                            ? 'border-[#B45309] bg-[#B45309] text-[#FFFBF5]'
                            : 'border-[#E7DDD1] bg-[#F6EFE6] text-[#B3A195]'
                        }`}
                      >
                        {day.label}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Field Notes & Description */}
            {(market.fieldNotes || market.description) && (
              <div className="space-y-3">
                {market.fieldNotes && (
                  <div className="rounded-xl border border-[#F3D9A4] bg-[#FEF9EC] p-4">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#92400E]">
                      <StickyNote className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>หมายเหตุหน้างาน</span>
                    </div>
                    <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-[#5E4033]">
                      {market.fieldNotes}
                    </p>
                  </div>
                )}

                {market.description && (
                  <div className="rounded-xl border border-[#E7DDD1] bg-[#F6EFE6]/70 p-4">
                    <p className="text-xs font-semibold text-[#6B5548]">
                      รายละเอียดเพิ่มเติม
                    </p>
                    <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-[#5E4033]">
                      {market.description}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Optional Sales Summary Strip */}
            {stats && stats.orders > 0 && (
              <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#E7DDD1] bg-[#F6EFE6] p-3.5 text-center">
                <div>
                  <p className="text-[11px] font-medium text-[#7D6658]">
                    ยอดขายสะสม
                  </p>
                  <p className="mt-0.5 text-sm font-bold tabular-nums text-[#2C1E16]">
                    ฿{Math.round(stats.revenue).toLocaleString('th-TH')}
                  </p>
                </div>
                <div className="border-x border-[#E7DDD1]">
                  <p className="text-[11px] font-medium text-[#7D6658]">
                    เฉลี่ยต่อรอบ
                  </p>
                  <p className="mt-0.5 text-sm font-bold tabular-nums text-[#047857]">
                    ฿{avgRevenuePerOrder.toLocaleString('th-TH')}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-[#7D6658]">
                    ออกขายแล้ว
                  </p>
                  <p className="mt-0.5 text-sm font-bold tabular-nums text-[#2C1E16]">
                    {stats.orders.toLocaleString('th-TH')} วัน
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Sticky Footer */}
          <div className="flex flex-col-reverse gap-2.5 border-t border-[#E7DDD1] bg-[#FFFBF5] px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-[#E7DDD1] bg-[#F6EFE6] px-5 py-2 text-sm font-semibold text-[#5E4033] transition-colors hover:bg-[#EFE4D6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309]"
            >
              ปิดหน้าต่าง
            </button>

            {onEdit && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit(market);
                }}
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#B45309] px-5 py-2 text-sm font-semibold text-[#FFFBF5] transition-colors hover:bg-[#92400E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309]"
              >
                <Pencil className="h-4 w-4" aria-hidden="true" />
                <span>แก้ไขข้อมูลตลาด</span>
              </button>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
};
