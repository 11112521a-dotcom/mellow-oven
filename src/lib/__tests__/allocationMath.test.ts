import { describe, it, expect } from 'vitest';
import type { Jar } from '@/types';
import {
  getRemainderJarId,
  calculateAllocationDistribution,
  autoBalanceAllocations,
  adjustAllocationWithPins,
  normalizeAllocationsForJars,
} from '@/src/lib/finance/allocationMath';
import {
  JAR_COLOR_KEYS,
  JAR_COLOR_PALETTE,
  JAR_COLOR_OPTIONS,
  JAR_ICON_OPTIONS,
  getJarColorToken,
  getJarIconComponent,
  getJarDisplayName,
} from '@/src/lib/finance/jarRegistry';

const makeJar = (
  id: string,
  name: string,
  overrides: Partial<Jar> = {}
): Jar => ({
  id,
  name,
  balance: 0,
  allocationPercent: 0,
  description: '',
  isActive: true,
  ...overrides,
});

const defaultJars: Jar[] = [
  makeJar('Working', 'เติมทุนหมุน', { sortOrder: 0, color: 'sky', icon: 'Coins' }),
  makeJar('CapEx', 'อุปกรณ์', { sortOrder: 1, color: 'violet', icon: 'Boxes' }),
  makeJar('Opex', 'น้ำไฟแก๊ส', { sortOrder: 2, color: 'amber', icon: 'Briefcase' }),
  makeJar('Emergency', 'ฉุกเฉิน', { sortOrder: 3, color: 'rose', icon: 'Shield' }),
  makeJar('Owner', 'เจ้าของ', { sortOrder: 4, color: 'emerald', icon: 'Wallet' }),
];

