import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { AppState } from './types';
import { createAuthSlice } from './slices/authSlice';
import { createFinanceSlice } from './slices/financeSlice';
import { createInventorySlice } from './slices/inventorySlice';
import { createProductsSlice } from './slices/productsSlice';
import { createSalesSlice } from './slices/salesSlice';
import { createPromotionSlice } from './slices/promotionSlice';
import { createShopInfoSlice } from './slices/shopInfoSlice';
import { createSnackBoxSlice } from './slices/snackBoxSlice';
import { createPromotionOrderSlice } from './slices/promotionOrderSlice';
import { createSnackBoxOrderSlice } from './slices/snackBoxOrderSlice';
import { createQuotationSlice } from './slices/quotationSlice';
import { createInvoiceSlice } from './slices/invoiceSlice';
import { createReceiptSlice } from './slices/receiptSlice';
import { createConsignmentSlice } from './slices/consignmentSlice';
import { supabase, fetchAllRows } from '../lib/supabase';
import {
    mapTransaction, mapIngredient, mapProductSaleLog,
    mapDailyInventory, mapProductionForecast, mapProduct,
    mapFinanceJar, mapAllocationBatch, mapMarket, mapVehicleConfig
} from './helpers/mappers';
import { Promotion, Bundle, SpecialOrder, Market, Product } from '../../types';

