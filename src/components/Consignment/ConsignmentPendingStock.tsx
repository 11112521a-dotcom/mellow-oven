import React, { useMemo, useState } from 'react';
import { useStore } from '../../store';
import { Package, Store, Clock, ArrowRight, Sparkles } from 'lucide-react';
import { formatCurrency } from '@/src/lib/utils';
import { PendingCarryOverItem } from './ConsignmentList';

interface ConsignmentPendingStockProps {
    onOpenNextDayBill?: (shopId: string, items: PendingCarryOverItem[]) => void;
}

export const ConsignmentPendingStock: React.FC<ConsignmentPendingStockProps> = ({ onOpenNextDayBill }) => {
    const { consignmentOrders, externalShops } = useStore();
    const [viewMode, setViewMode] = useState<'shops' | 'products'>('shops');

    // Extract current active stock per shop (only latest open orders OR latest settled order carry-over)
    const activeConsignmentItems = useMemo(() => {
        const shopOrdersMap: Record<string, typeof consignmentOrders> = {};

        consignmentOrders.forEach(o => {
            if (o.status === 'cancelled') return;
            if (!shopOrdersMap[o.shopId]) shopOrdersMap[o.shopId] = [];
            shopOrdersMap[o.shopId].push(o);
        });

        const activeItemsList: {
            shopId: string;
            shopName: string;
            contactPhone?: string;
            orderNumber: string;
            productId: string;
            variantId?: string;
            productName: string;
            variantName?: string;
            qty: number;
            unitPrice: number;
            unitCost: number;
        }[] = [];

        Object.entries(shopOrdersMap).forEach(([shopId, orders]) => {
            const sorted = [...orders].sort((a, b) => 
                new Date(b.deliveryDate || b.createdAt).getTime() - new Date(a.deliveryDate || a.createdAt).getTime()
            );

            const openOrders = sorted.filter(o => o.status === 'pending' || o.status === 'shipped');

            if (openOrders.length > 0) {
                // If shop has active open orders, only count items in open orders
                openOrders.forEach(o => {
                    o.items.forEach(i => {
                        if (i.quantitySent > 0) {
                            activeItemsList.push({
                                shopId: o.shopId,
                                shopName: o.shopName,
                                contactPhone: o.contactPhone,
                                orderNumber: o.orderNumber,
                                productId: i.productId,
                                variantId: i.variantId || undefined,
                                productName: i.productName,
                                variantName: i.variantName || undefined,
                                qty: i.quantitySent,
                                unitPrice: i.unitPrice,
                                unitCost: i.unitCost
                            });
                        }
                    });
                });
            } else {
                // No open orders -> take carry-over from LATEST settled order for this shop
                const latestSettled = sorted.find(o => o.status === 'settled');
                if (latestSettled) {
                    latestSettled.items.forEach(i => {
                        const carryOver = i.quantityCarryOver !== undefined && i.quantityCarryOver > 0
                            ? i.quantityCarryOver
                            : Math.max(0, i.quantitySent - (i.quantitySold + i.quantityWaste + i.quantityReturned + (i.quantityGiveaway || 0)));

                        if (carryOver > 0) {
                            activeItemsList.push({
                                shopId: latestSettled.shopId,
                                shopName: latestSettled.shopName,
                                contactPhone: latestSettled.contactPhone,
                                orderNumber: latestSettled.orderNumber,
                                productId: i.productId,
                                variantId: i.variantId || undefined,
                                productName: i.productName,
                                variantName: i.variantName || undefined,
                                qty: carryOver,
                                unitPrice: i.unitPrice,
                                unitCost: i.unitCost
                            });
                        }
                    });
                }
            }
        });

        return activeItemsList;
    }, [consignmentOrders]);

    // Group pending & carry-over stock by Shop
    const shopCardsData = useMemo(() => {
        const shopMap: Record<string, {
            shopId: string;
            shopName: string;
            contactPhone?: string;
            totalQty: number;
            totalValue: number;
            items: {
                productId: string;
                variantId?: string;
                productName: string;
                variantName?: string;
                qty: number;
                unitPrice: number;
                unitCost: number;
                orderNumber: string;
            }[];
        }> = {};

        activeConsignmentItems.forEach(item => {
            if (!shopMap[item.shopId]) {
                const shopInfo = externalShops.find(s => s.id === item.shopId);
                shopMap[item.shopId] = {
                    shopId: item.shopId,
                    shopName: item.shopName,
                    contactPhone: shopInfo?.contactPhone || item.contactPhone || undefined,
                    totalQty: 0,
                    totalValue: 0,
                    items: []
                };
            }

            shopMap[item.shopId].totalQty += item.qty;
            shopMap[item.shopId].totalValue += item.qty * item.unitPrice;

            const existingItem = shopMap[item.shopId].items.find(
                i => i.productId === item.productId && i.variantId === item.variantId
            );

            if (existingItem) {
                existingItem.qty += item.qty;
            } else {
                shopMap[item.shopId].items.push({
                    productId: item.productId,
                    variantId: item.variantId,
                    productName: item.productName,
                    variantName: item.variantName,
                    qty: item.qty,
                    unitPrice: item.unitPrice,
                    unitCost: item.unitCost,
                    orderNumber: item.orderNumber
                });
            }
        });

        return Object.values(shopMap).sort((a, b) => b.totalQty - a.totalQty);
    }, [activeConsignmentItems, externalShops]);

    // Group pending stock by Product
    const productData = useMemo(() => {
        const productMap: Record<string, {
            productId: string;
            productName: string;
            variantId?: string;
            variantName?: string;
            totalPendingQty: number;
            totalValue: number;
            shops: { shopName: string; qty: number; orderNumber: string }[];
        }> = {};

        activeConsignmentItems.forEach(item => {
            const key = item.variantId ? `${item.productId}-${item.variantId}` : item.productId;
            if (!productMap[key]) {
                productMap[key] = {
                    productId: item.productId,
                    productName: item.productName,
                    variantId: item.variantId,
                    variantName: item.variantName,
                    totalPendingQty: 0,
                    totalValue: 0,
                    shops: []
                };
            }

            productMap[key].totalPendingQty += item.qty;
            productMap[key].totalValue += item.qty * item.unitPrice;
            productMap[key].shops.push({
                shopName: item.shopName,
                qty: item.qty,
                orderNumber: item.orderNumber
            });
        });

        return Object.values(productMap).sort((a, b) => b.totalPendingQty - a.totalPendingQty);
    }, [activeConsignmentItems]);

    const totalPendingItems = shopCardsData.reduce((sum, shop) => sum + shop.totalQty, 0);
    const totalPendingValue = shopCardsData.reduce((sum, shop) => sum + shop.totalValue, 0);

    const handleOpenBill = (shop: typeof shopCardsData[0]) => {
        if (!onOpenNextDayBill) return;
        const carryOverItems: PendingCarryOverItem[] = shop.items.map(item => ({
            id: item.productId,
            name: item.productName + (item.variantName ? ` (${item.variantName})` : ''),
            price: item.unitPrice,
            amount: item.qty
        }));
        onOpenNextDayBill(shop.shopId, carryOverItems);
    };

    return (
        <div className="space-y-6 animate-in fade-in duration-300">
            {/* Header Stats */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-gradient-to-br from-amber-50/90 via-amber-50/40 to-orange-50/30 border border-amber-200/70 rounded-3xl p-5 sm:p-6 flex items-center gap-4 shadow-sm hover:shadow-md transition-all duration-200">
                    <div className="w-14 h-14 bg-amber-500/10 border border-amber-500/20 rounded-2xl flex items-center justify-center text-amber-600 shrink-0 shadow-inner">
                        <Package size={26} className="stroke-[2.2]" />
                    </div>
                    <div>
                        <p className="text-amber-800/70 text-xs font-bold uppercase tracking-wider">สินค้าฝากขายคงค้างรวม</p>
                        <h3 className="text-2xl sm:text-3xl font-black text-amber-900 tracking-tight mt-0.5">
                            {totalPendingItems.toLocaleString()} <span className="text-sm sm:text-base font-bold text-amber-700/80">ชิ้น</span>
                        </h3>
                    </div>
                </div>
                <div className="bg-gradient-to-br from-emerald-50/90 via-emerald-50/40 to-teal-50/30 border border-emerald-200/70 rounded-3xl p-5 sm:p-6 flex items-center gap-4 shadow-sm hover:shadow-md transition-all duration-200">
                    <div className="w-14 h-14 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl flex items-center justify-center text-emerald-600 shrink-0 shadow-inner">
                        <Clock size={26} className="stroke-[2.2]" />
                    </div>
                    <div>
                        <p className="text-emerald-800/70 text-xs font-bold uppercase tracking-wider">มูลค่ารอเรียกเก็บรวม (In-Transit)</p>
                        <h3 className="text-2xl sm:text-3xl font-black text-emerald-900 tracking-tight mt-0.5">
                            {formatCurrency(totalPendingValue)}
                        </h3>
                    </div>
                </div>
            </div>

            {/* View Mode Switcher */}
            <div className="flex justify-between items-center bg-white p-1.5 rounded-2xl border border-stone-200/80 shadow-xs">
                <div className="flex gap-1.5 p-0.5 bg-stone-100/90 rounded-xl">
                    <button
                        onClick={() => setViewMode('shops')}
                        className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 transition-all cursor-pointer ${
                            viewMode === 'shops'
                                ? 'bg-white text-stone-850 shadow-xs'
                                : 'text-stone-500 hover:text-stone-800'
                        }`}
                    >
                        <Store size={16} />
                        รายสาขา ({shopCardsData.length})
                    </button>
                    <button
                        onClick={() => setViewMode('products')}
                        className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 transition-all cursor-pointer ${
                            viewMode === 'products'
                                ? 'bg-white text-stone-850 shadow-xs'
                                : 'text-stone-500 hover:text-stone-800'
                        }`}
                    >
                        <Package size={16} />
                        รายเมนู ({productData.length})
                    </button>
                </div>
            </div>

            {/* View Mode: Shops Cards */}
            {viewMode === 'shops' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    {shopCardsData.length === 0 ? (
                        <div className="col-span-full bg-white p-16 text-center rounded-3xl border border-stone-200/80 shadow-sm text-stone-500">
                            <Store className="w-14 h-14 mx-auto text-stone-300 mb-3" />
                            <p className="font-bold text-lg text-stone-700">ไม่มีสต็อกสินค้าคงค้างตามสาขา</p>
                            <p className="text-xs text-stone-400 mt-1 font-medium">เมื่อมีการส่งสินค้าไปฝากขายหรือมีสินค้าขายต่อ จะปรากฏขึ้นที่นี่</p>
                        </div>
                    ) : (
                        shopCardsData.map(shop => (
                            <div 
                                key={shop.shopId} 
                                className="bg-white border border-stone-200/80 rounded-3xl p-5 sm:p-6 shadow-sm hover:shadow-md transition-all duration-200 flex flex-col justify-between gap-5 group"
                            >
                                <div className="space-y-4">
                                    {/* Shop Top Header */}
                                    <div className="flex justify-between items-start gap-3">
                                        <div className="flex items-center gap-3.5 min-w-0">
                                            <div className="w-12 h-12 bg-stone-100 text-stone-700 rounded-2xl flex items-center justify-center font-bold shrink-0 border border-stone-200/60 shadow-inner group-hover:bg-emerald-50 group-hover:text-emerald-700 group-hover:border-emerald-200 transition-colors">
                                                <Store size={22} className="stroke-[2.2]" />
                                            </div>
                                            <div className="truncate">
                                                <h4 className="font-black text-stone-850 text-base sm:text-lg truncate tracking-tight">{shop.shopName}</h4>
                                                {shop.contactPhone ? (
                                                    <p className="text-xs text-stone-400 font-semibold mt-0.5">โทร: {shop.contactPhone}</p>
                                                ) : (
                                                    <p className="text-xs text-stone-300 font-medium mt-0.5">สาขาภายนอก</p>
                                                )}
                                            </div>
                                        </div>
                                        <div className="text-right bg-emerald-50/90 border border-emerald-200/80 px-3.5 py-1.5 rounded-2xl shrink-0 shadow-2xs">
                                            <p className="text-[10px] uppercase font-black tracking-wider text-emerald-600">ค้างรวม</p>
                                            <p className="text-lg sm:text-xl font-black text-emerald-850 leading-none mt-0.5">
                                                {shop.totalQty} <span className="text-xs font-bold text-emerald-600">ชิ้น</span>
                                            </p>
                                        </div>
                                    </div>

                                    {/* Items List in Shop */}
                                    <div className="bg-stone-50/80 rounded-2xl p-3.5 border border-stone-200/60 space-y-2">
                                        <div className="flex justify-between items-center px-1">
                                            <p className="text-[11px] font-bold text-stone-500 uppercase tracking-wider">รายการขนมคงค้างที่สาขา</p>
                                            <span className="text-[10px] font-bold text-stone-400 rounded-full bg-stone-200/70 px-2 py-0.5">{shop.items.length} รายการ</span>
                                        </div>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                            {shop.items.map((item, idx) => (
                                                <div 
                                                    key={idx} 
                                                    className="bg-white px-3 py-2 rounded-xl border border-stone-200/80 flex justify-between items-center shadow-2xs hover:border-stone-300 transition-colors"
                                                >
                                                    <div className="min-w-0 pr-2">
                                                        <span className="font-bold text-stone-850 text-xs block truncate">{item.productName}</span>
                                                        {item.variantName && <span className="text-stone-400 block text-[10px] truncate font-medium">({item.variantName})</span>}
                                                    </div>
                                                    <span className="bg-amber-50 text-amber-900 border border-amber-200/80 font-black px-2.5 py-0.5 rounded-full text-xs shrink-0 shadow-2xs">
                                                        {item.qty} ชิ้น
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                </div>

                                {/* Open Next-day Bill Action Button */}
                                {onOpenNextDayBill && (
                                    <button
                                        type="button"
                                        onClick={() => handleOpenBill(shop)}
                                        className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-2xl font-bold transition-all shadow-sm hover:shadow-md hover:shadow-emerald-600/20 active:scale-[0.99] flex items-center justify-center gap-2 text-sm cursor-pointer"
                                    >
                                        <Sparkles size={16} className="text-emerald-200" />
                                        <span>เปิดบิลวันถัดไป (เติมของ / ขายต่อ)</span>
                                        <ArrowRight size={16} className="text-emerald-200" />
                                    </button>
                                )}
                            </div>
                        ))
                    )}
                </div>
            )}

            {/* View Mode: Product Cards */}
            {viewMode === 'products' && (
                <div className="bg-white border border-stone-200/80 rounded-3xl overflow-hidden shadow-sm">
                    <div className="px-6 py-4 border-b border-stone-100 bg-stone-50/80 flex justify-between items-center">
                        <h3 className="font-bold text-stone-850 text-sm sm:text-base">รายละเอียดสต็อกคงค้างรายเมนู</h3>
                        <span className="text-xs font-bold text-stone-500 rounded-full bg-stone-200/70 px-2.5 py-0.5">{productData.length} เมนู</span>
                    </div>
                    
                    {productData.length === 0 ? (
                        <div className="p-16 text-center text-stone-500">
                            <Package className="w-14 h-14 mx-auto text-stone-300 mb-3" />
                            <p className="font-bold text-stone-700">ไม่มีสินค้าคงค้างตามร้านฝากขาย</p>
                        </div>
                    ) : (
                        <div className="divide-y divide-stone-100">
                            {productData.map((item, idx) => (
                                <div key={idx} className="p-4 sm:p-6 hover:bg-stone-50/50 transition-colors">
                                    <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3 mb-3">
                                        <div>
                                            <h4 className="font-bold text-stone-850 text-base sm:text-lg">
                                                {item.productName}
                                                {item.variantName && <span className="text-stone-500 ml-2 text-sm font-medium">({item.variantName})</span>}
                                            </h4>
                                        </div>
                                        <div className="flex gap-4 items-center bg-stone-50/90 border border-stone-200/80 px-4 py-2 rounded-2xl w-fit shadow-2xs">
                                            <div className="text-right">
                                                <p className="text-[10px] text-stone-400 font-bold uppercase tracking-wider mb-0.5">ค้างทั้งหมด</p>
                                                <p className="font-black text-amber-700 text-base sm:text-lg leading-none">{item.totalPendingQty} ชิ้น</p>
                                            </div>
                                            <div className="w-px h-7 bg-stone-200"></div>
                                            <div className="text-right">
                                                <p className="text-[10px] text-stone-400 font-bold uppercase tracking-wider mb-0.5">มูลค่า</p>
                                                <p className="font-black text-emerald-700 text-base sm:text-lg leading-none">{formatCurrency(item.totalValue)}</p>
                                            </div>
                                        </div>
                                    </div>
                                    
                                    <div>
                                        <p className="text-xs text-stone-400 mb-2 flex items-center gap-1 font-semibold">
                                            <Store size={13} className="text-stone-400" /> กระจายอยู่ตามสาขา:
                                        </p>
                                        <div className="flex flex-wrap gap-2">
                                            {item.shops.map((shop, sIdx) => (
                                                <div key={sIdx} className="bg-white border border-stone-200/80 shadow-2xs rounded-xl px-3 py-1.5 flex items-center gap-2 text-xs">
                                                    <span className="font-semibold text-stone-700">{shop.shopName}</span>
                                                    <span className="bg-amber-50 text-amber-900 border border-amber-200/70 font-black px-2 py-0.5 rounded-full text-[11px]">{shop.qty} ชิ้น</span>
                                                    <span className="text-stone-400 text-[10px] ml-0.5 font-medium">#{shop.orderNumber}</span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};
