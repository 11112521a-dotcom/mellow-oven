import { describe, it, expect } from 'vitest';
import { numberToBahtText } from '@/src/utils/bahtText';

describe('src/utils/bahtText', () => {
  it('handles zero baht', () => {
    expect(numberToBahtText(0)).toBe('ศูนย์บาทถ้วน');
  });

  it('handles single digit, tens, and special Thai wording (สิบ, ยี่สิบ, เอ็ด)', () => {
    expect(numberToBahtText(1)).toBe('หนึ่งบาทถ้วน');
    expect(numberToBahtText(10)).toBe('สิบบาทถ้วน');
    expect(numberToBahtText(11)).toBe('สิบเอ็ดบาทถ้วน');
    expect(numberToBahtText(20)).toBe('ยี่สิบบาทถ้วน');
    expect(numberToBahtText(21)).toBe('ยี่สิบเอ็ดบาทถ้วน');
    expect(numberToBahtText(370)).toBe('สามร้อยเจ็ดสิบบาทถ้วน');
  });

  it('handles large amounts including millions', () => {
    expect(numberToBahtText(1000000)).toBe('หนึ่งล้านบาทถ้วน');
    expect(numberToBahtText(2500000)).toBe('สองล้านห้าแสนบาทถ้วน');
  });

  it('handles satang decimals accurately', () => {
    expect(numberToBahtText(125.5)).toBe('หนึ่งร้อยยี่สิบห้าบาทห้าสิบสตางค์');
    expect(numberToBahtText(1234.75)).toBe('หนึ่งพันสองร้อยสามสิบสี่บาทเจ็ดสิบห้าสตางค์');
    expect(numberToBahtText(0.25)).toBe('ยี่สิบห้าสตางค์');
  });
});
