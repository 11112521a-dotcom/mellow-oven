import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import {
  AlertCircle,
  Car,
  CheckCircle2,
  Fuel,
  Gauge,
  Loader2,
  RefreshCw,
  Save,
  Sparkles,
} from 'lucide-react';
import { useStore } from '@/src/store';
import type { FuelStationKey, FuelTypeKey, VehicleConfig } from '@/types';
import {
  FUEL_STATION_OPTIONS,
  FUEL_TYPE_OPTIONS,
  extractStationFuelPrice,
  fetchThaiOilPrices,
  getCachedThaiOilPrices,
  type ThaiOilPriceData,
} from '@/src/lib/finance/thaiOilPriceService';
import {
  calculateFuelCost,
  resolveFuelPriceForVehicle,
} from '@/src/lib/finance/fuelCalculator';

const DECIMAL_INPUT_PATTERN = /^\d*\.?\d*$/;
const SAMPLE_DISTANCE_KM = 40;

const PRICE_SOURCE_META = {
  custom: {
    label: 'ราคากำหนดเอง',
    className: 'border-[#FDE68A] bg-[#FEF3C7] text-[#92400E]',
  },
  api: {
    label: 'ราคาสด Thai Oil API',
    className: 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]',
  },
  cache: {
    label: 'ราคาแคชล่าสุด',
    className: 'border-[#E7DDD1] bg-[#F6EFE6] text-[#5E4033]',
  },
  fallback: {
    label: 'ราคาประมาณการสำรอง',
    className: 'border-[#E7DDD1] bg-[#F6EFE6] text-[#7D6658]',
  },
} as const;

