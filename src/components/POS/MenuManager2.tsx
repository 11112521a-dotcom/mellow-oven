// ============================================================
// Menu Manager 2.1 - Stable, Complete & Warm Bakery UI
// ============================================================

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    Search,
    Plus,
    Edit3,
    Trash2,
    CheckCircle2,
    Circle,
    Info,
    Layers,
    BookOpen,
    X,
    Store,
    Image as ImageIcon,
    Loader2,
    AlertCircle,
    AlertTriangle,
    ArrowLeft,
    RotateCcw,
    PauseCircle
} from 'lucide-react';
import { useStore } from '@/src/store';
import { Product, Recipe, Variant } from '@/types';
import { RecipeBuilder } from './RecipeBuilder';
import { AddProductModal } from './AddProductModal';
import { NumberInput } from '@/src/components/ui/NumberInput';
import { supabase } from '@/src/lib/supabase';
import { compressImage } from '@/src/lib/imageCompression';
import {
    DistributionMode,
    MenuStatusFilter,
    buildMarketIdsForMode,
    calculateProductPricingSummary,
    countProductSalesHistory,
    filterProducts,
    getAvailableCategories,
    getCategoryIcon,
    getCategoryLabel,
    getProductDistributionMode,
    getSpecificMarketIds,
    isConsignmentOnlyProduct,
    summarizeMenuStats,
    validateProductDraft
} from '@/src/lib/menu/menuUtils';

// ============================================================
// Sub-Components
// ============================================================

interface BadgeProps {
    children: React.ReactNode;
    variant?: 'default' | 'warning' | 'danger' | 'success' | 'bakery';
}

const Badge: React.FC<BadgeProps> = ({ children, variant = 'default' }) => {
    const styles = {
        default: 'bg-stone-100 text-stone-600',
        warning: 'bg-amber-100 text-amber-800',
        danger: 'bg-rose-100 text-[#BE123C]',
        success: 'bg-emerald-100 text-[#047857]',
        bakery: 'bg-[#F6EFE6] text-[#B45309] border border-[#E7DDD1]'
    };
    return (
        <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${styles[variant]}`}>
            {children}
        </span>
    );
};

interface ToggleSwitchProps {
    active: boolean;
    onToggle: () => void;
    size?: 'sm' | 'md';
    disabled?: boolean;
    label?: string;
}

export const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
    active,
    onToggle,
    size = 'md',
    disabled = false,
    label
}) => {
    const sizeClasses = size === 'sm' ? 'w-8 h-4' : 'w-10 h-5';
    const knobSize = size === 'sm' ? 'w-2.5 h-2.5' : 'w-3 h-3';
    const knobPosition =
        size === 'sm'
            ? active
                ? 'left-[18px]'
                : 'left-1'
            : active
              ? 'left-6'
              : 'left-1';

    return (
        <button
            type="button"
            role="switch"
            aria-checked={active}
            disabled={disabled}
            onClick={(e) => {
                e.stopPropagation();
                if (!disabled) onToggle();
            }}
            className={`${sizeClasses} rounded-full transition-colors relative flex-shrink-0 ${
                active ? 'bg-[#047857]' : 'bg-stone-300'
            } ${disabled ? 'opacity-50 cursor-wait' : 'cursor-pointer'}`}
            aria-label={label || (active ? 'เปิดขายอยู่ - คลิกเพื่อพักขาย' : 'พักขายอยู่ - คลิกเพื่อเปิดขาย')}
        >
            <span className={`absolute top-1 ${knobSize} bg-white rounded-full transition-all ${knobPosition}`} />
        </button>
    );
};

interface ToastState {
    type: 'success' | 'error';
    message: string;
}

// ============================================================
// ProductCard Component
// ============================================================

interface ProductCardProps {
    product: Product;
    isToggling: boolean;
    onOpen: (product: Product) => void;
    onDelete: (product: Product) => void;
    onQuickToggleActive: (product: Product) => void;
}

const ProductCard: React.FC<ProductCardProps> = ({
    product,
    isToggling,
    onOpen,
    onDelete,
    onQuickToggleActive
}) => {
    const variants = product.variants ?? [];
    const activeVariants = variants.filter((v) => v.isActive !== false);
    const totalVariants = variants.length;
    const isInactive = product.isActive === false;
    const someVariantsPaused = !isInactive && totalVariants > 0 && activeVariants.length < totalVariants;
    const consignmentOnly = isConsignmentOnlyProduct(product);
    const specificMarkets = getSpecificMarketIds(product.marketIds);
    const pricing = calculateProductPricingSummary(product);

    const priceDisplay =
        pricing.maxPrice > pricing.minPrice
            ? `฿${pricing.minPrice.toLocaleString()}–฿${pricing.maxPrice.toLocaleString()}`
            : `฿${pricing.minPrice.toLocaleString()}`;

    const marginBadgeClass = pricing.isNegativeMargin
        ? 'bg-rose-50 text-[#BE123C] border border-rose-200'
        : pricing.profitMargin >= 50
          ? 'bg-emerald-50 text-[#047857] border border-emerald-200'
          : pricing.profitMargin >= 30
            ? 'bg-amber-50 text-amber-800 border border-amber-200'
            : 'bg-rose-50 text-[#BE123C] border border-rose-200';

    return (
        <article
            className={`bg-white rounded-2xl p-4 border border-[#E7DDD1] shadow-xs hover:shadow-md hover:border-[#B45309]/40 transition-all duration-200 flex flex-col justify-between ${
                isInactive ? 'opacity-65 bg-stone-50/70' : ''
            }`}
        >
            <div>
                {/* Header Row: clickable title button + sibling quick actions */}
                <div className="flex justify-between items-start gap-2 mb-3">
                    <button
                        type="button"
                        onClick={() => onOpen(product)}
                        className="flex items-start gap-3 text-left flex-1 min-w-0 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B45309]"
                    >
                        {product.imageUrl ? (
                            <div className="w-12 h-12 rounded-xl overflow-hidden border border-[#E7DDD1] flex-shrink-0 bg-[#FFFBF5]">
                                <img
                                    src={product.imageUrl}
                                    alt={product.name}
                                    className="w-full h-full object-cover"
                                />
                            </div>
                        ) : (
                            <div className="w-12 h-12 bg-[#F6EFE6] rounded-xl flex items-center justify-center text-2xl flex-shrink-0 border border-[#E7DDD1]/60">
                                {getCategoryIcon(product.category)}
                            </div>
                        )}
                        <div className="min-w-0 flex-1">
                            <h3 className="font-bold text-[#2C1E16] leading-snug truncate">
                                {product.name}
                            </h3>
                            <p className="text-xs text-stone-500 truncate mt-0.5">
                                {product.category || 'ไม่ระบุหมวดหมู่'}
                                {product.flavor ? ` • ${product.flavor}` : ''}
                            </p>
                        </div>
                    </button>

                    {/* Quick Actions */}
                    <div className="flex items-center gap-1 flex-shrink-0">
                        <div className="p-1" title={isInactive ? 'พักขายอยู่' : 'เปิดขายอยู่'}>
                            <ToggleSwitch
                                size="sm"
                                active={!isInactive}
                                disabled={isToggling}
                                onToggle={() => onQuickToggleActive(product)}
                                label={`สลับสถานะขาย ${product.name}`}
                            />
                        </div>
                        <button
                            type="button"
                            onClick={() => onOpen(product)}
                            className="p-1.5 min-w-[34px] min-h-[34px] flex items-center justify-center hover:bg-[#F6EFE6] rounded-lg text-stone-400 hover:text-[#B45309] transition-colors"
                            aria-label={`แก้ไข ${product.name}`}
                        >
                            <Edit3 size={15} />
                        </button>
                        <button
                            type="button"
                            onClick={() => onDelete(product)}
                            className="p-1.5 min-w-[34px] min-h-[34px] flex items-center justify-center hover:bg-rose-50 rounded-lg text-stone-400 hover:text-[#BE123C] transition-colors"
                            aria-label={`ลบ ${product.name}`}
                        >
                            <Trash2 size={15} />
                        </button>
                    </div>
                </div>

                {/* Status & Channel Badges */}
                {(isInactive || someVariantsPaused || consignmentOnly || specificMarkets.length > 0 || product.recipe) && (
                    <div className="flex flex-wrap gap-1.5 mb-3">
                        {isInactive && <Badge variant="danger">หยุดขาย</Badge>}
                        {someVariantsPaused && (
                            <Badge variant="warning">
                                {totalVariants - activeVariants.length} ตัวเลือกพักขาย
                            </Badge>
                        )}
                        {consignmentOnly && <Badge variant="bakery">เฉพาะฝากขาย</Badge>}
                        {!consignmentOnly && specificMarkets.length > 0 && (
                            <Badge variant="default">ขาย {specificMarkets.length} ตลาด</Badge>
                        )}
                        {product.recipe && <Badge variant="success">มีสูตร</Badge>}
                    </div>
                )}

                {/* Variant Pills */}
                {variants.length > 0 && (
                    <button
                        type="button"
                        onClick={() => onOpen(product)}
                        className="w-full text-left flex flex-wrap gap-1.5 mb-3 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B45309]"
                    >
                        {variants.slice(0, 3).map((v) => (
                            <span
                                key={v.id}
                                className={`px-2 py-0.5 rounded-lg border text-[11px] tabular-nums ${
                                    v.isActive !== false
                                        ? 'border-[#E7DDD1] text-stone-600 bg-[#FFFBF5]'
                                        : 'bg-stone-50 border-stone-200 text-stone-400 line-through'
                                }`}
                            >
                                {v.name} ฿{v.price}
                            </span>
                        ))}
                        {totalVariants > 3 && (
                            <span className="text-[11px] text-stone-400 self-center font-medium">
                                +{totalVariants - 3}
                            </span>
                        )}
                    </button>
                )}
            </div>

            {/* Footer - Pricing */}
            <button
                type="button"
                onClick={() => onOpen(product)}
                className="w-full text-left pt-3 border-t border-dashed border-[#E7DDD1] flex justify-between items-end rounded-b-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B45309]"
            >
                <div>
                    <p className="text-[11px] text-stone-400 font-semibold">
                        {variants.length > 0 ? 'ช่วงราคาขาย' : 'ราคาขาย'}
                    </p>
                    <p className="text-lg font-bold text-[#2C1E16] leading-tight mt-0.5 tabular-nums">
                        {priceDisplay}
                    </p>
                </div>
                <div className="text-right">
                    <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full inline-block tabular-nums ${marginBadgeClass}`}>
                        {pricing.hasEstimatedCost && '~'}กำไร {pricing.profitMargin.toFixed(0)}%
                    </span>
                    <p className="text-[11px] text-stone-500 mt-1 font-medium tabular-nums">
                        {pricing.hasEstimatedCost && '~'}ต้นทุน ฿{pricing.effectiveCost.toFixed(pricing.effectiveCost % 1 === 0 ? 0 : 2)}
                    </p>
                </div>
            </button>
        </article>
    );
};

