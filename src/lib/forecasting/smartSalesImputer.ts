import { ProductSaleLog, Product, Market, ConsignmentOrder, Receipt, SpecialOrder } from '@/types';

export interface ImputedSaleLog extends ProductSaleLog {
    isImputed?: boolean;
    imputationReason?: string;
}

/**
 * 🎯 Strict Real Data Extractor (ไม่มีการเดา/ประมาณการยอดเด็ดขาด!)
 * 
 * ทำหน้าที่ดึงข้อมูลยอดขายจริงจากแหล่งอ้างอิงที่มีหลักฐานการขายจริงในระบบ 
 * สำหรับวันที่บอสไม่ได้มากรอกในหน้าบันทึกยอดขายประจำวัน:
 * 1. ยอดเคลียร์บิลฝากขายจริง (Consignment Settlement Bills)
 * 2. ยอดใบเสร็จรับเงินจริง (POS Receipts)
 * 3. ยอดสั่งซื้อพิเศษจริง (Special Orders)
 * 
 * 🛑 หากไม่มีหลักฐานการขายจริง จะไม่มีการเดาหรือมั่วตัวเลขขึ้นมาเด็ดขาด!
 */
export function extractRealSalesFromEvidence(
    salesLogs: ProductSaleLog[],
    products: Product[],
    markets: Market[],
    consignmentOrders?: ConsignmentOrder[],
    receipts?: Receipt[],
    specialOrders?: SpecialOrder[],
    daysBack: number = 60
): ImputedSaleLog[] {
    const existingLogsMap = new Set<string>();
    salesLogs.forEach(log => {
        const key = `${log.saleDate}_${log.marketId}_${log.productId}_${log.variantId || 'main'}`;
        existingLogsMap.add(key);
    });

    const combinedLogs: ImputedSaleLog[] = [...salesLogs];
    const today = new Date();

    const activeMarkets = markets.filter(m => m.isActive !== false);
    const activeProducts = products.filter(p => p.isActive !== false);

    // Scan date range for actual real evidence in other modules
    for (let i = 1; i <= daysBack; i++) {
        const d = new Date(today);
        d.setDate(d.getDate() - i);
        const dateStr = d.toISOString().split('T')[0];

        activeMarkets.forEach(market => {
            activeProducts.forEach(product => {
                const variants = product.variants && product.variants.length > 0
                    ? product.variants
                    : [{ id: null, name: null, price: product.price, cost: product.cost }];

                variants.forEach(variant => {
                    const key = `${dateStr}_${market.id}_${product.id}_${variant.id || 'main'}`;

                    if (!existingLogsMap.has(key)) {
                        let realQty = 0;
                        let reason = '';

                        // 1. Check Consignment settlement bill evidence
                        if (consignmentOrders && consignmentOrders.length > 0) {
                            const matchingConsignment = consignmentOrders.find(c =>
                                c.shopId === market.id &&
                                c.settleDate &&
                                c.settleDate.split('T')[0] === dateStr
                            );

                            if (matchingConsignment) {
                                const matchingItem = matchingConsignment.items?.find(item =>
                                    item.productId === product.id &&
                                    (variant.id ? item.variantId === variant.id : true)
                                );

                                if (matchingItem && matchingItem.quantitySold > 0) {
                                    realQty += matchingItem.quantitySold;
                                    reason = 'ยอดขายจริงจากบิลฝากขาย (Consignment Bill)';
                                }
                            }
                        }

                        // 2. Check Special Orders evidence for this date
                        if (specialOrders && specialOrders.length > 0) {
                            const matchingOrders = specialOrders.filter(o =>
                                o.deliveryDate === dateStr &&
                                (o.status === 'delivered' || o.status === 'producing' || o.status === 'pending')
                            );

                            matchingOrders.forEach(order => {
                                const item = order.items?.find(i =>
                                    i.productId === product.id &&
                                    (variant.id ? i.variantId === variant.id : true)
                                );
                                if (item && item.quantity > 0) {
                                    realQty += item.quantity;
                                    reason = reason ? `${reason} + ออเดอร์พิเศษ` : 'ยอดขายจริงจากออเดอร์พิเศษ (Special Order)';
                                }
                            });
                        }

                        // 3. Check Receipts evidence for this date
                        if (receipts && receipts.length > 0) {
                            const matchingReceipts = receipts.filter(r =>
                                r.paymentDate && r.paymentDate.split('T')[0] === dateStr
                            );

                            matchingReceipts.forEach(receipt => {
                                const item = receipt.items?.find(i =>
                                    i.name === product.name || i.name.includes(product.name)
                                );
                                if (item && item.quantity > 0) {
                                    realQty += item.quantity;
                                    reason = reason ? `${reason} + ใบเสร็จ POS` : 'ยอดขายจริงจากใบเสร็จ POS (Receipt)';
                                }
                            });
                        }

                        // 🛑 ONLY add if there is actual real evidence (> 0)
                        // NEVER add guessed or estimated numbers!
                        if (realQty > 0) {
                            const price = variant.price || product.price || 0;
                            const cost = variant.cost || product.cost || 0;

                            combinedLogs.push({
                                id: `real_evidence_${key}`,
                                recordedAt: new Date(dateStr).toISOString(),
                                saleDate: dateStr,
                                marketId: market.id,
                                marketName: market.name,
                                productId: product.id,
                                productName: product.name,
                                variantId: variant.id || undefined,
                                variantName: variant.name || undefined,
                                category: product.category || 'ทั่วไป',
                                quantitySold: realQty,
                                pricePerUnit: price,
                                totalRevenue: realQty * price,
                                costPerUnit: cost,
                                totalCost: realQty * cost,
                                grossProfit: realQty * (price - cost),
                                isImputed: false,
                                imputationReason: reason
                            });
                        }
                    }
                });
            });
        });
    }

    return combinedLogs;
}
