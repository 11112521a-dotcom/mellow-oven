import type { Market, UnallocatedProfit, VehicleConfig } from '@/types';
import {
  FALLBACK_FUEL_PRICES,
  extractStationFuelPrice,
  type ThaiOilPriceData,
} from './thaiOilPriceService';

export interface FuelCostCalculation {
  liters: number;
  exactCost: number;
  roundedCost: number;
}

export interface FuelTripItem {
  key: string;
  date: string;
  marketId: string;
  marketName: string;
  roundTripDistanceKm: number;
  liters: number;
  exactCost: number;
  fuelCost: number;
  hasDistanceConfigured: boolean;
}

export interface FuelTripsSummary {
  trips: FuelTripItem[];
  totalDistanceKm: number;
  totalFuelCost: number;
  unmatchedCount: number;
}

export type FuelPriceSource = 'custom' | 'api' | 'cache' | 'fallback';

export interface ResolvedFuelPrice {
  price: number;
  source: FuelPriceSource;
  dateLabel?: string;
}

function roundTo2Decimals(value: number): number {
  return Math.round(value * 100) / 100;
}

export function calculateFuelCost(
  roundTripKm: number,
  kmPerLiter: number,
  pricePerLiter: number
): FuelCostCalculation {
  if (
    !Number.isFinite(roundTripKm) ||
    !Number.isFinite(kmPerLiter) ||
    !Number.isFinite(pricePerLiter) ||
    roundTripKm <= 0 ||
    kmPerLiter <= 0 ||
    pricePerLiter <= 0
  ) {
    return { liters: 0, exactCost: 0, roundedCost: 0 };
  }

  const rawLiters = roundTripKm / kmPerLiter;
  const rawCost = rawLiters * pricePerLiter;

  const liters = roundTo2Decimals(rawLiters);
  const exactCost = roundTo2Decimals(rawCost);
  const roundedCost = Math.round(exactCost);

  return {
    liters,
    exactCost,
    roundedCost,
  };
}

function normalizeLabel(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function matchMarketFromProfitSource(
  source: string,
  markets: Market[]
): Market | null {
  if (!source || !markets || markets.length === 0) {
    return null;
  }

  const normalizedSource = normalizeLabel(source);
  if (!normalizedSource) {
    return null;
  }

  // Extract suffix after " - " (e.g. "กำไร - ตลาดนัด A", "Daily Sales - ตลาดนัด A")
  const dashIdx = normalizedSource.indexOf(' - ');
  const suffixCandidate =
    dashIdx >= 0 ? normalizeLabel(normalizedSource.slice(dashIdx + 3)) : '';

  // Sort markets: regular markets before consignment, and longer names before shorter names
  const rankedMarkets = [...markets]
    .filter((m) => Boolean(m.name && m.name.trim()))
    .sort((a, b) => {
      const aIsRegular = a.type !== 'consignment' ? 0 : 1;
      const bIsRegular = b.type !== 'consignment' ? 0 : 1;
      if (aIsRegular !== bIsRegular) return aIsRegular - bIsRegular;
      return b.name.trim().length - a.name.trim().length;
    });

  // Pass 1: Exact match against full source or suffix after " - "
  for (const market of rankedMarkets) {
    const marketName = normalizeLabel(market.name);
    if (marketName === normalizedSource || (suffixCandidate && marketName === suffixCandidate)) {
      return market;
    }
  }

  // Skip substring matching for non-market system sources (e.g. consignment orders / snack boxes)
  if (
    normalizedSource.startsWith('consignment:') ||
    normalizedSource.startsWith('snack box:')
  ) {
    return null;
  }

  // Pass 2: Substring match (preferring longest market name first)
  for (const market of rankedMarkets) {
    const marketName = normalizeLabel(market.name);
    if (marketName.length >= 2 && normalizedSource.includes(marketName)) {
      return market;
    }
  }

  return null;
}

export function buildFuelTripsFromProfits(
  profits: UnallocatedProfit[],
  markets: Market[],
  kmPerLiter: number,
  pricePerLiter: number
): FuelTripsSummary {
  if (!profits || profits.length === 0) {
    return {
      trips: [],
      totalDistanceKm: 0,
      totalFuelCost: 0,
      unmatchedCount: 0,
    };
  }

  const seenTripKeys = new Set<string>();
  const trips: FuelTripItem[] = [];
  let unmatchedCount = 0;

  for (const profit of profits) {
    const matchedMarket = matchMarketFromProfitSource(profit.source, markets);
    if (!matchedMarket) {
      unmatchedCount += 1;
      continue;
    }

    const dateKey = (profit.date || '').trim().slice(0, 10);
    const tripKey = `${dateKey}::${matchedMarket.id}`;

    if (seenTripKeys.has(tripKey)) {
      continue;
    }
    seenTripKeys.add(tripKey);

    const rawDistance = matchedMarket.roundTripDistanceKm;
    const roundTripDistanceKm =
      typeof rawDistance === 'number' && Number.isFinite(rawDistance) && rawDistance > 0
        ? rawDistance
        : 0;
    const calc = calculateFuelCost(roundTripDistanceKm, kmPerLiter, pricePerLiter);

    trips.push({
      key: tripKey,
      date: dateKey,
      marketId: matchedMarket.id,
      marketName: matchedMarket.name,
      roundTripDistanceKm,
      liters: calc.liters,
      exactCost: calc.exactCost,
      fuelCost: calc.roundedCost,
      hasDistanceConfigured: roundTripDistanceKm > 0,
    });
  }

  trips.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return a.marketName.localeCompare(b.marketName, 'th');
  });

  const totalDistanceKm = roundTo2Decimals(
    trips.reduce((sum, trip) => sum + trip.roundTripDistanceKm, 0)
  );
  const totalFuelCost = trips.reduce((sum, trip) => sum + trip.fuelCost, 0);

  return {
    trips,
    totalDistanceKm,
    totalFuelCost,
    unmatchedCount,
  };
}

export function resolveFuelPriceForVehicle(
  vehicle: VehicleConfig,
  oilData?: ThaiOilPriceData | null,
  cachedOilData?: ThaiOilPriceData | null
): ResolvedFuelPrice {
  // 1. User custom override takes highest priority
  if (
    typeof vehicle.customFuelPrice === 'number' &&
    Number.isFinite(vehicle.customFuelPrice) &&
    vehicle.customFuelPrice > 0
  ) {
    return {
      price: vehicle.customFuelPrice,
      source: 'custom',
    };
  }

  // 2. Live API data
  if (oilData) {
    const apiPrice = extractStationFuelPrice(oilData, vehicle.fuelStation, vehicle.fuelType);
    if (apiPrice !== null && apiPrice > 0) {
      return {
        price: apiPrice,
        source: 'api',
        ...(oilData.date ? { dateLabel: oilData.date } : {}),
      };
    }
  }

  // 3. Cached API data
  if (cachedOilData) {
    const cachedPrice = extractStationFuelPrice(
      cachedOilData,
      vehicle.fuelStation,
      vehicle.fuelType
    );
    if (cachedPrice !== null && cachedPrice > 0) {
      return {
        price: cachedPrice,
        source: 'cache',
        ...(cachedOilData.date ? { dateLabel: cachedOilData.date } : {}),
      };
    }
  }

  // 4. Safe static fallback
  return {
    price: FALLBACK_FUEL_PRICES[vehicle.fuelType] ?? 35,
    source: 'fallback',
  };
}
