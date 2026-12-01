// src/store/helpers/mappers.ts
import { Transaction, Ingredient, ProductSaleLog, DailyInventory, Product, Jar, AllocationBatch } from '../../../types';
import { ProductionForecast } from '../../lib/forecasting/types';
import { JarType } from '../../../types';

export const mapTransaction = (t: Record<string, any>): Transaction => ({
    id: t.id,
    date: t.date,
    amount: Number(t.amount),
    type: t.type,
    fromJar: t.from_jar as JarType,
    toJar: t.to_jar as JarType,
    description: t.description ?? '',
    category: t.category,
    marketId: t.market_id,
    walletId: t.wallet_id ?? null
});

export const mapFinanceJar = (j: Record<string, any>): Jar => ({
    id: String(j.id),
    name: j.name ?? String(j.id),
    description: j.description ?? '',
    color: j.color ?? undefined,
    icon: j.icon ?? undefined,
    allocationPercent: Number(j.allocation_percent) || 0,
    sortOrder: j.sort_order !== undefined && j.sort_order !== null ? Number(j.sort_order) : 0,
    isActive: j.is_active !== false,
    balance: 0
});

export const mapAllocationBatch = (b: Record<string, any>): AllocationBatch => ({
    id: String(b.id),
    createdAt: b.created_at ?? new Date().toISOString(),
    walletId: b.wallet_id ?? null,
    source: b.source === 'profit' ? 'profit' : 'manual',
    totalAmount: Number(b.total_amount) || 0,
    debtDeducted: Number(b.debt_deducted) || 0,
    allocations: b.allocations && typeof b.allocations === 'object' ? b.allocations : {},
    jarAmounts: b.jar_amounts && typeof b.jar_amounts === 'object' ? b.jar_amounts : {},
    transactionIds: Array.isArray(b.transaction_ids) ? b.transaction_ids : [],
    profitDeductions: Array.isArray(b.profit_deductions) ? b.profit_deductions : [],
    profileName: b.profile_name ?? null,
    note: b.note ?? null,
    isReverted: Boolean(b.is_reverted),
    revertedAt: b.reverted_at ?? null
});

export const mapIngredient = (i: Record<string, any>): Ingredient => ({
    id: i.id,
    name: i.name,
    unit: i.unit,
    currentStock: Number(i.current_stock),
    costPerUnit: Number(i.cost_per_unit),
    supplier: i.supplier ?? '',
    lastUpdated: i.last_updated || new Date().toISOString(),
    buyUnit: i.buy_unit,
    conversionRate: Number(i.conversion_rate) || 1,
    minStock: Number(i.min_stock) || 10,
    isHidden: i.is_hidden ?? false
});

export const mapProductSaleLog = (s: Record<string, any>): ProductSaleLog => ({
    id: s.id,
    recordedAt: s.recorded_at,
    saleDate: s.sale_date,
    marketId: s.market_id,
    marketName: s.market_name,
    productId: s.product_id,
    productName: s.product_name,
    category: s.category,
    quantitySold: s.quantity_sold,
    pricePerUnit: s.price_per_unit,
    totalRevenue: s.total_revenue,
    costPerUnit: s.cost_per_unit,
    totalCost: s.total_cost,
    grossProfit: s.gross_profit,
    variantId: s.variant_id,
    variantName: s.variant_name,
    wasteQty: s.waste_qty || 0,
    weatherCondition: s.weather_condition
});

export const mapProductionForecast = (f: Record<string, any>): ProductionForecast => ({
    id: f.id,
    createdAt: f.created_at,
    productId: f.product_id,
    productName: f.product_name,
    marketId: f.market_id,
    marketName: f.market_name,
    forecastForDate: f.forecast_for_date,
    weatherForecast: f.weather_forecast,
    historicalDataPoints: f.historical_data_points,
    baselineForecast: f.baseline_forecast,
    weatherAdjustedForecast: f.weather_adjusted_forecast,
    lambdaPoisson: f.lambda_poisson,
    optimalQuantity: f.optimal_quantity,
    serviceLevelTarget: f.service_level_target,
    stockoutProbability: f.stockout_probability,
    wasteProbability: f.waste_probability,
    unitPrice: f.unit_price,
    unitCost: f.unit_cost,
    expectedDemand: f.expected_demand,
    expectedProfit: f.expected_profit,
    confidenceLevel: f.confidence_level,
    predictionIntervalLower: f.prediction_interval_lower,
    predictionIntervalUpper: f.prediction_interval_upper,
    outliersRemoved: f.outliers_removed
});

export const mapDailyInventory = (d: Record<string, any>): DailyInventory => ({
    id: d.id,
    createdAt: d.created_at || d.createdAt, // Fallback for stability
    businessDate: d.business_date,
    marketId: d.market_id,
    productId: d.product_id,
    variantId: d.variant_id,
    variantName: d.variant_name,
    producedQty: d.produced_qty,
    toShopQty: d.to_shop_qty,
    soldQty: d.sold_qty,
    wasteQty: d.waste_qty ?? 0,
    eatQty: d.eat_qty ?? 0, // NEW
    giveawayQty: d.giveaway_qty ?? 0, // NEW
    stockYesterday: d.stock_yesterday,
    leftoverHome: d.leftover_home,
    unsoldShop: d.unsold_shop
});

export const mapProduct = (p: Record<string, any>): Product => ({
    id: p.id,
    name: p.name,
    category: p.category,
    flavor: p.flavor ?? undefined,
    price: Number(p.price),
    cost: Number(p.cost),
    recipe: p.recipe || undefined,
    variants: p.variants || [],
    bundleConfig: p.bundle_config || null,
    isActive: p.is_active !== false,
    marketIds: p.market_ids || [],
    imageUrl: p.image_url || undefined
});
