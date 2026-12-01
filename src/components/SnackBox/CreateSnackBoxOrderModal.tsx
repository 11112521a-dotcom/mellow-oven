// ============================================================
// Create Snack Box Order Modal
// Select Set Menu → Input quantity → Live receipt summary → Create order
// ============================================================

import React, { useState, useMemo } from 'react';
import { useStore } from '../../store';
import { Product, PackagingOption, SnackBoxSetItem } from '@/types';
import { SnackBoxSet } from '../../../types';
import { motion, AnimatePresence } from 'framer-motion';
import {
    X, ShoppingBag, User, Phone, MapPin, Calendar,
    Clock, FileText, DollarSign, TrendingUp, Package,
    ChevronDown, Loader2, Save, ToggleLeft, ToggleRight,
    Calculator, Gift, Truck
} from 'lucide-react';
import { NumberInput } from '../ui/NumberInput';

interface CreateSnackBoxOrderModalProps {
    onClose: () => void;
    onSuccess?: () => void;
}

export const CreateSnackBoxOrderModal: React.FC<CreateSnackBoxOrderModalProps> = ({
    onClose,
    onSuccess
}) => {
    const {
        snackBoxSets,
        products,
        packagingOptions,
        createSnackBoxOrder
    } = useStore() as any;

    const [isSaving, setIsSaving] = useState(false);
    const [selectedSetId, setSelectedSetId] = useState('');
    const [quantity, setQuantity] = useState(1);

    const [form, setForm] = useState({
        customerName: '',
        customerPhone: '',
        customerAddress: '',
        deliveryDate: '',
        deliveryTime: '',
        notes: '',
        useManualPrice: false,
        manualPrice: 0,
        discountNote: ''
    });

    // Get active sets only
    const activeSets = (snackBoxSets || []).filter((s: SnackBoxSet) => s.isActive);

    // Selected set details
    const selectedSet: SnackBoxSet | null = activeSets.find((s: SnackBoxSet) => s.id === selectedSetId) || null;

    // Calculate pricing & costs
    const pricing = useMemo(() => {
        if (!selectedSet) return null;

        const pricePerSet = selectedSet.price;
        const packaging = packagingOptions?.find((p: PackagingOption) => p.id === selectedSet.packagingId);
        const packagingCostPerSet = packaging?.extraCost || 0;

        // Estimate cost per set from products in the set
        let estimatedCostPerSet = 0;
        selectedSet.items.forEach((item: SnackBoxSetItem) => {
            // If specific productIds are assigned, calculate from their cost
            if (item.productIds && item.productIds.length > 0) {
                const itemProducts = products.filter((p: Product) => item.productIds.includes(p.id));
                if (itemProducts.length > 0) {
                    const avgCost = itemProducts.reduce((sum: number, p: Product) => sum + (p.cost || 0), 0) / itemProducts.length;
                    estimatedCostPerSet += avgCost * item.quantity;
                }
            } else {
                // No specific products, try to estimate from category
                const categoryProducts = products.filter((p: Product) =>
                    p.category === item.category && p.isActive
                );
                if (categoryProducts.length > 0) {
                    const avgCost = categoryProducts.reduce((sum: number, p: Product) => sum + (p.cost || 0), 0) / categoryProducts.length;
                    estimatedCostPerSet += avgCost * item.quantity;
                }
            }
        });

        // Add packaging cost to estimated cost
        estimatedCostPerSet += packagingCostPerSet;

        const subtotal = pricePerSet * quantity;
        const totalPackagingCost = packagingCostPerSet * quantity;
        const calculatedTotal = subtotal + totalPackagingCost;
        const finalPrice = form.useManualPrice ? form.manualPrice : calculatedTotal;
        const totalEstimatedCost = estimatedCostPerSet * quantity;
        const estimatedProfit = finalPrice - totalEstimatedCost;

        return {
            pricePerSet,
            packagingCostPerSet,
            estimatedCostPerSet,
            subtotal,
            totalPackagingCost,
            calculatedTotal,
            finalPrice,
            totalEstimatedCost,
            estimatedProfit,
            profitMargin: finalPrice > 0 ? ((estimatedProfit / finalPrice) * 100) : 0
        };
    }, [selectedSet, quantity, form.useManualPrice, form.manualPrice, products, packagingOptions]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const { name, value, type } = e.target;
        setForm(prev => ({
            ...prev,
            [name]: type === 'number' ? parseFloat(value) || 0 : value
        }));
    };

    const toggleManualPrice = () => {
        setForm(prev => ({
            ...prev,
            useManualPrice: !prev.useManualPrice,
            manualPrice: prev.useManualPrice ? 0 : (pricing?.calculatedTotal || 0)
        }));
    };

    const handleSubmit = async () => {
        if (!selectedSet || !pricing) {
            alert('กรุณาเลือก Set Menu');
            return;
        }
        if (!form.customerName.trim()) {
            alert('กรุณาใส่ชื่อลูกค้า');
            return;
        }
        if (quantity < selectedSet.minQuantity) {
            alert(`จำนวนขั้นต่ำ ${selectedSet.minQuantity} ชุด`);
            return;
        }

        setIsSaving(true);
        try {
            const packaging = packagingOptions?.find((p: PackagingOption) => p.id === selectedSet.packagingId);

            await createSnackBoxOrder({
                setId: selectedSet.id,
                setName: selectedSet.name,
                setNameThai: selectedSet.nameThai,
                customerName: form.customerName,
                customerPhone: form.customerPhone,
                customerAddress: form.customerAddress,
                quantity,
                pricePerSet: pricing.pricePerSet,
                packagingCost: packaging?.extraCost || 0,
                subtotal: pricing.subtotal,
                totalPackagingCost: pricing.totalPackagingCost,
                totalPrice: pricing.finalPrice,
                estimatedCostPerSet: pricing.estimatedCostPerSet,
                totalEstimatedCost: pricing.totalEstimatedCost,
                estimatedProfit: pricing.estimatedProfit,
                useManualPrice: form.useManualPrice,
                manualPrice: form.useManualPrice ? form.manualPrice : null,
                discountNote: form.discountNote,
                deliveryDate: form.deliveryDate,
                deliveryTime: form.deliveryTime,
                notes: form.notes,
                status: 'pending',
                profitRecorded: false
            });

            onSuccess?.();
            onClose();
        } catch (error) {
            console.error('Create order error:', error);
            alert('เกิดข้อผิดพลาดในการสร้างออเดอร์');
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto">
            <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col my-auto"
            >
                {/* Header */}
                <div className="p-5 border-b border-gray-100 flex items-center justify-between bg-amber-50/50">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 bg-amber-500 text-white rounded-xl shadow-md shadow-amber-200">
                            <Gift size={22} />
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-gray-800">สร้างออเดอร์ Snack Box ใหม่</h2>
                            <p className="text-xs text-gray-500">เลือก Set Menu และระบุข้อมูลจัดส่ง</p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-2 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100 transition"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Body - Grid Layout */}
                <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Left Column: Form Fields */}
                    <div className="space-y-4">
                        {/* Set Selection */}
                        <div>
                            <label className="block text-xs font-semibold text-gray-700 mb-1">
                                เลือก Set Menu <span className="text-red-500">*</span>
                            </label>
                            <div className="relative">
                                <select
                                    value={selectedSetId}
                                    onChange={(e) => {
                                        setSelectedSetId(e.target.value);
                                        const foundSet = activeSets.find((s: SnackBoxSet) => s.id === e.target.value);
                                        if (foundSet) {
                                            setQuantity(Math.max(1, foundSet.minQuantity));
                                        }
                                    }}
                                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition appearance-none"
                                >
                                    <option value="">-- เลือก Set Menu --</option>
                                    {activeSets.map((s: SnackBoxSet) => (
                                        <option key={s.id} value={s.id}>
                                            {s.nameThai || s.name} {((s as any).code ? `(${(s as any).code})` : '')} - ฿{s.price}/ชุด (ขั้นต่ำ {s.minQuantity} ชุด)
                                        </option>
                                    ))}
                                </select>
                                <ChevronDown size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                            </div>
                        </div>

                        {/* Selected Set Details Card */}
                        {selectedSet && (
                            <div className="p-3 bg-amber-50/70 border border-amber-200/60 rounded-xl text-xs space-y-1">
                                <p className="font-bold text-amber-900">{selectedSet.nameThai || selectedSet.name}</p>
                                <p className="text-amber-700">{selectedSet.description}</p>
                                <div className="pt-1 flex flex-wrap gap-1">
                                    {selectedSet.items.map((item: SnackBoxSetItem, idx: number) => (
                                        <span key={idx} className="px-2 py-0.5 bg-white/80 border border-amber-200 rounded-md text-[11px] text-amber-800">
                                            {item.category}: {item.quantity} ชิ้น
                                        </span>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Quantity Input */}
                        <div>
                            <label className="block text-xs font-semibold text-gray-700 mb-1">
                                จำนวนชุด <span className="text-red-500">*</span>
                                {selectedSet && (
                                    <span className="text-gray-400 font-normal ml-1">
                                        (ขั้นต่ำ {selectedSet.minQuantity} ชุด)
                                    </span>
                                )}
                            </label>
                            <NumberInput
                                value={quantity}
                                onChange={(val) => setQuantity(val)}
                                min={selectedSet ? selectedSet.minQuantity : 1}
                                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition"
                            />
                        </div>

                        {/* Customer Information */}
                        <div className="border-t border-gray-100 pt-3 space-y-3">
                            <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1">
                                <User size={14} /> ข้อมูลลูกค้า
                            </h3>

                            <div>
                                <label className="block text-xs text-gray-600 mb-1">ชื่อลูกค้า / หน่วยงาน <span className="text-red-500">*</span></label>
                                <input
                                    type="text"
                                    name="customerName"
                                    value={form.customerName}
                                    onChange={handleChange}
                                    placeholder="เช่น บริษัท เออบานี่ จำกัด"
                                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition"
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs text-gray-600 mb-1">เบอร์โทรศัพท์</label>
                                    <input
                                        type="text"
                                        name="customerPhone"
                                        value={form.customerPhone}
                                        onChange={handleChange}
                                        placeholder="081-234-5678"
                                        className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs text-gray-600 mb-1">เวลาส่งมอบ</label>
                                    <input
                                        type="time"
                                        name="deliveryTime"
                                        value={form.deliveryTime}
                                        onChange={handleChange}
                                        className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs text-gray-600 mb-1">วันที่ส่งมอบ</label>
                                <input
                                    type="date"
                                    name="deliveryDate"
                                    value={form.deliveryDate}
                                    onChange={handleChange}
                                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition"
                                />
                            </div>

                            <div>
                                <label className="block text-xs text-gray-600 mb-1">สถานที่จัดส่ง</label>
                                <textarea
                                    name="customerAddress"
                                    value={form.customerAddress}
                                    onChange={handleChange}
                                    rows={2}
                                    placeholder="ที่อยู่จัดส่ง..."
                                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Right Column: Pricing Summary & Override */}
                    <div className="space-y-4 flex flex-col justify-between">
                        <div className="space-y-4">
                            {/* Live Pricing Summary Box */}
                            <div className="bg-gradient-to-br from-gray-900 to-gray-800 text-white rounded-2xl p-5 shadow-xl space-y-3">
                                <div className="flex items-center justify-between border-b border-gray-700/60 pb-3">
                                    <span className="text-xs text-gray-400 font-medium flex items-center gap-1.5">
                                        <Calculator size={16} className="text-amber-400" /> สรุปราคาคำนวณสด
                                    </span>
                                    <span className="px-2 py-0.5 bg-amber-500/20 text-amber-300 text-[10px] font-bold rounded-full border border-amber-500/30">
                                        Snack Box
                                    </span>
                                </div>

                                {pricing ? (
                                    <div className="space-y-2 text-xs">
                                        <div className="flex justify-between text-gray-300">
                                            <span>ราคาเมนู ({quantity} ชุด x ฿{pricing.pricePerSet})</span>
                                            <span className="font-semibold">฿{pricing.subtotal.toLocaleString()}</span>
                                        </div>
                                        {pricing.totalPackagingCost > 0 && (
                                            <div className="flex justify-between text-gray-300">
                                                <span>ค่าบรรจุภัณฑ์ (฿{pricing.packagingCostPerSet}/ชุด)</span>
                                                <span className="font-semibold">฿{pricing.totalPackagingCost.toLocaleString()}</span>
                                            </div>
                                        )}
                                        <div className="border-t border-gray-700/60 pt-2 flex justify-between items-baseline">
                                            <span className="text-sm font-bold text-white">ราคารวมปกติ</span>
                                            <span className="text-xl font-extrabold text-amber-400">฿{pricing.calculatedTotal.toLocaleString()}</span>
                                        </div>

                                        {/* Estimated Profit Indicator */}
                                        <div className="mt-3 p-2.5 bg-gray-800/80 rounded-xl border border-gray-700/80 flex items-center justify-between text-[11px]">
                                            <span className="text-gray-400 flex items-center gap-1">
                                                <TrendingUp size={14} className="text-emerald-400" /> กำไรประมาณการ
                                            </span>
                                            <span className="font-bold text-emerald-400">
                                                ฿{pricing.estimatedProfit.toLocaleString()} ({pricing.profitMargin.toFixed(1)}%)
                                            </span>
                                        </div>
                                    </div>
                                ) : (
                                    <p className="text-xs text-gray-400 py-4 text-center">กรุณาเลือก Set Menu ด้านซ้ายเพื่อคำนวณราคา</p>
                                )}
                            </div>

                            {/* Manual Price Override Option */}
                            <div className="p-4 bg-gray-50 border border-gray-200 rounded-xl space-y-3">
                                <div className="flex items-center justify-between">
                                    <label className="text-xs font-bold text-gray-700 flex items-center gap-1.5 cursor-pointer" onClick={toggleManualPrice}>
                                        {form.useManualPrice ? (
                                            <ToggleRight size={22} className="text-amber-500" />
                                        ) : (
                                            <ToggleLeft size={22} className="text-gray-400" />
                                        )}
                                        กำหนดราคาสั่งซื้อเอง (Manual Price Override)
                                    </label>
                                </div>

                                {form.useManualPrice && (
                                    <div className="space-y-2 pt-1">
                                        <div>
                                            <label className="block text-[11px] text-gray-500 mb-1">ระบุราคาสุทธิที่ตกลงกับลูกค้า (บาท)</label>
                                            <NumberInput
                                                value={form.manualPrice}
                                                onChange={(val) => setForm(prev => ({ ...prev, manualPrice: val }))}
                                                min={0}
                                                className="w-full px-3 py-2 bg-white border border-amber-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 font-bold text-amber-900"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-[11px] text-gray-500 mb-1">เหตุผลส่วนลด / หมายเหตุราคา</label>
                                            <input
                                                type="text"
                                                name="discountNote"
                                                value={form.discountNote}
                                                onChange={handleChange}
                                                placeholder="เช่น ลูกค้าสั่งประจำ ลดพิเศษ 5%"
                                                className="w-full px-3 py-1.5 bg-white border border-gray-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                                            />
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Notes Field */}
                            <div>
                                <label className="block text-xs font-semibold text-gray-700 mb-1">หมายเหตุออเดอร์เพิ่มเติม</label>
                                <textarea
                                    name="notes"
                                    value={form.notes}
                                    onChange={handleChange}
                                    rows={2}
                                    placeholder="เช่น ขอโบว์สีทอง, แยกซอส..."
                                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition"
                                />
                            </div>
                        </div>

                        {/* Action Buttons */}
                        <div className="flex gap-3 pt-4 border-t border-gray-100">
                            <button
                                type="button"
                                onClick={onClose}
                                className="flex-1 py-2.5 border border-gray-300 rounded-xl text-sm font-semibold text-gray-700 hover:bg-gray-50 transition"
                            >
                                ยกเลิก
                            </button>
                            <button
                                type="button"
                                onClick={handleSubmit}
                                disabled={isSaving || !selectedSet || !form.customerName.trim()}
                                className="flex-1 py-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-sm font-bold shadow-lg shadow-amber-200 flex items-center justify-center gap-2 disabled:bg-gray-300 disabled:shadow-none transition"
                            >
                                {isSaving ? (
                                    <>
                                        <Loader2 size={16} className="animate-spin" /> กำลังบันทึก...
                                    </>
                                ) : (
                                    <>
                                        <Save size={16} /> ยืนยันสร้างออเดอร์
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            </motion.div>
        </div>
    );
};
