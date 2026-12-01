import {
  Coins,
  Boxes,
  Briefcase,
  Shield,
  Wallet,
  PiggyBank,
  Receipt,
  Home,
  Flame,
  Truck,
  Gift,
  Heart,
  type LucideIcon,
} from 'lucide-react';
import type { Jar } from '@/types';

export const JAR_COLOR_KEYS = [
  'sky',
  'violet',
  'amber',
  'rose',
  'emerald',
  'teal',
  'indigo',
  'pink',
  'orange',
  'slate',
] as const;

export type JarColorKey = (typeof JAR_COLOR_KEYS)[number];

export interface JarColorToken {
  key: JarColorKey;
  label: string;
  hex: string;
  trackHex: string;
  surfaceBg: string;
  borderClass: string;
  textClass: string;
  badgeBg: string;
  accentBg: string;
  gradient: string;
  ringClass: string;
}

export const JAR_COLOR_PALETTE: Record<JarColorKey, JarColorToken> = {
  sky: {
    key: 'sky',
    label: 'ฟ้าคราม',
    hex: '#0284C7',
    trackHex: '#E0F2FE',
    surfaceBg: 'bg-gradient-to-br from-sky-50/90 via-[#FFFBF5] to-white',
    borderClass: 'border-sky-200/80',
    textClass: 'text-sky-800',
    badgeBg: 'bg-sky-100/90 text-sky-800',
    accentBg: 'bg-sky-500',
    gradient: 'from-sky-400 to-blue-500',
    ringClass: 'ring-sky-200',
  },
  violet: {
    key: 'violet',
    label: 'ม่วงลาเวนเดอร์',
    hex: '#7C3AED',
    trackHex: '#EDE9FE',
    surfaceBg: 'bg-gradient-to-br from-violet-50/90 via-[#FFFBF5] to-white',
    borderClass: 'border-violet-200/80',
    textClass: 'text-violet-800',
    badgeBg: 'bg-violet-100/90 text-violet-800',
    accentBg: 'bg-violet-500',
    gradient: 'from-violet-400 to-purple-500',
    ringClass: 'ring-violet-200',
  },
  amber: {
    key: 'amber',
    label: 'คาราเมล',
    hex: '#B45309',
    trackHex: '#FEF3C7',
    surfaceBg: 'bg-gradient-to-br from-amber-50/90 via-[#FFFBF5] to-white',
    borderClass: 'border-amber-200/80',
    textClass: 'text-amber-800',
    badgeBg: 'bg-amber-100/90 text-amber-800',
    accentBg: 'bg-amber-500',
    gradient: 'from-amber-400 to-orange-500',
    ringClass: 'ring-amber-200',
  },
  rose: {
    key: 'rose',
    label: 'กุหลาบเบอร์รี',
    hex: '#E11D48',
    trackHex: '#FFE4E6',
    surfaceBg: 'bg-gradient-to-br from-rose-50/90 via-[#FFFBF5] to-white',
    borderClass: 'border-rose-200/80',
    textClass: 'text-rose-800',
    badgeBg: 'bg-rose-100/90 text-rose-800',
    accentBg: 'bg-rose-500',
    gradient: 'from-rose-400 to-red-500',
    ringClass: 'ring-rose-200',
  },
  emerald: {
    key: 'emerald',
    label: 'มัทฉะ',
    hex: '#047857',
    trackHex: '#D1FAE5',
    surfaceBg: 'bg-gradient-to-br from-emerald-50/90 via-[#FFFBF5] to-white',
    borderClass: 'border-emerald-200/80',
    textClass: 'text-emerald-800',
    badgeBg: 'bg-emerald-100/90 text-emerald-800',
    accentBg: 'bg-emerald-500',
    gradient: 'from-emerald-400 to-teal-500',
    ringClass: 'ring-emerald-200',
  },
  teal: {
    key: 'teal',
    label: 'เขียวมินต์',
    hex: '#0D9488',
    trackHex: '#CCFBF1',
    surfaceBg: 'bg-gradient-to-br from-teal-50/90 via-[#FFFBF5] to-white',
    borderClass: 'border-teal-200/80',
    textClass: 'text-teal-800',
    badgeBg: 'bg-teal-100/90 text-teal-800',
    accentBg: 'bg-teal-500',
    gradient: 'from-teal-400 to-cyan-500',
    ringClass: 'ring-teal-200',
  },
  indigo: {
    key: 'indigo',
    label: 'ครามเข้ม',
    hex: '#4338CA',
    trackHex: '#E0E7FF',
    surfaceBg: 'bg-gradient-to-br from-indigo-50/90 via-[#FFFBF5] to-white',
    borderClass: 'border-indigo-200/80',
    textClass: 'text-indigo-800',
    badgeBg: 'bg-indigo-100/90 text-indigo-800',
    accentBg: 'bg-indigo-500',
    gradient: 'from-indigo-400 to-blue-600',
    ringClass: 'ring-indigo-200',
  },
  pink: {
    key: 'pink',
    label: 'สตรอว์เบอร์รีครีม',
    hex: '#DB2777',
    trackHex: '#FCE7F3',
    surfaceBg: 'bg-gradient-to-br from-pink-50/90 via-[#FFFBF5] to-white',
    borderClass: 'border-pink-200/80',
    textClass: 'text-pink-800',
    badgeBg: 'bg-pink-100/90 text-pink-800',
    accentBg: 'bg-pink-500',
    gradient: 'from-pink-400 to-rose-500',
    ringClass: 'ring-pink-200',
  },
  orange: {
    key: 'orange',
    label: 'ส้มอบเชย',
    hex: '#C2410C',
    trackHex: '#FFEDD5',
    surfaceBg: 'bg-gradient-to-br from-orange-50/90 via-[#FFFBF5] to-white',
    borderClass: 'border-orange-200/80',
    textClass: 'text-orange-800',
    badgeBg: 'bg-orange-100/90 text-orange-800',
    accentBg: 'bg-orange-500',
    gradient: 'from-orange-400 to-amber-600',
    ringClass: 'ring-orange-200',
  },
  slate: {
    key: 'slate',
    label: 'เอสเปรสโซเทา',
    hex: '#475569',
    trackHex: '#F1F5F9',
    surfaceBg: 'bg-gradient-to-br from-slate-50/90 via-[#FFFBF5] to-white',
    borderClass: 'border-slate-200/80',
    textClass: 'text-slate-700',
    badgeBg: 'bg-slate-100/90 text-slate-700',
    accentBg: 'bg-slate-500',
    gradient: 'from-slate-400 to-stone-500',
    ringClass: 'ring-slate-200',
  },
};

