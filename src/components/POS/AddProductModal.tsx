import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Plus, Image as ImageIcon, Loader2, AlertCircle, AlertTriangle, Trash2, Store } from 'lucide-react';
import { useStore } from '@/src/store';
import { supabase } from '@/src/lib/supabase';
import { compressImage } from '@/src/lib/imageCompression';
import {
    MENU_CATEGORIES,
    DistributionMode,
    buildMarketIdsForMode,
    validateProductDraft
} from '@/src/lib/menu/menuUtils';

interface AddProductModalProps {
    isOpen: boolean;
    onClose: () => void;
    onAdd: (newProductData: {
        name: string;
        price: number;
        cost: number;
        category: string;
        flavor: string;
        marketIds: string[];
        imageUrl?: string;
    }) => Promise<void>;
}

export const AddProductModal: React.FC<AddProductModalProps> = ({ isOpen, onClose, onAdd }) => {
    const markets = useStore((state) => state.markets);
    const products = useStore((state) => state.products);

    const [newName, setNewName] = useState('');
    const [newPrice, setNewPrice] = useState('');
    const [newCost, setNewCost] = useState('');
    const [newCategory, setNewCategory] = useState('Cake');
    const [newFlavor, setNewFlavor] = useState('');
    const [distributionMode, setDistributionMode] = useState<DistributionMode>('all');
    const [selectedMarkets, setSelectedMarkets] = useState<string[]>([]);
    const [imageFile, setImageFile] = useState<File | null>(null);
    const [imagePreview, setImagePreview] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState<string | null>(null);
    const [showErrors, setShowErrors] = useState(false);

    const objectUrlRef = useRef<string | null>(null);

    const revokeCurrentPreview = () => {
        if (objectUrlRef.current) {
            URL.revokeObjectURL(objectUrlRef.current);
            objectUrlRef.current = null;
        }
    };

    useEffect(() => {
        return () => {
            revokeCurrentPreview();
        };
    }, []);

    useEffect(() => {
        if (!isOpen) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && !isSubmitting) {
                onClose();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, isSubmitting, onClose]);

    const validation = useMemo(() => {
        const parsedPrice = newPrice.trim() === '' ? Number.NaN : Number(newPrice);
        const parsedCost = newCost.trim() === '' ? 0 : Number(newCost);
        return validateProductDraft(
            {
                name: newName,
                price: parsedPrice,
                cost: parsedCost,
                distributionMode,
                selectedMarketIds: selectedMarkets
            },
            products
        );
    }, [newName, newPrice, newCost, distributionMode, selectedMarkets, products]);

    const resetForm = () => {
        revokeCurrentPreview();
        setNewName('');
        setNewPrice('');
        setNewCost('');
        setNewCategory('Cake');
        setNewFlavor('');
        setDistributionMode('all');
        setSelectedMarkets([]);
        setImageFile(null);
        setImagePreview(null);
        setSubmitError(null);
        setShowErrors(false);
    };

    const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        revokeCurrentPreview();
        const previewUrl = URL.createObjectURL(file);
        objectUrlRef.current = previewUrl;
        setImagePreview(previewUrl);
        setSubmitError(null);

        try {
            const compressed = await compressImage(file, {
                maxWidth: 800,
                maxHeight: 800,
                quality: 0.8
            });
            setImageFile(compressed);
        } catch (err) {
            console.error('Image compression failed:', err);
            setImageFile(file);
        }
    };

    const handleClearImage = () => {
        revokeCurrentPreview();
        setImageFile(null);
        setImagePreview(null);
    };

    const uploadImage = async (): Promise<string | undefined> => {
        if (!imageFile) return undefined;
        const fileExt = imageFile.name.split('.').pop() || 'webp';
        const filePath = `products/${crypto.randomUUID()}.${fileExt}`;

        const { error: uploadError } = await supabase.storage
            .from('product-images')
            .upload(filePath, imageFile, { upsert: true });

        if (uploadError) {
            throw new Error(`อัปโหลดรูปภาพไม่สำเร็จ: ${uploadError.message}`);
        }

        const { data } = supabase.storage.from('product-images').getPublicUrl(filePath);
        return data.publicUrl;
    };

    const toggleMarketSelection = (marketId: string) => {
        setSelectedMarkets((prev) =>
            prev.includes(marketId)
                ? prev.filter((id) => id !== marketId)
                : [...prev, marketId]
        );
    };

    const handleAdd = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        if (isSubmitting) return;

        setShowErrors(true);
        setSubmitError(null);

        if (validation.errors.length > 0) {
            return;
        }

        setIsSubmitting(true);
        try {
            const imageUrl = await uploadImage();
            const parsedPrice = Number(newPrice);
            const parsedCost = newCost.trim() === '' ? 0 : Number(newCost);

            await onAdd({
                name: newName.trim(),
                price: parsedPrice,
                cost: parsedCost,
                category: newCategory,
                flavor: newFlavor.trim(),
                marketIds: buildMarketIdsForMode(distributionMode, selectedMarkets),
                imageUrl
            });

            resetForm();
        } catch (err) {
            const message = err instanceof Error ? err.message : 'เพิ่มเมนูไม่สำเร็จ กรุณาลองใหม่';
            setSubmitError(message);
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <AnimatePresence>
            {isOpen && (
                <div className="fixed inset-0 z-[101] flex items-end md:items-center justify-center p-0 md:p-4 pointer-events-none">
                    {/* Backdrop */}
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={() => {
                            if (!isSubmitting) onClose();
                        }}
                        className="absolute inset-0 bg-stone-900/40 backdrop-blur-xs pointer-events-auto"
                    />

                    {/* Modal */}
                    <motion.div
                        initial={{ opacity: 0, y: 40, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 40, scale: 0.96 }}
                        transition={{ type: 'spring', damping: 26, stiffness: 320 }}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="add-product-modal-title"
                        className="relative w-full max-w-2xl h-[90dvh] md:h-auto max-h-[90dvh] md:max-h-[88vh] bg-[#FFFBF5] border border-[#E7DDD1] rounded-t-3xl md:rounded-3xl shadow-2xl overflow-hidden flex flex-col z-10 pointer-events-auto"
                    >
                        {/* Header */}
                        <div className="p-5 md:p-6 border-b border-[#E7DDD1] flex justify-between items-center bg-[#F6EFE6] flex-shrink-0">
                            <div>
                                <h2 id="add-product-modal-title" className="text-xl md:text-2xl font-bold text-[#2C1E16] tracking-tight">
                                    เพิ่มเมนูใหม่
                                </h2>
                                <p className="text-xs md:text-sm text-stone-500 mt-0.5">
                                    กรอกข้อมูลพื้นฐาน ราคา ต้นทุน และช่องทางการขาย
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={onClose}
                                disabled={isSubmitting}
                                className="p-2.5 min-w-[44px] min-h-[44px] bg-white hover:bg-stone-50 rounded-full border border-[#E7DDD1] shadow-xs transition-colors flex items-center justify-center disabled:opacity-50"
                                aria-label="ปิดหน้าต่าง"
                            >
                                <X size={20} className="text-[#2C1E16]" />
                            </button>
                        </div>

                        {/* Content */}
                        <form onSubmit={handleAdd} className="flex flex-col flex-1 min-h-0">
                            <div className="p-5 md:p-6 overflow-y-auto flex-1 min-h-0 space-y-5">
                                {(submitError || (showErrors && validation.errors.length > 0)) && (
                                    <div className="bg-rose-50 border border-rose-200 text-[#BE123C] p-3.5 rounded-2xl text-xs space-y-1">
                                        <div className="font-bold flex items-center gap-1.5">
                                            <AlertCircle size={15} />
                                            <span>กรุณาตรวจสอบข้อมูลก่อนบันทึก</span>
                                        </div>
                                        {submitError && <p>• {submitError}</p>}
                                        {showErrors &&
                                            validation.errors.map((errMsg) => <p key={errMsg}>• {errMsg}</p>)}
                                    </div>
                                )}

                                {validation.warnings.length > 0 && newName.trim() && newPrice.trim() && (
                                    <div className="bg-amber-50 border border-amber-200 text-amber-800 p-3 rounded-2xl text-xs space-y-1">
                                        <div className="font-bold flex items-center gap-1.5">
                                            <AlertTriangle size={14} />
                                            <span>ข้อสังเกต (บันทึกได้)</span>
                                        </div>
                                        {validation.warnings.map((warn) => (
                                            <p key={warn}>• {warn}</p>
                                        ))}
                                    </div>
                                )}

                                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                    {/* Left Col - Image Upload */}
                                    <div className="md:col-span-1 space-y-2">
                                        <label className="relative h-40 md:h-auto md:aspect-square bg-white border-2 border-dashed border-[#E7DDD1] rounded-2xl flex flex-col items-center justify-center text-stone-400 group hover:bg-[#F6EFE6]/50 hover:border-[#B45309]/50 transition-colors cursor-pointer overflow-hidden">
                                            <input
                                                type="file"
                                                accept="image/jpeg, image/png, image/webp"
                                                className="hidden"
                                                onChange={handleImageChange}
                                                disabled={isSubmitting}
                                            />
                                            {imagePreview ? (
                                                <div className="absolute inset-0 w-full h-full">
                                                    <img
                                                        src={imagePreview}
                                                        alt="ตัวอย่างรูปเมนู"
                                                        className="w-full h-full object-cover"
                                                    />
                                                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                                        <span className="text-white font-medium text-sm">
                                                            เปลี่ยนรูปภาพ
                                                        </span>
                                                    </div>
                                                </div>
                                            ) : (
                                                <>
                                                    <div className="w-12 h-12 bg-[#F6EFE6] rounded-full flex items-center justify-center mb-2">
                                                        <ImageIcon size={22} className="text-[#B45309]" />
                                                    </div>
                                                    <p className="font-semibold text-xs text-stone-600">
                                                        อัปโหลดรูปภาพ
                                                    </p>
                                                    <p className="text-[11px] mt-1 text-center px-3 text-stone-400">
                                                        JPG, PNG, WEBP
                                                    </p>
                                                </>
                                            )}
                                        </label>

                                        {imagePreview && (
                                            <button
                                                type="button"
                                                onClick={handleClearImage}
                                                disabled={isSubmitting}
                                                className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-medium text-[#BE123C] hover:bg-rose-50 py-1.5 rounded-xl border border-rose-200/70 transition-colors"
                                            >
                                                <Trash2 size={13} />
                                                ลบรูปภาพที่เลือก
                                            </button>
                                        )}
                                    </div>

                                    {/* Right Col - Form Fields */}
                                    <div className="md:col-span-2 space-y-4">
                                        <div>
                                            <label className="block text-sm font-bold text-[#2C1E16] mb-1.5">
                                                ชื่อเมนู <span className="text-[#BE123C]">*</span>
                                            </label>
                                            <input
                                                type="text"
                                                value={newName}
                                                onChange={(e) => setNewName(e.target.value)}
                                                placeholder="เช่น เค้กช็อกโกแลตหน้านิ่ม"
                                                className="w-full px-4 py-2.5 bg-white border border-[#E7DDD1] rounded-xl focus:ring-2 focus:ring-amber-500/30 focus:border-[#B45309] transition-all outline-none font-medium text-[#2C1E16] text-base md:text-sm"
                                            />
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                            <div>
                                                <label className="block text-sm font-bold text-[#2C1E16] mb-1.5">
                                                    ราคาขาย <span className="text-[#BE123C]">*</span>
                                                </label>
                                                <div className="relative">
                                                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400 font-medium">
                                                        ฿
                                                    </span>
                                                    <input
                                                        type="number"
                                                        min="0"
                                                        step="0.01"
                                                        value={newPrice}
                                                        onChange={(e) => setNewPrice(e.target.value)}
                                                        placeholder="0.00"
                                                        className="w-full pl-8 pr-4 py-2.5 bg-white border border-[#E7DDD1] rounded-xl focus:ring-2 focus:ring-amber-500/30 focus:border-[#B45309] transition-all outline-none font-medium text-[#2C1E16] tabular-nums text-base md:text-sm"
                                                    />
                                                </div>
                                            </div>
                                            <div>
                                                <label className="block text-sm font-bold text-[#2C1E16] mb-1.5">
                                                    ต้นทุนประเมิน (บาท)
                                                </label>
                                                <div className="relative">
                                                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400 font-medium">
                                                        ฿
                                                    </span>
                                                    <input
                                                        type="number"
                                                        min="0"
                                                        step="0.01"
                                                        value={newCost}
                                                        onChange={(e) => setNewCost(e.target.value)}
                                                        placeholder="0.00"
                                                        className="w-full pl-8 pr-4 py-2.5 bg-white border border-[#E7DDD1] rounded-xl focus:ring-2 focus:ring-amber-500/30 focus:border-[#B45309] transition-all outline-none font-medium text-[#2C1E16] tabular-nums text-base md:text-sm"
                                                    />
                                                </div>
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                            <div>
                                                <label className="block text-sm font-bold text-[#2C1E16] mb-1.5">
                                                    หมวดหมู่
                                                </label>
                                                <select
                                                    value={newCategory}
                                                    onChange={(e) => setNewCategory(e.target.value)}
                                                    className="w-full px-3.5 py-2.5 bg-white border border-[#E7DDD1] rounded-xl focus:ring-2 focus:ring-amber-500/30 focus:border-[#B45309] transition-all outline-none font-medium text-[#2C1E16] text-base md:text-sm"
                                                >
                                                    {MENU_CATEGORIES.map((cat) => (
                                                        <option key={cat.value} value={cat.value}>
                                                            {cat.icon} {cat.label}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                            <div>
                                                <label className="block text-sm font-bold text-[#2C1E16] mb-1.5">
                                                    รสชาติ/หมายเหตุ (ถ้ามี)
                                                </label>
                                                <input
                                                    type="text"
                                                    value={newFlavor}
                                                    onChange={(e) => setNewFlavor(e.target.value)}
                                                    placeholder="เช่น ดาร์กช็อกโกแลต"
                                                    className="w-full px-4 py-2.5 bg-white border border-[#E7DDD1] rounded-xl focus:ring-2 focus:ring-amber-500/30 focus:border-[#B45309] transition-all outline-none font-medium text-[#2C1E16] text-base md:text-sm"
                                                />
                                            </div>
                                        </div>

                                        {/* Channel / Market Mode */}
                                        <div className="border-t border-[#E7DDD1] pt-4 space-y-2.5">
                                            <label className="flex items-center gap-1.5 text-sm font-bold text-[#2C1E16]">
                                                <Store size={15} className="text-[#B45309]" />
                                                ช่องทางการวางขาย
                                            </label>
                                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                                {[
                                                    { id: 'all' as const, title: 'ขายทุกตลาด', desc: 'แสดงทุกตลาดปกติ' },
                                                    { id: 'specific' as const, title: 'เลือกตลาดเอง', desc: 'ขายเฉพาะตลาดที่เลือก' },
                                                    { id: 'consignment_only' as const, title: 'เฉพาะฝากขาย', desc: 'ซ่อนจากตลาด & POS' }
                                                ].map((option) => (
                                                    <button
                                                        key={option.id}
                                                        type="button"
                                                        onClick={() => setDistributionMode(option.id)}
                                                        className={`text-left p-2.5 rounded-xl border transition-all ${
                                                            distributionMode === option.id
                                                                ? 'bg-[#F6EFE6] border-[#B45309] text-[#2C1E16] shadow-xs'
                                                                : 'bg-white border-[#E7DDD1] text-stone-600 hover:bg-stone-50'
                                                        }`}
                                                    >
                                                        <p className="text-xs font-bold">{option.title}</p>
                                                        <p className="text-[11px] text-stone-500 mt-0.5">{option.desc}</p>
                                                    </button>
                                                ))}
                                            </div>

                                            {distributionMode === 'specific' && (
                                                <div className="bg-white border border-[#E7DDD1] rounded-xl p-3 space-y-2">
                                                    {markets.length > 0 ? (
                                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                                            {markets.map((market) => (
                                                                <label
                                                                    key={market.id}
                                                                    className="flex items-center gap-2 cursor-pointer py-1.5 px-2 rounded-lg hover:bg-[#F6EFE6]/50 text-xs font-medium text-[#2C1E16]"
                                                                >
                                                                    <input
                                                                        type="checkbox"
                                                                        checked={selectedMarkets.includes(market.id)}
                                                                        onChange={() => toggleMarketSelection(market.id)}
                                                                        className="w-4 h-4 rounded accent-[#B45309]"
                                                                    />
                                                                    <span className="truncate">{market.name}</span>
                                                                </label>
                                                            ))}
                                                        </div>
                                                    ) : (
                                                        <p className="text-xs text-stone-400">
                                                            ยังไม่มีข้อมูลตลาดในระบบ
                                                        </p>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Footer */}
                            <div className="p-4 md:p-6 border-t border-[#E7DDD1] bg-[#F6EFE6] flex justify-end gap-3 flex-shrink-0">
                                <button
                                    type="button"
                                    onClick={onClose}
                                    disabled={isSubmitting}
                                    className="px-5 py-2.5 min-h-[44px] rounded-xl font-bold text-stone-600 hover:bg-white transition-colors text-sm disabled:opacity-50"
                                >
                                    ยกเลิก
                                </button>
                                <button
                                    type="submit"
                                    disabled={isSubmitting}
                                    className="flex items-center justify-center gap-2 px-7 py-2.5 min-h-[44px] rounded-xl font-bold bg-[#B45309] text-white shadow-sm hover:bg-amber-800 active:scale-[0.99] transition-all text-sm disabled:opacity-60 disabled:cursor-not-allowed"
                                >
                                    {isSubmitting ? (
                                        <>
                                            <Loader2 size={17} className="animate-spin" />
                                            กำลังบันทึก...
                                        </>
                                    ) : (
                                        <>
                                            <Plus size={17} />
                                            เพิ่มสินค้านี้
                                        </>
                                    )}
                                </button>
                            </div>
                        </form>
                    </motion.div>
                </div>
            )}
        </AnimatePresence>
    );
};
