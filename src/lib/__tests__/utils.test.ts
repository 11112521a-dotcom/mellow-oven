import { describe, it, expect } from 'vitest';
import { cn, formatCurrency, formatDate } from '@/src/lib/utils';

describe('src/lib/utils', () => {
  describe('cn', () => {
    it('merges class names and resolves Tailwind conflicts', () => {
      expect(cn('px-2 py-1', 'px-4')).toBe('py-1 px-4');
    });

    it('filters falsy values', () => {
      expect(cn('text-sm', false && 'hidden', null, undefined, 'font-bold')).toBe('text-sm font-bold');
    });
  });

  describe('formatCurrency', () => {
    it('returns fallback ฿0.00 for null, undefined, and NaN', () => {
      expect(formatCurrency(null)).toBe('฿0.00');
      expect(formatCurrency(undefined)).toBe('฿0.00');
      expect(formatCurrency(Number.NaN)).toBe('฿0.00');
    });

    it('formats positive and zero amounts in THB', () => {
      expect(formatCurrency(0)).toBe('฿0.00');
      expect(formatCurrency(1250.5)).toBe('฿1,250.50');
      expect(formatCurrency(1000000)).toBe('฿1,000,000.00');
    });

    it('formats negative amounts in THB', () => {
      expect(formatCurrency(-250)).toContain('250.00');
      expect(formatCurrency(-250)).toContain('-');
    });
  });

  describe('formatDate', () => {
    it('returns dash for empty or invalid date values', () => {
      expect(formatDate(null)).toBe('-');
      expect(formatDate(undefined)).toBe('-');
      expect(formatDate('')).toBe('-');
      expect(formatDate('invalid-date')).toBe('-');
    });

    it('formats valid ISO date string in Thai locale', () => {
      const formatted = formatDate('2025-01-15T00:00:00Z');
      expect(formatted).toContain('15');
      expect(formatted).toContain('มกราคม');
      expect(formatted).toContain('2568');
    });

    it('formats valid Date object in Thai locale', () => {
      const formatted = formatDate(new Date(2025, 11, 5));
      expect(formatted).toContain('5');
      expect(formatted).toContain('ธันวาคม');
      expect(formatted).toContain('2568');
    });
  });
});
