import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, CheckCircle, Package, ArrowLeft, AlertTriangle, Sparkles, RefreshCw, TrendingUp, Check, Info } from 'lucide-react';
import { useStore } from '../../store';
import { ConsignmentOrder } from '../../../types';

interface ConsignmentSettleModalProps {
    order: ConsignmentOrder;
    onClose: () => void;
    isModal?: boolean;
}

export const ConsignmentSettleModal: React.FC<ConsignmentSettleModalProps> = ({ order, onClose, isModal = true }) => {
    const { settleConsignmentOrder } = useStore();
    
    // Local state for editing quantities
    const [items, setItems] = useState<{
        id: string;
        quantitySold: number;
        quantityCarryOver: number;
        quantityWaste: number;
        quantityReturned: number;
        quantityGiveaway: number;
        lineTotal: number;
    }[]>(order.items.map(item => ({
        id: item.id,
        quantitySold: item.quantitySent, // Default assume all sold
        quantityCarryOver: 0,
        quantityWaste: 0,
        quantityReturned: 0,
        quantityGiveaway: 0,
        lineTotal: item.quantitySent * item.unitPrice
    })));

    const [settleDate, setSettleDate] = useState(new Date().toISOString().split('T')[0]);
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Clean, direct quantity change
    const handleQuantityChange = (itemId: string, field: 'quantitySold' | 'quantityCarryOver' | 'quantityWaste' | 'quantityReturned' | 'quantityGiveaway', value: string) => {
        const val = Math.max(0, parseInt(value) || 0);
        
        setItems(prevItems => prevItems.map(item => {
            if (item.id === itemId) {
                const originalItem = order.items.find(i => i.id === itemId)!;
                const updated = { ...item, [field]: val };
                updated.lineTotal = updated.quantitySold * originalItem.unitPrice;
                return updated;
            }
            return item;
        }));
    };

    // Auto-balance remaining unallocated qty into a target field (default: Returned)
    const handleAutoBalanceRow = (itemId: string, targetField: 'quantityReturned' | 'quantityWaste' | 'quantityCarryOver' | 'quantitySold' | 'quantityGiveaway' = 'quantityReturned') => {
        setItems(prevItems => prevItems.map(item => {
            if (item.id === itemId) {
                const originalItem = order.items.find(i => i.id === itemId)!;
                const otherFieldsSum = 
                    (targetField !== 'quantitySold' ? item.quantitySold : 0) +
                    (targetField !== 'quantityCarryOver' ? item.quantityCarryOver : 0) +
                    (targetField !== 'quantityWaste' ? item.quantityWaste : 0) +
                    (targetField !== 'quantityGiveaway' ? item.quantityGiveaway : 0) +
                    (targetField !== 'quantityReturned' ? item.quantityReturned : 0);
                
                const remaining = Math.max(0, originalItem.quantitySent - otherFieldsSum);
                const updated = { ...item, [targetField]: remaining };
                updated.lineTotal = updated.quantitySold * originalItem.unitPrice;
                return updated;
            }
            return item;
        }));
    };

    // Quick fill row-level actions
    const handleSetRowSold = (itemId: string) => {
        setItems(prevItems => prevItems.map(item => {
            if (item.id === itemId) {
                const originalItem = order.items.find(i => i.id === itemId)!;
                return {
                    ...item,
                    quantitySold: originalItem.quantitySent,
                    quantityCarryOver: 0,
                    quantityWaste: 0,
                    quantityReturned: 0,
                    quantityGiveaway: 0,
                    lineTotal: originalItem.quantitySent * originalItem.unitPrice
                };
            }
            return item;
        }));
    };

    const handleSetRowCarryOver = (itemId: string) => {
        setItems(prevItems => prevItems.map(item => {
            if (item.id === itemId) {
                return {
                    ...item,
                    quantitySold: 0,
                    quantityCarryOver: order.items.find(i => i.id === itemId)!.quantitySent,
                    quantityWaste: 0,
                    quantityReturned: 0,
                    quantityGiveaway: 0,
                    lineTotal: 0
                };
            }
            return item;
        }));
    };

    const handleSetRowReturned = (itemId: string) => {
        setItems(prevItems => prevItems.map(item => {
            if (item.id === itemId) {
                return {
                    ...item,
                    quantitySold: 0,
                    quantityCarryOver: 0,
                    quantityWaste: 0,
                    quantityReturned: order.items.find(i => i.id === itemId)!.quantitySent,
                    quantityGiveaway: 0,
                    lineTotal: 0
                };
            }
            return item;
        }));
    };

    // Global quick fill actions for entire sheet
    const handleSetAllSold = () => {
        setItems(prevItems => prevItems.map(item => {
            const originalItem = order.items.find(i => i.id === item.id)!;
            return {
                ...item,
                quantitySold: originalItem.quantitySent,
                quantityCarryOver: 0,
                quantityWaste: 0,
                quantityReturned: 0,
                quantityGiveaway: 0,
                lineTotal: originalItem.quantitySent * originalItem.unitPrice
            };
        }));
    };

    const handleSetAllCarryOver = () => {
        setItems(prevItems => prevItems.map(item => {
            const originalItem = order.items.find(i => i.id === item.id)!;
            return {
                ...item,
                quantitySold: 0,
                quantityCarryOver: originalItem.quantitySent,
                quantityWaste: 0,
                quantityReturned: 0,
                quantityGiveaway: 0,
                lineTotal: 0
            };
        }));
    };

    const handleSetAllReturned = () => {
        setItems(prevItems => prevItems.map(item => {
            const originalItem = order.items.find(i => i.id === item.id)!;
            return {
                ...item,
                quantitySold: 0,
                quantityCarryOver: 0,
                quantityWaste: 0,
                quantityReturned: originalItem.quantitySent,
                quantityGiveaway: 0,
                lineTotal: 0
            };
        }));
    };

    const totalSold = items.reduce((sum, item) => sum + item.quantitySold, 0);
    const totalCarryOver = items.reduce((sum, item) => sum + item.quantityCarryOver, 0);
    const totalWaste = items.reduce((sum, item) => sum + item.quantityWaste, 0);
    const totalGiveaway = items.reduce((sum, item) => sum + item.quantityGiveaway, 0);
    const totalReturned = items.reduce((sum, item) => sum + item.quantityReturned, 0);
    const totalRevenue = items.reduce((sum, item) => sum + item.lineTotal, 0);

    // Calculate Estimated Profit
    const totalCost = items.reduce((sum, item) => {
        const orig = order.items.find(i => i.id === item.id);
        return sum + (item.quantitySold * (orig?.unitCost || 0));
    }, 0);
    const totalProfit = Math.max(0, totalRevenue - totalCost);

    // Check if any row has mismatched total
    const rowDiscrepancies = order.items.map(item => {
        const curr = items.find(i => i.id === item.id)!;
        const allocated = (curr.quantitySold || 0) + (curr.quantityCarryOver || 0) + (curr.quantityWaste || 0) + (curr.quantityGiveaway || 0) + (curr.quantityReturned || 0);
        const diff = item.quantitySent - allocated;
        return { itemId: item.id, productName: item.productName, sent: item.quantitySent, allocated, diff };
    });

    const hasMismatchedRows = rowDiscrepancies.some(r => r.diff !== 0);

    const handleSubmit = async () => {
        if (hasMismatchedRows) {
            const mismatchList = rowDiscrepancies
                .filter(r => r.diff !== 0)
                .map(r => `• ${r.productName}: ยอดส่ง ${r.sent} แต่จัดสรรได้ ${r.allocated} (${r.diff > 0 ? `ขาดอีก ${r.diff}` : `เกินมา ${Math.abs(r.diff)}`})`)
                .join('\n');
            
            if (!window.confirm(`⚠️ พบยอดจัดสรรไม่ตรงกับยอดส่ง:\n\n${mismatchList}\n\nคุณต้องการบันทึกเคลียร์ยอดตามนี้จริงหรือไม่?`)) {
                return;
            }
        }

        setIsSubmitting(true);
        try {
            await settleConsignmentOrder(order.id, items, settleDate);
            onClose();
        } catch (error) {
            console.error('Failed to settle order:', error);
            alert('เกิดข้อผิดพลาดในการบันทึกข้อมูล');
        } finally {
            setIsSubmitting(false);
        }
    };

    const modalBody = (
        <div className={isModal ? "relative w-full max-w-5xl h-[92vh] md:h-auto max-h-[96dvh] md:max-h-[92vh] bg-white rounded-t-3xl md:rounded-3xl shadow-2xl overflow-hidden flex flex-col z-10" : "w-full bg-white rounded-3xl border border-stone-200/80 shadow-sm overflow-hidden flex flex-col"}>
            {/* Header */}
            <div className="bg-emerald-600 p-5 sm:p-6 text-white shrink-0 flex justify-between items-center shadow-xs">
                <div className="flex items-center gap-3.5">
                    {!isModal && (
                        <button 
                            type="button"
                            onClick={onClose}
                            className="p-2 hover:bg-emerald-700/80 rounded-xl transition-colors text-white mr-1 cursor-pointer"
                            title="ย้อนกลับ"
                        >
                            <ArrowLeft className="w-5 h-5" />
                        </button>
                    )}
                    <div>
                        <div className="flex items-center gap-2">
                            <span className="text-[10px] bg-white/20 text-white font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full">
                                ระบบเคลียร์ยอด
                            </span>
                        </div>
                        <h2 className="text-xl sm:text-2xl font-black flex items-center gap-2 mt-0.5 tracking-tight">
                            <CheckCircle className="w-6 h-6 text-emerald-200" />
                            เคลียร์ยอดฝากขาย / ส่งสาขา
                        </h2>
                        <p className="text-emerald-100 text-xs sm:text-sm font-semibold mt-0.5">
                            ร้าน: <strong className="text-white">{order.shopName}</strong> • เลขที่บิล: {order.orderNumber}
                        </p>
                    </div>
                </div>
                {isModal && (
                    <button 
                        onClick={onClose} 
                        className="p-2.5 min-h-[44px] min-w-[44px] flex items-center justify-center hover:bg-emerald-700/80 rounded-2xl transition-colors cursor-pointer"
                        aria-label="ปิด"
                    >
                        <X className="w-6 h-6" />
                    </button>
                )}
            </div>

            {/* Content Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 bg-stone-50/40">
                {/* Date & Global Shortcut Toolbar */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-4 sm:p-5 rounded-2xl border border-stone-200/80 shadow-2xs">
                    <div className="flex flex-wrap items-center gap-4">
                        <div>
                            <label className="block text-xs font-bold text-stone-500 mb-1">วันที่เคลียร์ยอด <span className="text-red-500">*</span></label>
                            <input
                                type="date"
                                value={settleDate}
                                onChange={e => setSettleDate(e.target.value)}
                                className="px-3.5 py-2 border border-stone-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-sm font-medium bg-stone-50/50 shadow-2xs"
                            />
                        </div>
                        <div className="text-xs text-stone-500 font-medium">
                            <span className="text-stone-400">วันที่ส่งของ:</span> <strong className="text-stone-800">{new Date(order.deliveryDate).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' })}</strong>
                        </div>
                    </div>

                    {/* Global Shortcuts Pills */}
                    <div className="flex flex-wrap items-center gap-2 pt-2 lg:pt-0 border-t lg:border-t-0 border-stone-100">
                        <span className="text-[11px] font-bold text-stone-400 uppercase tracking-wider mr-1">กรอกด่วนทั้งบิล:</span>
                        <button
                            type="button"
                            onClick={handleSetAllSold}
                            className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-full text-xs font-bold transition-all shadow-2xs hover:shadow active:scale-95 cursor-pointer"
                        >
                            ✓ ขายได้ทั้งหมด
                        </button>
                        <button
                            type="button"
                            onClick={handleSetAllCarryOver}
                            className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-full text-xs font-bold transition-all shadow-2xs hover:shadow active:scale-95 cursor-pointer"
                        >
                            🔄 เหลือขายต่อทั้งหมด
                        </button>
                        <button
                            type="button"
                            onClick={handleSetAllReturned}
                            className="px-3.5 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 border border-stone-300 rounded-full text-xs font-bold transition-all shadow-2xs hover:shadow active:scale-95 cursor-pointer"
                        >
                            รับคืนดีทั้งหมด
                        </button>
                    </div>
                </div>

                {/* Product Items List (Fine-Dining Card Deck on both Desktop & Mobile) */}
                <div className="space-y-4">
                    {order.items.map((item, idx) => {
                        const currentState = items.find(i => i.id === item.id)!;
                        const allocated = (currentState.quantitySold || 0) + (currentState.quantityCarryOver || 0) + (currentState.quantityWaste || 0) + (currentState.quantityGiveaway || 0) + (currentState.quantityReturned || 0);
                        const diff = item.quantitySent - allocated;

                        return (
                            <div 
                                key={item.id} 
                                className={`bg-white border rounded-3xl p-4 sm:p-5 transition-all duration-200 shadow-2xs hover:shadow-sm ${
                                    diff !== 0 ? 'border-amber-300/80 bg-gradient-to-r from-amber-50/20 via-white to-white' : 'border-stone-200/80'
                                }`}
                            >
                                {/* Card Header */}
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-stone-100">
                                    <div className="flex items-center gap-3">
                                        <div className="w-9 h-9 rounded-xl bg-stone-100 border border-stone-200/70 flex items-center justify-center font-bold text-stone-700 text-xs shadow-inner shrink-0">
                                            #{idx + 1}
                                        </div>
                                        <div>
                                            <h4 className="font-black text-stone-850 text-base sm:text-lg tracking-tight leading-tight">
                                                {item.productName}
                                            </h4>
                                            <div className="flex items-center gap-2 mt-0.5">
                                                {item.variantName && (
                                                    <span className="text-stone-400 text-xs font-medium">({item.variantName})</span>
                                                )}
                                                <span className="text-emerald-700 font-bold text-xs bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200/60">
                                                    @ ฿{item.unitPrice.toLocaleString()} / ชิ้น
                                                </span>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Sent Qty & Row Shortcuts */}
                                    <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                                        <div className="bg-blue-50/90 border border-blue-200/80 text-blue-800 px-3 py-1 rounded-full text-xs font-black flex items-center gap-1.5 shadow-2xs">
                                            <span className="text-[10px] uppercase font-bold text-blue-600">ยอดส่ง</span>
                                            <span className="text-sm">{item.quantitySent}</span>
                                            <span className="text-[10px] font-normal text-blue-500">ชิ้น</span>
                                        </div>

                                        <div className="flex items-center gap-1">
                                            <button
                                                type="button"
                                                onClick={() => handleSetRowSold(item.id)}
                                                className="px-2.5 py-1 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200/80 rounded-full text-xs font-bold transition-all active:scale-95 cursor-pointer shadow-2xs"
                                            >
                                                ขายหมด
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleSetRowCarryOver(item.id)}
                                                className="px-2.5 py-1 bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200/80 rounded-full text-xs font-bold transition-all active:scale-95 cursor-pointer shadow-2xs"
                                            >
                                                🔄 ขายต่อ
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleSetRowReturned(item.id)}
                                                className="px-2.5 py-1 bg-stone-100 text-stone-600 hover:bg-stone-200 border border-stone-300 rounded-full text-xs font-bold transition-all active:scale-95 cursor-pointer shadow-2xs"
                                            >
                                                คืนหมด
                                            </button>
                                        </div>
                                    </div>
                                </div>

                                {/* 5 Capsule Input Chips */}
                                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 pt-4">
                                    {/* 1. Sold (Emerald) */}
                                    <div className="bg-emerald-50/80 border border-emerald-200/90 rounded-2xl p-2.5 flex flex-col justify-between focus-within:ring-2 focus-within:ring-emerald-500/30 focus-within:border-emerald-500 transition-all shadow-2xs">
                                        <label className="block text-[11px] font-black text-emerald-800 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                                            <span>ขายได้</span>
                                            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                                        </label>
                                        <input
                                            type="number"
                                            min="0"
                                            value={currentState.quantitySold}
                                            onChange={e => handleQuantityChange(item.id, 'quantitySold', e.target.value)}
                                            className="w-full text-center py-2 bg-white border border-emerald-200 rounded-xl font-black text-base text-emerald-900 focus:outline-none focus:ring-1 focus:ring-emerald-500 shadow-inner"
                                        />
                                    </div>

                                    {/* 2. CarryOver (Blue) */}
                                    <div className="bg-blue-50/80 border border-blue-200/90 rounded-2xl p-2.5 flex flex-col justify-between focus-within:ring-2 focus-within:ring-blue-500/30 focus-within:border-blue-500 transition-all shadow-2xs">
                                        <label className="block text-[11px] font-black text-blue-800 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                                            <span>🔄 เหลือขายต่อ</span>
                                            <span className="w-2 h-2 rounded-full bg-blue-500"></span>
                                        </label>
                                        <input
                                            type="number"
                                            min="0"
                                            value={currentState.quantityCarryOver}
                                            onChange={e => handleQuantityChange(item.id, 'quantityCarryOver', e.target.value)}
                                            className="w-full text-center py-2 bg-white border border-blue-200 rounded-xl font-black text-base text-blue-900 focus:outline-none focus:ring-1 focus:ring-blue-500 shadow-inner"
                                        />
                                    </div>

                                    {/* 3. Waste (Rose) */}
                                    <div className="bg-rose-50/80 border border-rose-200/90 rounded-2xl p-2.5 flex flex-col justify-between focus-within:ring-2 focus-within:ring-rose-500/30 focus-within:border-rose-500 transition-all shadow-2xs">
                                        <label className="block text-[11px] font-black text-rose-800 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                                            <span>🗑️ ของเสีย</span>
                                            <span className="w-2 h-2 rounded-full bg-rose-500"></span>
                                        </label>
                                        <input
                                            type="number"
                                            min="0"
                                            value={currentState.quantityWaste}
                                            onChange={e => handleQuantityChange(item.id, 'quantityWaste', e.target.value)}
                                            className="w-full text-center py-2 bg-white border border-rose-200 rounded-xl font-black text-base text-rose-900 focus:outline-none focus:ring-1 focus:ring-rose-500 shadow-inner"
                                        />
                                    </div>

                                    {/* 4. Giveaway (Amber) */}
                                    <div className="bg-amber-50/80 border border-amber-200/90 rounded-2xl p-2.5 flex flex-col justify-between focus-within:ring-2 focus-within:ring-amber-500/30 focus-within:border-amber-500 transition-all shadow-2xs">
                                        <label className="block text-[11px] font-black text-amber-800 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                                            <span>🎁 แจก/กิน</span>
                                            <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                                        </label>
                                        <input
                                            type="number"
                                            min="0"
                                            value={currentState.quantityGiveaway}
                                            onChange={e => handleQuantityChange(item.id, 'quantityGiveaway', e.target.value)}
                                            className="w-full text-center py-2 bg-white border border-amber-200 rounded-xl font-black text-base text-amber-900 focus:outline-none focus:ring-1 focus:ring-amber-500 shadow-inner"
                                        />
                                    </div>

                                    {/* 5. Returned (Stone) */}
                                    <div className="bg-stone-100/90 border border-stone-300/90 rounded-2xl p-2.5 flex flex-col justify-between focus-within:ring-2 focus-within:ring-stone-400/30 focus-within:border-stone-500 transition-all shadow-2xs col-span-2 sm:col-span-1">
                                        <label className="block text-[11px] font-black text-stone-700 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                                            <span>↩️ รับคืนดี</span>
                                            <span className="w-2 h-2 rounded-full bg-stone-500"></span>
                                        </label>
                                        <input
                                            type="number"
                                            min="0"
                                            value={currentState.quantityReturned}
                                            onChange={e => handleQuantityChange(item.id, 'quantityReturned', e.target.value)}
                                            className="w-full text-center py-2 bg-white border border-stone-300 rounded-xl font-black text-base text-stone-800 focus:outline-none focus:ring-1 focus:ring-stone-400 shadow-inner"
                                        />
                                    </div>
                                </div>

                                {/* Card Status Footer */}
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3.5 mt-3 border-t border-stone-100">
                                    <div className="flex items-center gap-2">
                                        {diff === 0 ? (
                                            <span className="inline-flex items-center gap-1.5 text-xs font-black text-emerald-800 bg-emerald-50 border border-emerald-200/90 px-3 py-1 rounded-full shadow-2xs">
                                                <Check size={14} className="text-emerald-600 stroke-[3]" />
                                                ✓ ครบพอดี ({allocated}/{item.quantitySent} ชิ้น)
                                            </span>
                                        ) : diff > 0 ? (
                                            <button
                                                type="button"
                                                onClick={() => handleAutoBalanceRow(item.id, 'quantityReturned')}
                                                className="inline-flex items-center gap-1.5 text-xs font-black text-amber-900 bg-amber-100/90 hover:bg-amber-200 border border-amber-300/90 px-3 py-1 rounded-full shadow-2xs transition-all active:scale-95 cursor-pointer"
                                                title="คลิกเพื่อนำยอดขาดไปใส่ในช่องรับคืนดีอัตโนมัติ"
                                            >
                                                <Sparkles size={14} className="text-amber-700" />
                                                ขาดอีก {diff} ชิ้น ➔ คลิกเติมคืน
                                            </button>
                                        ) : (
                                            <span className="inline-flex items-center gap-1.5 text-xs font-black text-rose-800 bg-rose-50 border border-rose-200/90 px-3 py-1 rounded-full shadow-2xs">
                                                <AlertTriangle size={14} className="text-rose-600" />
                                                ❌ เกินมา {Math.abs(diff)} ชิ้น ({allocated}/{item.quantitySent})
                                            </span>
                                        )}
                                    </div>

                                    <div className="flex items-center justify-between sm:justify-end gap-2 text-xs">
                                        <span className="text-stone-400 font-semibold">ยอดขายรายการนี้:</span>
                                        <strong className="text-emerald-700 font-black text-base">
                                            ฿{currentState.lineTotal.toLocaleString()}
                                        </strong>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>

                {/* Summary Stat Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3">
                    <div className="bg-white p-3.5 rounded-2xl border border-stone-200/80 text-center shadow-2xs">
                        <p className="text-[10px] sm:text-xs text-stone-400 font-bold uppercase tracking-wider">ส่งทั้งหมด</p>
                        <p className="text-base sm:text-xl font-black text-stone-850 mt-0.5">{order.totalQuantitySent}</p>
                    </div>
                    <div className="bg-emerald-50/80 p-3.5 rounded-2xl border border-emerald-200/80 text-center shadow-2xs">
                        <p className="text-[10px] sm:text-xs text-emerald-700 font-bold uppercase tracking-wider">ขายได้รวม</p>
                        <p className="text-base sm:text-xl font-black text-emerald-800 mt-0.5">{totalSold}</p>
                    </div>
                    <div className="bg-blue-50/80 p-3.5 rounded-2xl border border-blue-200/80 text-center shadow-2xs">
                        <p className="text-[10px] sm:text-xs text-blue-700 font-bold uppercase tracking-wider">🔄 เหลือขายต่อ</p>
                        <p className="text-base sm:text-xl font-black text-blue-800 mt-0.5">{totalCarryOver}</p>
                    </div>
                    <div className="bg-rose-50/80 p-3.5 rounded-2xl border border-rose-200/80 text-center shadow-2xs">
                        <p className="text-[10px] sm:text-xs text-rose-700 font-bold uppercase tracking-wider">🗑️ เสีย/ทิ้ง</p>
                        <p className="text-base sm:text-xl font-black text-rose-800 mt-0.5">{totalWaste}</p>
                    </div>
                    <div className="bg-amber-50/80 p-3.5 rounded-2xl border border-amber-200/80 text-center shadow-2xs">
                        <p className="text-[10px] sm:text-xs text-amber-700 font-bold uppercase tracking-wider">🎁 แจก/กิน</p>
                        <p className="text-base sm:text-xl font-black text-amber-800 mt-0.5">{totalGiveaway}</p>
                    </div>
                    <div className="bg-stone-100/90 p-3.5 rounded-2xl border border-stone-300/80 text-center shadow-2xs">
                        <p className="text-[10px] sm:text-xs text-stone-600 font-bold uppercase tracking-wider">↩️ รับคืนดี</p>
                        <p className="text-base sm:text-xl font-black text-stone-800 mt-0.5">{totalReturned}</p>
                    </div>
                </div>
            </div>

            {/* Sticky / Floating Bottom Bar */}
            <div className="bg-white p-4 sm:p-5 border-t border-stone-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shrink-0 shadow-[0_-4px_20px_-4px_rgba(0,0,0,0.06)]">
                <div className="flex items-center gap-4 sm:gap-6">
                    <div>
                        <p className="text-[11px] font-bold text-stone-400 uppercase tracking-wider">ยอดเงินที่ต้องรับจริง</p>
                        <p className="text-2xl sm:text-3xl font-black text-emerald-700 tracking-tight leading-none mt-0.5">
                            ฿{totalRevenue.toLocaleString()}
                        </p>
                    </div>
                    {totalProfit > 0 && (
                        <div className="border-l border-stone-200 pl-4 sm:pl-6">
                            <p className="text-[11px] font-bold text-stone-400 uppercase tracking-wider flex items-center gap-1">
                                <TrendingUp size={13} className="text-emerald-600" />
                                กำไรสุทธิโดยประมาณ
                            </p>
                            <p className="text-lg sm:text-xl font-black text-stone-800 leading-none mt-0.5">
                                ฿{totalProfit.toLocaleString()}
                            </p>
                        </div>
                    )}
                </div>

                <div className="flex gap-3 w-full sm:w-auto">
                    <button
                        onClick={onClose}
                        className="flex-1 sm:flex-none px-6 py-3 rounded-2xl font-bold text-stone-600 hover:bg-stone-100 border border-stone-200/80 transition-colors min-h-[48px] flex items-center justify-center text-sm cursor-pointer shadow-2xs"
                    >
                        ย้อนกลับ
                    </button>
                    <button
                        onClick={handleSubmit}
                        disabled={isSubmitting}
                        className="flex-[2] sm:flex-none px-8 py-3 rounded-2xl bg-emerald-600 text-white font-bold hover:bg-emerald-700 active:bg-emerald-800 disabled:opacity-50 transition-all shadow-sm hover:shadow-md hover:shadow-emerald-600/20 active:scale-[0.99] flex items-center justify-center gap-2 min-h-[48px] text-sm cursor-pointer"
                    >
                        <CheckCircle size={18} />
                        {isSubmitting ? 'กำลังบันทึก...' : 'ยืนยันเคลียร์ยอด'}
                    </button>
                </div>
            </div>
        </div>
    );

    if (!isModal) {
        return modalBody;
    }

    return (
        <AnimatePresence>
            <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center p-0 md:p-4">
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="absolute inset-0 bg-stone-900/60 backdrop-blur-sm"
                    onClick={onClose}
                />
                
                <motion.div
                    initial={{ opacity: 0, y: 50, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 50, scale: 0.95 }}
                    transition={{ type: "spring", damping: 25, stiffness: 350 }}
                    className="relative w-full max-w-5xl z-10"
                >
                    {modalBody}
                </motion.div>
            </div>
        </AnimatePresence>
    );
};
