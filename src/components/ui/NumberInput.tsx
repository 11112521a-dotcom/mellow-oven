import React, { useState, useEffect } from 'react';

interface NumberInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> {
    value: number;
    onChange: (value: number) => void;
    allowDecimals?: boolean;
}

export const NumberInput: React.FC<NumberInputProps> = ({
    value,
    onChange,
    allowDecimals = false,
    className = "",
    onFocus,
    onBlur,
    ...props
}) => {
    const [displayValue, setDisplayValue] = useState<string>(value === 0 ? '' : value.toString());

    useEffect(() => {
        // Keep empty string when user cleared the field and value is 0
        if (value === 0 && displayValue === '') return;
        // Keep intermediate typing representations such as "0", "0.", or "0.50"
        if (displayValue !== '' && Number(displayValue) === value) return;

        setDisplayValue(value === 0 ? '' : value.toString());
    }, [value]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        let val = e.target.value;

        // 1. Strip redundant leading zeros before another digit (e.g. "05" -> "5"),
        // while keeping "0" and "0.5" intact so decimal entry works cleanly.
        val = val.replace(/^0+(?=\d)/, '');

        // 2. Allow Empty State
        setDisplayValue(val);

        if (val === '') {
            onChange(0);
            return;
        }

        const num = parseFloat(val);
        if (!isNaN(num)) {
            onChange(num);
        }
    };

    const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
        e.target.select();
        onFocus?.(e);
    };

    const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
        let finalVal = displayValue;

        // 2. Allow Empty State -> Convert to 0 onBlur
        if (finalVal === '' || finalVal === '-') {
            finalVal = '0';
        } else if (finalVal.endsWith('.')) {
            // Clean up trailing dot on blur
            finalVal = finalVal.slice(0, -1);
        }

        setDisplayValue(finalVal);

        const num = parseFloat(finalVal);
        if (!isNaN(num)) {
            onChange(num);
        }

        onBlur?.(e);
    };

    return (
        <input
            type="number"
            value={displayValue}
            onChange={handleChange}
            onFocus={handleFocus}
            onBlur={handleBlur}
            className={className}
            step={allowDecimals ? "any" : "1"}
            {...props}
        />
    );
};
