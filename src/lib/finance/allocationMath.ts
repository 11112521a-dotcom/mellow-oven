import type { Jar } from '@/types';

const getActiveJars = (jars: Jar[]): Jar[] =>
  jars.filter((jar) => jar.isActive !== false);

const roundTwoDecimals = (value: number): number =>
  Math.round(value * 100) / 100;

/**
 * Returns an allocation map containing only the IDs of currently active jars.
 * Missing or invalid entries default to 0.
 */
export function normalizeAllocationsForJars(
  allocations: Record<string, number>,
  jars: Jar[]
): Record<string, number> {
  const activeJars = getActiveJars(jars);
  const normalized: Record<string, number> = {};

  for (const jar of activeJars) {
    const raw = allocations?.[jar.id];
    normalized[jar.id] =
      typeof raw === 'number' && Number.isFinite(raw) && raw >= 0 ? raw : 0;
  }

  return normalized;
}

/**
 * Determines which active jar absorbs rounding remainder so the distributed total
 * matches workingAmount exactly:
 * - Picks 'Owner' if present in active jars and its allocation > 0 (or if no jar has > 0).
 * - Otherwise picks the last active jar with allocation > 0.
 * - Returns null when there are no active jars (or no positive jar and no 'Owner').
 */
export function getRemainderJarId(
  jars: Jar[],
  allocations: Record<string, number>
): string | null {
  const activeJars = getActiveJars(jars);
  if (activeJars.length === 0) {
    return null;
  }

  const positiveJars = activeJars.filter(
    (jar) => (Number(allocations?.[jar.id]) || 0) > 0
  );

  const hasOwner = activeJars.some((jar) => jar.id === 'Owner');
  if (hasOwner) {
    const ownerPct = Number(allocations?.Owner) || 0;
    if (ownerPct > 0 || positiveJars.length === 0) {
      return 'Owner';
    }
  }

  if (positiveJars.length > 0) {
    return positiveJars[positiveJars.length - 1].id;
  }

  return null;
}

/**
 * Calculates per-jar THB distribution for `workingAmount`:
 * - Every active jar except `remainderJarId` is rounded down to the nearest 5 THB.
 * - `remainderJarId` receives the exact remainder so sum(jarAmounts) === workingAmount
 *   (when allocations sum <= 100% and remainderJarId exists).
 */
export function calculateAllocationDistribution(
  workingAmount: number,
  allocations: Record<string, number>,
  jars: Jar[]
): { jarAmounts: Record<string, number>; remainderJarId: string | null } {
  const activeJars = getActiveJars(jars);
  const remainderJarId = getRemainderJarId(activeJars, allocations);
  const jarAmounts: Record<string, number> = {};

  for (const jar of activeJars) {
    jarAmounts[jar.id] = 0;
  }

  const safeWorking =
    Number.isFinite(workingAmount) && workingAmount > 0 ? workingAmount : 0;

  if (safeWorking === 0 || activeJars.length === 0) {
    return { jarAmounts, remainderJarId };
  }

  let totalRounded = 0;

  for (const jar of activeJars) {
    if (jar.id === remainderJarId) {
      continue;
    }

    const pct = Math.max(0, Number(allocations?.[jar.id]) || 0);
    const rawAmount = (safeWorking * pct) / 100;
    const rounded = Math.floor(rawAmount / 5) * 5;
    jarAmounts[jar.id] = rounded;
    totalRounded += rounded;
  }

  if (remainderJarId !== null) {
    jarAmounts[remainderJarId] = Math.max(
      0,
      roundTwoDecimals(safeWorking - totalRounded)
    );
  }

  return { jarAmounts, remainderJarId };
}

/**
 * Auto-balances allocation percentages across unpinned active jars so the total equals 100%.
 * - Preserves all pinned jar percentages.
 * - Returns an explicit Thai error if pinned jars already exceed 100% or if all jars are pinned and != 100%.
 * - If unpinned jars currently sum to 0, splits remaining evenly and puts integer remainder on the last unpinned jar.
 * - Otherwise scales unpinned jars proportionally using largest-remainder integer distribution so sum === 100 exactly.
 */