export const VehicleFuelForm: React.FC = () => {
  const vehicleConfig = useStore((s) => s.vehicleConfig);
  const updateVehicleConfig = useStore((s) => s.updateVehicleConfig);

  const vehicleNameId = useId();
  const fuelStationId = useId();
  const fuelTypeId = useId();
  const kmPerLiterId = useId();
  const customPriceId = useId();

  const [vehicleName, setVehicleName] = useState(vehicleConfig.vehicleName || 'รถส่งขนม');
  const [fuelStation, setFuelStation] = useState<FuelStationKey>(
    vehicleConfig.fuelStation || 'ptt'
  );
  const [fuelType, setFuelType] = useState<FuelTypeKey>(
    vehicleConfig.fuelType || 'gasohol_95'
  );
  const [kmPerLiterText, setKmPerLiterText] = useState(
    vehicleConfig.kmPerLiter > 0 ? String(vehicleConfig.kmPerLiter) : '12'
  );
  const [customFuelPriceText, setCustomFuelPriceText] = useState(
    typeof vehicleConfig.customFuelPrice === 'number' && vehicleConfig.customFuelPrice > 0
      ? String(vehicleConfig.customFuelPrice)
      : ''
  );
  const [isFuelDeductionEnabled, setIsFuelDeductionEnabled] = useState(
    vehicleConfig.isFuelDeductionEnabled !== false
  );

  const [cachedOilData, setCachedOilData] = useState<ThaiOilPriceData | null>(() =>
    getCachedThaiOilPrices()
  );
  const [liveOilData, setLiveOilData] = useState<ThaiOilPriceData | null>(null);
  const [isFetchingOil, setIsFetchingOil] = useState(false);
  const [oilFetchFailed, setOilFetchFailed] = useState(false);

  const [isSaving, setIsSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Sync local fields when store's vehicleConfig hydrates from Supabase
  useEffect(() => {
    setVehicleName(vehicleConfig.vehicleName || 'รถส่งขนม');
    setFuelStation(vehicleConfig.fuelStation || 'ptt');
    setFuelType(vehicleConfig.fuelType || 'gasohol_95');
    setKmPerLiterText(
      vehicleConfig.kmPerLiter > 0 ? String(vehicleConfig.kmPerLiter) : ''
    );
    setCustomFuelPriceText(
      typeof vehicleConfig.customFuelPrice === 'number' &&
        vehicleConfig.customFuelPrice > 0
        ? String(vehicleConfig.customFuelPrice)
        : ''
    );
    setIsFuelDeductionEnabled(vehicleConfig.isFuelDeductionEnabled !== false);
  }, [vehicleConfig]);

  const loadOilPrices = useCallback(async (forceRefresh: boolean) => {
    setIsFetchingOil(true);
    setOilFetchFailed(false);
    try {
      const data = await fetchThaiOilPrices(forceRefresh);
      if (data) {
        setLiveOilData(data);
        setCachedOilData(data);
      } else {
        setOilFetchFailed(true);
        setCachedOilData(getCachedThaiOilPrices());
      }
    } catch {
      setOilFetchFailed(true);
      setCachedOilData(getCachedThaiOilPrices());
    } finally {
      setIsFetchingOil(false);
    }
  }, []);

  useEffect(() => {
    void loadOilPrices(false);
  }, [loadOilPrices]);

  const parsedKmPerLiter = useMemo(() => {
    const val = Number.parseFloat(kmPerLiterText.trim());
    return Number.isFinite(val) && val > 0 ? val : 0;
  }, [kmPerLiterText]);

  const parsedCustomPrice = useMemo(() => {
    const trimmed = customFuelPriceText.trim();
    if (!trimmed) return null;
    const val = Number.parseFloat(trimmed);
    return Number.isFinite(val) && val > 0 ? val : null;
  }, [customFuelPriceText]);

  const draftVehicle: VehicleConfig = useMemo(
    () => ({
      ...vehicleConfig,
      vehicleName: vehicleName.trim() || 'รถส่งขนม',
      fuelStation,
      fuelType,
      kmPerLiter: parsedKmPerLiter > 0 ? parsedKmPerLiter : 12,
      customFuelPrice: parsedCustomPrice,
      isFuelDeductionEnabled,
    }),
    [
      vehicleConfig,
      vehicleName,
      fuelStation,
      fuelType,
      parsedKmPerLiter,
      parsedCustomPrice,
      isFuelDeductionEnabled,
    ]
  );

  const liveStationPrice = useMemo(() => {
    const sourceData = liveOilData ?? cachedOilData;
    if (!sourceData) return null;
    return extractStationFuelPrice(sourceData, fuelStation, fuelType);
  }, [liveOilData, cachedOilData, fuelStation, fuelType]);

  const resolvedPrice = useMemo(
    () => resolveFuelPriceForVehicle(draftVehicle, liveOilData, cachedOilData),
    [draftVehicle, liveOilData, cachedOilData]
  );

  const samplePreview = useMemo(
    () =>
      calculateFuelCost(
        SAMPLE_DISTANCE_KM,
        parsedKmPerLiter,
        resolvedPrice.price
      ),
    [parsedKmPerLiter, resolvedPrice.price]
  );

  const handleDecimalChange =
    (setter: React.Dispatch<React.SetStateAction<string>>) =>
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const raw = e.target.value.replace(/,/g, '');
      if (raw !== '' && !DECIMAL_INPUT_PATTERN.test(raw)) return;
      setter(raw);
    };

  const handleKmBlur = () => {
    const trimmed = kmPerLiterText.trim();
    if (trimmed === '' || trimmed === '.') return;
    const parsed = Number.parseFloat(trimmed);
    if (Number.isFinite(parsed) && parsed > 0) {
      setKmPerLiterText(String(parsed));
    }
  };

  const handleCustomPriceBlur = () => {
    const trimmed = customFuelPriceText.trim();
    if (trimmed === '' || trimmed === '.') {
      setCustomFuelPriceText('');
      return;
    }
    const parsed = Number.parseFloat(trimmed);
    if (Number.isFinite(parsed) && parsed > 0) {
      setCustomFuelPriceText(String(parsed));
    } else {
      setCustomFuelPriceText('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    if (parsedKmPerLiter <= 0) {
      setStatusMessage({
        type: 'error',
        text: 'กรุณาระบุอัตรากินน้ำมันมากกว่า 0 กม./ลิตร',
      });
      return;
    }

    setIsSaving(true);
    setStatusMessage(null);

    try {
      await updateVehicleConfig({
        vehicleName: vehicleName.trim() || 'รถส่งขนม',
        fuelStation,
        fuelType,
        kmPerLiter: parsedKmPerLiter,
        customFuelPrice: parsedCustomPrice,
        isFuelDeductionEnabled,
      });
      setStatusMessage({
        type: 'success',
        text: 'บันทึกข้อมูลรถและการคำนวณค่าน้ำมันเรียบร้อยแล้ว',
      });
      setTimeout(() => {
        setStatusMessage((prev) => (prev?.type === 'success' ? null : prev));
      }, 3500);
    } catch (error) {
      console.error('Failed to save vehicle config:', error);
      setStatusMessage({
        type: 'error',
        text: 'ไม่สามารถบันทึกข้อมูลรถได้ กรุณาลองใหม่อีกครั้ง',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const selectedStationLabel =
    FUEL_STATION_OPTIONS.find((s) => s.key === fuelStation)?.shortLabel ?? fuelStation;
  const selectedFuelLabel =
    FUEL_TYPE_OPTIONS.find((f) => f.key === fuelType)?.label ?? fuelType;
  const sourceBadge = PRICE_SOURCE_META[resolvedPrice.source];

  return (
    <form onSubmit={handleSubmit} className="mx-auto max-w-4xl">
      <section
        aria-label="ตั้งค่ารถและการคำนวณค่าน้ำมัน"
        className="overflow-hidden rounded-2xl border border-[#E7DDD1] bg-[#FFFBF5] text-[#2C1E16] shadow-xs"
      >
        {/* Header */}
        <div className="flex flex-col gap-3 border-b border-[#E7DDD1] px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#F3D9A4] bg-[#FEF3C7] text-[#B45309]">
              <Car className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-[#2C1E16]">
                รถขนส่ง & ค่าน้ำมันไป-กลับตลาด
              </h3>
              <p className="mt-0.5 text-sm text-[#6B5548]">
                ตั้งค่ารถ 1 คันเพื่อคำนวณค่าน้ำมันต่อทริปและหักอัตโนมัติในหน้าแบ่งกำไร
              </p>
            </div>
          </div>

          {/* Default Auto-Deduction Switch */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E7DDD1] bg-[#F6EFE6] px-3.5 py-2.5 sm:justify-end">
            <span className="text-xs font-semibold text-[#5E4033]">
              เปิดหักค่าน้ำมันอัตโนมัติ
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={isFuelDeductionEnabled}
              aria-label="เปิดหรือปิดการหักค่าน้ำมันอัตโนมัติ"
              onClick={() => setIsFuelDeductionEnabled((prev) => !prev)}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] ${
                isFuelDeductionEnabled ? 'bg-[#047857]' : 'bg-[#D6C7B6]'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 rounded-full bg-[#FFFBF5] shadow-xs transition-transform ${
                  isFuelDeductionEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="space-y-6 p-5 sm:p-6">
          {statusMessage && (
            <div
              role="status"
              className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium ${
                statusMessage.type === 'success'
                  ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]'
                  : 'border-[#FECDD3] bg-[#FFF1F2] text-[#9F1239]'
              }`}
            >
              {statusMessage.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>{statusMessage.text}</span>
            </div>
          )}

          {/* Vehicle Inputs Grid */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Vehicle Name */}
            <div className="sm:col-span-2">
              <label
                htmlFor={vehicleNameId}
                className="mb-1.5 block text-sm font-semibold text-[#5E4033]"
              >
                ชื่อรถที่ใช้ขนขนม
              </label>
              <input
                id={vehicleNameId}
                type="text"
                value={vehicleName}
                onChange={(e) => setVehicleName(e.target.value)}
                placeholder="เช่น รถส่งขนม, Toyota Yaris, กระบะร้าน"
                className="min-h-[44px] w-full rounded-xl border border-[#E7DDD1] bg-white px-3.5 py-2.5 text-sm font-medium text-[#2C1E16] placeholder:text-[#A38F82] focus:border-[#B45309] focus:ring-2 focus:ring-[#B45309]/20 focus:outline-none"
              />
            </div>

            {/* Fuel Station */}
            <div>
              <label
                htmlFor={fuelStationId}
                className="mb-1.5 block text-sm font-semibold text-[#5E4033]"
              >
                แบรนด์ปั๊มน้ำมันประจำ
              </label>
              <select
                id={fuelStationId}
                value={fuelStation}
                onChange={(e) => setFuelStation(e.target.value as FuelStationKey)}
                className="min-h-[44px] w-full cursor-pointer rounded-xl border border-[#E7DDD1] bg-white px-3.5 py-2.5 text-sm font-medium text-[#2C1E16] focus:border-[#B45309] focus:ring-2 focus:ring-[#B45309]/20 focus:outline-none"
              >
                {FUEL_STATION_OPTIONS.map((station) => (
                  <option key={station.key} value={station.key}>
                    {station.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Fuel Type */}
            <div>
              <label
                htmlFor={fuelTypeId}
                className="mb-1.5 block text-sm font-semibold text-[#5E4033]"
              >
                ชนิดน้ำมันที่เติม
              </label>
              <select
                id={fuelTypeId}
                value={fuelType}
                onChange={(e) => setFuelType(e.target.value as FuelTypeKey)}
                className="min-h-[44px] w-full cursor-pointer rounded-xl border border-[#E7DDD1] bg-white px-3.5 py-2.5 text-sm font-medium text-[#2C1E16] focus:border-[#B45309] focus:ring-2 focus:ring-[#B45309]/20 focus:outline-none"
              >
                {FUEL_TYPE_OPTIONS.map((fuel) => (
                  <option key={fuel.key} value={fuel.key}>
                    {fuel.label}
                  </option>
                ))}
              </select>
            </div>

            {/* kmPerLiter (No Sticky Zero) */}
            <div>
              <label
                htmlFor={kmPerLiterId}
                className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-[#5E4033]"
              >
                <Gauge className="h-4 w-4 text-[#B45309]" aria-hidden="true" />
                <span>อัตราสิ้นเปลืองน้ำมัน (กม./ลิตร)</span>
              </label>
              <div className="relative flex min-h-[44px] items-center rounded-xl border border-[#E7DDD1] bg-white focus-within:border-[#B45309] focus-within:ring-2 focus-within:ring-[#B45309]/20">
                <input
                  id={kmPerLiterId}
                  type="text"
                  inputMode="decimal"
                  value={kmPerLiterText}
                  onChange={handleDecimalChange(setKmPerLiterText)}
                  onBlur={handleKmBlur}
                  placeholder="เช่น 12"
                  className="w-full bg-transparent py-2.5 pl-3.5 pr-16 text-sm font-semibold tabular-nums text-[#2C1E16] placeholder:font-normal placeholder:text-[#A38F82] focus:outline-none"
                />
                <span className="pointer-events-none absolute right-3.5 text-xs font-medium text-[#7D6658]">
                  กม./ลิตร
                </span>
              </div>
              <p className="mt-1 text-xs text-[#7D6658]">
                รถเก๋งทั่วไป ~12–15 กม./ลิตร • รถกระบะบรรทุก ~9–11 กม./ลิตร
              </p>
            </div>

            {/* Custom Fuel Price Override (No Sticky Zero) */}
            <div>
              <label
                htmlFor={customPriceId}
                className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-[#5E4033]"
              >
                <Fuel className="h-4 w-4 text-[#B45309]" aria-hidden="true" />
                <span>กำหนดราคาน้ำมันเอง (ไม่บังคับ)</span>
              </label>
              <div className="relative flex min-h-[44px] items-center rounded-xl border border-[#E7DDD1] bg-white focus-within:border-[#B45309] focus-within:ring-2 focus-within:ring-[#B45309]/20">
                <input
                  id={customPriceId}
                  type="text"
                  inputMode="decimal"
                  value={customFuelPriceText}
                  onChange={handleDecimalChange(setCustomFuelPriceText)}
                  onBlur={handleCustomPriceBlur}
                  placeholder="เว้นว่างเพื่อใช้ราคาสดอัตโนมัติ"
                  className="w-full bg-transparent py-2.5 pl-3.5 pr-16 text-sm font-semibold tabular-nums text-[#2C1E16] placeholder:font-normal placeholder:text-[#A38F82] focus:outline-none"
                />
                <span className="pointer-events-none absolute right-3.5 text-xs font-medium text-[#7D6658]">
                  บาท/ลิตร
                </span>
              </div>
              <p className="mt-1 text-xs text-[#7D6658]">
                หากเว้นว่าง ระบบจะดึงราคาน้ำมันรายวันจากปั๊มที่เลือกให้อัตโนมัติ
              </p>
            </div>
          </div>

          {/* Live Oil Price & Instant Cost Preview Ledger Card */}
          <div className="rounded-2xl border border-[#E7DDD1] bg-[#F6EFE6] p-4 sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-[#6B5548]">
                    ราคาน้ำมันที่ใช้คำนวณตอนนี้
                  </span>
                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${sourceBadge.className}`}
                  >
                    {sourceBadge.label}
                  </span>
                </div>

                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="text-2xl font-bold tabular-nums text-[#2C1E16]">
                    ฿{resolvedPrice.price.toFixed(2)}
                  </span>
                  <span className="text-sm font-medium text-[#6B5548]">
                    / ลิตร ({selectedStationLabel} • {selectedFuelLabel})
                  </span>
                </div>

                <p className="text-xs text-[#7D6658]">
                  {liveStationPrice !== null ? (
                    <>
                      ราคาประกาศปั๊ม {selectedStationLabel}:{' '}
                      <span className="font-semibold tabular-nums text-[#5E4033]">
                        ฿{liveStationPrice.toFixed(2)}/ลิตร
                      </span>
                      {resolvedPrice.dateLabel ? ` (${resolvedPrice.dateLabel})` : ''}
                    </>
                  ) : oilFetchFailed ? (
                    'ไม่สามารถเชื่อมต่อ Thai Oil API ได้ชั่วคราว — ใช้ราคาสำรองคำนวณแทน'
                  ) : (
                    'กำลังตรวจสอบราคาน้ำมันล่าสุด...'
                  )}
                </p>
              </div>

              <button
                type="button"
                onClick={() => void loadOilPrices(true)}
                disabled={isFetchingOil}
                className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 self-start rounded-xl border border-[#DFC9B1] bg-[#FFFBF5] px-3.5 py-2 text-xs font-semibold text-[#5E4033] transition-colors hover:bg-[#EFE4D6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 text-[#B45309] ${
                    isFetchingOil ? 'animate-spin' : ''
                  }`}
                  aria-hidden="true"
                />
                <span>{isFetchingOil ? 'กำลังดึงราคา...' : 'รีเฟรชราคาน้ำมัน'}</span>
              </button>
            </div>

            {/* Instant 40 km Sample Calculation */}
            <div className="mt-4 flex flex-col gap-1 rounded-xl border border-[#E7DDD1] bg-[#FFFBF5] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2 text-sm font-medium text-[#5E4033]">
                <Sparkles
                  className="h-4 w-4 shrink-0 text-[#B45309]"
                  aria-hidden="true"
                />
                <span>
                  วิ่งไป-กลับ {SAMPLE_DISTANCE_KM} กม. ≈{' '}
                  <strong className="text-base font-bold tabular-nums text-[#047857]">
                    ฿{samplePreview.roundedCost.toLocaleString('th-TH')}
                  </strong>
                </span>
              </div>
              <span className="text-xs tabular-nums text-[#7D6658]">
                {parsedKmPerLiter > 0
                  ? `ใช้น้ำมันประมาณ ${samplePreview.liters.toFixed(2)} ลิตร (คิดจริง ฿${samplePreview.exactCost.toFixed(2)})`
                  : 'กรอก กม./ลิตร เพื่อดูตัวอย่างค่าน้ำมัน'}
              </span>
            </div>
          </div>

          {/* Save Button Row */}
          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#B45309] px-6 py-2.5 text-sm font-semibold text-[#FFFBF5] transition-colors hover:bg-[#92400E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
            >
              {isSaving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>กำลังบันทึก...</span>
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" aria-hidden="true" />
                  <span>บันทึกตั้งค่ารถและค่าน้ำมัน</span>
                </>
              )}
            </button>
          </div>
        </div>
      </section>
    </form>
  );
};