describe('src/lib/finance/allocationMath', () => {
  describe('normalizeAllocationsForJars', () => {
    it('keeps only active jar keys and initializes missing active jars to 0', () => {
      const jars = [
        ...defaultJars,
        makeJar('jar_tax', 'ภาษี'),
        makeJar('jar_old', 'เก่า', { isActive: false }),
      ];

      const result = normalizeAllocationsForJars(
        {
          Working: 30,
          Owner: 20,
          jar_old: 15,
          deleted_jar: 50,
          CapEx: -10,
          Opex: Number.NaN,
        },
        jars
      );

      expect(result).toEqual({
        Working: 30,
        CapEx: 0,
        Opex: 0,
        Emergency: 0,
        Owner: 20,
        jar_tax: 0,
      });
      expect('jar_old' in result).toBe(false);
      expect('deleted_jar' in result).toBe(false);
    });
  });

  describe('getRemainderJarId', () => {
    it('picks Owner when Owner is active and has allocation > 0', () => {
      expect(
        getRemainderJarId(defaultJars, {
          Working: 20,
          CapEx: 45,
          Opex: 10,
          Emergency: 5,
          Owner: 20,
        })
      ).toBe('Owner');
    });

    it('picks Owner when Owner is active and all allocations are 0', () => {
      expect(
        getRemainderJarId(defaultJars, {
          Working: 0,
          CapEx: 0,
          Opex: 0,
          Emergency: 0,
          Owner: 0,
        })
      ).toBe('Owner');
    });

    it('picks the last positive jar when Owner has 0% allocation', () => {
      expect(
        getRemainderJarId(defaultJars, {
          Working: 60,
          CapEx: 40,
          Opex: 0,
          Emergency: 0,
          Owner: 0,
        })
      ).toBe('CapEx');
    });

    it('picks the last positive jar when Owner does not exist or is inactive', () => {
      const customJars = [
        makeJar('jar_a', 'กระเป๋า A'),
        makeJar('jar_b', 'กระเป๋า B'),
        makeJar('jar_c', 'กระเป๋า C'),
      ];
      expect(
        getRemainderJarId(customJars, { jar_a: 50, jar_b: 50, jar_c: 0 })
      ).toBe('jar_b');
    });

    it('returns null when there are no active jars or no Owner and all allocations are 0', () => {
      expect(getRemainderJarId([], {})).toBeNull();
      const customJars = [makeJar('jar_a', 'A'), makeJar('jar_b', 'B')];
      expect(getRemainderJarId(customJars, { jar_a: 0, jar_b: 0 })).toBeNull();
    });
  });

  describe('calculateAllocationDistribution', () => {
    it('rounds every jar except remainderJar down to multiples of 5 and keeps sum exact', () => {
      const allocations = {
        Working: 20,
        CapEx: 45,
        Opex: 10,
        Emergency: 5,
        Owner: 20,
      };
      // workingAmount = 1234
      // Working: floor(246.8/5)*5 = 245
      // CapEx:   floor(555.3/5)*5 = 555
      // Opex:    floor(123.4/5)*5 = 120
      // Emergency: floor(61.7/5)*5 = 60
      // totalRounded = 980 -> Owner remainder = 1234 - 980 = 254
      const { jarAmounts, remainderJarId } = calculateAllocationDistribution(
        1234,
        allocations,
        defaultJars
      );

      expect(remainderJarId).toBe('Owner');
      expect(jarAmounts).toEqual({
        Working: 245,
        CapEx: 555,
        Opex: 120,
        Emergency: 60,
        Owner: 254,
      });

      const sum = Object.values(jarAmounts).reduce((acc, v) => acc + v, 0);
      expect(sum).toBe(1234);
    });

    it('supports custom dynamic jars without Owner and preserves exact total', () => {
      const customJars = [
        makeJar('jar_1', 'วัตถุดิบ'),
        makeJar('jar_2', 'ค่าเช่า'),
        makeJar('jar_3', 'โบนัส'),
      ];
      const { jarAmounts, remainderJarId } = calculateAllocationDistribution(
        997,
        { jar_1: 33, jar_2: 33, jar_3: 34 },
        customJars
      );

      expect(remainderJarId).toBe('jar_3');
      expect(jarAmounts.jar_1 % 5).toBe(0);
      expect(jarAmounts.jar_2 % 5).toBe(0);
      expect(jarAmounts.jar_1 + jarAmounts.jar_2 + jarAmounts.jar_3).toBe(997);
    });

    it('handles zero or negative workingAmount safely', () => {
      const { jarAmounts } = calculateAllocationDistribution(
        0,
        { Working: 50, Owner: 50 },
        defaultJars
      );
      expect(Object.values(jarAmounts).every((v) => v === 0)).toBe(true);

      const neg = calculateAllocationDistribution(
        -500,
        { Working: 50, Owner: 50 },
        defaultJars
      );
      expect(Object.values(neg.jarAmounts).every((v) => v === 0)).toBe(true);
    });
  });

  describe('autoBalanceAllocations', () => {
    it('scales unpinned jars proportionally to sum to 100 while preserving pinned jars', () => {
      const result = autoBalanceAllocations(
        { Working: 40, CapEx: 20, Opex: 20, Emergency: 0, Owner: 0 },
        defaultJars,
        ['Working']
      );

      expect(result.error).toBeUndefined();
      expect(result.allocations.Working).toBe(40);
      expect(result.allocations.CapEx).toBe(30);
      expect(result.allocations.Opex).toBe(30);
      expect(result.allocations.Emergency).toBe(0);
      expect(result.allocations.Owner).toBe(0);

      const total = Object.values(result.allocations).reduce((s, v) => s + v, 0);
      expect(total).toBe(100);
    });

    it('splits equally across unpinned jars and puts remainder on the last unpinned jar when unpinned sum is 0', () => {
      const threeJars = [
        makeJar('a', 'A'),
        makeJar('b', 'B'),
        makeJar('c', 'C'),
      ];
      const result = autoBalanceAllocations(
        { a: 0, b: 0, c: 0 },
        threeJars,
        []
      );

      expect(result.error).toBeUndefined();
      expect(result.allocations).toEqual({ a: 33, b: 33, c: 34 });
    });

    it('splits remaining equally when some jars are pinned and unpinned jars are all 0', () => {
      const fourJars = [
        makeJar('p', 'Pinned'),
        makeJar('u1', 'U1'),
        makeJar('u2', 'U2'),
        makeJar('u3', 'U3'),
      ];
      const result = autoBalanceAllocations(
        { p: 50, u1: 0, u2: 0, u3: 0 },
        fourJars,
        ['p']
      );

      expect(result.error).toBeUndefined();
      expect(result.allocations).toEqual({ p: 50, u1: 16, u2: 16, u3: 18 });
      expect(Object.values(result.allocations).reduce((s, v) => s + v, 0)).toBe(100);
    });

    it('returns a clear error when pinned jars sum > 100', () => {
      const result = autoBalanceAllocations(
        { Working: 70, CapEx: 50, Opex: 0, Emergency: 0, Owner: 0 },
        defaultJars,
        ['Working', 'CapEx']
      );

      expect(result.error).toBeDefined();
      expect(result.error).toContain('120');
    });

    it('handles all jars pinned: succeeds if total === 100, errors otherwise', () => {
      const twoJars = [makeJar('a', 'A'), makeJar('b', 'B')];

      const ok = autoBalanceAllocations({ a: 60, b: 40 }, twoJars, ['a', 'b']);
      expect(ok.error).toBeUndefined();
      expect(ok.allocations).toEqual({ a: 60, b: 40 });

      const err = autoBalanceAllocations({ a: 60, b: 20 }, twoJars, ['a', 'b']);
      expect(err.error).toBeDefined();
    });

    it('never produces negative values during proportional scaling', () => {
      const jars = [
        makeJar('a', 'A'),
        makeJar('b', 'B'),
        makeJar('c', 'C'),
        makeJar('d', 'D'),
      ];
      const result = autoBalanceAllocations(
        { a: 95, b: 1, c: 1, d: 1 },
        jars,
        ['a']
      );

      expect(result.error).toBeUndefined();
      expect(result.allocations.a).toBe(95);
      expect(Object.values(result.allocations).every((v) => v >= 0)).toBe(true);
      expect(Object.values(result.allocations).reduce((s, v) => s + v, 0)).toBe(100);
    });
  });

  describe('adjustAllocationWithPins', () => {
    it('clamps changedId to 100 - sum(otherPinned)', () => {
      const next = adjustAllocationWithPins(
        { Working: 40, CapEx: 20, Opex: 10, Emergency: 10, Owner: 20 },
        defaultJars,
        'CapEx',
        85,
        ['Working', 'Owner'] // otherPinnedSum = 60 -> maxAllowed = 40
      );

      expect(next.CapEx).toBe(40);
      expect(next.Working).toBe(40);
      expect(next.Owner).toBe(20);
    });

    it('clamps negative and NaN values cleanly to 0', () => {
      const neg = adjustAllocationWithPins(
        { Working: 30, Owner: 70 },
        defaultJars,
        'Working',
        -25,
        []
      );
      expect(neg.Working).toBe(0);

      const nan = adjustAllocationWithPins(
        { Working: 30, Owner: 70 },
        defaultJars,
        'Working',
        Number.NaN,
        []
      );
      expect(nan.Working).toBe(0);
    });

    it('clamps to 0 when otherPinned already exceeds 100', () => {
      const next = adjustAllocationWithPins(
        { Working: 60, CapEx: 55, Opex: 10 },
        defaultJars,
        'Opex',
        20,
        ['Working', 'CapEx']
      );
      expect(next.Opex).toBe(0);
    });
  });
});