export function autoBalanceAllocations(
  current: Record<string, number>,
  jars: Jar[],
  pinnedIds: string[]
): { allocations: Record<string, number>; error?: string } {
  const activeJars = getActiveJars(jars);
  const result = normalizeAllocationsForJars(current, activeJars);

  if (activeJars.length === 0) {
    return {
      allocations: {},
      error: 'ไม่มีกระเป๋าที่ใช้งานอยู่สำหรับเกลี่ยสัดส่วน',
    };
  }

  const activeIdSet = new Set(activeJars.map((jar) => jar.id));
  const pinnedSet = new Set(
    (pinnedIds || []).filter((id) => activeIdSet.has(id))
  );

  const pinnedJars = activeJars.filter((jar) => pinnedSet.has(jar.id));
  const unpinnedJars = activeJars.filter((jar) => !pinnedSet.has(jar.id));

  const pinnedSum = roundTwoDecimals(
    pinnedJars.reduce((sum, jar) => sum + (result[jar.id] || 0), 0)
  );

  if (pinnedSum > 100) {
    return {
      allocations: result,
      error: `กระเป๋าที่ปักหมุดรวมกัน ${pinnedSum}% ซึ่งเกิน 100% กรุณาปลดหมุดหรือลดสัดส่วนก่อน`,
    };
  }

  if (unpinnedJars.length === 0) {
    if (Math.abs(pinnedSum - 100) < 1e-6) {
      return { allocations: result };
    }
    return {
      allocations: result,
      error: 'กระเป๋าทั้งหมดถูกปักหมุดไว้ ไม่สามารถเกลี่ยให้ครบ 100% ได้ กรุณาปลดหมุดอย่างน้อย 1 กระเป๋า',
    };
  }

  const remaining = roundTwoDecimals(100 - pinnedSum);
  if (remaining <= 0) {
    for (const jar of unpinnedJars) {
      result[jar.id] = 0;
    }
    return { allocations: result };
  }

  const unpinnedSum = unpinnedJars.reduce(
    (sum, jar) => sum + (result[jar.id] || 0),
    0
  );

  const intRemaining = Math.floor(remaining);
  const fracRemaining = roundTwoDecimals(remaining - intRemaining);

  if (unpinnedSum <= 0) {
    const count = unpinnedJars.length;
    const base = Math.floor(intRemaining / count);
    let distributed = 0;

    for (let i = 0; i < count; i++) {
      const jar = unpinnedJars[i];
      if (i === count - 1) {
        result[jar.id] = roundTwoDecimals(remaining - distributed);
      } else {
        result[jar.id] = base;
        distributed += base;
      }
    }

    return { allocations: result };
  }

  // Proportional scaling with Largest Remainder (Hamilton) method for exact sum
  const shares = unpinnedJars.map((jar, index) => {
    const exact = (result[jar.id] / unpinnedSum) * intRemaining;
    const floorVal = Math.floor(exact);
    return {
      id: jar.id,
      index,
      original: result[jar.id],
      floorVal,
      fraction: exact - floorVal,
    };
  });

  const floorSum = shares.reduce((sum, item) => sum + item.floorVal, 0);
  let leftover = intRemaining - floorSum;

  // Sort by highest fractional remainder; tie-break toward later jars (preferring jars with original > 0)
  const ranked = [...shares].sort((a, b) => {
    if (Math.abs(b.fraction - a.fraction) > 1e-9) {
      return b.fraction - a.fraction;
    }
    if ((b.original > 0 ? 1 : 0) !== (a.original > 0 ? 1 : 0)) {
      return (b.original > 0 ? 1 : 0) - (a.original > 0 ? 1 : 0);
    }
    return b.index - a.index;
  });

  for (const item of shares) {
    result[item.id] = item.floorVal;
  }

  for (let i = 0; i < leftover && i < ranked.length; i++) {
    result[ranked[i].id] += 1;
  }

  if (fracRemaining > 0) {
    const lastPositive =
      [...unpinnedJars].reverse().find((jar) => result[jar.id] > 0) ??
      unpinnedJars[unpinnedJars.length - 1];
    result[lastPositive.id] = roundTwoDecimals(
      result[lastPositive.id] + fracRemaining
    );
  }

  return { allocations: result };
}

/**
 * Updates a single jar's allocation percentage while respecting pinned jars' ceiling:
 * `changedId` is clamped to [0, max(0, 100 - sum(otherPinned))].
 */
export function adjustAllocationWithPins(
  current: Record<string, number>,
  jars: Jar[],
  changedId: string,
  newValue: number,
  pinnedIds: string[]
): Record<string, number> {
  const activeJars = getActiveJars(jars);
  const normalized = normalizeAllocationsForJars(current, activeJars);

  if (!activeJars.some((jar) => jar.id === changedId)) {
    return normalized;
  }

  const activeIdSet = new Set(activeJars.map((jar) => jar.id));
  const pinnedSet = new Set(
    (pinnedIds || []).filter((id) => activeIdSet.has(id))
  );

  const otherPinnedSum = activeJars.reduce((sum, jar) => {
    if (jar.id !== changedId && pinnedSet.has(jar.id)) {
      return sum + (normalized[jar.id] || 0);
    }
    return sum;
  }, 0);

  const maxAllowed = Math.max(0, roundTwoDecimals(100 - otherPinnedSum));
  const safeValue = Number.isFinite(newValue) ? newValue : 0;
  const clamped = roundTwoDecimals(Math.min(maxAllowed, Math.max(0, safeValue)));

  return {
    ...normalized,
    [changedId]: clamped,
  };
}
