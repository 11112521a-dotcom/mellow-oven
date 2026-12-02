import type { FuelStationKey, FuelTypeKey } from '@/types';

export const THAI_OIL_API_URL = 'https://api.chnwt.dev/thai-oil-api/latest';
export const THAI_OIL_CACHE_KEY = 'mellow_oven_oil_price_cache';
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const FETCH_TIMEOUT_MS = 5000;

export interface FuelTypeOption {
  key: FuelTypeKey;
  label: string;
  shortLabel: string;
  fallbackPrice: number;
}

export interface FuelStationOption {
  key: FuelStationKey;
  label: string;
  shortLabel: string;
}

export interface ThaiOilFuelItem {
  name?: string;
  price: string | number;
}

export type ThaiOilStationPrices = Record<string, ThaiOilFuelItem>;

export interface ThaiOilPriceData {
  date: string;
  fetchedAt: string;
  stations: Record<string, ThaiOilStationPrices>;
}

export const FUEL_TYPE_OPTIONS: readonly FuelTypeOption[] = [
  { key: 'gasohol_95', label: 'แก๊สโซฮอล์ 95', shortLabel: 'โซฮอล์ 95', fallbackPrice: 36.0 },
  { key: 'gasohol_91', label: 'แก๊สโซฮอล์ 91', shortLabel: 'โซฮอล์ 91', fallbackPrice: 35.5 },
  { key: 'gasohol_e20', label: 'แก๊สโซฮอล์ E20', shortLabel: 'E20', fallbackPrice: 34.0 },
  { key: 'gasohol_e85', label: 'แก๊สโซฮอล์ E85', shortLabel: 'E85', fallbackPrice: 33.5 },
  { key: 'gasoline_95', label: 'เบนซิน 95', shortLabel: 'เบนซิน 95', fallbackPrice: 44.0 },
  { key: 'diesel', label: 'ดีเซล (B7)', shortLabel: 'ดีเซล', fallbackPrice: 33.0 },
  { key: 'premium_diesel', label: 'ดีเซลพรีเมียม', shortLabel: 'ดีเซลพรีเมียม', fallbackPrice: 45.0 },
] as const;

export const FUEL_STATION_OPTIONS: readonly FuelStationOption[] = [
  { key: 'ptt', label: 'ปตท. (PTT)', shortLabel: 'ปตท.' },
  { key: 'bcp', label: 'บางจาก (Bangchak)', shortLabel: 'บางจาก' },
  { key: 'shell', label: 'เชลล์ (Shell)', shortLabel: 'เชลล์' },
  { key: 'caltex', label: 'คาลเท็กซ์ (Caltex)', shortLabel: 'คาลเท็กซ์' },
  { key: 'pt', label: 'พีที (PT)', shortLabel: 'PT' },
  { key: 'susco', label: 'ซัสโก้ (Susco)', shortLabel: 'ซัสโก้' },
] as const;

export const FALLBACK_FUEL_PRICES: Record<FuelTypeKey, number> = {
  gasohol_95: 36.0,
  gasohol_91: 35.5,
  gasohol_e20: 34.0,
  gasohol_e85: 33.5,
  gasoline_95: 44.0,
  diesel: 33.0,
  premium_diesel: 45.0,
};

const FUEL_TYPE_KEY_ALIASES: Record<FuelTypeKey, readonly string[]> = {
  gasohol_95: ['gasohol_95', 'gasohol95', 'sohol_95', 'gasohol_95_s'],
  gasohol_91: ['gasohol_91', 'gasohol91', 'sohol_91', 'gasohol_91_s'],
  gasohol_e20: ['gasohol_e20', 'e20', 'gasohol_e20_s'],
  gasohol_e85: ['gasohol_e85', 'e85', 'gasohol_e85_s'],
  gasoline_95: ['gasoline_95', 'benzin_95', 'benzene_95', 'ul_95'],
  diesel: ['diesel', 'diesel_b7', 'diesel_s', 'hi_diesel_s', 'hi_diesel_b7', 'diesel_b10'],
  premium_diesel: [
    'premium_diesel',
    'diesel_premium',
    'hi_premium_diesel_s',
    'vpower_diesel',
    'power_d',
    'super_power_diesel',
  ],
};