describe('src/lib/finance/jarRegistry', () => {
  it('exposes 10 Warm Bakery color tones with all required token fields', () => {
    expect(JAR_COLOR_KEYS).toHaveLength(10);
    expect(JAR_COLOR_OPTIONS).toHaveLength(10);

    for (const key of JAR_COLOR_KEYS) {
      const token = JAR_COLOR_PALETTE[key];
      expect(token).toBeDefined();
      expect(token.key).toBe(key);
      expect(token.label.length).toBeGreaterThan(0);
      expect(token.hex).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(token.trackHex).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(token.surfaceBg.length).toBeGreaterThan(0);
      expect(token.borderClass.length).toBeGreaterThan(0);
      expect(token.textClass.length).toBeGreaterThan(0);
      expect(token.badgeBg.length).toBeGreaterThan(0);
      expect(token.accentBg.length).toBeGreaterThan(0);
      expect(token.gradient.length).toBeGreaterThan(0);
      expect(token.ringClass.length).toBeGreaterThan(0);
    }
  });

  it('exposes 12 Lucide icon options with Thai labels', () => {
    expect(JAR_ICON_OPTIONS).toHaveLength(12);
    for (const opt of JAR_ICON_OPTIONS) {
      expect(opt.name.length).toBeGreaterThan(0);
      expect(opt.label.length).toBeGreaterThan(0);
      expect(opt.icon).toBeDefined();
    }
  });

  it('resolves color tokens by color key, legacy jar ID, and unknown fallback without ever returning undefined', () => {
    expect(getJarColorToken('emerald').key).toBe('emerald');
    expect(getJarColorToken('AMBER').key).toBe('amber');
    expect(getJarColorToken('Working').key).toBe('sky');
    expect(getJarColorToken('Owner').key).toBe('emerald');
    expect(getJarColorToken('nonexistent-jar-id').key).toBe('slate');
    expect(getJarColorToken(undefined).key).toBe('slate');
  });

  it('resolves icon components by icon name, legacy jar ID, and safe fallback without ever returning undefined', () => {
    const coins = getJarIconComponent('Coins');
    const workingIcon = getJarIconComponent('Working');
    const pigFallback = getJarIconComponent('PiggyBank');

    expect(coins).toBe(workingIcon);
    expect(getJarIconComponent('unknown_icon_xyz')).toBe(pigFallback);
    expect(getJarIconComponent(undefined)).toBe(pigFallback);
  });

  it('resolves display names preferring jar.name with legacy Thai fallback', () => {
    expect(getJarDisplayName({ id: 'jar_custom', name: 'กองทุนอบขนม' })).toBe('กองทุนอบขนม');
    expect(getJarDisplayName({ id: 'Working', name: '' })).toBe('เติมทุนหมุน');
    expect(getJarDisplayName({ id: 'Owner', name: '   ' })).toBe('เจ้าของ');
    expect(getJarDisplayName({ id: 'jar_xyz', name: '' })).toBe('jar_xyz');
  });
});
