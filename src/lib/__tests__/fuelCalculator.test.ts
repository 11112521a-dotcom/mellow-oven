import { describe, it, expect } from 'vitest';
import type { Market, UnallocatedProfit, VehicleConfig } from '@/types';
import {
  calculateFuelCost,
  matchMarketFromProfitSource,
  buildFuelTripsFromProfits,
  resolveFuelPriceForVehicle,
} from '@/src/lib/finance/fuelCalculator';
import {
  FUEL_TYPE_OPTIONS,
  FUEL_STATION_OPTIONS,
  FALLBACK_FUEL_PRICES,
  extractStationFuelPrice,
  type ThaiOilPriceData,
} from '@/src/lib/finance/thaiOilPriceService';

const sampleMarkets: Market[] = [
  {
    id: 'mkt-wed',
    name: 'ตลาดนัดวันพุธ',
    type: 'market',
    isActive: true,
    roundTripDistanceKm: 40,
    stallFee: 150,
  },
  {
    id: 'mkt-a',
    name: 'ตลาดนัด A',
    type: 'market',
    isActive: true,
    roundTripDistanceKm: 24,
  },
  {
    id: 'mkt-a-big',
    name: 'ตลาดนัด A ใหญ่',
    type: 'market',
    isActive: true,
    roundTripDistanceKm: 60,
  },
  {
    id: 'mkt-nodist',
    name: 'ตลาดหน้าบ้าน',
    type: 'market',
    isActive: true,
    roundTripDistanceKm: 0,
  },
];

const sampleOilData: ThaiOilPriceData = {
  date: '2 ธันวาคม 2569',
  fetchedAt: '2026-12-02T03:00:00.000Z',
  stations: {
    ptt: {
      gasohol_95: { name: 'แก๊สโซฮอล์ 95', price: '35.55' },
      gasohol_91: { name: 'แก๊สโซฮอล์ 91', price: '35.18' },
      diesel_b7: { name: 'ดีเซล B7', price: '32.94' },
      premium_diesel: { name: 'ดีเซลพรีเมียม', price: '44.94' },
    },
    shell: {
      gasohol_95: { name: 'Shell FuelSave Gasohol 95', price: '36.15' },
      vpower_diesel: { name: 'Shell V-Power Diesel', price: '49.84' },
      diesel: { name: 'Shell FuelSave Diesel', price: '33.14' },
    },
    bcp: {
      benzin_95: { name: 'เบนซิน 95', price: '43.64' },
      hi_diesel_s: { name: 'ไฮดีเซล S', price: '32.94' },
    },
  },
};

const baseVehicle: VehicleConfig = {
  id: 'veh-1',
  vehicleName: 'รถขนมหลัก',
  fuelType: 'gasohol_95',
  fuelStation: 'ptt',
  kmPerLiter: 12,
  customFuelPrice: null,
  isFuelDeductionEnabled: true,
};

describe('src/lib/finance/thaiOilPriceService', () => {
  it('exposes 7 Thai fuel types and 6 fuel stations', () => {
    expect(FUEL_TYPE_OPTIONS).toHaveLength(7);
    expect(FUEL_STATION_OPTIONS).toHaveLength(6);
    for (const option of FUEL_TYPE_OPTIONS) {
      expect(option.label.length).toBeGreaterThan(0);
      expect(FALLBACK_FUEL_PRICES[option.key]).toBeGreaterThan(0);
    }
  });

  it('extracts station fuel prices across key variations (diesel vs diesel_b7, vpower_diesel, benzin_95)', () => {
    expect(extractStationFuelPrice(sampleOilData, 'ptt', 'gasohol_95')).toBe(35.55);
    expect(extractStationFuelPrice(sampleOilData, 'ptt', 'diesel')).toBe(32.94);
    expect(extractStationFuelPrice(sampleOilData, 'shell', 'diesel')).toBe(33.14);
    expect(extractStationFuelPrice(sampleOilData, 'shell', 'premium_diesel')).toBe(49.84);
    expect(extractStationFuelPrice(sampleOilData, 'bcp', 'gasoline_95')).toBe(43.64);
    expect(extractStationFuelPrice(sampleOilData, 'bcp', 'diesel')).toBe(32.94);
    expect(extractStationFuelPrice(sampleOilData, 'susco', 'gasohol_95')).toBeNull();
    expect(extractStationFuelPrice(null, 'ptt', 'gasohol_95')).toBeNull();
  });
});