function parsePositivePrice(raw: unknown): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw > 0 ? raw : null;
  }
  if (typeof raw === 'string') {
    const cleaned = raw.trim().replace(/,/g, '');
    if (!cleaned) return null;
    const parsed = Number.parseFloat(cleaned);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }
  return null;
}

export function getCachedThaiOilPrices(): ThaiOilPriceData | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(THAI_OIL_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ThaiOilPriceData>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !parsed.stations ||
      typeof parsed.stations !== 'object'
    ) {
      return null;
    }
    return {
      date: typeof parsed.date === 'string' ? parsed.date : '',
      fetchedAt: typeof parsed.fetchedAt === 'string' ? parsed.fetchedAt : '',
      stations: parsed.stations,
    };
  } catch {
    return null;
  }
}

function saveCachedThaiOilPrices(data: ThaiOilPriceData): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(THAI_OIL_CACHE_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota/storage errors safely
  }
}

function isCacheFresh(cached: ThaiOilPriceData | null): boolean {
  if (!cached || !cached.fetchedAt) return false;
  const fetchedMs = Date.parse(cached.fetchedAt);
  if (!Number.isFinite(fetchedMs)) return false;
  return Date.now() - fetchedMs < CACHE_TTL_MS;
}

export async function fetchThaiOilPrices(
  forceRefresh = false
): Promise<ThaiOilPriceData | null> {
  if (!forceRefresh) {
    const cached = getCachedThaiOilPrices();
    if (isCacheFresh(cached)) {
      return cached;
    }
  }

  if (typeof fetch === 'undefined') {
    return null;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(THAI_OIL_API_URL, {
      method: 'GET',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });

    if (!response.ok) {
      return null;
    }

    const json = (await response.json()) as {
      status?: string;
      response?: {
        date?: string;
        stations?: Record<string, ThaiOilStationPrices>;
      };
      date?: string;
      stations?: Record<string, ThaiOilStationPrices>;
    };

    const payload = json?.response ?? json;
    if (!payload || !payload.stations || typeof payload.stations !== 'object') {
      return null;
    }

    const normalized: ThaiOilPriceData = {
      date: typeof payload.date === 'string' ? payload.date : '',
      fetchedAt: new Date().toISOString(),
      stations: payload.stations,
    };

    saveCachedThaiOilPrices(normalized);
    return normalized;
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

export function extractStationFuelPrice(
  data: ThaiOilPriceData | null | undefined,
  station: FuelStationKey,
  fuelType: FuelTypeKey
): number | null {
  if (!data || !data.stations || typeof data.stations !== 'object') {
    return null;
  }

  const stationKeyLower = String(station).toLowerCase();
  const stationPrices =
    data.stations[station] ??
    data.stations[stationKeyLower] ??
    Object.entries(data.stations).find(
      ([k]) => k.toLowerCase() === stationKeyLower
    )?.[1];

  if (!stationPrices || typeof stationPrices !== 'object') {
    return null;
  }

  const aliases = FUEL_TYPE_KEY_ALIASES[fuelType] ?? [fuelType];

  // Fast direct key lookup in alias priority order
  for (const key of aliases) {
    const entry = stationPrices[key];
    if (entry !== undefined) {
      const price = parsePositivePrice(
        typeof entry === 'object' && entry !== null ? entry.price : entry
      );
      if (price !== null) return price;
    }
  }

  // Case-insensitive fallback within the station's keys
  const lowerEntryMap = new Map<string, ThaiOilFuelItem>();
  for (const [k, v] of Object.entries(stationPrices)) {
    lowerEntryMap.set(k.toLowerCase(), v);
  }

  for (const key of aliases) {
    const entry = lowerEntryMap.get(key.toLowerCase());
    if (entry !== undefined) {
      const price = parsePositivePrice(
        typeof entry === 'object' && entry !== null ? entry.price : entry
      );
      if (price !== null) return price;
    }
  }

  return null;
}