// ============================================================
// DetailModal Component
// ============================================================

interface DetailModalProps {
    product: Product | null;
    allProducts: Product[];
    isOpen: boolean;
    onClose: () => void;
    onToggleProduct: (productId: string) => Promise<void>;
    onSave: (productId: string, updates: Partial<Product>) => Promise<void>;
    onNotify: (type: 'success' | 'error', message: string) => void;
}

const CUSTOM_CATEGORY_VALUE = '__custom__';

const DetailModal: React.FC<DetailModalProps> = ({
    product,
    allProducts,
    isOpen,
    onClose,
    onToggleProduct,
    onSave,
    onNotify
}) => {
    const markets = useStore((state) => state.markets);
    const [activeTab, setActiveTab] = useState<'info' | 'variants' | 'recipe' | 'markets'>('info');

    // Form states
    const [name, setName] = useState('');
    const [price, setPrice] = useState('');
    const [cost, setCost] = useState('');
    const [category, setCategory] = useState('');
    const [isCustomCategory, setIsCustomCategory] = useState(false);
    const [flavor, setFlavor] = useState('');
    const [localVariants, setLocalVariants] = useState<Variant[]>([]);
    const [recipe, setRecipe] = useState<Recipe | null>(null);
    const [distributionMode, setDistributionMode] = useState<DistributionMode>('all');
    const [selectedMarkets, setSelectedMarkets] = useState<string[]>([]);

    // Variant inline creation / recipe states
    const [newVariantName, setNewVariantName] = useState('');
    const [newVariantPrice, setNewVariantPrice] = useState('');
    const [newVariantCost, setNewVariantCost] = useState('');
    const [variantAddError, setVariantAddError] = useState<string | null>(null);
    const [editingRecipeVariantId, setEditingRecipeVariantId] = useState<string | null>(null);

    // Image states
    const [imageFile, setImageFile] = useState<File | null>(null);
    const [imagePreview, setImagePreview] = useState<string | null>(null);
    const [imageRemoved, setImageRemoved] = useState(false);

    // Guard & async states
    const [hasChanges, setHasChanges] = useState(false);
    const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
    const [showValidationErrors, setShowValidationErrors] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [isTogglingActive, setIsTogglingActive] = useState(false);

    const loadedProductIdRef = useRef<string | null>(null);
    const objectUrlRef = useRef<string | null>(null);

    const revokeObjectUrl = () => {
        if (objectUrlRef.current) {
            URL.revokeObjectURL(objectUrlRef.current);
            objectUrlRef.current = null;
        }
    };

    useEffect(() => {
        return () => {
            revokeObjectUrl();
        };
    }, []);

    // Initialize ONLY when modal opens or switches to a DIFFERENT product.id
    useEffect(() => {
        if (!isOpen || !product) {
            loadedProductIdRef.current = null;
            return;
        }

        if (loadedProductIdRef.current === product.id) {
            return;
        }

        revokeObjectUrl();
        loadedProductIdRef.current = product.id;

        setName(product.name);
        setPrice(product.price !== undefined ? String(product.price) : '');
        setCost(product.cost !== undefined ? String(product.cost) : '');
        setCategory(product.category || 'Cake');
        setIsCustomCategory(false);
        setFlavor(product.flavor || '');
        setLocalVariants(
            (product.variants ?? []).map((v) => ({
                ...v,
                recipe: v.recipe ? { ...v.recipe, items: [...v.recipe.items] } : undefined
            }))
        );
        setRecipe(
            product.recipe ? { ...product.recipe, items: [...product.recipe.items] } : null
        );
        setDistributionMode(getProductDistributionMode(product.marketIds));
        setSelectedMarkets(getSpecificMarketIds(product.marketIds));
        setImagePreview(product.imageUrl || null);
        setImageFile(null);
        setImageRemoved(false);
        setActiveTab(product.variants && product.variants.length > 0 ? 'variants' : 'info');
        setEditingRecipeVariantId(null);
        setNewVariantName('');
        setNewVariantPrice('');
        setNewVariantCost('');
        setVariantAddError(null);
        setHasChanges(false);
        setShowDiscardConfirm(false);
        setShowValidationErrors(false);
    }, [isOpen, product]);

    const requestClose = useCallback(() => {
        if (isSaving) return;
        if (hasChanges) {
            setShowDiscardConfirm(true);
            return;
        }
        onClose();
    }, [isSaving, hasChanges, onClose]);

    useEffect(() => {
        if (!isOpen) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                requestClose();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, requestClose]);

    const availableCategories = useMemo(
        () => getAvailableCategories(allProducts),
        [allProducts]
    );

    const effectiveMainCost = useMemo(() => {
        if (recipe) return recipe.costPerUnit;
        return cost.trim() === '' ? 0 : Number(cost);
    }, [recipe, cost]);

    const validation = useMemo(() => {
        const parsedPrice = price.trim() === '' ? Number.NaN : Number(price);
        return validateProductDraft(
            {
                name,
                price: parsedPrice,
                cost: effectiveMainCost,
                distributionMode,
                selectedMarketIds: selectedMarkets,
                variants: localVariants.map((v) => ({
                    id: v.id,
                    name: v.name,
                    price: v.price,
                    cost: v.cost
                }))
            },
            allProducts,
            product?.id
        );
    }, [
        name,
        price,
        effectiveMainCost,
        distributionMode,
        selectedMarkets,
        localVariants,
        allProducts,
        product?.id
    ]);

    const editingRecipeVariant = useMemo(
        () => localVariants.find((v) => v.id === editingRecipeVariantId) ?? null,
        [localVariants, editingRecipeVariantId]
    );

    const handleToggleProductHeader = async () => {
        if (!product || isTogglingActive) return;
        setIsTogglingActive(true);
        try {
            await onToggleProduct(product.id);
            onNotify(
                'success',
                product.isActive === false
                    ? `เปิดขาย "${product.name}" แล้ว`
                    : `พักขาย "${product.name}" ชั่วคราวแล้ว`
            );
        } catch (err) {
            onNotify(
                'error',
                err instanceof Error ? err.message : 'เปลี่ยนสถานะการขายไม่สำเร็จ'
            );
        } finally {
            setIsTogglingActive(false);
        }
    };

    const handleAddVariant = () => {
        const trimmedName = newVariantName.trim();
        const parsedPrice = newVariantPrice.trim() === '' ? Number.NaN : Number(newVariantPrice);
        const parsedCost = newVariantCost.trim() === '' ? 0 : Number(newVariantCost);

        if (!trimmedName) {
            setVariantAddError('กรุณาระบุชื่อตัวเลือก');
            return;
        }
        if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
            setVariantAddError('ราคาขายตัวเลือกต้องมากกว่า 0 บาท');
            return;
        }
        if (!Number.isFinite(parsedCost) || parsedCost < 0) {
            setVariantAddError('ต้นทุนตัวเลือกต้องไม่ติดลบ');
            return;
        }

        const newVariant: Variant = {
            id: crypto.randomUUID(),
            name: trimmedName,
            price: parsedPrice,
            cost: parsedCost,
            isActive: true
        };

        setLocalVariants((prev) => [...prev, newVariant]);
        setNewVariantName('');
        setNewVariantPrice('');
        setNewVariantCost('');
        setVariantAddError(null);
        setHasChanges(true);
    };

    const handleVariantFieldChange = (
        variantId: string,
        patch: Partial<Pick<Variant, 'name' | 'price' | 'cost' | 'isActive' | 'recipe'>>
    ) => {
        setLocalVariants((prev) =>
            prev.map((v) => (v.id === variantId ? { ...v, ...patch } : v))
        );
        setHasChanges(true);
    };

    const handleRemoveVariant = (variantId: string) => {
        setLocalVariants((prev) => prev.filter((v) => v.id !== variantId));
        if (editingRecipeVariantId === variantId) {
            setEditingRecipeVariantId(null);
        }
        setHasChanges(true);
    };

    const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        revokeObjectUrl();
        const previewUrl = URL.createObjectURL(file);
        objectUrlRef.current = previewUrl;
        setImagePreview(previewUrl);
        setImageRemoved(false);
        setHasChanges(true);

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

    const handleRemoveImage = () => {
        revokeObjectUrl();
        setImageFile(null);
        setImagePreview(null);
        setImageRemoved(true);
        setHasChanges(true);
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

    const handleSave = async () => {
        if (!product || isSaving) return;

        setShowValidationErrors(true);
        if (validation.errors.length > 0) {
            if (!name.trim() || !price.trim() || Number(price) <= 0 || effectiveMainCost < 0) {
                setActiveTab('info');
            } else if (distributionMode === 'specific' && selectedMarkets.length === 0) {
                setActiveTab('markets');
            }
            return;
        }

        setIsSaving(true);
        try {
            let finalImageUrl = product.imageUrl;
            if (imageFile) {
                finalImageUrl = await uploadImage();
            } else if (imageRemoved) {
                finalImageUrl = undefined;
            }

            const cleanedVariants: Variant[] = localVariants.map((v) => ({
                ...v,
                name: v.name.trim(),
                price: Number(v.price),
                cost: Number(v.cost)
            }));

            const updates: Partial<Product> = {
                name: name.trim(),
                price: Number(price),
                cost: recipe ? Number(recipe.costPerUnit.toFixed(2)) : Number(cost || 0),
                category: category.trim() || 'Cake',
                flavor: flavor.trim() || undefined,
                variants: cleanedVariants,
                recipe: recipe || undefined,
                marketIds: buildMarketIdsForMode(distributionMode, selectedMarkets),
                imageUrl: finalImageUrl
            };

            await onSave(product.id, updates);
            setHasChanges(false);
            onClose();
        } catch (err) {
            onNotify(
                'error',
                err instanceof Error ? err.message : 'บันทึกการเปลี่ยนแปลงไม่สำเร็จ'
            );
        } finally {
            setIsSaving(false);
        }
    };

    if (!product || !isOpen) return null;

    const displayedImage = imagePreview;

    return (
        <>
            {/* Backdrop */}
            <div
                onClick={requestClose}
                className="fixed inset-0 bg-stone-900/40 backdrop-blur-xs z-[100] transition-opacity"
            />

            {/* Side Drawer Container */}
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="detail-modal-title"
                className="fixed right-0 top-0 bottom-0 w-full md:max-w-xl h-full bg-[#FFFBF5] border-l border-[#E7DDD1] shadow-2xl z-[101] overflow-hidden flex flex-col animate-in slide-in-from-right duration-200 md:rounded-l-3xl max-sm:rounded-t-3xl max-sm:bottom-0 max-sm:top-auto max-sm:h-[92dvh] max-sm:slide-in-from-bottom"
            >
                {/* Header */}
                <div className="p-5 md:p-6 border-b border-[#E7DDD1] flex justify-between items-center bg-[#F6EFE6] flex-shrink-0">
                    <div className="flex items-center gap-3.5 min-w-0">
                        {displayedImage ? (
                            <div className="w-14 h-14 rounded-xl overflow-hidden border border-[#E7DDD1] bg-white shadow-xs flex-shrink-0">
                                <img
                                    src={displayedImage}
                                    alt={name || product.name}
                                    className="w-full h-full object-cover"
                                />
                            </div>
                        ) : (
                            <div className="text-3xl w-14 h-14 flex items-center justify-center bg-white rounded-xl border border-[#E7DDD1] shadow-xs flex-shrink-0">
                                {getCategoryIcon(category || product.category)}
                            </div>
                        )}
                        <div className="min-w-0">
                            <h2 id="detail-modal-title" className="text-lg md:text-xl font-bold text-[#2C1E16] truncate">
                                {name.trim() || product.name}
                            </h2>
                            <div className="flex items-center gap-2 mt-1">
                                <span className="text-xs text-stone-600">
                                    {product.isActive !== false ? 'กำลังเปิดขาย' : 'พักขายชั่วคราว'}
                                </span>
                                <ToggleSwitch
                                    active={product.isActive !== false}
                                    disabled={isTogglingActive}
                                    onToggle={handleToggleProductHeader}
                                    label={`สถานะการขายหลักของ ${product.name}`}
                                />
                            </div>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={requestClose}
                        disabled={isSaving}
                        className="p-2.5 min-w-[44px] min-h-[44px] bg-white hover:bg-stone-50 rounded-full border border-[#E7DDD1] shadow-xs transition-colors flex items-center justify-center flex-shrink-0"
                        aria-label="ปิดหน้าต่าง"
                    >
                        <X size={20} className="text-[#2C1E16]" />
                    </button>
                </div>

                {/* Unsaved changes confirmation bar */}
                {showDiscardConfirm && (
                    <div className="px-5 py-3 bg-amber-50 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2 flex-shrink-0">
                        <span className="text-xs font-semibold text-amber-900">
                            มีการแก้ไขที่ยังไม่บันทึก ต้องการทิ้งการแก้ไขหรือไม่?
                        </span>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setShowDiscardConfirm(false)}
                                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-white border border-amber-300 text-amber-900 hover:bg-amber-100"
                            >
                                อยู่ต่อ
                            </button>
                            <button
                                type="button"
                                onClick={onClose}
                                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#BE123C] text-white hover:bg-rose-800"
                            >
                                ทิ้งการแก้ไข
                            </button>
                        </div>
                    </div>
                )}

                {/* Tabs Navigation */}
                <div className="flex border-b border-[#E7DDD1] bg-white px-4 md:px-6 gap-2 md:gap-5 overflow-x-auto scrollbar-none flex-shrink-0">
                    {[
                        { id: 'info' as const, icon: Info, label: 'ข้อมูลทั่วไป' },
                        {
                            id: 'variants' as const,
                            icon: Layers,
                            label: `ตัวเลือก (${localVariants.length})`
                        },
                        { id: 'recipe' as const, icon: BookOpen, label: 'สูตรผลิต' },
                        { id: 'markets' as const, icon: Store, label: 'ตลาดที่ขาย' }
                    ].map((tab) => (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => {
                                setActiveTab(tab.id);
                                if (tab.id !== 'variants') setEditingRecipeVariantId(null);
                            }}
                            className={`py-3.5 text-sm font-semibold flex items-center gap-1.5 border-b-2 transition-colors flex-shrink-0 ${
                                activeTab === tab.id
                                    ? 'border-[#B45309] text-[#B45309]'
                                    : 'border-transparent text-stone-400 hover:text-stone-700'
                            }`}
                        >
                            <tab.icon size={15} />
                            {tab.label}
                        </button>
                    ))}
                </div>

                {/* Tab Content */}
                <div className="p-5 md:p-6 overflow-y-auto flex-1 space-y-4">
                    {/* Validation Banners */}
                    {showValidationErrors && validation.errors.length > 0 && (
                        <div className="bg-rose-50 border border-rose-200 text-[#BE123C] p-3.5 rounded-2xl text-xs space-y-1">
                            <div className="font-bold flex items-center gap-1.5">
                                <AlertCircle size={15} />
                                <span>กรุณาแก้ไขข้อมูลให้ถูกต้องก่อนบันทึก</span>
                            </div>
                            {validation.errors.map((errMsg) => (
                                <p key={errMsg}>• {errMsg}</p>
                            ))}
                        </div>
                    )}

                    {validation.warnings.length > 0 && (
                        <div className="bg-amber-50 border border-amber-200 text-amber-800 p-3 rounded-2xl text-xs space-y-1">
                            <div className="font-bold flex items-center gap-1.5">
                                <AlertTriangle size={14} />
                                <span>ข้อสังเกต</span>
                            </div>
                            {validation.warnings.map((warn) => (
                                <p key={warn}>• {warn}</p>
                            ))}
                        </div>
                    )}

                    {/* Info Tab */}
                    {activeTab === 'info' && (
                        <div className="space-y-4">
                            <div className="flex flex-col sm:flex-row gap-5">
                                {/* Image Upload Area (<label> for working click) */}
                                <div className="sm:w-1/3 space-y-2">
                                    <span className="block text-sm font-semibold text-[#2C1E16]">
                                        รูปภาพสินค้า
                                    </span>
                                    <label className="relative aspect-square w-full max-w-[180px] bg-white border-2 border-dashed border-[#E7DDD1] rounded-2xl flex flex-col items-center justify-center text-stone-400 group hover:bg-[#F6EFE6]/50 hover:border-[#B45309]/50 transition-colors cursor-pointer overflow-hidden">
                                        <input
                                            type="file"
                                            accept="image/jpeg, image/png, image/webp"
                                            className="hidden"
                                            onChange={handleImageChange}
                                            disabled={isSaving}
                                        />
                                        {imagePreview ? (
                                            <div className="absolute inset-0 w-full h-full">
                                                <img
                                                    src={imagePreview}
                                                    alt="ตัวอย่างรูปเมนู"
                                                    className="w-full h-full object-cover"
                                                />
                                                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                                    <span className="text-white font-semibold text-xs">
                                                        เปลี่ยนรูปภาพ
                                                    </span>
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="flex flex-col items-center p-4 text-center">
                                                <div className="w-11 h-11 bg-[#F6EFE6] rounded-full flex items-center justify-center mb-2">
                                                    <ImageIcon size={20} className="text-[#B45309]" />
                                                </div>
                                                <p className="font-semibold text-xs text-stone-600">
                                                    อัปโหลดรูปภาพ
                                                </p>
                                            </div>
                                        )}
                                    </label>
                                    {imagePreview && (
                                        <button
                                            type="button"
                                            onClick={handleRemoveImage}
                                            disabled={isSaving}
                                            className="w-full max-w-[180px] inline-flex items-center justify-center gap-1.5 text-xs font-medium text-[#BE123C] hover:bg-rose-50 py-1.5 rounded-xl border border-rose-200/70 transition-colors"
                                        >
                                            <Trash2 size={13} />
                                            ลบรูปภาพ
                                        </button>
                                    )}
                                </div>

                                {/* Text Fields Area */}
                                <div className="sm:w-2/3 space-y-4">
                                    <div>
                                        <label className="block text-sm font-semibold text-[#2C1E16] mb-1">
                                            ชื่อสินค้า <span className="text-[#BE123C]">*</span>
                                        </label>
                                        <input
                                            type="text"
                                            value={name}
                                            onChange={(e) => {
                                                setName(e.target.value);
                                                setHasChanges(true);
                                            }}
                                            className="w-full px-3.5 py-2.5 bg-white border border-[#E7DDD1] rounded-xl focus:ring-2 focus:ring-amber-500/30 focus:border-[#B45309] outline-none text-base md:text-sm text-[#2C1E16]"
                                        />
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        <div>
                                            <label className="block text-sm font-semibold text-[#2C1E16] mb-1">
                                                หมวดหมู่
                                            </label>
                                            {!isCustomCategory ? (
                                                <select
                                                    value={availableCategories.includes(category) ? category : CUSTOM_CATEGORY_VALUE}
                                                    onChange={(e) => {
                                                        const val = e.target.value;
                                                        if (val === CUSTOM_CATEGORY_VALUE) {
                                                            setIsCustomCategory(true);
                                                            setCategory('');
                                                        } else {
                                                            setCategory(val);
                                                        }
                                                        setHasChanges(true);
                                                    }}
                                                    className="w-full px-3 py-2.5 bg-white border border-[#E7DDD1] rounded-xl focus:ring-2 focus:ring-amber-500/30 focus:border-[#B45309] outline-none text-base md:text-sm text-[#2C1E16]"
                                                >
                                                    {availableCategories.map((cat) => (
                                                        <option key={cat} value={cat}>
                                                            {getCategoryIcon(cat)} {getCategoryLabel(cat)}
                                                        </option>
                                                    ))}
                                                    <option value={CUSTOM_CATEGORY_VALUE}>
                                                        + กำหนดหมวดหมู่เอง...
                                                    </option>
                                                </select>
                                            ) : (
                                                <div className="flex gap-1.5">
                                                    <input
                                                        type="text"
                                                        value={category}
                                                        onChange={(e) => {
                                                            setCategory(e.target.value);
                                                            setHasChanges(true);
                                                        }}
                                                        placeholder="พิมพ์หมวดหมู่..."
                                                        className="w-full px-3 py-2.5 bg-white border border-[#E7DDD1] rounded-xl focus:ring-2 focus:ring-amber-500/30 focus:border-[#B45309] outline-none text-sm text-[#2C1E16]"
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setIsCustomCategory(false);
                                                            if (!category.trim()) {
                                                                setCategory('Cake');
                                                            }
                                                        }}
                                                        title="กลับไปเลือกจากรายการ"
                                                        className="px-2.5 bg-[#F6EFE6] border border-[#E7DDD1] rounded-xl text-stone-600 hover:bg-stone-200/60"
                                                    >
                                                        <RotateCcw size={14} />
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                        <div>
                                            <label className="block text-sm font-semibold text-[#2C1E16] mb-1">
                                                รสชาติ/แบบ
                                            </label>
                                            <input
                                                type="text"
                                                value={flavor}
                                                onChange={(e) => {
                                                    setFlavor(e.target.value);
                                                    setHasChanges(true);
                                                }}
                                                className="w-full px-3.5 py-2.5 bg-white border border-[#E7DDD1] rounded-xl focus:ring-2 focus:ring-amber-500/30 focus:border-[#B45309] outline-none text-base md:text-sm text-[#2C1E16]"
                                                placeholder="เช่น ดั้งเดิม, ช็อกโกแลต"
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[#E7DDD1]">
                                <div>
                                    <label className="block text-sm font-semibold text-[#2C1E16] mb-1">
                                        ราคาขายหลัก (บาท) <span className="text-[#BE123C]">*</span>
                                    </label>
                                    <input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={price}
                                        onChange={(e) => {
                                            setPrice(e.target.value);
                                            setHasChanges(true);
                                        }}
                                        className="w-full px-3.5 py-2.5 bg-white border border-[#E7DDD1] rounded-xl focus:ring-2 focus:ring-amber-500/30 focus:border-[#B45309] outline-none tabular-nums text-base md:text-sm text-[#2C1E16]"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-semibold text-[#2C1E16] mb-1">
                                        ต้นทุนหลัก (บาท)
                                        {recipe && (
                                            <span className="ml-1.5 text-[11px] font-medium text-[#047857]">
                                                (คำนวณจากสูตร)
                                            </span>
                                        )}
                                    </label>
                                    <input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={recipe ? recipe.costPerUnit.toFixed(2) : cost}
                                        readOnly={!!recipe}
                                        onChange={(e) => {
                                            setCost(e.target.value);
                                            setHasChanges(true);
                                        }}
                                        className={`w-full px-3.5 py-2.5 border border-[#E7DDD1] rounded-xl outline-none tabular-nums text-base md:text-sm ${
                                            recipe
                                                ? 'bg-stone-100 text-stone-500 cursor-not-allowed'
                                                : 'bg-white text-[#2C1E16] focus:ring-2 focus:ring-amber-500/30 focus:border-[#B45309]'
                                        }`}
                                    />
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Variants Tab */}
                    {activeTab === 'variants' && (
                        editingRecipeVariant ? (
                            <div className="space-y-4">
                                <button
                                    type="button"
                                    onClick={() => setEditingRecipeVariantId(null)}
                                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#B45309] hover:bg-amber-50 px-3 py-1.5 rounded-xl transition-colors"
                                >
                                    <ArrowLeft size={16} />
                                    กลับไปรายการตัวเลือก
                                </button>
                                <div className="bg-[#F6EFE6] border border-[#E7DDD1] p-3.5 rounded-xl">
                                    <p className="text-xs text-stone-600">กำลังจัดการสูตรเฉพาะตัวเลือก</p>
                                    <p className="font-bold text-[#2C1E16] mt-0.5">
                                        {name || product.name} — {editingRecipeVariant.name} (฿{editingRecipeVariant.price})
                                    </p>
                                </div>
                                <RecipeBuilder
                                    key={editingRecipeVariant.id}
                                    product={{
                                        name: `${name || product.name} - ${editingRecipeVariant.name}`,
                                        price: editingRecipeVariant.price
                                    }}
                                    initialRecipe={editingRecipeVariant.recipe ?? null}
                                    onRecipeChange={(nextRecipe) => {
                                        handleVariantFieldChange(editingRecipeVariant.id, {
                                            recipe: nextRecipe ?? undefined,
                                            cost: nextRecipe
                                                ? Number(nextRecipe.costPerUnit.toFixed(2))
                                                : editingRecipeVariant.cost
                                        });
                                    }}
                                />
                            </div>
                        ) : (
                            <div className="space-y-3">
                                <div className="flex items-start gap-2 p-3 bg-[#F6EFE6] border border-[#E7DDD1] rounded-xl text-stone-700 text-xs">
                                    <Info size={15} className="text-[#B45309] flex-shrink-0 mt-0.5" />
                                    <span>
                                        แก้ไขชื่อ ราคา ต้นทุน สูตรผลิต และพักขายแยกแต่ละตัวเลือกได้ทันที (รหัสอ้างอิงเดิมจะยังคงอยู่ ไม่กระทบประวัติการขาย)
                                    </span>
                                </div>

                                {/* Variant List */}
                                {localVariants.map((variant) => {
                                    const variantActive = variant.isActive !== false;
                                    const effectiveCost = variant.cost > 0 ? variant.cost : effectiveMainCost;
                                    const variantMargin =
                                        variant.price > 0
                                            ? ((variant.price - effectiveCost) / variant.price) * 100
                                            : 0;

                                    return (
                                        <div
                                            key={variant.id}
                                            className={`p-3.5 rounded-2xl border space-y-3 transition-all ${
                                                variantActive
                                                    ? 'border-[#E7DDD1] bg-white'
                                                    : 'border-stone-200 bg-stone-50/75 opacity-75'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <div className="flex items-center gap-2 min-w-0 flex-1">
                                                    <span
                                                        className={`p-1.5 rounded-full flex-shrink-0 ${
                                                            variantActive
                                                                ? 'text-[#047857] bg-emerald-50'
                                                                : 'text-stone-400 bg-stone-200/70'
                                                        }`}
                                                    >
                                                        {variantActive ? <CheckCircle2 size={16} /> : <Circle size={16} />}
                                                    </span>
                                                    <input
                                                        type="text"
                                                        value={variant.name}
                                                        onChange={(e) =>
                                                            handleVariantFieldChange(variant.id, {
                                                                name: e.target.value
                                                            })
                                                        }
                                                        aria-label={`ชื่อตัวเลือก ${variant.name}`}
                                                        className="flex-1 min-w-0 px-2.5 py-1.5 border border-[#E7DDD1] rounded-lg text-sm font-bold text-[#2C1E16] bg-[#FFFBF5] focus:bg-white focus:ring-2 focus:ring-amber-500/30 focus:border-[#B45309] outline-none"
                                                    />
                                                </div>

                                                <div className="flex items-center gap-2 flex-shrink-0">
                                                    <ToggleSwitch
                                                        size="sm"
                                                        active={variantActive}
                                                        onToggle={() =>
                                                            handleVariantFieldChange(variant.id, {
                                                                isActive: variantActive ? false : true
                                                            })
                                                        }
                                                        label={`เปิด/พักขายตัวเลือก ${variant.name}`}
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRemoveVariant(variant.id)}
                                                        className="text-stone-400 hover:text-[#BE123C] p-1.5 min-h-[36px] min-w-[36px] flex items-center justify-center hover:bg-rose-50 rounded-lg transition-colors"
                                                        aria-label={`ลบตัวเลือก ${variant.name}`}
                                                    >
                                                        <Trash2 size={15} />
                                                    </button>
                                                </div>
                                            </div>

                                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end pt-2 border-t border-dashed border-[#E7DDD1]">
                                                <div>
                                                    <label className="block text-[11px] font-semibold text-stone-500 mb-1">
                                                        ราคาขาย (฿)
                                                    </label>
                                                    <NumberInput
                                                        value={variant.price}
                                                        allowDecimals
                                                        min={0}
                                                        onChange={(val) =>
                                                            handleVariantFieldChange(variant.id, { price: val })
                                                        }
                                                        aria-label={`ราคาขาย ${variant.name}`}
                                                        className="w-full px-2.5 py-1.5 text-sm border border-[#E7DDD1] rounded-lg bg-white text-[#2C1E16] font-semibold tabular-nums focus:ring-2 focus:ring-amber-500/30 focus:border-[#B45309] outline-none"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="block text-[11px] font-semibold text-stone-500 mb-1">
                                                        ต้นทุน (฿)
                                                        {variant.recipe ? ' • สูตร' : variant.cost === 0 ? ' • ใช้หลัก' : ''}
                                                    </label>
                                                    <NumberInput
                                                        value={variant.cost}
                                                        allowDecimals
                                                        min={0}
                                                        readOnly={!!variant.recipe}
                                                        onChange={(val) =>
                                                            handleVariantFieldChange(variant.id, { cost: val })
                                                        }
                                                        aria-label={`ต้นทุน ${variant.name}`}
                                                        className={`w-full px-2.5 py-1.5 text-sm border border-[#E7DDD1] rounded-lg font-semibold tabular-nums outline-none ${
                                                            variant.recipe
                                                                ? 'bg-stone-100 text-stone-500 cursor-not-allowed'
                                                                : 'bg-white text-[#2C1E16] focus:ring-2 focus:ring-amber-500/30 focus:border-[#B45309]'
                                                        }`}
                                                    />
                                                </div>
                                                <div className="flex items-center justify-between sm:justify-end gap-2">
                                                    <span
                                                        className={`text-[11px] font-bold tabular-nums ${
                                                            variantMargin < 0
                                                                ? 'text-[#BE123C]'
                                                                : variantMargin < 30
                                                                  ? 'text-amber-700'
                                                                  : 'text-[#047857]'
                                                        }`}
                                                    >
                                                        กำไร {variantMargin.toFixed(0)}%
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() => setEditingRecipeVariantId(variant.id)}
                                                        className="text-xs font-bold text-[#B45309] bg-[#F6EFE6] hover:bg-amber-100 px-3 py-1.5 rounded-lg border border-[#E7DDD1] transition-colors"
                                                    >
                                                        {variant.recipe ? 'แก้ไขสูตร' : 'สร้างสูตร'}
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}

                                {/* Add New Variant */}
                                <div className="bg-white p-3.5 rounded-2xl border border-[#E7DDD1] space-y-2.5 mt-2">
                                    <p className="text-xs font-bold text-[#2C1E16]">เพิ่มตัวเลือกใหม่</p>
                                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                                        <input
                                            type="text"
                                            value={newVariantName}
                                            onChange={(e) => {
                                                setNewVariantName(e.target.value);
                                                if (variantAddError) setVariantAddError(null);
                                            }}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter') {
                                                    e.preventDefault();
                                                    handleAddVariant();
                                                }
                                            }}
                                            placeholder="ชื่อตัวเลือก (เช่น ส้ม)"
                                            className="sm:col-span-5 px-3 py-2 border border-[#E7DDD1] rounded-xl text-sm bg-[#FFFBF5] focus:bg-white focus:ring-2 focus:ring-amber-500/30 focus:border-[#B45309] outline-none"
                                        />
                                        <input
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            value={newVariantPrice}
                                            onChange={(e) => {
                                                setNewVariantPrice(e.target.value);
                                                if (variantAddError) setVariantAddError(null);
                                            }}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter') {
                                                    e.preventDefault();
                                                    handleAddVariant();
                                                }
                                            }}
                                            placeholder="ราคาขาย *"
                                            className="sm:col-span-3 px-3 py-2 border border-[#E7DDD1] rounded-xl text-sm bg-[#FFFBF5] focus:bg-white tabular-nums focus:ring-2 focus:ring-amber-500/30 focus:border-[#B45309] outline-none"
                                        />
                                        <input
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            value={newVariantCost}
                                            onChange={(e) => setNewVariantCost(e.target.value)}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter') {
                                                    e.preventDefault();
                                                    handleAddVariant();
                                                }
                                            }}
                                            placeholder="ต้นทุน (ถ้ามี)"
                                            className="sm:col-span-2 px-3 py-2 border border-[#E7DDD1] rounded-xl text-sm bg-[#FFFBF5] focus:bg-white tabular-nums focus:ring-2 focus:ring-amber-500/30 focus:border-[#B45309] outline-none"
                                        />
                                        <button
                                            type="button"
                                            onClick={handleAddVariant}
                                            className="sm:col-span-2 px-3 py-2 bg-[#B45309] text-white rounded-xl text-sm font-bold hover:bg-amber-800 transition-colors"
                                        >
                                            เพิ่ม
                                        </button>
                                    </div>
                                    {variantAddError && (
                                        <p className="text-xs text-[#BE123C] font-medium">{variantAddError}</p>
                                    )}
                                </div>

                                {localVariants.length === 0 && (
                                    <div className="text-center py-8 text-stone-400">
                                        <Layers size={36} className="mx-auto mb-2 opacity-50" />
                                        <p className="text-sm font-medium">ยังไม่มีตัวเลือกสินค้า</p>
                                        <p className="text-xs mt-0.5">กรอกข้อมูลด้านบนเพื่อเพิ่มรสชาติหรือขนาด</p>
                                    </div>
                                )}
                            </div>
                        )
                    )}

                    {/* Recipe Tab */}
                    {activeTab === 'recipe' && (
                        <RecipeBuilder
                            key={product.id}
                            product={{ name, price: Number(price) || 0 }}
                            initialRecipe={recipe}
                            onRecipeChange={(nextRecipe) => {
                                setRecipe(nextRecipe);
                                if (nextRecipe) {
                                    setCost(nextRecipe.costPerUnit.toFixed(2));
                                }
                                setHasChanges(true);
                            }}
                        />
                    )}

                    {/* Markets Tab */}
                    {activeTab === 'markets' && (
                        <div className="space-y-4">
                            <div className="flex items-start gap-2 p-3 bg-[#F6EFE6] text-stone-700 rounded-xl text-xs border border-[#E7DDD1]">
                                <Store size={15} className="text-[#B45309] flex-shrink-0 mt-0.5" />
                                <span>
                                    เลือกรูปแบบการวางขายของเมนูนี้เพื่อให้หน้าขายหน้าร้านและแผนผลิตแสดงผลตรงกับความจริง
                                </span>
                            </div>

                            <div className="space-y-2.5">
                                {[
                                    {
                                        id: 'all' as const,
                                        title: 'วางขายทุกสาขา / ทุกตลาด',
                                        desc: 'แสดงในทุกตลาดปกติและหน้า POS (ไม่รวมร้านฝากขาย)'
                                    },
                                    {
                                        id: 'specific' as const,
                                        title: 'วางขายเฉพาะตลาดที่เลือก',
                                        desc: 'แสดงเฉพาะตลาดที่ทำเครื่องหมายถูกด้านล่าง'
                                    },
                                    {
                                        id: 'consignment_only' as const,
                                        title: 'เฉพาะฝากขาย / ส่งสาขา',
                                        desc: 'ซ่อนจากสต็อกตลาดนัดและหน้า POS ตลาดปกติ'
                                    }
                                ].map((modeOption) => (
                                    <button
                                        key={modeOption.id}
                                        type="button"
                                        onClick={() => {
                                            setDistributionMode(modeOption.id);
                                            setHasChanges(true);
                                        }}
                                        className={`w-full text-left p-3.5 rounded-2xl border transition-all flex items-start gap-3 ${
                                            distributionMode === modeOption.id
                                                ? 'bg-[#F6EFE6] border-[#B45309] shadow-xs'
                                                : 'bg-white border-[#E7DDD1] hover:bg-stone-50'
                                        }`}
                                    >
                                        <span
                                            className={`mt-0.5 w-4 h-4 rounded-full border-2 flex items-center justify-center flex-shrink-0 ${
                                                distributionMode === modeOption.id
                                                    ? 'border-[#B45309]'
                                                    : 'border-stone-300'
                                            }`}
                                        >
                                            {distributionMode === modeOption.id && (
                                                <span className="w-2 h-2 rounded-full bg-[#B45309]" />
                                            )}
                                        </span>
                                        <div>
                                            <p className="text-sm font-bold text-[#2C1E16]">{modeOption.title}</p>
                                            <p className="text-xs text-stone-500 mt-0.5">{modeOption.desc}</p>
                                        </div>
                                    </button>
                                ))}
                            </div>

                            {distributionMode === 'specific' && (
                                <div className="bg-white rounded-2xl p-4 border border-[#E7DDD1] space-y-3">
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs font-bold text-[#2C1E16]">
                                            เลือกตลาดที่วางขาย ({selectedMarkets.length}/{markets.length})
                                        </span>
                                        {markets.length > 0 && (
                                            <div className="flex items-center gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setSelectedMarkets(markets.map((m) => m.id));
                                                        setHasChanges(true);
                                                    }}
                                                    className="text-xs font-semibold text-[#B45309] hover:underline"
                                                >
                                                    เลือกทั้งหมด
                                                </button>
                                                <span className="text-stone-300">|</span>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setSelectedMarkets([]);
                                                        setHasChanges(true);
                                                    }}
                                                    className="text-xs font-semibold text-stone-500 hover:underline"
                                                >
                                                    ล้างทั้งหมด
                                                </button>
                                            </div>
                                        )}
                                    </div>

                                    {markets.length > 0 ? (
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                            {markets.map((market) => (
                                                <label
                                                    key={market.id}
                                                    className="flex items-center gap-2.5 cursor-pointer select-none py-2 px-2.5 rounded-xl hover:bg-[#FFFBF5] border border-transparent hover:border-[#E7DDD1] transition-colors"
                                                >
                                                    <input
                                                        type="checkbox"
                                                        checked={selectedMarkets.includes(market.id)}
                                                        onChange={(e) => {
                                                            if (e.target.checked) {
                                                                setSelectedMarkets((prev) =>
                                                                    prev.includes(market.id) ? prev : [...prev, market.id]
                                                                );
                                                            } else {
                                                                setSelectedMarkets((prev) =>
                                                                    prev.filter((id) => id !== market.id)
                                                                );
                                                            }
                                                            setHasChanges(true);
                                                        }}
                                                        className="w-4 h-4 rounded accent-[#B45309]"
                                                    />
                                                    <span className="text-xs font-semibold text-[#2C1E16] truncate">
                                                        {market.name}
                                                    </span>
                                                </label>
                                            ))}
                                        </div>
                                    ) : (
                                        <p className="text-xs text-stone-400">ยังไม่มีข้อมูลตลาดนัดในระบบ</p>
                                    )}
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="p-4 md:p-6 border-t border-[#E7DDD1] bg-[#F6EFE6] flex justify-end gap-3 flex-shrink-0">
                    <button
                        type="button"
                        onClick={requestClose}
                        disabled={isSaving}
                        className="px-5 py-2.5 min-h-[44px] rounded-xl font-bold text-stone-600 hover:bg-white transition-colors text-sm disabled:opacity-50"
                    >
                        ยกเลิก
                    </button>
                    <button
                        type="button"
                        onClick={handleSave}
                        disabled={!hasChanges || isSaving}
                        className={`inline-flex items-center justify-center gap-2 px-7 py-2.5 min-h-[44px] rounded-xl font-bold transition-all text-sm ${
                            hasChanges && !isSaving
                                ? 'bg-[#B45309] text-white shadow-sm hover:bg-amber-800'
                                : 'bg-stone-200 text-stone-400 cursor-not-allowed'
                        }`}
                    >
                        {isSaving ? (
                            <>
                                <Loader2 size={16} className="animate-spin" />
                                กำลังบันทึก...
                            </>
                        ) : (
                            'บันทึกการเปลี่ยนแปลง'
                        )}
                    </button>
                </div>
            </div>
        </>
    );
};

// ============================================================
// Main MenuManager2 Component
// ============================================================

export const MenuManager2: React.FC = () => {
    const products = useStore((state) => state.products);
    const markets = useStore((state) => state.markets);
    const productSales = useStore((state) => state.productSales);
    const toggleProductActive = useStore((state) => state.toggleProductActive);
    const updateProduct = useStore((state) => state.updateProduct);
    const removeProduct = useStore((state) => state.removeProduct);
    const addProduct = useStore((state) => state.addProduct);

    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<MenuStatusFilter>('all');
    const [categoryFilter, setCategoryFilter] = useState<string>('all');
    const [marketFilter, setMarketFilter] = useState<string>('all');

    const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
    const [deleteConfirmProduct, setDeleteConfirmProduct] = useState<Product | null>(null);
    const [showAddModal, setShowAddModal] = useState(false);

    const [togglingProductId, setTogglingProductId] = useState<string | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);
    const [toast, setToast] = useState<ToastState | null>(null);
    const toastTimerRef = useRef<number | null>(null);

    const showToast = useCallback((type: 'success' | 'error', message: string) => {
        if (toastTimerRef.current !== null) {
            window.clearTimeout(toastTimerRef.current);
        }
        setToast({ type, message });
        toastTimerRef.current = window.setTimeout(() => {
            setToast(null);
            toastTimerRef.current = null;
        }, 3500);
    }, []);

    useEffect(() => {
        return () => {
            if (toastTimerRef.current !== null) {
                window.clearTimeout(toastTimerRef.current);
            }
        };
    }, []);

    useEffect(() => {
        if (!deleteConfirmProduct) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && !isDeleting) {
                setDeleteConfirmProduct(null);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [deleteConfirmProduct, isDeleting]);

    const selectedProduct = useMemo(
        () => products.find((p) => p.id === selectedProductId) ?? null,
        [products, selectedProductId]
    );

    const stats = useMemo(() => summarizeMenuStats(products), [products]);
    const availableCategories = useMemo(() => getAvailableCategories(products), [products]);

    const filteredProducts = useMemo(
        () =>
            filterProducts(products, {
                query: searchQuery,
                status: statusFilter,
                category: categoryFilter,
                marketId: marketFilter
            }),
        [products, searchQuery, statusFilter, categoryFilter, marketFilter]
    );

    const hasActiveFilters =
        searchQuery.trim() !== '' ||
        statusFilter !== 'all' ||
        categoryFilter !== 'all' ||
        marketFilter !== 'all';

    const clearFilters = () => {
        setSearchQuery('');
        setStatusFilter('all');
        setCategoryFilter('all');
        setMarketFilter('all');
    };

    const deleteSalesHistory = useMemo(
        () =>
            deleteConfirmProduct
                ? countProductSalesHistory(deleteConfirmProduct.id, productSales)
                : { rowCount: 0, totalUnitsSold: 0 },
        [deleteConfirmProduct, productSales]
    );

    const handleQuickToggleActive = async (product: Product) => {
        if (togglingProductId === product.id) return;
        setTogglingProductId(product.id);
        try {
            await toggleProductActive(product.id);
            showToast(
                'success',
                product.isActive === false
                    ? `เปิดขาย "${product.name}" แล้ว`
                    : `พักขาย "${product.name}" ชั่วคราวแล้ว`
            );
        } catch (err) {
            showToast(
                'error',
                err instanceof Error ? err.message : 'เปลี่ยนสถานะการขายไม่สำเร็จ'
            );
        } finally {
            setTogglingProductId(null);
        }
    };

    const handleDelete = async (product: Product) => {
        if (isDeleting) return;
        setIsDeleting(true);
        try {
            await removeProduct(product.id);
            if (selectedProductId === product.id) {
                setSelectedProductId(null);
            }
            setDeleteConfirmProduct(null);
            showToast('success', `ลบเมนู "${product.name}" แล้ว`);
        } catch (err) {
            showToast('error', err instanceof Error ? err.message : 'ลบเมนูไม่สำเร็จ');
        } finally {
            setIsDeleting(false);
        }
    };

    const handlePauseInsteadOfDelete = async (product: Product) => {
        if (isDeleting) return;
        setIsDeleting(true);
        try {
            if (product.isActive !== false) {
                await toggleProductActive(product.id);
            }
            setDeleteConfirmProduct(null);
            showToast('success', `พักขาย "${product.name}" เรียบร้อย (เก็บประวัติการขายไว้ครบ)`);
        } catch (err) {
            showToast('error', err instanceof Error ? err.message : 'พักขายเมนูไม่สำเร็จ');
        } finally {
            setIsDeleting(false);
        }
    };

    const handleSaveProduct = async (productId: string, updates: Partial<Product>) => {
        await updateProduct(productId, updates);
        showToast('success', `บันทึก "${updates.name || 'เมนู'}" เรียบร้อยแล้ว`);
    };

    const handleAddProduct = async (newProductData: {
        name: string;
        price: number;
        cost: number;
        category: string;
        flavor: string;
        marketIds: string[];
        imageUrl?: string;
    }) => {
        const newProduct: Product = {
            id: crypto.randomUUID(),
            name: newProductData.name,
            price: newProductData.price,
            cost: newProductData.cost,
            category: newProductData.category,
            flavor: newProductData.flavor || undefined,
            variants: [],
            isActive: true,
            marketIds: newProductData.marketIds,
            imageUrl: newProductData.imageUrl || undefined
        };

        await addProduct(newProduct);
        setShowAddModal(false);
        showToast('success', `เพิ่มเมนู "${newProduct.name}" เรียบร้อยแล้ว`);
    };

    return (
        <div className="min-h-full bg-[#FFFBF5] rounded-3xl border border-[#E7DDD1] pb-16 overflow-hidden">
            {/* Header & Filter Bar */}
            <header className="bg-white border-b border-[#E7DDD1] px-4 md:px-6 py-4 sticky top-[56px] md:top-0 z-30">
                <div className="max-w-7xl mx-auto space-y-3.5">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div>
                            <h1 className="text-xl md:text-2xl font-bold tracking-tight text-[#2C1E16]">
                                จัดการเมนูและสูตรผลิต
                            </h1>
                            <p className="text-xs text-stone-500 mt-0.5 tabular-nums">
                                ทั้งหมด {stats.total} เมนู • เปิดขาย {stats.activeCount} • พักขาย {stats.inactiveCount} • ฝากขาย {stats.consignmentCount} • ตัวเลือก {stats.totalVariants} รายการ
                            </p>
                        </div>

                        <div className="flex flex-col sm:flex-row gap-2.5 w-full md:w-auto">
                            {/* Search */}
                            <div className="relative w-full sm:w-64">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" size={17} />
                                <input
                                    type="text"
                                    placeholder="ค้นหาชื่อเมนู หรือรสชาติ..."
                                    className="pl-9 pr-9 py-2.5 bg-[#FFFBF5] border border-[#E7DDD1] rounded-xl text-base md:text-sm focus:bg-white focus:ring-2 focus:ring-amber-500/20 focus:border-[#B45309] w-full transition-all outline-none text-[#2C1E16]"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                />
                                {searchQuery && (
                                    <button
                                        type="button"
                                        onClick={() => setSearchQuery('')}
                                        aria-label="ล้างคำค้นหา"
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-[#2C1E16] p-1"
                                    >
                                        <X size={15} />
                                    </button>
                                )}
                            </div>
                            {/* Add Button */}
                            <button
                                type="button"
                                onClick={() => setShowAddModal(true)}
                                className="flex items-center justify-center gap-2 bg-[#B45309] text-white px-5 py-2.5 min-h-[42px] rounded-xl text-sm font-bold shadow-xs hover:bg-amber-800 transition-all active:scale-[0.99] w-full sm:w-auto"
                            >
                                <Plus size={18} /> เพิ่มเมนูใหม่
                            </button>
                        </div>
                    </div>

                    {/* Filter Bar */}
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-dashed border-[#E7DDD1]">
                        {/* Status Pills */}
                        <div className="flex flex-wrap items-center gap-1 bg-[#F6EFE6] p-1 rounded-xl border border-[#E7DDD1]">
                            {[
                                { id: 'all' as const, label: 'ทั้งหมด' },
                                { id: 'active' as const, label: 'กำลังขาย' },
                                { id: 'inactive' as const, label: 'พักขาย' },
                                { id: 'consignment' as const, label: 'เฉพาะฝากขาย' }
                            ].map((pill) => (
                                <button
                                    key={pill.id}
                                    type="button"
                                    onClick={() => setStatusFilter(pill.id)}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                                        statusFilter === pill.id
                                            ? 'bg-white text-[#2C1E16] shadow-xs'
                                            : 'text-stone-600 hover:text-[#2C1E16]'
                                    }`}
                                >
                                    {pill.label}
                                </button>
                            ))}
                        </div>

                        {/* Category Select */}
                        <select
                            value={categoryFilter}
                            onChange={(e) => setCategoryFilter(e.target.value)}
                            aria-label="กรองตามหมวดหมู่"
                            className="px-3 py-1.5 bg-white border border-[#E7DDD1] rounded-xl text-xs font-semibold text-[#2C1E16] focus:ring-2 focus:ring-amber-500/20 focus:border-[#B45309] outline-none min-h-[36px]"
                        >
                            <option value="all">ทุกหมวดหมู่</option>
                            {availableCategories.map((cat) => (
                                <option key={cat} value={cat}>
                                    {getCategoryIcon(cat)} {getCategoryLabel(cat)}
                                </option>
                            ))}
                        </select>

                        {/* Market Select */}
                        <select
                            value={marketFilter}
                            onChange={(e) => setMarketFilter(e.target.value)}
                            aria-label="กรองตามตลาด"
                            className="px-3 py-1.5 bg-white border border-[#E7DDD1] rounded-xl text-xs font-semibold text-[#2C1E16] focus:ring-2 focus:ring-amber-500/20 focus:border-[#B45309] outline-none min-h-[36px]"
                        >
                            <option value="all">ทุกตลาดที่วางขาย</option>
                            {markets.map((market) => (
                                <option key={market.id} value={market.id}>
                                    {market.name}
                                </option>
                            ))}
                        </select>

                        {hasActiveFilters && (
                            <button
                                type="button"
                                onClick={clearFilters}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#BE123C] hover:bg-rose-50 rounded-lg transition-colors"
                            >
                                <X size={13} />
                                ล้างตัวกรอง
                            </button>
                        )}
                    </div>
                </div>
            </header>

            <main className="max-w-7xl mx-auto px-4 md:px-6 py-6">
                {filteredProducts.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 md:gap-5">
                        {filteredProducts.map((product) => (
                            <ProductCard
                                key={product.id}
                                product={product}
                                isToggling={togglingProductId === product.id}
                                onOpen={(p) => setSelectedProductId(p.id)}
                                onDelete={(p) => setDeleteConfirmProduct(p)}
                                onQuickToggleActive={handleQuickToggleActive}
                            />
                        ))}

                        {/* Add New Card Placeholder */}
                        <button
                            type="button"
                            onClick={() => setShowAddModal(true)}
                            className="bg-white/60 border-2 border-dashed border-[#E7DDD1] rounded-2xl flex flex-col items-center justify-center p-6 text-stone-400 hover:bg-[#F6EFE6]/70 hover:text-[#B45309] hover:border-[#B45309]/50 transition-all duration-200 group min-h-[190px]"
                        >
                            <div className="w-11 h-11 rounded-full bg-[#F6EFE6] flex items-center justify-center mb-2.5 group-hover:bg-white group-hover:shadow-xs transition-all">
                                <Plus size={22} />
                            </div>
                            <p className="text-sm font-bold">เพิ่มสินค้าใหม่</p>
                            <p className="text-xs text-stone-400 mt-0.5">สร้างเมนูเข้าหน้าร้าน</p>
                        </button>
                    </div>
                ) : (
                    <div className="text-center py-16 text-stone-500 bg-white rounded-2xl border border-[#E7DDD1]">
                        <div className="text-5xl mb-3">🍽️</div>
                        <p className="text-base font-bold text-[#2C1E16]">ไม่พบเมนูตามเงื่อนไขที่เลือก</p>
                        <p className="text-xs text-stone-500 mt-1">
                            ลองค้นหาด้วยคำอื่น หรือล้างตัวกรองเพื่อดูเมนูทั้งหมด
                        </p>
                        {hasActiveFilters && (
                            <button
                                type="button"
                                onClick={clearFilters}
                                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 bg-[#F6EFE6] text-[#B45309] border border-[#E7DDD1] rounded-xl text-xs font-bold hover:bg-amber-100/70 transition-colors"
                            >
                                <RotateCcw size={14} />
                                แสดงเมนูทั้งหมด
                            </button>
                        )}
                    </div>
                )}
            </main>

            {/* Detail Modal */}
            <DetailModal
                isOpen={!!selectedProduct}
                product={selectedProduct}
                allProducts={products}
                onClose={() => setSelectedProductId(null)}
                onToggleProduct={toggleProductActive}
                onSave={handleSaveProduct}
                onNotify={showToast}
            />

            {/* Add Product Modal */}
            <AddProductModal
                isOpen={showAddModal}
                onClose={() => setShowAddModal(false)}
                onAdd={handleAddProduct}
            />

            {/* Safe Delete Confirmation Modal */}
            {deleteConfirmProduct && (
                <>
                    <div
                        onClick={() => {
                            if (!isDeleting) setDeleteConfirmProduct(null);
                        }}
                        className="fixed inset-0 bg-stone-900/40 backdrop-blur-xs z-[100]"
                    />
                    <div
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="delete-product-title"
                        className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md h-fit bg-[#FFFBF5] border border-[#E7DDD1] rounded-2xl shadow-2xl z-[101] p-6 space-y-4"
                    >
                        <div>
                            <h3 id="delete-product-title" className="text-lg font-bold text-[#2C1E16]">
                                ยืนยันการลบเมนู?
                            </h3>
                            <p className="text-sm text-stone-600 mt-1">
                                ต้องการลบ <span className="font-bold text-[#2C1E16]">"{deleteConfirmProduct.name}"</span> ออกจากระบบใช่หรือไม่?
                            </p>
                        </div>

                        {deleteSalesHistory.rowCount > 0 && (
                            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 text-xs text-amber-900 space-y-1">
                                <div className="font-bold flex items-center gap-1.5">
                                    <AlertTriangle size={15} className="text-[#B45309] flex-shrink-0" />
                                    <span>พบประวัติการขายของเมนูนี้อยู่</span>
                                </div>
                                <p className="tabular-nums">
                                    มีบันทึกการขาย {deleteSalesHistory.rowCount.toLocaleString()} รายการ (รวม {deleteSalesHistory.totalUnitsSold.toLocaleString()} ชิ้น) — แนะนำให้ใช้ <strong>"พักขายแทน"</strong> เพื่อเก็บประวัติสำหรับระบบพยากรณ์และรายงาน
                                </p>
                            </div>
                        )}

                        <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                            <button
                                type="button"
                                onClick={() => setDeleteConfirmProduct(null)}
                                disabled={isDeleting}
                                className="flex-1 py-2.5 min-h-[42px] rounded-xl font-bold text-stone-600 bg-white border border-[#E7DDD1] hover:bg-stone-50 transition-colors text-sm"
                            >
                                ยกเลิก
                            </button>
                            {deleteSalesHistory.rowCount > 0 && deleteConfirmProduct.isActive !== false && (
                                <button
                                    type="button"
                                    onClick={() => handlePauseInsteadOfDelete(deleteConfirmProduct)}
                                    disabled={isDeleting}
                                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 min-h-[42px] rounded-xl font-bold text-white bg-[#B45309] hover:bg-amber-800 transition-colors text-sm disabled:opacity-60"
                                >
                                    <PauseCircle size={15} />
                                    พักขายแทน
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => handleDelete(deleteConfirmProduct)}
                                disabled={isDeleting}
                                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 min-h-[42px] rounded-xl font-bold text-white bg-[#BE123C] hover:bg-rose-800 transition-colors text-sm disabled:opacity-60"
                            >
                                {isDeleting ? (
                                    <>
                                        <Loader2 size={15} className="animate-spin" />
                                        กำลังลบ...
                                    </>
                                ) : (
                                    'ลบถาวร'
                                )}
                            </button>
                        </div>
                    </div>
                </>
            )}

            {/* Real Action Toast */}
            {toast && (
                <div
                    role="status"
                    aria-live="polite"
                    className={`fixed bottom-6 left-1/2 -translate-x-1/2 px-4 py-3 rounded-2xl shadow-lg border flex items-center gap-3 text-sm font-semibold z-[120] max-w-[90vw] ${
                        toast.type === 'success'
                            ? 'bg-[#2C1E16] text-white border-stone-700'
                            : 'bg-[#BE123C] text-white border-rose-700'
                    }`}
                >
                    {toast.type === 'success' ? (
                        <CheckCircle2 size={17} className="text-emerald-400 flex-shrink-0" />
                    ) : (
                        <AlertCircle size={17} className="text-rose-200 flex-shrink-0" />
                    )}
                    <span className="truncate">{toast.message}</span>
                    <button
                        type="button"
                        onClick={() => setToast(null)}
                        aria-label="ปิดการแจ้งเตือน"
                        className="text-white/70 hover:text-white p-0.5 flex-shrink-0"
                    >
                        <X size={15} />
                    </button>
                </div>
            )}
        </div>
    );
};

export default MenuManager2;