export const useStore = create<AppState>()(
    persist(
        (set, get, api) => ({
            // ==================== SLICES ====================
            ...createAuthSlice(set, get, api),
            ...createFinanceSlice(set, get, api),
            ...createInventorySlice(set, get, api),
            ...createProductsSlice(set, get, api),
            ...createSalesSlice(set, get, api),
            ...createPromotionSlice(set, get, api),
            // NEW: Snack Box & Promotion System Slices
            ...createShopInfoSlice(set, get, api),
            ...createSnackBoxSlice(set, get, api),
            ...createPromotionOrderSlice(set, get, api),
            ...createSnackBoxOrderSlice(set, get, api),
            ...createQuotationSlice(set, get, api),
            // NEW: Invoice & Receipt System
            ...createInvoiceSlice(set, get, api),
            ...createReceiptSlice(set, get, api),
            ...createConsignmentSlice(set, get, api),

            // ==================== SHARED ACTIONS ====================
            storeName: 'Mellow Oven',
            setStoreName: (name) => set({ storeName: name }),

            globalDateFilter: {
                preset: 'today',
                fromDate: new Date().toISOString().split('T')[0],
                toDate: new Date().toISOString().split('T')[0],
                label: 'วันนี้'
            },
            setGlobalDateFilter: (filter) => set({ globalDateFilter: filter }),

            loadStore: (newState) => set((state) => ({ ...state, ...newState })),

            resetStore: () => {
                localStorage.removeItem('mellow-oven-storage');
                window.location.reload();
            },

            // ==================== FETCH DATA (Complete Logic) ====================
            fetchData: async () => {
                // ⚡ ใช้ fetchAllRows() แทน .select('*') โดยตรง
                // เพื่อป้องกัน Supabase 1000-row default cap อย่างถาวร
                // ดึงข้อมูลทีละ page วนจนครบ ไม่ว่าจะมีกี่แถวก็ตาม
                const [products, ingredients, markets, transactions, productSales,
                    productionForecasts, unallocatedProfitsData, allocationProfilesData,
                    promotionsData, bundlesData, bundleItemsData,
                    specialOrdersData, specialOrderItemsData, marketSchedulesData,
                    quotationsData, invoicesData, receiptsData, externalShopsData,
                    financeJarsData, allocationBatchesData
                ] = await Promise.all([
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    fetchAllRows<any>('products'),
                    fetchAllRows<any>('ingredients'),
                    fetchAllRows<any>('markets'),
                    fetchAllRows<any>('transactions', { orderBy: 'date', ascending: false }),
                    fetchAllRows<any>('product_sales', { orderBy: 'sale_date', ascending: false }),
                    fetchAllRows<any>('production_forecasts', { orderBy: 'forecast_for_date', ascending: false }),
                    fetchAllRows<any>('unallocated_profits', { orderBy: 'date', ascending: false }),
                    fetchAllRows<any>('allocation_profiles', { orderBy: 'created_at', ascending: true }),
                    fetchAllRows<any>('promotions', { orderBy: 'created_at', ascending: false }),
                    fetchAllRows<any>('bundles', { orderBy: 'created_at', ascending: false }),
                    fetchAllRows<any>('bundle_items'),
                    fetchAllRows<any>('special_orders', { orderBy: 'delivery_date', ascending: false }),
                    fetchAllRows<any>('special_order_items'),
                    fetchAllRows<any>('market_schedules'),
                    fetchAllRows<any>('quotations', { orderBy: 'created_at', ascending: false }),
                    fetchAllRows<any>('invoices', { orderBy: 'created_at', ascending: false }),
                    fetchAllRows<any>('receipts', { orderBy: 'created_at', ascending: false }),
                    fetchAllRows<any>('external_shops', { orderBy: 'created_at', ascending: false }),
                    fetchAllRows<any>('finance_jars', { orderBy: 'sort_order', ascending: true }),
                    fetchAllRows<any>('allocation_batches', { orderBy: 'created_at', ascending: false }),
                ]);

                const [{ data: debtConfigData }, { data: vehicleConfigData }] = await Promise.all([
                    supabase.from('debt_config').select('*').limit(1).maybeSingle(),
                    supabase.from('vehicle_config').select('*').limit(1).maybeSingle()
                ]);

                // Map snake_case from DB to camelCase for App
                const mappedIngredients = ingredients?.map(i => ({
                    ...i,
                    currentStock: Number(i.current_stock),
                    costPerUnit: Number(i.cost_per_unit),
                    buyUnit: i.buy_unit,
                    conversionRate: Number(i.conversion_rate) || 1,
                    minStock: Number(i.min_stock) || 10,
                    isHidden: i.is_hidden,
                    category: i.category || 'อื่นๆ',
                })) || [];

                const mappedTransactions = transactions?.map(t => ({
                    ...t,
                    fromJar: t.from_jar,
                    toJar: t.to_jar,
                    marketId: t.market_id,
                    walletId: t.wallet_id
                })) || [];

                const mappedProductSales = productSales?.map(s => ({
                    id: s.id,
                    recordedAt: s.recorded_at,
                    saleDate: s.sale_date,
                    marketId: s.market_id,
                    marketName: s.market_name,
                    productId: s.product_id,
                    productName: s.product_name,
                    category: s.category,
                    quantitySold: Number(s.quantity_sold) || 0,
                    pricePerUnit: Number(s.price_per_unit) || 0,
                    totalRevenue: Number(s.total_revenue) || 0,
                    costPerUnit: Number(s.cost_per_unit) || 0,
                    totalCost: Number(s.total_cost) || 0,
                    grossProfit: Number(s.gross_profit) || 0,
                    variantId: s.variant_id,
                    variantName: s.variant_name,
                    wasteQty: Number(s.waste_qty) || 0,
                    weatherCondition: s.weather_condition || null
                })) || [];

                const mappedProductionForecasts = productionForecasts?.map(f => ({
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
                })) || [];

                // Map allocation_profiles from Supabase to app format (prefer JSONB allocations, fallback to 5 legacy columns)
                const mappedAllocationProfiles = allocationProfilesData?.map(p => {
                    const hasJsonAllocations =
                        p.allocations &&
                        typeof p.allocations === 'object' &&
                        !Array.isArray(p.allocations) &&
                        Object.keys(p.allocations).length > 0;

                    const normalizedAllocations: Record<string, number> = hasJsonAllocations
                        ? Object.fromEntries(
                            Object.entries(p.allocations as Record<string, unknown>).map(([k, v]) => [k, Number(v) || 0])
                        )
                        : {
                            Working: Number(p.alloc_working) || 0,
                            CapEx: Number(p.alloc_capex) || 0,
                            Opex: Number(p.alloc_opex) || 0,
                            Emergency: Number(p.alloc_emergency) || 0,
                            Owner: Number(p.alloc_owner) || 0
                        };

                    return {
                        id: p.id,
                        name: p.name,
                        allocations: normalizedAllocations
                    };
                }) || [];

                // Map dynamic finance_jars (active only, sorted by sort_order)
                const mappedFinanceJars = (financeJarsData || [])
                    .filter((j) => j.is_active !== false)
                    .map(mapFinanceJar)
                    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

                // Map allocation_batches (ordered by created_at desc)
                const mappedAllocationBatches = (allocationBatchesData || []).map(mapAllocationBatch);

                // Map Promotions
                const mappedPromotions: Promotion[] = (promotionsData || []).map(p => ({
                    id: p.id,
                    name: p.name,
                    description: p.description,
                    productId: p.product_id,
                    productName: p.product_name,
                    variantId: p.variant_id,
                    variantName: p.variant_name,
                    originalPrice: p.original_price,
                    discountPrice: p.discount_price,
                    discountPercent: p.discount_percent,
                    minQuantity: p.min_quantity,
                    maxQuantity: p.max_quantity,
                    validFrom: p.valid_from,
                    validUntil: p.valid_until,
                    isActive: p.is_active,
                    createdAt: p.created_at,
                    updatedAt: p.updated_at
                }));

                // Map Bundles with items
                const mappedBundles: Bundle[] = (bundlesData || []).map(b => ({
                    id: b.id,
                    name: b.name,
                    description: b.description,
                    bundlePrice: b.bundle_price,
                    estimatedCost: b.estimated_cost,
                    profitMargin: b.profit_margin,
                    isActive: b.is_active,
                    imageUrl: b.image_url,
                    createdAt: b.created_at,
                    updatedAt: b.updated_at,
                    items: (bundleItemsData || [])
                        .filter(i => i.bundle_id === b.id)
                        .map(i => ({
                            id: i.id,
                            bundleId: i.bundle_id,
                            productId: i.product_id,
                            productName: i.product_name,
                            variantId: i.variant_id,
                            variantName: i.variant_name,
                            quantity: i.quantity,
                            unitCost: i.unit_cost,
                            subtotalCost: i.subtotal_cost,
                            sortOrder: i.sort_order
                        }))
                }));

                // Map Special Orders with items
                const mappedSpecialOrders: SpecialOrder[] = (specialOrdersData || []).map(o => ({
                    id: o.id,
                    orderNumber: o.order_number,
                    orderDate: o.order_date,
                    deliveryDate: o.delivery_date,
                    orderType: o.order_type,
                    promotionId: o.promotion_id,
                    bundleId: o.bundle_id,
                    customerName: o.customer_name,
                    customerPhone: o.customer_phone,
                    customerNote: o.customer_note,
                    totalQuantity: o.total_quantity,
                    totalRevenue: o.total_revenue,
                    totalCost: o.total_cost,
                    grossProfit: o.gross_profit,
                    status: o.status,
                    stockDeducted: o.stock_deducted,
                    stockDeductedAt: o.stock_deducted_at,
                    createdAt: o.created_at,
                    updatedAt: o.updated_at,
                    items: (specialOrderItemsData || [])
                        .filter(i => i.special_order_id === o.id)
                        .map(i => ({
                            id: i.id,
                            specialOrderId: i.special_order_id,
                            productId: i.product_id,
                            productName: i.product_name,
                            variantId: i.variant_id,
                            variantName: i.variant_name,
                            quantity: i.quantity,
                            unitPrice: i.unit_price,
                            unitCost: i.unit_cost,
                            subtotalRevenue: i.subtotal_revenue,
                            subtotalCost: i.subtotal_cost,
                            subtotalProfit: i.subtotal_profit,
                            sortOrder: i.sort_order
                        }))
                }));

                // Map Market Schedules, Quotations, Invoices, and Receipts
                const mappedMarketSchedules = marketSchedulesData?.map(s => ({
                    id: s.id,
                    marketId: s.market_id,
                    dayOfWeek: s.day_of_week,
                    isActive: s.is_active,
                    createdAt: s.created_at
                })) || [];

                const mappedQuotations = quotationsData?.map(row => ({
                    id: row.id,
                    quotationNumber: row.quotation_number || '',
                    customerName: row.customer_name || '',
                    customerAddress: row.customer_address || '',
                    customerContact: row.customer_contact || '',
                    customerPhone: row.customer_phone || '',
                    orderId: row.order_id || null,
                    items: row.items || [],
                    subtotal: parseFloat(row.subtotal) || 0,
                    discountAmount: parseFloat(row.discount_amount) || 0,
                    discountNote: row.discount_note || '',
                    totalPrice: parseFloat(row.total_price) || 0,
                    totalPriceText: row.total_price_text || '',
                    validityDays: row.validity_days || 30,
                    conditions: row.conditions || '',
                    status: row.status || 'draft',
                    createdAt: row.created_at,
                    updatedAt: row.updated_at
                })) || [];

                const mappedInvoices = invoicesData?.map(row => ({
                    id: row.id,
                    invoiceNumber: row.invoice_number,
                    quotationId: row.quotation_id,
                    customerName: row.customer_name,
                    customerAddress: row.customer_address || '',
                    customerContact: row.customer_contact || '',
                    customerPhone: row.customer_phone || '',
                    items: row.items || [],
                    subtotal: parseFloat(row.subtotal) || 0,
                    discountAmount: parseFloat(row.discount_amount) || 0,
                    discountNote: row.discount_note || '',
                    totalPrice: parseFloat(row.total_price) || 0,
                    dueDate: row.due_date,
                    paymentTerms: row.payment_terms || '',
                    notes: row.notes || '',
                    status: row.status,
                    createdAt: row.created_at,
                    updatedAt: row.updated_at
                })) || [];

                const mappedReceipts = receiptsData?.map(row => ({
                    id: row.id,
                    receiptNumber: row.receipt_number,
                    quotationId: row.quotation_id,
                    invoiceId: row.invoice_id,
                    customerName: row.customer_name,
                    customerAddress: row.customer_address || '',
                    customerPhone: row.customer_phone || '',
                    items: row.items || [],
                    totalPrice: parseFloat(row.total_price) || 0,
                    paymentMethod: row.payment_method,
                    paymentDate: row.payment_date,
                    paymentNote: row.payment_note || '',
                    receivedBy: row.received_by || '',
                    createdAt: row.created_at
                })) || [];

                const mappedExternalShops = externalShopsData?.map(row => ({
                    id: row.id,
                    name: row.name,
                    contactName: row.contact_name,
                    contactPhone: row.contact_phone,
                    address: row.address,
                    isActive: row.is_active,
                    createdAt: row.created_at
                })) || [];

                // Find default profile ID from Supabase
                const defaultProfile = allocationProfilesData?.find(p => p.is_default);
                const dbDefaultProfileId = defaultProfile?.id || null;

                // Calculate jar balances is now done by recalculateJarBalances at the end

                set((state) => {
                    // Merge products with local state to preserve variants
                    const mergedProducts = products?.map(dbProduct => {
                        const mappedProduct = mapProduct(dbProduct);
                        const localProduct = state.products.find(p => p.id === mappedProduct.id);

                        if (localProduct) {
                            return {
                                ...mappedProduct,
                                variants: (localProduct.variants && (!mappedProduct.variants || mappedProduct.variants.length === 0))
                                    ? localProduct.variants
                                    : mappedProduct.variants
                            };
                        }
                        return mappedProduct;
                    }) || state.products;

                    let overridesMap = new Map<string, { isActive?: boolean; type?: 'market' | 'consignment' }>();
                    try {
                        const stored = localStorage.getItem('mellow_oven_market_overrides');
                        if (stored) {
                            const parsed = JSON.parse(stored);
                            parsed.forEach((o: any) => overridesMap.set(o.id, o));
                        }
                    } catch (e) {}

                    const mappedMarkets = markets?.map((row: any) => {
                        const override = overridesMap.get(row.id);
                        const existingStateMarket = state.markets.find((m: any) => m.id === row.id);
                        const mapped = mapMarket(row, existingStateMarket);

                        const finalIsActive = override?.isActive !== undefined 
                            ? override.isActive 
                            : (row.is_active !== undefined 
                                ? row.is_active 
                                : (existingStateMarket?.isActive !== undefined ? existingStateMarket.isActive : true));

                        const finalType = override?.type || row.type || existingStateMarket?.type || 'market';

                        return {
                            ...mapped,
                            isActive: finalIsActive,
                            type: finalType
                        };
                    });

                    return {
                        ...state,
                        products: mergedProducts,
                        ingredients: ingredients ? mappedIngredients : state.ingredients,
                        markets: mappedMarkets || state.markets,
                        transactions: transactions ? mappedTransactions : state.transactions,
                        productSales: productSales ? mappedProductSales : state.productSales,
                        productionForecasts: productionForecasts ? mappedProductionForecasts : state.productionForecasts,
                        unallocatedProfits: unallocatedProfitsData?.map(p => ({
                            id: p.id,
                            date: p.date,
                            amount: Number(p.amount) || 0,
                            source: p.source,
                            walletId: p.wallet_id,
                            createdAt: p.created_at
                        })) || state.unallocatedProfits,
                        externalShops: externalShopsData ? mappedExternalShops : state.externalShops,
                        jars: mappedFinanceJars.length > 0 ? mappedFinanceJars : state.jars,
                        allocationBatches: allocationBatchesData ? mappedAllocationBatches : state.allocationBatches,
                        allocationProfiles: mappedAllocationProfiles.length > 0 ? mappedAllocationProfiles : state.allocationProfiles,
                        defaultProfileId: dbDefaultProfileId || state.defaultProfileId,
                        promotions: mappedPromotions,
                        bundles: mappedBundles,
                        specialOrders: mappedSpecialOrders,
                        quotations: mappedQuotations,
                        invoices: mappedInvoices,
                        receipts: mappedReceipts,
                        marketSchedules: mappedMarketSchedules,
                        debtConfig: debtConfigData ? {
                            isEnabled: debtConfigData.is_enabled,
                            fixedAmount: Number(debtConfigData.fixed_amount),
                            safetyThreshold: Number(debtConfigData.safety_threshold),
                            safetyRatio: Number(debtConfigData.safety_ratio),
                            targetAmount: Number(debtConfigData.target_amount),
                            accumulatedAmount: Number(debtConfigData.accumulated_amount)
                        } : state.debtConfig,
                        vehicleConfig: vehicleConfigData
                            ? mapVehicleConfig(vehicleConfigData)
                            : state.vehicleConfig
                    };
                });
                get().generateAlerts();
                get().fetchConsignmentOrders();
                get().fetchMarketTripLogs();
                get().recalculateJarBalances();
            },

            // ==================== REALTIME SUBSCRIPTIONS ====================
            subscribeToRealtime: () => {
                // Transactions
                supabase.channel('public:transactions')
                    .on('postgres_changes', { event: '*', schema: 'public', table: 'transactions' }, (payload) => {
                        if (payload.eventType === 'INSERT') {
                            set(state => {
                                if (state.transactions.some(t => t.id === payload.new.id)) return state;
                                return { transactions: [mapTransaction(payload.new as any), ...state.transactions] };
                            });
                        } else if (payload.eventType === 'UPDATE') {
                            set(state => ({ transactions: state.transactions.map(t => t.id === payload.new.id ? mapTransaction(payload.new as any) : t) }));
                        } else if (payload.eventType === 'DELETE') {
                            set(state => ({ transactions: state.transactions.filter(t => t.id !== payload.old.id) }));
                        }
                        get().recalculateJarBalances();
                    })
                    .subscribe();

                // Finance Jars (Dynamic Jars v3)
                supabase.channel('public:finance_jars')
                    .on('postgres_changes', { event: '*', schema: 'public', table: 'finance_jars' }, (payload) => {
                        if (payload.eventType === 'INSERT') {
                            const incoming = mapFinanceJar(payload.new as any);
                            if (incoming.isActive === false) return;
                            set(state => {
                                if (state.jars.some(j => j.id === incoming.id)) return state;
                                return {
                                    jars: [...state.jars, incoming].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
                                };
                            });
                        } else if (payload.eventType === 'UPDATE') {
                            const incoming = mapFinanceJar(payload.new as any);
                            set(state => {
                                if (incoming.isActive === false) {
                                    return { jars: state.jars.filter(j => j.id !== incoming.id) };
                                }
                                const exists = state.jars.some(j => j.id === incoming.id);
                                const nextJars = exists
                                    ? state.jars.map(j => j.id === incoming.id ? { ...incoming, balance: j.balance } : j)
                                    : [...state.jars, incoming];
                                return {
                                    jars: nextJars.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
                                };
                            });
                        } else if (payload.eventType === 'DELETE') {
                            set(state => ({ jars: state.jars.filter(j => j.id !== (payload.old as any).id) }));
                        }
                        get().recalculateJarBalances();
                    })
                    .subscribe();

                // Allocation Batches (History & Undo v3)
                supabase.channel('public:allocation_batches')
                    .on('postgres_changes', { event: '*', schema: 'public', table: 'allocation_batches' }, (payload) => {
                        if (payload.eventType === 'INSERT') {
                            const incoming = mapAllocationBatch(payload.new as any);
                            set(state => {
                                if (state.allocationBatches.some(b => b.id === incoming.id)) return state;
                                return { allocationBatches: [incoming, ...state.allocationBatches] };
                            });
                        } else if (payload.eventType === 'UPDATE') {
                            const incoming = mapAllocationBatch(payload.new as any);
                            set(state => ({
                                allocationBatches: state.allocationBatches.map(b => b.id === incoming.id ? incoming : b)
                            }));
                        } else if (payload.eventType === 'DELETE') {
                            set(state => ({
                                allocationBatches: state.allocationBatches.filter(b => b.id !== (payload.old as any).id)
                            }));
                        }
                    })
                    .subscribe();

                // Ingredients
                supabase.channel('public:ingredients')
                    .on('postgres_changes', { event: '*', schema: 'public', table: 'ingredients' }, (payload) => {
                        if (payload.eventType === 'INSERT') {
                            set(state => {
                                if (state.ingredients.some(i => i.id === payload.new.id)) return state;
                                return { ingredients: [mapIngredient(payload.new as any), ...state.ingredients] };
                            });
                        } else if (payload.eventType === 'UPDATE') {
                            set(state => ({ ingredients: state.ingredients.map(i => i.id === payload.new.id ? mapIngredient(payload.new as any) : i) }));
                        } else if (payload.eventType === 'DELETE') {
                            set(state => ({ ingredients: state.ingredients.filter(i => i.id !== payload.old.id) }));
                        }
                    })
                    .subscribe();

                // Production Forecasts
                supabase.channel('public:production_forecasts')
                    .on('postgres_changes', { event: '*', schema: 'public', table: 'production_forecasts' }, (payload) => {
                        if (payload.eventType === 'INSERT') {
                            set(state => {
                                const newForecast = mapProductionForecast(payload.new as any);
                                // Filter out any existing forecast with the same unique key (Product + Market + Date)
                                // This handles replacing the optimistic update (which has a temporary ID) with the real DB record
                                const filtered = state.productionForecasts.filter(f =>
                                    !(f.productId === newForecast.productId &&
                                        f.marketId === newForecast.marketId &&
                                        f.forecastForDate === newForecast.forecastForDate)
                                );
                                return { productionForecasts: [newForecast, ...filtered] };
                            });
                        } else if (payload.eventType === 'UPDATE') {
                            set(state => ({ productionForecasts: state.productionForecasts.map(f => f.id === payload.new.id ? mapProductionForecast(payload.new as any) : f) }));
                        } else if (payload.eventType === 'DELETE') {
                            set(state => ({ productionForecasts: state.productionForecasts.filter(f => f.id !== payload.old.id) }));
                        }
                    })
                    .subscribe();

                // Markets
                supabase.channel('public:markets')
                    .on('postgres_changes', { event: '*', schema: 'public', table: 'markets' }, (payload) => {
                        if (payload.eventType === 'INSERT') {
                            set(state => {
                                if (state.markets.some(m => m.id === payload.new.id)) return state;
                                return { markets: [...state.markets, mapMarket(payload.new as any)] };
                            });
                        } else if (payload.eventType === 'UPDATE') {
                            set(state => ({
                                markets: state.markets.map(m =>
                                    m.id === payload.new.id ? mapMarket(payload.new as any, m) : m
                                )
                            }));
                        } else if (payload.eventType === 'DELETE') {
                            set(state => ({ markets: state.markets.filter(m => m.id !== payload.old.id) }));
                        }
                    })
                    .subscribe();

                // Products
                supabase.channel('public:products')
                    .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, (payload) => {
                        if (payload.eventType === 'INSERT') {
                            set(state => {
                                if (state.products.some(p => p.id === payload.new.id)) return state;
                                return { products: [...state.products, mapProduct(payload.new as any)] };
                            });
                        } else if (payload.eventType === 'UPDATE') {
                            set(state => ({ products: state.products.map(p => p.id === payload.new.id ? mapProduct(payload.new as any) : p) }));
                        } else if (payload.eventType === 'DELETE') {
                            set(state => ({ products: state.products.filter(p => p.id !== payload.old.id) }));
                        }
                    })
                    .subscribe();

                // Product Sales
                supabase.channel('public:product_sales')
                    .on('postgres_changes', { event: '*', schema: 'public', table: 'product_sales' }, (payload) => {
                        const mapCoercedSale = (row: Record<string, unknown>) => {
                            const mapped = mapProductSaleLog(row);
                            return {
                                ...mapped,
                                quantitySold: Number(mapped.quantitySold) || 0,
                                pricePerUnit: Number(mapped.pricePerUnit) || 0,
                                totalRevenue: Number(mapped.totalRevenue) || 0,
                                costPerUnit: Number(mapped.costPerUnit) || 0,
                                totalCost: Number(mapped.totalCost) || 0,
                                grossProfit: Number(mapped.grossProfit) || 0,
                                wasteQty: Number(mapped.wasteQty) || 0
                            };
                        };

                        if (payload.eventType === 'INSERT') {
                            set(state => {
                                if (state.productSales.some(s => s.id === payload.new.id)) return state;
                                return { productSales: [mapCoercedSale(payload.new as Record<string, unknown>), ...state.productSales] };
                            });
                        } else if (payload.eventType === 'UPDATE') {
                            set(state => ({
                                productSales: state.productSales.map(s =>
                                    s.id === payload.new.id ? mapCoercedSale(payload.new as Record<string, unknown>) : s
                                )
                            }));
                        } else if (payload.eventType === 'DELETE') {
                            set(state => ({ productSales: state.productSales.filter(s => s.id !== payload.old.id) }));
                        }
                    })
                    .subscribe();

                // Daily Inventory
                supabase.channel('public:daily_inventory')
                    .on('postgres_changes', { event: '*', schema: 'public', table: 'daily_inventory' }, (payload) => {
                        if (payload.eventType === 'INSERT') {
                            set(state => {
                                if (state.dailyInventory.some(d => d.id === payload.new.id)) return state;
                                return { dailyInventory: [...state.dailyInventory, mapDailyInventory(payload.new as any)] };
                            });
                        } else if (payload.eventType === 'UPDATE') {
                            set(state => ({ dailyInventory: state.dailyInventory.map(d => d.id === payload.new.id ? mapDailyInventory(payload.new as any) : d) }));
                        } else if (payload.eventType === 'DELETE') {
                            set(state => ({ dailyInventory: state.dailyInventory.filter(d => d.id !== payload.old.id) }));
                        }
                    })
                    .subscribe();
            },

            unsubscribeFromRealtime: () => {
                supabase.removeAllChannels();
            }
        }),
        {
            name: 'mellow-oven-storage',
            // FIX: Removed products and productSales from cache to prevent Zombie Data
            // These items change frequently and caching them causes stale data issues
            partialize: (state) => ({
                storeName: state.storeName,
                jars: state.jars,
                jarCustomizations: state.jarCustomizations,
                defaultProfileId: state.defaultProfileId,
                debtConfig: state.debtConfig,  // Persist debt configuration
                vehicleConfig: state.vehicleConfig
                // products: state.products,      // REMOVED - Zombie Data Risk
                // productSales: state.productSales  // REMOVED - Zombie Data Risk
            })
        }
    )
);