export const JAR_COLOR_OPTIONS: JarColorToken[] = JAR_COLOR_KEYS.map(
  (key) => JAR_COLOR_PALETTE[key]
);

export type JarIconName =
  | 'Coins'
  | 'Boxes'
  | 'Briefcase'
  | 'Shield'
  | 'Wallet'
  | 'PiggyBank'
  | 'Receipt'
  | 'Home'
  | 'Flame'
  | 'Truck'
  | 'Gift'
  | 'Heart';

export interface JarIconOption {
  name: JarIconName;
  label: string;
  icon: LucideIcon;
}

export const JAR_ICON_OPTIONS: JarIconOption[] = [
  { name: 'Coins', label: 'ทุนหมุนเวียน', icon: Coins },
  { name: 'Boxes', label: 'อุปกรณ์ / สต็อก', icon: Boxes },
  { name: 'Briefcase', label: 'ค่าใช้จ่ายร้าน', icon: Briefcase },
  { name: 'Shield', label: 'สำรองฉุกเฉิน', icon: Shield },
  { name: 'Wallet', label: 'กระเป๋าเจ้าของ', icon: Wallet },
  { name: 'PiggyBank', label: 'กระปุกออมเงิน', icon: PiggyBank },
  { name: 'Receipt', label: 'ภาษี / บิล', icon: Receipt },
  { name: 'Home', label: 'ค่าเช่า / ร้าน', icon: Home },
  { name: 'Flame', label: 'น้ำ ไฟ แก๊ส', icon: Flame },
  { name: 'Truck', label: 'ขนส่ง / ตลาดนัด', icon: Truck },
  { name: 'Gift', label: 'โบนัส / โปรโมชัน', icon: Gift },
  { name: 'Heart', label: 'สวัสดิการ / ส่วนตัว', icon: Heart },
];

