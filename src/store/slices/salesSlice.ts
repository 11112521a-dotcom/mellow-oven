import { StateCreator } from 'zustand';
import { AppState, SalesSlice } from '../types';
import { supabase, fetchAllRows } from '../../lib/supabase';

export const createSalesSlice: StateCreator<AppState, [], [], SalesSlice> = (set, get) => ({
    productSales: [],
    markets: [
        { id: 'storefront', name: 'หน้าร้าน (Storefront)', color: '#b08968' },
        { id: 'market-a', name: 'ตลาดนัด A', color: '#22c55e' },
        { id: 'market-b', name: 'ตลาดนัด B', color: '#3b82f6' }
    ],

    addProductSaleLog: async (log) => {
        set(state => ({ productSales: [...state.productSales, log] }));
        const dbLog = {
            id: log.id,
            recorded_at: log.recordedAt,
            sale_date: log.saleDate,
            market_id: log.marketId,
            market_name: log.marketName,
            product_id: log.productId,
            product_name: log.productName,
            category: log.category,
            quantity_sold: log.quantitySold,
            price_per_unit: log.pricePerUnit,
            total_revenue: log.totalRevenue,
            cost_per_unit: log.costPerUnit,
            total_cost: log.totalCost,
            gross_profit: log.grossProfit,
            variant_id: log.variantId,
            variant_name: log.variantName,
            waste_qty: log.wasteQty || 0,
            eat_qty: log.eatQty || 0, // NEW
            giveaway_qty: log.giveawayQty || 0, // NEW
            weather_condition: log.weatherCondition || null
        };
        const { error } = await supabase.from('product_sales').insert(dbLog);
        if (error) console.error('Error adding product sale log:', error);
    },

    addProductSaleLogs: async (logs) => {
        if (logs.length === 0) return;

        set(state => ({ productSales: [...state.productSales, ...logs] }));

        const dbLogs = logs.map(log => ({
            id: log.id,
            recorded_at: log.recordedAt,
            sale_date: log.saleDate,
            market_id: log.marketId,
            market_name: log.marketName,
            product_id: log.productId,
            product_name: log.productName,
            category: log.category,
            quantity_sold: log.quantitySold,
            price_per_unit: log.pricePerUnit,
            total_revenue: log.totalRevenue,
            cost_per_unit: log.costPerUnit,
            total_cost: log.totalCost,
            gross_profit: log.grossProfit,
            variant_id: log.variantId,
            variant_name: log.variantName,
            waste_qty: log.wasteQty || 0,
            eat_qty: log.eatQty || 0,
            giveaway_qty: log.giveawayQty || 0,
            weather_condition: log.weatherCondition || null
        }));

        const { error } = await supabase.from('product_sales').insert(dbLogs);
        if (error) {
            throw new Error(`Error adding product sale logs: ${error.message}`);
        }
    },

    fetchProductSales: async () => {
        // ⚡ ใช้ fetchAllRows() เพื่อป้องกัน 1000-row cap อย่างถาวร
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const data = await fetchAllRows<any>('product_sales', {
            orderBy: 'sale_date',
            ascending: false
        });

        const mappedData = data.map(row => ({
            id: row.id,
            recordedAt: row.recorded_at,
            saleDate: row.sale_date,
            marketId: row.market_id,
            marketName: row.market_name,
            productId: row.product_id,
            productName: row.product_name,
            category: row.category,
            quantitySold: row.quantity_sold,
            pricePerUnit: row.price_per_unit,
            totalRevenue: row.total_revenue,
            costPerUnit: row.cost_per_unit,
            totalCost: row.total_cost,
            grossProfit: row.gross_profit,
            variantId: row.variant_id,
            variantName: row.variant_name,
            wasteQty: row.waste_qty,
            eatQty: row.eat_qty, // NEW
            giveawayQty: row.giveaway_qty, // NEW
            weatherCondition: row.weather_condition
        }));

        set({ productSales: mappedData });
    },

    getProductSalesByDate: (date) => get().productSales.filter(sale => sale.saleDate === date),

    getProductSalesByDateRange: (fromDate, toDate) => {
        return get().productSales.filter(sale =>
            sale.saleDate >= fromDate && sale.saleDate <= toDate
        );
    },

    getProductSalesByProduct: (productId) => get().productSales.filter(sale => sale.productId === productId),

    updateProductSaleLog: async (id, updates) => {
        // Map frontend camelCase updates to backend snake_case for DB
        const dbUpdates: any = { ...updates };
        if (updates.quantitySold !== undefined) dbUpdates.quantity_sold = updates.quantitySold;
        if (updates.totalRevenue !== undefined) dbUpdates.total_revenue = updates.totalRevenue;
        if (updates.totalCost !== undefined) dbUpdates.total_cost = updates.totalCost;
        if (updates.grossProfit !== undefined) dbUpdates.gross_profit = updates.grossProfit;
        if (updates.eatQty !== undefined) dbUpdates.eat_qty = updates.eatQty; // NEW
        if (updates.giveawayQty !== undefined) dbUpdates.giveaway_qty = updates.giveawayQty; // NEW

        // Remove camelCase keys from dbUpdates to avoid errors
        delete dbUpdates.quantitySold;
        delete dbUpdates.totalRevenue;
        delete dbUpdates.totalCost;
        delete dbUpdates.grossProfit;
        delete dbUpdates.eatQty;
        delete dbUpdates.giveawayQty;

        set(state => ({
            productSales: state.productSales.map(log => log.id === id ? { ...log, ...updates } : log)
        }));
        await supabase.from('product_sales').update(dbUpdates).eq('id', id);
    },

    deleteProductSalesByDate: async (date, marketId) => {
        try {
            // Delete from product_sales table in Supabase
            let query = supabase.from('product_sales').delete().eq('sale_date', date);
            if (marketId && marketId !== 'all') {
                query = query.eq('market_id', marketId);
            }
            const { error: salesErr } = await query;
            if (salesErr) {
                console.error('[deleteProductSalesByDate] Supabase product_sales delete error:', salesErr);
            }

            // Also delete corresponding daily_inventory rows for that date & market
            let invQuery = supabase.from('daily_inventory').delete().eq('business_date', date);
            if (marketId && marketId !== 'all') {
                invQuery = invQuery.eq('market_id', marketId);
            }
            await invQuery;

            // Also delete corresponding daily_reports rows for that date & market
            let reportQuery = supabase.from('daily_reports').delete().eq('date', date);
            if (marketId && marketId !== 'all') {
                reportQuery = reportQuery.eq('market_id', marketId);
            }
            await reportQuery;

            // Update Zustand local state
            set(state => ({
                productSales: state.productSales.filter(s => {
                    if (s.saleDate !== date) return true;
                    if (marketId && marketId !== 'all' && s.marketId !== marketId) return true;
                    return false;
                }),
                dailyInventory: state.dailyInventory.filter(inv => {
                    if (inv.businessDate !== date) return true;
                    if (marketId && marketId !== 'all' && inv.marketId !== marketId) return true;
                    return false;
                }),
                dailyReports: state.dailyReports.filter(rep => {
                    if (rep.date !== date) return true;
                    if (marketId && marketId !== 'all' && rep.marketId !== marketId) return true;
                    return false;
                })
            }));
        } catch (err) {
            console.error('[deleteProductSalesByDate] Error:', err);
            throw err;
        }
    },

    deleteProductSalesById: async (id) => {
        try {
            const { error } = await supabase.from('product_sales').delete().eq('id', id);
            if (error) {
                console.error('[deleteProductSalesById] Supabase delete error:', error);
            }

            set(state => ({
                productSales: state.productSales.filter(log => log.id !== id)
            }));
        } catch (err) {
            console.error('[deleteProductSalesById] Error:', err);
            throw err;
        }
    },

    addMarket: async (market) => {
        const newMarket = {
            ...market,
            isActive: market.isActive !== undefined ? market.isActive : true,
            type: market.type || 'market'
        };
        set((state) => {
            const updatedMarkets = [...state.markets, newMarket];
            try {
                localStorage.setItem('mellow_oven_market_overrides', JSON.stringify(
                    updatedMarkets.map(m => ({ id: m.id, isActive: m.isActive, type: m.type }))
                ));
            } catch (e) {}
            return { markets: updatedMarkets };
        });
        
        const dbPayload: Record<string, unknown> = {
            id: newMarket.id,
            name: newMarket.name,
            location: newMarket.location ?? null,
            description: newMarket.description ?? null,
            color: newMarket.color ?? null,
            is_active: newMarket.isActive,
            type: newMarket.type,
            round_trip_distance_km: newMarket.roundTripDistanceKm ?? 0,
            stall_fee: newMarket.stallFee ?? 0,
            open_time: newMarket.openTime ?? null,
            close_time: newMarket.closeTime ?? null,
            contact_name: newMarket.contactName ?? null,
            contact_phone: newMarket.contactPhone ?? null,
            zone_slot: newMarket.zoneSlot ?? null,
            field_notes: newMarket.fieldNotes ?? null,
            google_maps_url: newMarket.googleMapsUrl ?? null
        };
        
        try {
            const { error } = await supabase.from('markets').insert(dbPayload);
            if (error) {
                console.error('Error inserting market (retrying minimal payload):', error);
                const minimalPayload = {
                    id: newMarket.id,
                    name: newMarket.name,
                    location: newMarket.location ?? null,
                    description: newMarket.description ?? null,
                    color: newMarket.color ?? null
                };
                await supabase.from('markets').insert(minimalPayload);
            }
        } catch (e) {}
    },

    updateMarket: async (id, updates) => {
        set((state) => {
            const updatedMarkets = state.markets.map((m) => m.id === id ? { ...m, ...updates } : m);
            try {
                localStorage.setItem('mellow_oven_market_overrides', JSON.stringify(
                    updatedMarkets.map(m => ({ id: m.id, isActive: m.isActive, type: m.type }))
                ));
            } catch (e) {}
            return { markets: updatedMarkets };
        });
        
        const dbUpdates: Record<string, unknown> = {};
        if (updates.name !== undefined) dbUpdates.name = updates.name;
        if (updates.location !== undefined) dbUpdates.location = updates.location ?? null;
        if (updates.description !== undefined) dbUpdates.description = updates.description ?? null;
        if (updates.color !== undefined) dbUpdates.color = updates.color ?? null;
        if (updates.isActive !== undefined) dbUpdates.is_active = updates.isActive;
        if (updates.type !== undefined) dbUpdates.type = updates.type;
        if (updates.roundTripDistanceKm !== undefined) dbUpdates.round_trip_distance_km = updates.roundTripDistanceKm ?? 0;
        if (updates.stallFee !== undefined) dbUpdates.stall_fee = updates.stallFee ?? 0;
        if (updates.openTime !== undefined) dbUpdates.open_time = updates.openTime ?? null;
        if (updates.closeTime !== undefined) dbUpdates.close_time = updates.closeTime ?? null;
        if (updates.contactName !== undefined) dbUpdates.contact_name = updates.contactName ?? null;
        if (updates.contactPhone !== undefined) dbUpdates.contact_phone = updates.contactPhone ?? null;
        if (updates.zoneSlot !== undefined) dbUpdates.zone_slot = updates.zoneSlot ?? null;
        if (updates.fieldNotes !== undefined) dbUpdates.field_notes = updates.fieldNotes ?? null;
        if (updates.googleMapsUrl !== undefined) dbUpdates.google_maps_url = updates.googleMapsUrl ?? null;

        if (Object.keys(dbUpdates).length === 0) return;

        try {
            const { error } = await supabase.from('markets').update(dbUpdates).eq('id', id);
            if (error) {
                console.error('Error updating market:', error);
            }
        } catch (e) {}
    },

    removeMarket: async (id) => {
        set((state) => {
            const updatedMarkets = state.markets.filter((m) => m.id !== id);
            try {
                localStorage.setItem('mellow_oven_market_overrides', JSON.stringify(
                    updatedMarkets.map(m => ({ id: m.id, isActive: m.isActive, type: m.type }))
                ));
            } catch (e) {}
            return { markets: updatedMarkets };
        });
        await supabase.from('markets').delete().eq('id', id);
    },

    marketSchedules: [],
    fetchMarketSchedules: async () => {
        const { data, error } = await supabase.from('market_schedules').select('*');
        if (!error && data) {
            const mappedData = data.map(row => ({
                id: row.id,
                marketId: row.market_id,
                dayOfWeek: row.day_of_week,
                isActive: row.is_active,
                createdAt: row.created_at
            }));
            set({ marketSchedules: mappedData });
        }
    },
    addMarketSchedule: async (schedule) => {
        const newSchedule = { ...schedule, id: crypto.randomUUID(), createdAt: new Date().toISOString() };
        set(state => ({ marketSchedules: [...state.marketSchedules, newSchedule] }));
        
        // Sync with Supabase
        const dbSchedule = {
            id: newSchedule.id,
            market_id: newSchedule.marketId,
            day_of_week: newSchedule.dayOfWeek,
            is_active: newSchedule.isActive,
            created_at: newSchedule.createdAt
        };
        await supabase.from('market_schedules').insert(dbSchedule);
    },
    updateMarketSchedule: async (id, updates) => {
        set(state => ({
            marketSchedules: state.marketSchedules.map(s => s.id === id ? { ...s, ...updates } : s)
        }));

        const dbUpdates: any = {};
        if (updates.marketId !== undefined) dbUpdates.market_id = updates.marketId;
        if (updates.dayOfWeek !== undefined) dbUpdates.day_of_week = updates.dayOfWeek;
        if (updates.isActive !== undefined) dbUpdates.is_active = updates.isActive;

        if (Object.keys(dbUpdates).length > 0) {
            await supabase.from('market_schedules').update(dbUpdates).eq('id', id);
        }
    },
    removeMarketSchedule: async (id) => {
        set(state => ({
            marketSchedules: state.marketSchedules.filter(s => s.id !== id)
        }));
        await supabase.from('market_schedules').delete().eq('id', id);
    },

    marketTripLogs: [],
    fetchMarketTripLogs: async () => {
        try {
            const { data, error } = await supabase.from('market_trip_logs').select('*');
            if (!error && data) {
                const mappedLogs = data.map(row => ({
                    id: row.id,
                    date: row.date,
                    marketId: row.market_id,
                    marketName: row.market_name,
                    status: row.status,
                    isAutoSaved: row.is_auto_saved,
                    notes: row.notes,
                    createdAt: row.created_at
                }));
                set({ marketTripLogs: mappedLogs });
                try {
                    localStorage.setItem('mellow_oven_market_trip_logs', JSON.stringify(mappedLogs));
                } catch (e) {}
            } else {
                const stored = localStorage.getItem('mellow_oven_market_trip_logs');
                if (stored) {
                    set({ marketTripLogs: JSON.parse(stored) });
                }
            }
        } catch (err) {
            const stored = localStorage.getItem('mellow_oven_market_trip_logs');
            if (stored) {
                set({ marketTripLogs: JSON.parse(stored) });
            }
        }
    },
    saveMarketTripLog: async (log) => {
        const id = log.id || crypto.randomUUID();
        const createdAt = log.createdAt || new Date().toISOString();
        const newLog: import('../../../types').MarketTripLog = {
            id,
            date: log.date,
            marketId: log.marketId,
            marketName: log.marketName || '',
            status: log.status || 'visited',
            isAutoSaved: log.isAutoSaved !== undefined ? log.isAutoSaved : false,
            notes: log.notes,
            createdAt
        };

        set(state => {
            const updated = [
                ...state.marketTripLogs.filter(l => !(l.date === log.date && l.marketId === log.marketId)),
                newLog
            ];
            try {
                localStorage.setItem('mellow_oven_market_trip_logs', JSON.stringify(updated));
            } catch (e) {}
            return { marketTripLogs: updated };
        });

        try {
            const dbPayload = {
                id,
                date: log.date,
                market_id: log.marketId,
                market_name: log.marketName || '',
                status: log.status || 'visited',
                is_auto_saved: log.isAutoSaved !== undefined ? log.isAutoSaved : false,
                notes: log.notes,
                created_at: createdAt
            };
            await supabase.from('market_trip_logs').upsert(dbPayload, { onConflict: 'date,market_id' });
        } catch (e) {}
    },
    toggleMarketTripStatus: async (date, marketId, status, marketName) => {
        await get().saveMarketTripLog({
            date,
            marketId,
            marketName: marketName || '',
            status,
            isAutoSaved: false
        });
    }
});
