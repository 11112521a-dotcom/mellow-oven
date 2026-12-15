import React from 'react';
import { Minus, Plus } from 'lucide-react';
import { NumberInput } from '@/src/components/ui/NumberInput';
import { clampQuantity } from '@/src/lib/pos/stockSalesLayoutUtils';

export type StepperTone = 'amber' | 'blue' | 'emerald' | 'rose' | 'violet' | 'stone';

interface QuantityStepperInputProps {
    value: number;
    onChange: (value: number) => void;
    min?: number;
    max?: number;
    step?: number;
    disabled?: boolean;
    ariaLabel: string;
    tone?: StepperTone;
    size?: 'sm' | 'md';
    placeholder?: string;
}

const TONE_STYLES: Record<StepperTone, { wrapper: string; btn: string }> = {
    amber: {
        wrapper: 'border-amber-200 bg-white focus-within:border-[#B45309] focus-within:ring-2 focus-within:ring-amber-500/20',
        btn: 'text-[#B45309] hover:bg-amber-50 active:bg-amber-100'
    },
    blue: {
        wrapper: 'border-sky-200 bg-white focus-within:border-sky-600 focus-within:ring-2 focus-within:ring-sky-500/20',
        btn: 'text-sky-700 hover:bg-sky-50 active:bg-sky-100'
    },
    emerald: {
        wrapper: 'border-emerald-200 bg-white focus-within:border-[#047857] focus-within:ring-2 focus-within:ring-emerald-500/20',
        btn: 'text-[#047857] hover:bg-emerald-50 active:bg-emerald-100'
    },
    rose: {
        wrapper: 'border-rose-200 bg-white focus-within:border-[#BE123C] focus-within:ring-2 focus-within:ring-rose-500/20',
        btn: 'text-[#BE123C] hover:bg-rose-50 active:bg-rose-100'
    },
    violet: {
        wrapper: 'border-violet-200 bg-white focus-within:border-violet-600 focus-within:ring-2 focus-within:ring-violet-500/20',
        btn: 'text-violet-700 hover:bg-violet-50 active:bg-violet-100'
    },
    stone: {
        wrapper: 'border-[#E7DDD1] bg-white focus-within:border-[#B45309] focus-within:ring-2 focus-within:ring-amber-500/20',
        btn: 'text-[#2C1E16] hover:bg-[#F6EFE6] active:bg-stone-200'
    }
};

export const QuantityStepperInput: React.FC<QuantityStepperInputProps> = ({
    value,
    onChange,
    min = 0,
    max,
    step = 1,
    disabled = false,
    ariaLabel,
    tone = 'stone',
    size = 'md',
    placeholder = '0'
}) => {
    const style = TONE_STYLES[tone];
    const heightClass = size === 'sm' ? 'min-h-[40px]' : 'min-h-[44px]';
    const btnWidthClass = size === 'sm' ? 'w-9 min-h-[40px]' : 'w-10 min-h-[44px]';

    const canDecrement = !disabled && value > min;
    const canIncrement = !disabled && (max === undefined || value < max);

    const handleDelta = (delta: number) => {
        const next = clampQuantity((Number.isFinite(value) ? value : 0) + delta, min, max);
        onChange(next);
    };

    const handleDirectChange = (rawVal: number) => {
        const next = clampQuantity(rawVal, min, max);
        onChange(next);
    };

    return (
        <div
            className={`inline-flex items-stretch rounded-xl border overflow-hidden transition-all ${heightClass} ${style.wrapper} ${
                disabled ? 'opacity-50 pointer-events-none' : ''
            }`}
        >
            <button
                type="button"
                onClick={() => handleDelta(-step)}
                disabled={!canDecrement}
                aria-label={`ลด ${ariaLabel}`}
                className={`${btnWidthClass} flex items-center justify-center transition-colors disabled:opacity-30 disabled:cursor-not-allowed shrink-0`}
            >
                <Minus size={15} />
            </button>

            <NumberInput
                value={value}
                min={min}
                max={max}
                disabled={disabled}
                onChange={handleDirectChange}
                aria-label={ariaLabel}
                placeholder={placeholder}
                className="w-14 sm:w-16 text-center text-sm sm:text-base font-bold text-[#2C1E16] bg-transparent border-x border-[#E7DDD1]/80 outline-none tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
            />

            <button
                type="button"
                onClick={() => handleDelta(step)}
                disabled={!canIncrement}
                aria-label={`เพิ่ม ${ariaLabel}`}
                className={`${btnWidthClass} flex items-center justify-center transition-colors disabled:opacity-30 disabled:cursor-not-allowed shrink-0`}
            >
                <Plus size={15} />
            </button>
        </div>
    );
};
