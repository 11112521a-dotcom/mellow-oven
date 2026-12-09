import { StateCreator } from 'zustand';
import { AppState, ProductsSlice } from '../types';
import { supabase } from '../../lib/supabase';
import { Product } from '../../../types';
import { ProductionForecast } from '../../lib/forecasting/types';
import { forecastOutputToDbFormat } from '../../lib/forecasting/types';
import { mapProduct } from '../helpers/mappers';

export const createProductsSlice: StateCreator<AppState, [], [], ProductsSlice> = (set, get) => ({
    products: [],
    dailyReports: [],
    productionForecasts: [],

    addProduct: async (product) => {
        const tempId = product.id;
        set((state) => ({ products: [...state.products, product] }));

        // Prepare data for Supabase (map camelCase to snake_case)
        const dbProduct = {
            name: product.name,
            category: product.category,
            flavor: product.flavor ?? null,
            price: product.price,
            cost: product.cost,
            recipe: product.recipe ?? null,
            variants: product.variants || [],
            bundle_config: product.bundleConfig ?? null,
            is_active: product.isActive !== undefined ? product.isActive : true,
            market_ids: product.marketIds || [],
            image_url: product.imageUrl ?? null
        };

        const { data, error } = await supabase.from('products').insert(dbProduct).select().single();
        if (error) {
            console.error('Error adding product:', error);
            // Rollback on error
            set((state) => ({ products: state.products.filter((p) => p.id !== tempId) }));
            throw new Error(`เพิ่มเมนูไม่สำเร็จ: ${error.message}`);
        }

        if (data) {
            set((state) => ({
                products: state.products.map((p) => (p.id === tempId ? mapProduct(data) : p))
            }));
        }
    },

    updateProduct: async (id, updates) => {
        const previousProduct = get().products.find((p) => p.id === id);

        set((state) => ({
            products: state.products.map((p) => (p.id === id ? { ...p, ...updates } : p))
        }));

        // Map updates to snake_case for database
        const dbUpdates: Record<string, unknown> = {};
        if (updates.name !== undefined) dbUpdates.name = updates.name;
        if (updates.price !== undefined) dbUpdates.price = updates.price;
        if (updates.cost !== undefined) dbUpdates.cost = updates.cost;
        if (updates.category !== undefined) dbUpdates.category = updates.category;
        if ('flavor' in updates) dbUpdates.flavor = updates.flavor ?? null;
        if ('recipe' in updates) dbUpdates.recipe = updates.recipe ?? null;
        if (updates.variants !== undefined) dbUpdates.variants = updates.variants;
        if ('bundleConfig' in updates) dbUpdates.bundle_config = updates.bundleConfig ?? null;
        if (updates.isActive !== undefined) dbUpdates.is_active = updates.isActive;
        if (updates.marketIds !== undefined) dbUpdates.market_ids = updates.marketIds;
        if ('imageUrl' in updates) dbUpdates.image_url = updates.imageUrl ?? null;

        if (Object.keys(dbUpdates).length === 0) return;

        const { error } = await supabase.from('products').update(dbUpdates).eq('id', id);
        if (error) {
            console.error('[updateProduct] DB update failed:', error);
            if (previousProduct) {
                set((state) => ({
                    products: state.products.map((p) => (p.id === id ? previousProduct : p))
                }));
            }
            throw new Error(`บันทึกเมนูไม่สำเร็จ: ${error.message}`);
        }
    },

    removeProduct: async (id) => {
        // FIX: Pessimistic Delete - wait for DB success before updating local state
        try {
            const { error } = await supabase.from('products').delete().eq('id', id);

            if (error) {
                console.error('[removeProduct] Database delete failed:', error);
                throw new Error(`ลบสินค้าไม่สำเร็จ: ${error.message}`);
            }

            // Only update local state AFTER DB success
            set((state) => ({ products: state.products.filter((p) => p.id !== id) }));

        } catch (err) {
            console.error('[removeProduct] Error:', err);
            throw err;  // Re-throw for UI to handle
        }
    },

    /**
     * 🆕 Toggle product active/inactive status (สวิตช์พักขาย)
     * @param id Product ID to toggle
     * @description When inactive, product won't appear in sales, reports, POS, etc.
     */
    toggleProductActive: async (id) => {
        const product = get().products.find((p) => p.id === id);
        if (!product) {
            console.warn('[toggleProductActive] Product not found:', id);
            return;
        }

        // Toggle: undefined/true -> false, false -> true
        const newStatus = product.isActive === false ? true : false;

        try {
            // 🛡️ Pessimistic Update: Wait for DB before updating local state
            const { error } = await supabase
                .from('products')
                .update({ is_active: newStatus })
                .eq('id', id);

            if (error) {
                console.error('[toggleProductActive] Database update failed:', error);
                throw new Error(`เปลี่ยนสถานะไม่สำเร็จ: ${error.message}`);
            }

            // Update local state AFTER DB success
            set((state) => ({
                products: state.products.map((p) =>
                    p.id === id ? { ...p, isActive: newStatus } : p
                )
            }));

        } catch (err) {
            console.error('[toggleProductActive] Error:', err);
            throw err;
        }
    },

    /**
     * 🆕 Toggle variant active/inactive status (สวิตช์พักขายระดับ Variant)
     * @param productId Product ID containing the variant
     * @param variantId Variant ID to toggle
     * @description When inactive, variant won't appear in sales, reports, POS, etc.
     */
    toggleVariantActive: async (productId, variantId) => {
        const product = get().products.find((p) => p.id === productId);
        if (!product?.variants) {
            console.warn('[toggleVariantActive] Product or variants not found:', productId);
            return;
        }

        const variantIndex = product.variants.findIndex((v) => v.id === variantId);
        if (variantIndex === -1) {
            console.warn('[toggleVariantActive] Variant not found:', variantId);
            return;
        }

        const currentVariant = product.variants[variantIndex];
        const newStatus = currentVariant.isActive === false ? true : false;

        // 🛡️ Safety Check: Alert if all variants would be inactive
        const updatedVariants = product.variants.map((v) =>
            v.id === variantId ? { ...v, isActive: newStatus } : v
        );
        const allInactive = updatedVariants.every((v) => v.isActive === false);

        if (allInactive && !newStatus) {
            console.warn('[toggleVariantActive] All variants will be inactive!');
            // Note: UI should show alert to user, but we proceed with the update
        }

        try {
            // 🛡️ Pessimistic Update: Wait for DB before updating local state
            // Variants stored as JSONB in products table
            const { error } = await supabase
                .from('products')
                .update({ variants: updatedVariants })
                .eq('id', productId);

            if (error) {
                console.error('[toggleVariantActive] Database update failed:', error);
                throw new Error(`เปลี่ยนสถานะไม่สำเร็จ: ${error.message}`);
            }

            // Update local state AFTER DB success
            set((state) => ({
                products: state.products.map((p) =>
                    p.id === productId ? { ...p, variants: updatedVariants } : p
                )
            }));

        } catch (err) {
            console.error('[toggleVariantActive] Error:', err);
            throw err;
        }
    },

    addDailyReport: async (report) => {
        set((state) => ({ dailyReports: [...state.dailyReports, report] }));
        const dbReport = {
            id: report.id,
            date: report.date,
            market_id: report.marketId,
            market_context: report.marketContext,
            start_cash_float: report.startCashFloat,
            revenue: report.revenue,
            cogs_sold: report.cogsSold,
            waste_cost: report.wasteCost,
            opex_today: report.opexToday,
            net_profit: report.netProfit,
            allocations: report.allocations,
            bills_count: report.billsCount,
            aov: report.aov,
            sell_through_rate: report.sellThroughRate,
            logs: report.logs
        };
        await supabase.from('daily_sales_reports').insert(dbReport);
    },

    updateDailyReport: async (reportId, updates) => {
        set((state) => ({
            dailyReports: state.dailyReports.map(r => r.id === reportId ? { ...r, ...updates } : r)
        }));
        await supabase.from('daily_reports').update(updates).eq('id', reportId);
    },

    saveForecast: async (output, productId, productName, marketId, marketName, forecastForDate, weatherForecast) => {
        const forecastData = forecastOutputToDbFormat(output, productId, productName, marketId, marketName, forecastForDate, weatherForecast);
        const newForecast: ProductionForecast = {
            id: crypto.randomUUID(),
            createdAt: new Date().toISOString(),
            ...forecastData
        };
        set(state => ({
            productionForecasts: [
                ...state.productionForecasts.filter(f =>
                    !(f.productId === productId && f.marketId === marketId && f.forecastForDate === forecastForDate)
                ),
                newForecast
            ]
        }));

        await supabase.from('production_forecasts').upsert({
            product_id: newForecast.productId,
            product_name: newForecast.productName,
            market_id: newForecast.marketId,
            market_name: newForecast.marketName,
            forecast_for_date: newForecast.forecastForDate,
            weather_forecast: newForecast.weatherForecast,
            historical_data_points: newForecast.historicalDataPoints,
            baseline_forecast: newForecast.baselineForecast,
            weather_adjusted_forecast: newForecast.weatherAdjustedForecast,
            lambda_poisson: newForecast.lambdaPoisson,
            optimal_quantity: newForecast.optimalQuantity,
            service_level_target: newForecast.serviceLevelTarget,
            stockout_probability: newForecast.stockoutProbability,
            waste_probability: newForecast.wasteProbability,
            unit_price: newForecast.unitPrice,
            unit_cost: newForecast.unitCost,
            expected_demand: newForecast.expectedDemand,
            expected_profit: newForecast.expectedProfit,
            confidence_level: newForecast.confidenceLevel,
            prediction_interval_lower: newForecast.predictionIntervalLower,
            prediction_interval_upper: newForecast.predictionIntervalUpper,
            outliers_removed: newForecast.outliersRemoved
        }, { onConflict: 'product_id,market_id,forecast_for_date' });
    },

    getForecastsByDate: (date) => get().productionForecasts.filter(f => f.forecastForDate === date),
    getLatestForecast: (productId, marketId, date) => {
        const forecasts = get().productionForecasts.filter(f => f.productId === productId && f.marketId === marketId && f.forecastForDate === date);
        if (forecasts.length === 0) return null;
        return forecasts.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];
    },

    deleteForecastsForMarket: async (marketId) => {
        try {
            const isUnassignedOrAllGroup = !marketId || marketId === 'all' || marketId === 'all_markets' || marketId === 'ทุกตลาด';

            if (isUnassignedOrAllGroup) {
                // Delete ONLY forecasts where market_id is null, empty string, or 'all'
                // DO NOT delete forecasts belonging to specific markets!
                const { error } = await supabase
                    .from('production_forecasts')
                    .delete()
                    .or('market_id.is.null,market_id.eq.,market_id.eq.all,market_id.eq.all_markets');

                if (error) {
                    console.error('Failed to delete unassigned/all forecasts:', error);
                    throw error;
                }

                // Update local state by removing unassigned/all forecasts only
                set((state) => ({
                    productionForecasts: state.productionForecasts.filter(
                        f => f.marketId && f.marketId !== 'all' && f.marketId !== 'all_markets'
                    )
                }));
            } else {
                // Delete forecasts for specific marketId only
                const { error } = await supabase
                    .from('production_forecasts')
                    .delete()
                    .eq('market_id', marketId);

                if (error) {
                    console.error('Failed to delete forecasts for market:', error);
                    throw error;
                }

                // Update local state by filtering out deleted forecasts for this specific marketId
                set((state) => ({
                    productionForecasts: state.productionForecasts.filter(f => f.marketId !== marketId)
                }));
            }
        } catch (error) {
            console.error('Error in deleteForecastsForMarket:', error);
            throw error;
        }
    },

    deleteForecastsByDate: async (date) => {
        try {
            // Delete from Supabase
            const { error } = await supabase.from('production_forecasts').delete().eq('forecast_for_date', date);

            if (error) {
                console.error('Failed to delete forecasts for date:', error);
                throw error;
            }

            // Update local state
            set((state) => ({
                productionForecasts: state.productionForecasts.filter(f => f.forecastForDate !== date)
            }));

        } catch (error) {
            console.error('Error in deleteForecastsByDate:', error);
            throw error;
        }
    },

    generateAutoForecasts: async (targetDate) => {
        // Logic to be executed by a background worker or App.tsx
        // Here we just prepare the stub. The actual logic will be called in a component or we can dynamic import the forecast module to avoid circular dependency.
        const store = get();
        // Skip if no target date provided, default to tomorrow
        if (!targetDate) {
            const tmr = new Date();
            tmr.setDate(tmr.getDate() + 1);
            targetDate = tmr.toISOString().split('T')[0];
        }
        
        // Let the UI/Background component handle the heavy forecasting logic 
        // using the store's saveForecast and marketSchedules to avoid circular imports 
        // of fetchWeatherForecast etc. inside the store.
        console.log(`[AutoForecast] Target date: ${targetDate}`);
    }
});
