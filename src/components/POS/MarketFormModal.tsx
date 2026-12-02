import React, { useEffect, useId, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Clock,
  Coins,
  Link2,
  Loader2,
  MapPin,
  Navigation,
  Palette,
  Phone,
  StickyNote,
  Store,
  User,
  X,
} from 'lucide-react';
import type { Market } from '@/types';

export interface MarketFormModalProps {
  isOpen: boolean;
  editingMarket?: Market | null;
  onClose: () => void;
  onSave: (data: Omit<Market, 'id'>, editingId?: string) => Promise<void> | void;
}

export const MARKET_COLOR_OPTIONS = [
  { color: '#C45A64', name: 'ชมพูอ่อน' },
  { color: '#C26B66', name: 'ชมพูพาสเทล' },
  { color: '#A94E54', name: 'โรสพาสเทล' },
  { color: '#9A4840', name: 'ชมพูเข้ม' },
  { color: '#C48B5E', name: 'พีชพาสเทล' },
  { color: '#C99658', name: 'ส้มอ่อน' },
  { color: '#C7A855', name: 'เหลืองอ่อน' },
  { color: '#C5A038', name: 'เลมอน' },
  { color: '#5BA675', name: 'เขียวมิ้นต์' },
  { color: '#3BA75E', name: 'เขียวพาสเทล' },
  { color: '#389F7D', name: 'เทอควอยซ์' },
  { color: '#3E9555', name: 'เขียวอ่อน' },
  { color: '#3E84AF', name: 'ฟ้าอ่อน' },
  { color: '#38759B', name: 'สกายบลู' },
  { color: '#3E8D9B', name: 'ฟ้าพาสเทล' },
  { color: '#1D70A8', name: 'เบบี้บลู' },
  { color: '#7E5596', name: 'ม่วงอ่อน' },
  { color: '#76498E', name: 'ลาเวนเดอร์' },
  { color: '#60307E', name: 'ม่วงพาสเทล' },
  { color: '#BE729B', name: 'ชมพูม่วง' },
  { color: '#7E5353', name: 'ดัสตี้โรส' },
  { color: '#736353', name: 'เบจ' },
  { color: '#3E6483', name: 'เกรย์บลู' },
  { color: '#7F6D59', name: 'แทนอ่อน' },
] as const;

const DECIMAL_INPUT_PATTERN = /^\d*\.?\d*$/;