const LEGACY_JAR_COLOR_MAP: Record<string, JarColorKey> = {
  working: 'sky',
  capex: 'violet',
  opex: 'amber',
  emergency: 'rose',
  owner: 'emerald',
};

const LEGACY_JAR_ICON_MAP: Record<string, JarIconName> = {
  working: 'Coins',
  capex: 'Boxes',
  opex: 'Briefcase',
  emergency: 'Shield',
  owner: 'Wallet',
};

const LEGACY_JAR_THAI_NAME_MAP: Record<string, string> = {
  Working: 'เติมทุนหมุน',
  CapEx: 'อุปกรณ์',
  Opex: 'น้ำไฟแก๊ส',
  Emergency: 'ฉุกเฉิน',
  Owner: 'เจ้าของ',
};

const ICON_LOOKUP_BY_LOWER: Record<string, LucideIcon> = Object.fromEntries(
  JAR_ICON_OPTIONS.map((opt) => [opt.name.toLowerCase(), opt.icon])
);

/**
 * Resolve a Warm Bakery color token from either a color key (e.g. 'emerald')
 * or a legacy jar ID (e.g. 'Owner'). Always returns a valid token (never undefined).
 */
export function getJarColorToken(colorOrId?: string): JarColorToken {
  if (!colorOrId) {
    return JAR_COLOR_PALETTE.slate;
  }

  const normalized = colorOrId.trim().toLowerCase();
  if (normalized in JAR_COLOR_PALETTE) {
    return JAR_COLOR_PALETTE[normalized as JarColorKey];
  }

  const legacyKey = LEGACY_JAR_COLOR_MAP[normalized];
  if (legacyKey) {
    return JAR_COLOR_PALETTE[legacyKey];
  }

  return JAR_COLOR_PALETTE.slate;
}

/**
 * Resolve a Lucide icon component from either an icon name (e.g. 'PiggyBank')
 * or a legacy jar ID (e.g. 'Working'). Always returns a valid component (never undefined).
 */
export function getJarIconComponent(iconNameOrId?: string): LucideIcon {
  if (!iconNameOrId) {
    return PiggyBank;
  }

  const normalized = iconNameOrId.trim().toLowerCase();
  const byName = ICON_LOOKUP_BY_LOWER[normalized];
  if (byName) {
    return byName;
  }

  const legacyIconName = LEGACY_JAR_ICON_MAP[normalized];
  if (legacyIconName) {
    return ICON_LOOKUP_BY_LOWER[legacyIconName.toLowerCase()] ?? PiggyBank;
  }

  return PiggyBank;
}

/**
 * Resolve the display name for a jar. Prefers `jar.name` when non-empty,
 * falls back to legacy Thai names for built-in IDs, then `jar.id`.
 */
export function getJarDisplayName(jar: Pick<Jar, 'id' | 'name'>): string {
  const trimmedName = jar?.name?.trim();
  if (trimmedName) {
    return trimmedName;
  }

  if (jar?.id && jar.id in LEGACY_JAR_THAI_NAME_MAP) {
    return LEGACY_JAR_THAI_NAME_MAP[jar.id];
  }

  return jar?.id?.trim() || 'กระเป๋าเงิน';
}
