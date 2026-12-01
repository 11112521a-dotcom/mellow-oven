import { describe, it, expect } from 'vitest';
import type { ProductSaleLog, Market, ExternalShop } from '@/types';
import {
  calculateSalesSummary,
  calculateProductGroups,
  calculateDailyBreakdown,
  calculatePerMarketProductData,
  calculateWasteSummary,
} from '@/src/lib/salesAnalytics';

const makeSale = (overrides: Partial<ProductSaleLog> = {}): ProductSaleLog => ({
  id: 'sale-1',
  recordedAt: '2026-01-10T10:00:00.000Z',
  saleDate: '2026-01-10',
  marketId: 'mkt-1',
  marketName: 'ตลาดเช้า',
  productId: 'prod-1',
  productName: 'เค้กส้ม',
  category: 'Cake',
  quantitySold: 10,
  pricePerUnit: 50,
  totalRevenue: 500,
  costPerUnit: 20,
  totalCost: 200,
  grossProfit: 300,
  weatherCondition: 'sunny',
  wasteQty: 0,
  eatQty: 0,
  giveawayQty: 0,
  ...overrides,
});

describe('src/lib/salesAnalytics', () => {
  describe('calculateSalesSummary', () => {
    it('returns zeros for empty sales list', () => {
      expect(calculateSalesSummary([])).toEqual({
        totalRevenue: 0,
        totalCost: 0,
        totalProfit: 0,
        totalQuantity: 0,
        profitMargin: 0,
        totalEatGiveaway: 0,
        totalEatGiveawayCost: 0,
        avgRevenuePerDay: 0,
        avgProfitPerDay: 0,
        uniqueDays: 0,
      });
    });

    it('aggregates revenue, cost, profit, eat/giveaway, and daily averages across unique days', () => {
      const sales: ProductSaleLog[] = [
        makeSale({
          id: 's1',
          saleDate: '2026-01-10',
          quantitySold: 10,
          totalRevenue: 500,
          totalCost: 200,
          grossProfit: 300,
          costPerUnit: 20,
          eatQty: 1,
          giveawayQty: 2,
        }),
        makeSale({
          id: 's2',
          saleDate: '2026-01-11',
          quantitySold: 5,
          totalRevenue: 500,
          totalCost: 150,
          grossProfit: 350,
          costPerUnit: 30,
          eatQty: 0,
          giveawayQty: 1,
        }),
      ];

      const summary = calculateSalesSummary(sales);
      expect(summary.totalRevenue).toBe(1000);
      expect(summary.totalCost).toBe(350);
      expect(summary.totalProfit).toBe(650);
      expect(summary.totalQuantity).toBe(15);
      expect(summary.profitMargin).toBeCloseTo(65, 5);
      expect(summary.totalEatGiveaway).toBe(4);
      expect(summary.totalEatGiveawayCost).toBe(3 * 20 + 1 * 30);
      expect(summary.uniqueDays).toBe(2);
      expect(summary.avgRevenuePerDay).toBe(500);
      expect(summary.avgProfitPerDay).toBe(325);
    });
  });

  describe('calculateProductGroups', () => {
    it('groups by variantId when present and sorts descending by revenue', () => {
      const sales: ProductSaleLog[] = [
        makeSale({
          id: 's1',
          productId: 'p1',
          variantId: 'v-choc',
          productName: 'เค้ก',
          variantName: 'ช็อกโกแลต',
          quantitySold: 4,
          totalRevenue: 200,
          totalCost: 80,
          grossProfit: 120,
          wasteQty: 1,
        }),
        makeSale({
          id: 's2',
          productId: 'p1',
          variantId: 'v-choc',
          productName: 'เค้ก',
          variantName: 'ช็อกโกแลต',
          quantitySold: 6,
          totalRevenue: 300,
          totalCost: 120,
          grossProfit: 180,
          eatQty: 1,
        }),
        makeSale({
          id: 's3',
          productId: 'p2',
          productName: 'ทาร์ตไข่',
          quantitySold: 20,
          totalRevenue: 800,
          totalCost: 300,
          grossProfit: 500,
        }),
      ];

      const groups = calculateProductGroups(sales);
      expect(groups).toHaveLength(2);
      expect(groups[0].productName).toBe('ทาร์ตไข่');
      expect(groups[0].totalRevenue).toBe(800);
      expect(groups[1].productName).toBe('เค้ก (ช็อกโกแลต)');
      expect(groups[1].totalQuantity).toBe(10);
      expect(groups[1].totalRevenue).toBe(500);
      expect(groups[1].totalWaste).toBe(1);
      expect(groups[1].totalEatGiveaway).toBe(1);
      expect(groups[1].dailySales).toHaveLength(2);
    });
  });

  describe('calculateDailyBreakdown', () => {
    it('tags consignment vs market channels and sorts newest date first', () => {
      const shops: ExternalShop[] = [
        {
          id: 'shop-1',
          name: 'ร้านกาแฟ A',
          contactName: 'คุณเอ',
          contactPhone: '0810000000',
          address: 'BKK',
          isActive: true,
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ];

      const sales: ProductSaleLog[] = [
        makeSale({
          id: 's1',
          saleDate: '2026-01-10',
          marketId: 'home',
          marketName: '',
          totalRevenue: 300,
          grossProfit: 150,
        }),
        makeSale({
          id: 's2',
          saleDate: '2026-01-12',
          marketId: 'shop-1',
          marketName: 'ฝากขาย: ร้านกาแฟ A',
          totalRevenue: 600,
          grossProfit: 350,
          wasteQty: 2,
        }),
      ];

      const daily = calculateDailyBreakdown(sales, shops);
      expect(daily).toHaveLength(2);
      expect(daily[0].date).toBe('2026-01-12');
      expect(daily[0].marketNames).toEqual(['[ฝากขาย] ร้านกาแฟ A']);
      expect(daily[0].waste).toBe(2);
      expect(daily[1].date).toBe('2026-01-10');
      expect(daily[1].marketNames).toEqual(['[ตลาด] หน้าบ้าน']);
    });
  });

  describe('calculatePerMarketProductData', () => {
    it('aggregates market totals and sorts markets and products by revenue descending', () => {
      const markets: Market[] = [
        { id: 'mkt-1', name: 'ตลาดนัดเย็น' },
        { id: 'mkt-2', name: 'ตลาดเช้า' },
      ];
      const sales: ProductSaleLog[] = [
        makeSale({ id: 's1', marketId: 'mkt-1', productId: 'p1', productName: 'A', totalRevenue: 200, grossProfit: 100 }),
        makeSale({ id: 's2', marketId: 'mkt-2', productId: 'p1', productName: 'A', totalRevenue: 900, grossProfit: 450 }),
        makeSale({ id: 's3', marketId: 'mkt-2', productId: 'p2', productName: 'B', totalRevenue: 300, grossProfit: 120 }),
      ];

      const perMarket = calculatePerMarketProductData(sales, markets);
      expect(perMarket).toHaveLength(2);
      expect(perMarket[0].marketName).toBe('ตลาดเช้า');
      expect(perMarket[0].revenue).toBe(1200);
      expect(perMarket[0].products.map((p) => p.productName)).toEqual(['A', 'B']);
      expect(perMarket[1].marketName).toBe('ตลาดนัดเย็น');
    });
  });

  describe('calculateWasteSummary', () => {
    it('computes total waste quantity, cost, and sorts by wasteCost descending', () => {
      const sales: ProductSaleLog[] = [
        makeSale({ id: 's1', productId: 'p1', productName: 'ครัวซองต์', costPerUnit: 35, wasteQty: 2 }),
        makeSale({ id: 's2', productId: 'p2', productName: 'บราวนี่', costPerUnit: 15, wasteQty: 3 }),
        makeSale({ id: 's3', productId: 'p3', productName: 'คุกกี้', costPerUnit: 10, wasteQty: 0 }),
      ];

      const waste = calculateWasteSummary(sales);
      expect(waste.totalWasteQty).toBe(5);
      expect(waste.totalWasteCost).toBe(2 * 35 + 3 * 15);
      expect(waste.byProduct).toHaveLength(2);
      expect(waste.byProduct[0]).toEqual({
        productName: 'ครัวซองต์',
        wasteQty: 2,
        wasteCost: 70,
      });
      expect(waste.byProduct[1]).toEqual({
        productName: 'บราวนี่',
        wasteQty: 3,
        wasteCost: 45,
      });
    });
  });
});