describe('src/lib/finance/fuelCalculator', () => {
  describe('calculateFuelCost', () => {
    it('calculates liters, exactCost, and roundedCost accurately', () => {
      // 40 km / 12 km/L = 3.3333... L * 36 = 120.00
      expect(calculateFuelCost(40, 12, 36)).toEqual({
        liters: 3.33,
        exactCost: 120,
        roundedCost: 120,
      });

      // 45 km / 14 km/L * 35.55 = 114.2678... -> exact 114.27, rounded 114
      expect(calculateFuelCost(45, 14, 35.55)).toEqual({
        liters: 3.21,
        exactCost: 114.27,
        roundedCost: 114,
      });
    });

    it('returns zeros safely for zero, negative, or non-finite inputs', () => {
      expect(calculateFuelCost(0, 12, 36)).toEqual({ liters: 0, exactCost: 0, roundedCost: 0 });
      expect(calculateFuelCost(40, 0, 36)).toEqual({ liters: 0, exactCost: 0, roundedCost: 0 });
      expect(calculateFuelCost(-10, 12, 36)).toEqual({ liters: 0, exactCost: 0, roundedCost: 0 });
      expect(calculateFuelCost(40, 12, Number.NaN)).toEqual({
        liters: 0,
        exactCost: 0,
        roundedCost: 0,
      });
    });
  });

  describe('matchMarketFromProfitSource', () => {
    it('matches standard Thai and English profit source prefixes', () => {
      expect(matchMarketFromProfitSource('กำไร - ตลาดนัดวันพุธ', sampleMarkets)?.id).toBe(
        'mkt-wed'
      );
      expect(matchMarketFromProfitSource('Daily Sales - ตลาดนัด A', sampleMarkets)?.id).toBe(
        'mkt-a'
      );
      expect(matchMarketFromProfitSource('  ตลาดนัดวันพุธ  ', sampleMarkets)?.id).toBe('mkt-wed');
    });

    it('prefers longer exact/substring market name over shorter prefix', () => {
      expect(matchMarketFromProfitSource('กำไร - ตลาดนัด A ใหญ่', sampleMarkets)?.id).toBe(
        'mkt-a-big'
      );
      expect(matchMarketFromProfitSource('ยอดขาย ตลาดนัด A ใหญ่ (เย็น)', sampleMarkets)?.id).toBe(
        'mkt-a-big'
      );
    });

    it('returns null for consignment, snack box, empty, or unknown sources', () => {
      expect(matchMarketFromProfitSource('consignment:CS-2026-01', sampleMarkets)).toBeNull();
      expect(matchMarketFromProfitSource('Snack Box: Set A x20', sampleMarkets)).toBeNull();
      expect(matchMarketFromProfitSource('กำไร - ตลาดที่ไม่รู้จัก', sampleMarkets)).toBeNull();
      expect(matchMarketFromProfitSource('', sampleMarkets)).toBeNull();
    });
  });

  describe('buildFuelTripsFromProfits', () => {
    it('deduplicates same (date, marketId) and aggregates across multiple dates and markets', () => {
      const profits: UnallocatedProfit[] = [
        // Two records for same market on same date -> count ONCE (40 km -> 120 THB at 12 km/L & 36 THB/L)
        {
          id: 'p1',
          date: '2026-12-01',
          amount: 1200,
          source: 'กำไร - ตลาดนัดวันพุธ',
          createdAt: '2026-12-01T18:00:00Z',
        },
        {
          id: 'p2',
          date: '2026-12-01',
          amount: 300,
          source: 'Daily Sales - ตลาดนัดวันพุธ',
          createdAt: '2026-12-01T19:00:00Z',
        },
        // Next day at mkt-a (24 km -> 2L -> 72 THB)
        {
          id: 'p3',
          date: '2026-12-02',
          amount: 900,
          source: 'กำไร - ตลาดนัด A',
          createdAt: '2026-12-02T18:00:00Z',
        },
        // Same day at mkt-nodist (0 km -> 0 THB, hasDistanceConfigured: false)
        {
          id: 'p4',
          date: '2026-12-02',
          amount: 500,
          source: 'กำไร - ตลาดหน้าบ้าน',
          createdAt: '2026-12-02T18:30:00Z',
        },
        // Unmatched snack box profit
        {
          id: 'p5',
          date: '2026-12-02',
          amount: 450,
          source: 'Snack Box: Set B x10',
          createdAt: '2026-12-02T14:00:00Z',
        },
      ];

      const summary = buildFuelTripsFromProfits(profits, sampleMarkets, 12, 36);

      expect(summary.trips).toHaveLength(3);
      expect(summary.unmatchedCount).toBe(1);
      expect(summary.totalDistanceKm).toBe(64);
      expect(summary.totalFuelCost).toBe(192); // 120 + 72 + 0

      const wedTrip = summary.trips.find((t) => t.marketId === 'mkt-wed');
      expect(wedTrip?.fuelCost).toBe(120);
      expect(wedTrip?.hasDistanceConfigured).toBe(true);

      const noDistTrip = summary.trips.find((t) => t.marketId === 'mkt-nodist');
      expect(noDistTrip?.fuelCost).toBe(0);
      expect(noDistTrip?.hasDistanceConfigured).toBe(false);
    });

    it('handles empty profit list cleanly', () => {
      expect(buildFuelTripsFromProfits([], sampleMarkets, 12, 36)).toEqual({
        trips: [],
        totalDistanceKm: 0,
        totalFuelCost: 0,
        unmatchedCount: 0,
      });
    });
  });

  describe('resolveFuelPriceForVehicle', () => {
    it('prioritizes customFuelPrice over live API and cache', () => {
      const customVehicle: VehicleConfig = {
        ...baseVehicle,
        customFuelPrice: 38.5,
      };
      expect(resolveFuelPriceForVehicle(customVehicle, sampleOilData, sampleOilData)).toEqual({
        price: 38.5,
        source: 'custom',
      });
    });

    it('uses live API price when available and custom price is not set', () => {
      expect(resolveFuelPriceForVehicle(baseVehicle, sampleOilData, null)).toEqual({
        price: 35.55,
        source: 'api',
        dateLabel: '2 ธันวาคม 2569',
      });
    });

    it('falls back to cached API price when live API is unavailable', () => {
      expect(resolveFuelPriceForVehicle(baseVehicle, null, sampleOilData)).toEqual({
        price: 35.55,
        source: 'cache',
        dateLabel: '2 ธันวาคม 2569',
      });
    });

    it('falls back safely to static fallback price when both API and cache fail', () => {
      const dieselVehicle: VehicleConfig = {
        ...baseVehicle,
        fuelType: 'diesel',
        fuelStation: 'susco',
      };
      expect(resolveFuelPriceForVehicle(dieselVehicle, sampleOilData, null)).toEqual({
        price: FALLBACK_FUEL_PRICES.diesel,
        source: 'fallback',
      });
      expect(resolveFuelPriceForVehicle(baseVehicle, null, null)).toEqual({
        price: FALLBACK_FUEL_PRICES.gasohol_95,
        source: 'fallback',
      });
    });
  });
});
