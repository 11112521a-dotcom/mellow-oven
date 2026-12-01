import { ProductSaleLog, Product } from '@/types';
import { useStore } from '@/src/store';
import { calculateOptimalProduction } from './index';
import type { ForecastInput, ForecastOutput } from './index';
import type { WeatherCondition } from './weatherAdjustment';

export interface ReconcileResult {
    reconciled: boolean;
    forecastsCreated: number;
    date: string;
    marketId: string;
    reason: string;
}

/**
 * 🎯 Reactive Forecast Reconciler (V2 - Smart Variant & Inventory Aware)
 * 
 * ทำงานอัตโนมัติเมื่อ user บันทึกยอดขายจริงผ่านหน้า DailySalesForm (saveDailyMarketSales)
 * 
 * หลักการ:
 * 1. ตลาดฝากขาย (Consignment) → ข้าม 100% ไม่สร้างทำนาย
 * 2. ไม่มียอดขายจริงหรือไม่มีของที่เอาไปขายเลย → ข้ามวันนั้นไปเลย
 * 3. Variant Support → รองรับการแยกทำนายตาม (productId + variantId) ครบทุกรสชาติ/ขนาด
 * 4. Zero Sales with Leftover/Prepared → สินค้าที่เอาไปแต่ขายไม่ได้ (soldQty = 0 แต่มี preparedQty > 0 หรือ leftoverQty > 0)
 *    ก็จะมีข้อมูลให้ AI คำนวณทำนายเพื่อเรียนรู้ว่ารอบนี้ขายไม่ออก
 * 5. อิงสภาพอากาศที่ user บันทึกไว้จริงในวันนั้น
 */
export async function reconcileForecastsForSalesDate(
    date: string,
    marketId: string
): Promise<ReconcileResult> {
    const state = useStore.getState();
    const { productionForecasts, products, productSales, markets, dailyInventory, saveForecast } = state;

    // 🛡️ กฎข้อ 1: ตรวจสอบประเภทตลาด — ถ้าเป็นตลาดฝากขาย (Consignment) ให้ข้ามทันที 100%
    const market = markets.find(m => m.id === marketId);
    if (market?.type === 'consignment') {
        return {
            reconciled: false,
            forecastsCreated: 0,
            date,
            marketId,
            reason: 'ตลาดฝากขาย (Consignment) ไม่คำนวณทำนายความแม่นยำ'
        };
    }

    const marketName = market?.name || 'Unknown';

    // 🛡️ กฎข้อ 2: ตรวจสอบยอดขายจริง และ DailyInventory สำหรับวันนี้ + ตลาดนี้
    const salesForDate = productSales.filter(
        s => s.saleDate === date && s.marketId === marketId
    );

    const inventoryForDate = dailyInventory.filter(
        inv => inv.businessDate === date && inv.marketId === marketId
    );

    if (salesForDate.length === 0 && inventoryForDate.length === 0) {
        return {
            reconciled: false,
            forecastsCreated: 0,
            date,
            marketId,
            reason: 'ไม่มียอดขายจริงหรือของที่นำไปขาย ข้ามวันนี้ไปเลย'
        };
    }

    // 🛡️ กฎข้อ 3: ดึงสภาพอากาศที่บันทึกไว้ในวันนั้น
    const weatherFromSales = salesForDate[0]?.weatherCondition || 'sunny';

    // 🛡️ กฎข้อ 4: รวบรวม Item Key ทั้งหมดแบบแยก Variant (Key: `productId` หรือ `productId_variantId`)
    // รวบรวมจากทั้ง salesForDate และ inventoryForDate (รองรับกรณีเอาของไปแต่ขายไม่ได้สักชิ้น)
    interface TargetItem {
        productId: string;
        variantId?: string;
        targetId: string; // Used for saveForecast & matching (variantId if present, else productId)
    }

    const targetItemsMap = new Map<string, TargetItem>();

    // จากบันทึกยอดขาย
    for (const sale of salesForDate) {
        const key = sale.variantId ? `${sale.productId}__${sale.variantId}` : sale.productId;
        if (!targetItemsMap.has(key)) {
            targetItemsMap.set(key, {
                productId: sale.productId,
                variantId: sale.variantId,
                targetId: sale.variantId || sale.productId
            });
        }
    }

    // จากข้อมูล DailyInventory (กรณีของตีกลับหมด ขายได้ 0 ชิ้น)
    for (const inv of inventoryForDate) {
        if ((inv.toShopQty > 0 || inv.unsoldShop > 0) && inv.productId) {
            const key = inv.variantId ? `${inv.productId}__${inv.variantId}` : inv.productId;
            if (!targetItemsMap.has(key)) {
                targetItemsMap.set(key, {
                    productId: inv.productId,
                    variantId: inv.variantId,
                    targetId: inv.variantId || inv.productId
                });
            }
        }
    }

    const targetItems = Array.from(targetItemsMap.values());
    if (targetItems.length === 0) {
        return {
            reconciled: false,
            forecastsCreated: 0,
            date,
            marketId,
            reason: 'ไม่มีรายการสินค้าที่ต้องทำนาย'
        };
    }

    // 🛡️ กฎข้อ 5: สร้างทำนายย้อนหลังสำหรับแต่ละ Variant/Product ที่ยังไม่มี Forecast
    let forecastsCreated = 0;

    const forecastPromises = targetItems.map(async (item) => {
        // ตรวจสอบว่ามี forecast สำหรับ targetId นี้ (ใน date และ marketId นี้) อยู่แล้วหรือยัง
        const hasExisting = productionForecasts.some(
            f => f.forecastForDate === date &&
                 f.marketId === marketId &&
                 f.productId === item.targetId
        );

        if (hasExisting) return;

        // ค้นหาข้อมูล Product และ Variant
        const product = products.find(p => p.id === item.productId || p.variants?.some(v => v.id === item.productId));
        if (!product || product.isActive === false) return;

        const variant = product.variants?.find(v => v.id === item.variantId || v.id === item.productId);
        const displayName = variant ? `${product.name} (${variant.name})` : product.name;

        try {
            const input: ForecastInput = {
                product,
                productSales,
                marketId,
                marketName,
                productId: product.id,
                variantId: item.variantId,
                targetDate: date,
                weatherForecast: weatherFromSales as WeatherCondition
            };

            const forecast: ForecastOutput = await calculateOptimalProduction(input);

            if (forecast.success && !forecast.noData) {
                await saveForecast(
                    forecast,
                    item.targetId,
                    displayName,
                    marketId,
                    marketName,
                    date,
                    weatherFromSales
                );
                forecastsCreated++;
            }
        } catch (err) {
            console.warn(`[ReactiveReconciler] Failed to forecast ${displayName} for ${date}:`, err);
        }
    });

    await Promise.all(forecastPromises);

    console.log(`[ReactiveReconciler] ✅ สร้างทำนายย้อนหลังสำเร็จ ${forecastsCreated} รายการ (แยก Variant ครบ) สำหรับวันที่ ${date} ตลาด ${marketName}`);

    return {
        reconciled: forecastsCreated > 0,
        forecastsCreated,
        date,
        marketId,
        reason: forecastsCreated > 0
            ? `สร้างทำนายย้อนหลังสำเร็จ ${forecastsCreated} รายการ`
            : 'มีข้อมูลทำนายอยู่แล้ว หรือไม่มีรายการใหม่ที่ต้องทำนาย'
    };
}