function parseOptionalNonNegativeNumber(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '.') return 0;
  const parsed = Number.parseFloat(trimmed);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export const MarketFormModal: React.FC<MarketFormModalProps> = ({
  isOpen,
  editingMarket,
  onClose,
  onSave,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  const titleId = useId();
  const nameId = useId();
  const locationId = useId();
  const descId = useId();
  const distanceId = useId();
  const stallFeeId = useId();
  const mapsUrlId = useId();
  const openTimeId = useId();
  const closeTimeId = useId();
  const contactNameId = useId();
  const contactPhoneId = useId();
  const zoneSlotId = useId();
  const fieldNotesId = useId();

  // Section 1: General Info
  const [name, setName] = useState('');
  const [marketType, setMarketType] = useState<'market' | 'consignment'>('market');
  const [isActive, setIsActive] = useState(true);
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState('#B45309');

  // Section 2: Travel & Stall Fee (String drafts — zero Sticky Zero)
  const [roundTripDistanceText, setRoundTripDistanceText] = useState('');
  const [stallFeeText, setStallFeeText] = useState('');
  const [googleMapsUrl, setGoogleMapsUrl] = useState('');

  // Section 3: Hours & Field Contact
  const [openTime, setOpenTime] = useState('');
  const [closeTime, setCloseTime] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [zoneSlot, setZoneSlot] = useState('');
  const [fieldNotes, setFieldNotes] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Hydrate fields whenever modal opens or editingMarket changes
  useEffect(() => {
    if (!isOpen) return;

    setErrorMessage(null);
    setIsSubmitting(false);

    if (editingMarket) {
      setName(editingMarket.name || '');
      setMarketType(editingMarket.type === 'consignment' ? 'consignment' : 'market');
      setIsActive(editingMarket.isActive !== false);
      setLocation(editingMarket.location || '');
      setDescription(editingMarket.description || '');
      setColor(editingMarket.color || '#C48B5E');

      setRoundTripDistanceText(
        typeof editingMarket.roundTripDistanceKm === 'number' &&
          editingMarket.roundTripDistanceKm > 0
          ? String(editingMarket.roundTripDistanceKm)
          : ''
      );
      setStallFeeText(
        typeof editingMarket.stallFee === 'number' && editingMarket.stallFee > 0
          ? String(editingMarket.stallFee)
          : ''
      );
      setGoogleMapsUrl(editingMarket.googleMapsUrl || '');

      setOpenTime(editingMarket.openTime || '');
      setCloseTime(editingMarket.closeTime || '');
      setContactName(editingMarket.contactName || '');
      setContactPhone(editingMarket.contactPhone || '');
      setZoneSlot(editingMarket.zoneSlot || '');
      setFieldNotes(editingMarket.fieldNotes || '');
    } else {
      setName('');
      setMarketType('market');
      setIsActive(true);
      setLocation('');
      setDescription('');
      setColor('#C48B5E');

      setRoundTripDistanceText('');
      setStallFeeText('');
      setGoogleMapsUrl('');

      setOpenTime('');
      setCloseTime('');
      setContactName('');
      setContactPhone('');
      setZoneSlot('');
      setFieldNotes('');
    }
  }, [isOpen, editingMarket]);

  // Native <dialog> open/close lifecycle + initial focus
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
      requestAnimationFrame(() => {
        nameInputRef.current?.focus();
      });
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  const handleDialogCancel = (e: React.SyntheticEvent<HTMLDialogElement, Event>) => {
    e.preventDefault();
    if (isSubmitting) return;
    onClose();
  };

  // Safari-safe backdrop light-dismiss
  const handleDialogClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (isSubmitting) return;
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

  const handleDecimalInput =
    (setter: React.Dispatch<React.SetStateAction<string>>) =>
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const raw = e.target.value.replace(/,/g, '');
      if (raw !== '' && !DECIMAL_INPUT_PATTERN.test(raw)) return;
      setter(raw);
    };

  const handleDecimalBlur =
    (value: string, setter: React.Dispatch<React.SetStateAction<string>>) =>
    () => {
      const trimmed = value.trim();
      if (!trimmed || trimmed === '.') {
        setter('');
        return;
      }
      const parsed = Number.parseFloat(trimmed);
      if (Number.isFinite(parsed) && parsed > 0) {
        setter(String(parsed));
      } else {
        setter('');
      }
    };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const trimmedName = name.trim();
    if (!trimmedName) {
      setErrorMessage('กรุณาระบุชื่อตลาดหรือสาขา');
      nameInputRef.current?.focus();
      return;
    }

    const trimmedMaps = googleMapsUrl.trim();
    if (
      trimmedMaps &&
      !/^https?:\/\//i.test(trimmedMaps)
    ) {
      setErrorMessage('ลิงก์ Google Maps ควรขึ้นต้นด้วย https:// หรือ http://');
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);

    const payload: Omit<Market, 'id'> = {
      name: trimmedName,
      type: marketType,
      isActive,
      location: location.trim(),
      description: description.trim(),
      color,
      roundTripDistanceKm: parseOptionalNonNegativeNumber(roundTripDistanceText),
      stallFee: parseOptionalNonNegativeNumber(stallFeeText),
      googleMapsUrl: trimmedMaps,
      openTime: openTime.trim(),
      closeTime: closeTime.trim(),
      contactName: contactName.trim(),
      contactPhone: contactPhone.trim(),
      zoneSlot: zoneSlot.trim(),
      fieldNotes: fieldNotes.trim(),
    };

    try {
      await onSave(payload, editingMarket?.id);
      onClose();
    } catch (error) {
      console.error('Failed to save market:', error);
      setErrorMessage('บันทึกข้อมูลตลาดไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setIsSubmitting(false);
    }
  };

  const inputBaseClass =
    'min-h-[42px] w-full rounded-xl border border-[#E7DDD1] bg-white px-3.5 py-2 text-sm font-medium text-[#2C1E16] placeholder:font-normal placeholder:text-[#A38F82] focus:border-[#B45309] focus:ring-2 focus:ring-[#B45309]/20 focus:outline-none';
  const labelBaseClass = 'mb-1.5 block text-xs font-semibold text-[#5E4033]';

  const selectedColorName =
    MARKET_COLOR_OPTIONS.find((c) => c.color.toLowerCase() === color.toLowerCase())
      ?.name ?? color;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={handleDialogCancel}
      onClick={handleDialogClick}
      className="bakery-dialog w-full max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="flex max-h-[calc(100dvh-2rem)] flex-col">
        {/* Sticky Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#E7DDD1] bg-[#FFFBF5] px-5 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span
              aria-hidden="true"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-xs"
              style={{ backgroundColor: color }}
            >
              <Store className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2 id={titleId} className="truncate text-lg font-bold text-[#2C1E16]">
                {editingMarket ? 'แก้ไขข้อมูลตลาด' : 'เพิ่มตลาด / ช่องทางขายใหม่'}
              </h2>
              <p className="truncate text-xs text-[#7D6658]">
                {name.trim() || 'บันทึกข้อมูลสถานที่ ระยะทาง ค่าล็อก และผู้ดูแลหน้างาน'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="ปิดหน้าต่าง"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-transparent text-[#7D6658] transition-colors hover:border-[#E7DDD1] hover:bg-[#F6EFE6] hover:text-[#2C1E16] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] disabled:opacity-50"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-6">
          {errorMessage && (
            <div
              role="alert"
              className="flex items-center gap-2.5 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-4 py-3 text-sm font-medium text-[#9F1239]"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* ================= SECTION 1: ข้อมูลทั่วไป ================= */}
          <section className="space-y-4 rounded-2xl border border-[#E7DDD1] bg-[#F6EFE6]/55 p-4 sm:p-5">
            <div className="flex items-center gap-2 border-b border-[#E7DDD1] pb-2.5">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#B45309] text-xs font-bold tabular-nums text-[#FFFBF5]">
                1
              </span>
              <h3 className="text-sm font-bold text-[#2C1E16]">ข้อมูลทั่วไป</h3>
            </div>

            {/* Channel Type */}
            <div>
              <span className={labelBaseClass}>ประเภทช่องทางขาย</span>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setMarketType('market')}
                  aria-pressed={marketType === 'market'}
                  className={`flex min-h-[54px] items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] ${
                    marketType === 'market'
                      ? 'border-[#047857] bg-[#ECFDF5] text-[#065F46]'
                      : 'border-[#E7DDD1] bg-[#FFFBF5] text-[#5E4033] hover:bg-[#F6EFE6]'
                  }`}
                >
                  <Store className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-sm font-bold">ตลาดนัด / ออกบูธ</p>
                    <p className="text-[11px] opacity-80">แสดงใน POS, แผนผลิต และคำนวณน้ำมัน</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setMarketType('consignment')}
                  aria-pressed={marketType === 'consignment'}
                  className={`flex min-h-[54px] items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] ${
                    marketType === 'consignment'
                      ? 'border-[#7E5596] bg-[#F5F0FA] text-[#5B3573]'
                      : 'border-[#E7DDD1] bg-[#FFFBF5] text-[#5E4033] hover:bg-[#F6EFE6]'
                  }`}
                >
                  <Store className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-sm font-bold">ฝากขาย / ส่งสาขา</p>
                    <p className="text-[11px] opacity-80">สำหรับบิลฝากขายและส่งร้านพาร์ตเนอร์</p>
                  </div>
                </button>
              </div>
            </div>

            {/* Active Toggle */}
            <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E7DDD1] bg-[#FFFBF5] px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-[#2C1E16]">เปิดใช้งานตลาดนี้</p>
                <p className="text-xs text-[#7D6658]">
                  หากปิดไว้จะซ่อนจากหน้าขายและไม่นำไปคำนวณแผนผลิต
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isActive}
                aria-label="เปิดหรือปิดใช้งานตลาดนี้"
                onClick={() => setIsActive((prev) => !prev)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] ${
                  isActive ? 'bg-[#047857]' : 'bg-[#D6C7B6]'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 rounded-full bg-[#FFFBF5] shadow-xs transition-transform ${
                    isActive ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Name & Location */}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label htmlFor={nameId} className={labelBaseClass}>
                  ชื่อตลาด / สาขา <span className="text-[#9F1239]">*</span>
                </label>
                <input
                  ref={nameInputRef}
                  id={nameId}
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="เช่น ตลาดนัดรถไฟ, ตลาดเช้าเทศบาล"
                  className={inputBaseClass}
                />
              </div>

              <div>
                <label htmlFor={locationId} className={labelBaseClass}>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-[#B45309]" aria-hidden="true" />
                    สถานที่ตั้ง
                  </span>
                </label>
                <input
                  id={locationId}
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="เช่น หน้าห้างโลตัส, ลานจอดรถฝั่งใต้"
                  className={inputBaseClass}
                />
              </div>
            </div>

            {/* Description */}
            <div>
              <label htmlFor={descId} className={labelBaseClass}>
                รายละเอียดทั่วไป
              </label>
              <textarea
                id={descId}
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="เช่น ลูกค้าเยอะช่วง 16:00–18:30 น., เน้นขนมชิ้นเล็ก"
                className={`${inputBaseClass} min-h-[68px] resize-y`}
              />
            </div>

            {/* Color Palette */}
            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5E4033]">
                  <Palette className="h-3.5 w-3.5 text-[#B45309]" aria-hidden="true" />
                  สีประจำตลาด (ใช้แยกสีบนการ์ดและกราฟ)
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#7D6658]">
                  <span
                    aria-hidden="true"
                    className="h-3.5 w-3.5 rounded-sm border border-black/10"
                    style={{ backgroundColor: color }}
                  />
                  {selectedColorName}
                </span>
              </div>
              <div className="grid grid-cols-8 gap-2 rounded-xl border border-[#E7DDD1] bg-[#FFFBF5] p-3 sm:grid-cols-12">
                {MARKET_COLOR_OPTIONS.map((opt) => {
                  const isSelected =
                    opt.color.toLowerCase() === color.toLowerCase();
                  return (
                    <button
                      key={opt.color}
                      type="button"
                      onClick={() => setColor(opt.color)}
                      aria-label={`เลือกสี${opt.name}`}
                      aria-pressed={isSelected}
                      title={opt.name}
                      className={`flex h-8 w-8 items-center justify-center rounded-lg border-2 transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] ${
                        isSelected
                          ? 'scale-105 border-[#2C1E16] shadow-xs'
                          : 'border-transparent hover:scale-105'
                      }`}
                      style={{ backgroundColor: opt.color }}
                    >
                      {isSelected && (
                        <Check
                          className="h-4 w-4 text-white drop-shadow-xs"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* ================= SECTION 2: การเดินทาง & ค่าเช่าที่ ================= */}
          <section className="space-y-4 rounded-2xl border border-[#E7DDD1] bg-[#F6EFE6]/55 p-4 sm:p-5">
            <div className="flex items-center gap-2 border-b border-[#E7DDD1] pb-2.5">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#B45309] text-xs font-bold tabular-nums text-[#FFFBF5]">
                2
              </span>
              <h3 className="text-sm font-bold text-[#2C1E16]">
                การเดินทาง & ค่าเช่าที่
              </h3>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {/* Round-Trip Distance (No Sticky Zero) */}
              <div>
                <label htmlFor={distanceId} className={labelBaseClass}>
                  <span className="inline-flex items-center gap-1">
                    <Navigation
                      className="h-3.5 w-3.5 text-[#B45309]"
                      aria-hidden="true"
                    />
                    ระยะทางไป-กลับ (กม.)
                  </span>
                </label>
                <div className="relative flex min-h-[42px] items-center rounded-xl border border-[#E7DDD1] bg-white focus-within:border-[#B45309] focus-within:ring-2 focus-within:ring-[#B45309]/20">
                  <input
                    id={distanceId}
                    type="text"
                    inputMode="decimal"
                    value={roundTripDistanceText}
                    onChange={handleDecimalInput(setRoundTripDistanceText)}
                    onBlur={handleDecimalBlur(
                      roundTripDistanceText,
                      setRoundTripDistanceText
                    )}
                    placeholder="เช่น 24"
                    className="w-full bg-transparent py-2 pl-3.5 pr-12 text-sm font-semibold tabular-nums text-[#2C1E16] placeholder:font-normal placeholder:text-[#A38F82] focus:outline-none"
                  />
                  <span className="pointer-events-none absolute right-3.5 text-xs font-medium text-[#7D6658]">
                    กม.
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[#7D6658]">
                  ใช้คำนวณค่าน้ำมันไป-กลับอัตโนมัติในหน้าแบ่งกำไร
                </p>
              </div>

              {/* Stall Fee (No Sticky Zero) */}
              <div>
                <label htmlFor={stallFeeId} className={labelBaseClass}>
                  <span className="inline-flex items-center gap-1">
                    <Coins className="h-3.5 w-3.5 text-[#B45309]" aria-hidden="true" />
                    ค่าเช่าที่ / ค่าล็อกต่อวัน
                  </span>
                </label>
                <div className="relative flex min-h-[42px] items-center rounded-xl border border-[#E7DDD1] bg-white focus-within:border-[#B45309] focus-within:ring-2 focus-within:ring-[#B45309]/20">
                  <input
                    id={stallFeeId}
                    type="text"
                    inputMode="decimal"
                    value={stallFeeText}
                    onChange={handleDecimalInput(setStallFeeText)}
                    onBlur={handleDecimalBlur(stallFeeText, setStallFeeText)}
                    placeholder="เช่น 150"
                    className="w-full bg-transparent py-2 pl-3.5 pr-14 text-sm font-semibold tabular-nums text-[#2C1E16] placeholder:font-normal placeholder:text-[#A38F82] focus:outline-none"
                  />
                  <span className="pointer-events-none absolute right-3.5 text-xs font-medium text-[#7D6658]">
                    บาท
                  </span>
                </div>
              </div>
            </div>

            {/* Google Maps URL */}
            <div>
              <label htmlFor={mapsUrlId} className={labelBaseClass}>
                <span className="inline-flex items-center gap-1">
                  <Link2 className="h-3.5 w-3.5 text-[#B45309]" aria-hidden="true" />
                  ลิงก์ Google Maps (สำหรับกดนำทาง)
                </span>
              </label>
              <input
                id={mapsUrlId}
                type="url"
                value={googleMapsUrl}
                onChange={(e) => setGoogleMapsUrl(e.target.value)}
                placeholder="https://maps.app.goo.gl/..."
                className={inputBaseClass}
              />
            </div>
          </section>

          {/* ================= SECTION 3: เวลา & ผู้ดูแลหน้างาน ================= */}
          <section className="space-y-4 rounded-2xl border border-[#E7DDD1] bg-[#F6EFE6]/55 p-4 sm:p-5">
            <div className="flex items-center gap-2 border-b border-[#E7DDD1] pb-2.5">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#B45309] text-xs font-bold tabular-nums text-[#FFFBF5]">
                3
              </span>
              <h3 className="text-sm font-bold text-[#2C1E16]">
                เวลา & ผู้ดูแลหน้างาน
              </h3>
            </div>

            {/* Open & Close Time */}
            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <label htmlFor={openTimeId} className={labelBaseClass}>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 text-[#B45309]" aria-hidden="true" />
                    เวลาเปิด
                  </span>
                </label>
                <input
                  id={openTimeId}
                  type="time"
                  value={openTime}
                  onChange={(e) => setOpenTime(e.target.value)}
                  className={`${inputBaseClass} tabular-nums`}
                />
              </div>

              <div>
                <label htmlFor={closeTimeId} className={labelBaseClass}>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 text-[#B45309]" aria-hidden="true" />
                    เวลาปิด
                  </span>
                </label>
                <input
                  id={closeTimeId}
                  type="time"
                  value={closeTime}
                  onChange={(e) => setCloseTime(e.target.value)}
                  className={`${inputBaseClass} tabular-nums`}
                />
              </div>
            </div>

            {/* Contact Name & Phone */}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label htmlFor={contactNameId} className={labelBaseClass}>
                  <span className="inline-flex items-center gap-1">
                    <User className="h-3.5 w-3.5 text-[#B45309]" aria-hidden="true" />
                    ชื่อผู้ดูแล / เจ้าของตลาด
                  </span>
                </label>
                <input
                  id={contactNameId}
                  type="text"
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="เช่น พี่นิด (ดูแลล็อก)"
                  className={inputBaseClass}
                />
              </div>

              <div>
                <label htmlFor={contactPhoneId} className={labelBaseClass}>
                  <span className="inline-flex items-center gap-1">
                    <Phone className="h-3.5 w-3.5 text-[#B45309]" aria-hidden="true" />
                    เบอร์โทรผู้ดูแล
                  </span>
                </label>
                <input
                  id={contactPhoneId}
                  type="tel"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="เช่น 081-234-5678"
                  className={`${inputBaseClass} tabular-nums`}
                />
              </div>
            </div>

            {/* Zone / Slot */}
            <div>
              <label htmlFor={zoneSlotId} className={labelBaseClass}>
                โซน / ล็อกที่ตั้งร้านและจอดรถ
              </label>
              <input
                id={zoneSlotId}
                type="text"
                value={zoneSlot}
                onChange={(e) => setZoneSlot(e.target.value)}
                placeholder="เช่น โซนอาหาร ล็อก B12 (จอดหลังเต็นท์ได้)"
                className={inputBaseClass}
              />
            </div>

            {/* Field Notes */}
            <div>
              <label htmlFor={fieldNotesId} className={labelBaseClass}>
                <span className="inline-flex items-center gap-1">
                  <StickyNote
                    className="h-3.5 w-3.5 text-[#B45309]"
                    aria-hidden="true"
                  />
                  หมายเหตุหน้างาน
                </span>
              </label>
              <textarea
                id={fieldNotesId}
                rows={3}
                value={fieldNotes}
                onChange={(e) => setFieldNotes(e.target.value)}
                placeholder="เช่น ห้ามจอดรถขวางทางเข้าหลัง 15:30 น., ต้องเตรียมปลั๊กพ่วงยาว 5 เมตร, จ่ายค่าล็อกตอน 17:00 น."
                className={`${inputBaseClass} min-h-[84px] resize-y`}
              />
            </div>
          </section>
        </div>

        {/* Sticky Footer */}
        <div className="flex flex-col-reverse gap-2.5 border-t border-[#E7DDD1] bg-[#FFFBF5] px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#E7DDD1] bg-[#F6EFE6] px-5 py-2.5 text-sm font-semibold text-[#5E4033] transition-colors hover:bg-[#EFE4D6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] disabled:opacity-50"
          >
            ยกเลิก
          </button>

          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#B45309] px-6 py-2.5 text-sm font-semibold text-[#FFFBF5] transition-colors hover:bg-[#92400E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>กำลังบันทึก...</span>
              </>
            ) : (
              <>
                <Check className="h-4 w-4" aria-hidden="true" />
                <span>{editingMarket ? 'บันทึกการแก้ไข' : 'บันทึกตลาดใหม่'}</span>
              </>
            )}
          </button>
        </div>
      </form>
    </dialog>
  );
};
