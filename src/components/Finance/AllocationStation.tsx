import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useStore } from '@/src/store';
import { useShallow } from 'zustand/react/shallow';
import { Jar, JarType, AllocationProfile } from '@/types';
import { formatCurrency } from '@/src/lib/utils';
import {
  getJarColorToken,
  getJarDisplayName,
  getJarIconComponent,
} from '@/src/lib/finance/jarRegistry';
import {
  calculateAllocationDistribution,
  autoBalanceAllocations,
  adjustAllocationWithPins,
  normalizeAllocationsForJars,
  getRemainderJarId,
} from '@/src/lib/finance/allocationMath';
import {
  buildFuelTripsFromProfits,
  calculateFuelCost,
  resolveFuelPriceForVehicle,
} from '@/src/lib/finance/fuelCalculator';
import {
  fetchThaiOilPrices,
  getCachedThaiOilPrices,
  FUEL_STATION_OPTIONS,
  FUEL_TYPE_OPTIONS,
  type ThaiOilPriceData,
} from '@/src/lib/finance/thaiOilPriceService';
import { AllocationJarCard } from './AllocationJarCard';
import { JarManageModal } from './JarManageModal';
import { AllocationHistoryModal } from './AllocationHistoryModal';
import { motion, AnimatePresence } from 'framer-motion';
import {
  PieChart,
  Trash2,
  ArrowRight,
  Percent,
  DollarSign,
  Zap,
  TrendingUp,
  Sparkles,
  Check,
  Plus,
  Eye,
  ChevronDown,
  ChevronUp,
  BadgeDollarSign,
  Lock,
  Unlock,
  Star,
  Edit2,
  X,
  Target,
  Settings2,
  AlertTriangle,
  RefreshCw,
  Scale,
  History,
  Pin,
  Fuel,
  Route,
} from 'lucide-react';
import { NumberInput } from '@/src/components/ui/NumberInput';

interface AllocationStationProps {
  onAllocate: (
    amount: number,
    allocations: Record<JarType, number>,
    fromProfit: boolean,
    specificProfits?: { id: string; amount: number }[],
    manualDebtAmount?: number,
    profileName?: string,
    manualFuelAmount?: number,
    fuelNote?: string
  ) => Promise<void>;
}

type InputMode = 'percentage' | 'amount';
type AllocationSource = 'manual' | 'profit';

interface AllocatedJarSnapshot {
  id: string;
  name: string;
  color?: string;
  amount: number;
  percentage: number;
}

const PINNED_JARS_STORAGE_KEY = 'allocationPinnedJars';
const LOCK_STORAGE_KEY = 'allocationStationLocked';

function loadStoredPinnedJars(): string[] {
  try {
    const raw = localStorage.getItem(PINNED_JARS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

function buildDefaultAllocationsFromJars(jars: Jar[]): Record<string, number> {
  const map: Record<string, number> = {};
  for (const jar of jars) {
    const raw = Number(jar.allocationPercent) || 0;
    // Handle both legacy 0-1 decimal and 0-100 percentage values safely
    map[jar.id] = raw > 0 && raw < 1 ? Math.round(raw * 100) : raw;
  }
  return map;
}

export const AllocationStation = React.memo(({ onAllocate }: AllocationStationProps) => {
  const {
    allocationProfiles,
    saveAllocationProfile,
    deleteAllocationProfile,
    setDefaultProfile,
    renameAllocationProfile,
    defaultProfileId,
    jars,
    addJar,
    updateJar,
    deleteJar,
    allocationBatches,
    undoAllocationBatch,
    getUnallocatedBalance,
    unallocatedProfits,
    getUnallocatedByDate,
    dailyInventory,
    products,
    fetchDailyInventory,
    debtConfig,
    updateDebtConfig,
    vehicleConfig,
    updateVehicleConfig,
    markets,
    selectedWalletId,
  } = useStore(
    useShallow((state) => ({
      allocationProfiles: state.allocationProfiles,
      saveAllocationProfile: state.saveAllocationProfile,
      deleteAllocationProfile: state.deleteAllocationProfile,
      setDefaultProfile: state.setDefaultProfile,
      renameAllocationProfile: state.renameAllocationProfile,
      defaultProfileId: state.defaultProfileId,
      jars: state.jars,
      addJar: state.addJar,
      updateJar: state.updateJar,
      deleteJar: state.deleteJar,
      allocationBatches: state.allocationBatches,
      undoAllocationBatch: state.undoAllocationBatch,
      getUnallocatedBalance: state.getUnallocatedBalance,
      unallocatedProfits: state.unallocatedProfits,
      getUnallocatedByDate: state.getUnallocatedByDate,
      dailyInventory: state.dailyInventory,
      products: state.products,
      fetchDailyInventory: state.fetchDailyInventory,
      debtConfig: state.debtConfig,
      updateDebtConfig: state.updateDebtConfig,
      vehicleConfig: state.vehicleConfig,
      updateVehicleConfig: state.updateVehicleConfig,
      markets: state.markets,
      selectedWalletId: state.selectedWalletId,
    }))
  );

  const activeJars = useMemo(
    () => jars.filter((jar) => jar.isActive !== false),
    [jars]
  );

  const [amount, setAmount] = useState<string>('');
  const [isAllocating, setIsAllocating] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [successAllocatedData, setSuccessAllocatedData] = useState<{
    amount: number;
    debtDeducted: number;
    fuelDeducted: number;
    workingAmount: number;
    profileName?: string;
    allocatedJars: AllocatedJarSnapshot[];
  }>({
    amount: 0,
    debtDeducted: 0,
    fuelDeducted: 0,
    workingAmount: 0,
    allocatedJars: [],
  });

  const isInternalAmountChange = useRef(false);
  const [selectedProfileId, setSelectedProfileId] = useState<string>(
    defaultProfileId || 'default'
  );
  const [renameModal, setRenameModal] = useState<{
    isOpen: boolean;
    profileId: string;
    currentName: string;
  }>({ isOpen: false, profileId: '', currentName: '' });

  const [currentAllocations, setCurrentAllocations] = useState<Record<string, number>>(
    () => normalizeAllocationsForJars(buildDefaultAllocationsFromJars(activeJars), activeJars)
  );
  const [currentAmounts, setCurrentAmounts] = useState<Record<string, string>>({});
  const [inputMode, setInputMode] = useState<InputMode>('percentage');
  const [allocationSource, setAllocationSource] = useState<AllocationSource>('profit');
  const [selectedProfitDate, setSelectedProfitDate] = useState<string>('all');
  const [showPreview, setShowPreview] = useState(false);
  const [manualStackDays, setManualStackDays] = useState(1);

  const [isEditing, setIsEditing] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [pendingProfileSelection, setPendingProfileSelection] = useState<string | null>(null);
  const [showUnsavedWarning, setShowUnsavedWarning] = useState(false);
  const [newProfileName, setNewProfileName] = useState('');

  // Pin & Auto-Balance state
  const [pinnedJarIds, setPinnedJarIds] = useState<string[]>(loadStoredPinnedJars);
  const [balanceError, setBalanceError] = useState<string | null>(null);

  // Jar CRUD & History Modals
  const [jarModal, setJarModal] = useState<{
    isOpen: boolean;
    mode: 'create' | 'edit' | 'delete';
    targetJar: Jar | null;
  }>({ isOpen: false, mode: 'create', targetJar: null });
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);

  const [isLocked, setIsLocked] = useState(() => {
    try {
      const saved = localStorage.getItem(LOCK_STORAGE_KEY);
      return saved ? JSON.parse(saved) : false;
    } catch {
      return false;
    }
  });

  // Debt-First Allocation - Local Editing State
  const [showDebtSettings, setShowDebtSettings] = useState(false);

  // Fuel Deduction State (Live Oil Price + Market Trips + Manual Override)
  const [oilData, setOilData] = useState<ThaiOilPriceData | null>(null);
  const [cachedOilData, setCachedOilData] = useState<ThaiOilPriceData | null>(() =>
    getCachedThaiOilPrices()
  );
  const [isRefreshingOil, setIsRefreshingOil] = useState(false);
  const [excludedAutoTripKeys, setExcludedAutoTripKeys] = useState<string[]>([]);
  const [extraMarketTrips, setExtraMarketTrips] = useState<
    Array<{ id: string; marketId: string }>
  >([]);
  const [marketPickerId, setMarketPickerId] = useState<string>('');
  const [fuelOverrideInput, setFuelOverrideInput] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setIsRefreshingOil(true);
    void fetchThaiOilPrices()
      .then((data) => {
        if (!cancelled && data) {
          setOilData(data);
          setCachedOilData(data);
        }
      })
      .finally(() => {
        if (!cancelled) setIsRefreshingOil(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleRefreshOilPrices = useCallback(async () => {
    setIsRefreshingOil(true);
    try {
      const fresh = await fetchThaiOilPrices(true);
      if (fresh) {
        setOilData(fresh);
        setCachedOilData(fresh);
      }
    } finally {
      setIsRefreshingOil(false);
    }
  }, []);

  // Reset per-round trip edits & manual override when switching source or date
  useEffect(() => {
    setExcludedAutoTripKeys([]);
    setExtraMarketTrips([]);
    setFuelOverrideInput(null);
  }, [allocationSource, selectedProfitDate]);
  const [localDebtConfig, setLocalDebtConfig] = useState({
    fixedAmount: debtConfig.fixedAmount,
    safetyThreshold: debtConfig.safetyThreshold,
    safetyRatio: debtConfig.safetyRatio * 100,
    targetAmount: debtConfig.targetAmount,
    accumulatedAmount: debtConfig.accumulatedAmount,
  });

  useEffect(() => {
    setLocalDebtConfig({
      fixedAmount: debtConfig.fixedAmount,
      safetyThreshold: debtConfig.safetyThreshold,
      safetyRatio: debtConfig.safetyRatio * 100,
      targetAmount: debtConfig.targetAmount,
      accumulatedAmount: debtConfig.accumulatedAmount,
    });
  }, [debtConfig]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCK_STORAGE_KEY, JSON.stringify(isLocked));
    } catch {
      // ignore storage quota errors
    }
  }, [isLocked]);

  useEffect(() => {
    try {
      localStorage.setItem(PINNED_JARS_STORAGE_KEY, JSON.stringify(pinnedJarIds));
    } catch {
      // ignore storage quota errors
    }
  }, [pinnedJarIds]);

  // Keep pinnedJarIds & currentAllocations synchronized when activeJars change
  useEffect(() => {
    const activeIdSet = new Set(activeJars.map((j) => j.id));
    setPinnedJarIds((prev) => {
      const filtered = prev.filter((id) => activeIdSet.has(id));
      return filtered.length === prev.length ? prev : filtered;
    });
    setCurrentAllocations((prev) => normalizeAllocationsForJars(prev, activeJars));
  }, [activeJars]);

  // Load selected profile allocations normalized against activeJars
  useEffect(() => {
    const profile = allocationProfiles.find((p) => p.id === selectedProfileId);
    if (profile) {
      setCurrentAllocations(normalizeAllocationsForJars(profile.allocations, activeJars));
      setIsEditing(false);
      setHasUnsavedChanges(false);
      setBalanceError(null);
    }
  }, [selectedProfileId, allocationProfiles, activeJars]);

  // Filter profits & allocation history batches by selected wallet
  const filteredProfits = useMemo(() => {
    return unallocatedProfits.filter((p) =>
      selectedWalletId
        ? p.walletId === selectedWalletId
        : !p.walletId || p.walletId === 'main'
    );
  }, [unallocatedProfits, selectedWalletId]);

  const walletBatches = useMemo(() => {
    return allocationBatches.filter((b) =>
      selectedWalletId
        ? b.walletId === selectedWalletId
        : !b.walletId || b.walletId === 'main'
    );
  }, [allocationBatches, selectedWalletId]);

  const activeBatchCount = useMemo(
    () => walletBatches.filter((b) => !b.isReverted).length,
    [walletBatches]
  );

  const availableDates = useMemo(() => {
    return [
      ...new Set(filteredProfits.filter((p) => p.amount > 0).map((p) => p.date)),
    ].sort((a, b) => b.localeCompare(a));
  }, [filteredProfits]);

  const unallocatedBalance = getUnallocatedBalance();
  const numAmount = parseFloat(amount) || 0;

  // Debt-First effective deduction
  const effectiveDebt = useMemo(() => {
    if (!debtConfig.isEnabled || numAmount <= 0) {
      return { amount: 0, days: 0, isBelowThreshold: false, perDayAmount: 0 };
    }

    let days = 1;
    let avgDailyProfit = numAmount;

    if (allocationSource === 'profit') {
      if (selectedProfitDate === 'all') {
        days = Math.max(1, availableDates.length);
        avgDailyProfit = numAmount / days;
      }
    } else {
      days = manualStackDays;
      avgDailyProfit = numAmount / days;
    }

    const isBelowThreshold = avgDailyProfit < debtConfig.safetyThreshold;
    const perDayAmount = isBelowThreshold
      ? avgDailyProfit * debtConfig.safetyRatio
      : debtConfig.fixedAmount;

    return {
      amount: perDayAmount * days,
      days,
      isBelowThreshold,
      perDayAmount,
    };
  }, [
    numAmount,
    debtConfig,
    allocationSource,
    selectedProfitDate,
    availableDates.length,
    manualStackDays,
  ]);

  const effectiveDebtAmount = effectiveDebt.amount;

  // Fuel Deduction Calculation (Auto-match from profits + On-the-spot market trips + Override)
  const resolvedFuelPrice = useMemo(
    () => resolveFuelPriceForVehicle(vehicleConfig, oilData, cachedOilData),
    [vehicleConfig, oilData, cachedOilData]
  );

  const selectableFuelMarkets = useMemo(
    () =>
      markets.filter(
        (m) => m.isActive !== false && (m.type === 'market' || !m.type)
      ),
    [markets]
  );

  const activeProfitsForFuel = useMemo(() => {
    if (allocationSource !== 'profit') return [];
    if (selectedProfitDate === 'all') {
      return filteredProfits.filter((p) => p.amount > 0);
    }
    return getUnallocatedByDate(selectedProfitDate).filter((p) => p.amount > 0);
  }, [allocationSource, selectedProfitDate, filteredProfits, getUnallocatedByDate]);

  const autoFuelSummary = useMemo(
    () =>
      buildFuelTripsFromProfits(
        activeProfitsForFuel,
        markets,
        vehicleConfig.kmPerLiter,
        resolvedFuelPrice.price
      ),
    [activeProfitsForFuel, markets, vehicleConfig.kmPerLiter, resolvedFuelPrice.price]
  );

  const activeAutoTrips = useMemo(
    () => autoFuelSummary.trips.filter((trip) => !excludedAutoTripKeys.includes(trip.key)),
    [autoFuelSummary.trips, excludedAutoTripKeys]
  );

  const resolvedExtraTrips = useMemo(() => {
    return extraMarketTrips
      .map((entry) => {
        const market = markets.find((m) => m.id === entry.marketId);
        if (!market) return null;
        const distanceKm =
          typeof market.roundTripDistanceKm === 'number' &&
          Number.isFinite(market.roundTripDistanceKm) &&
          market.roundTripDistanceKm > 0
            ? market.roundTripDistanceKm
            : 0;
        const calc = calculateFuelCost(
          distanceKm,
          vehicleConfig.kmPerLiter,
          resolvedFuelPrice.price
        );
        return {
          id: entry.id,
          marketId: market.id,
          marketName: market.name,
          roundTripDistanceKm: distanceKm,
          fuelCost: calc.roundedCost,
          hasDistanceConfigured: distanceKm > 0,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }, [extraMarketTrips, markets, vehicleConfig.kmPerLiter, resolvedFuelPrice.price]);

  const totalTripDistanceKm = useMemo(() => {
    const autoKm = activeAutoTrips.reduce((sum, t) => sum + t.roundTripDistanceKm, 0);
    const extraKm = resolvedExtraTrips.reduce((sum, t) => sum + t.roundTripDistanceKm, 0);
    return Math.round((autoKm + extraKm) * 100) / 100;
  }, [activeAutoTrips, resolvedExtraTrips]);

  const calculatedTripFuelCost = useMemo(() => {
    const autoCost = activeAutoTrips.reduce((sum, t) => sum + t.fuelCost, 0);
    const extraCost = resolvedExtraTrips.reduce((sum, t) => sum + t.fuelCost, 0);
    return Math.round((autoCost + extraCost) * 100) / 100;
  }, [activeAutoTrips, resolvedExtraTrips]);

  const totalTripCount = activeAutoTrips.length + resolvedExtraTrips.length;

  const parsedFuelOverride = useMemo(() => {
    if (fuelOverrideInput === null) return null;
    const trimmed = fuelOverrideInput.trim();
    if (!trimmed || trimmed === '.') return 0;
    const parsed = Number.parseFloat(trimmed);
    return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed * 100) / 100 : 0;
  }, [fuelOverrideInput]);

  const maxDeductibleFuel = Math.max(0, numAmount - effectiveDebtAmount);
  const rawFuelAmount =
    !vehicleConfig.isFuelDeductionEnabled || numAmount <= 0
      ? 0
      : parsedFuelOverride !== null
        ? parsedFuelOverride
        : calculatedTripFuelCost;

  const effectiveFuelAmount = Math.min(rawFuelAmount, maxDeductibleFuel);

  const fuelNote = useMemo(() => {
    if (effectiveFuelAmount <= 0) return undefined;
    const tripNames = [
      ...activeAutoTrips.map((t) => t.marketName),
      ...resolvedExtraTrips.map((t) => t.marketName),
    ];
    if (tripNames.length > 0) {
      const uniqueNames = [...new Set(tripNames)];
      const distancePart =
        totalTripDistanceKm > 0 ? ` (${totalTripDistanceKm.toLocaleString('th-TH')} กม.)` : '';
      const suffix = parsedFuelOverride !== null ? ' [ปรับยอดเอง]' : '';
      return `หักค่าน้ำมันไป-กลับ: ${uniqueNames.join(', ')}${distancePart}${suffix}`;
    }
    const vehicleLabel = vehicleConfig.vehicleName?.trim() || 'รถร้าน';
    return `หักค่าน้ำมันไป-กลับตลาด (${vehicleLabel})`;
  }, [
    effectiveFuelAmount,
    activeAutoTrips,
    resolvedExtraTrips,
    totalTripDistanceKm,
    parsedFuelOverride,
    vehicleConfig.vehicleName,
  ]);

  const fuelSourceBadge = useMemo(() => {
    switch (resolvedFuelPrice.source) {
      case 'api':
        return {
          label: resolvedFuelPrice.dateLabel
            ? `API สด (${resolvedFuelPrice.dateLabel})`
            : 'API สด',
          className: 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]',
        };
      case 'custom':
        return {
          label: 'กำหนดเอง',
          className: 'border-[#FDE68A] bg-[#FEF3C7] text-[#92400E]',
        };
      case 'cache':
        return {
          label: 'แคช',
          className: 'border-[#DFD2C3] bg-[#F6EFE6] text-[#5E4033]',
        };
      default:
        return {
          label: 'ราคาอ้างอิง',
          className: 'border-stone-200 bg-stone-100 text-stone-600',
        };
    }
  }, [resolvedFuelPrice]);

  const fuelTypeLabel = useMemo(
    () =>
      FUEL_TYPE_OPTIONS.find((opt) => opt.key === vehicleConfig.fuelType)?.shortLabel ||
      vehicleConfig.fuelType,
    [vehicleConfig.fuelType]
  );

  const fuelStationLabel = useMemo(
    () =>
      FUEL_STATION_OPTIONS.find((opt) => opt.key === vehicleConfig.fuelStation)?.shortLabel ||
      vehicleConfig.fuelStation,
    [vehicleConfig.fuelStation]
  );

  const handleAddExtraMarketTrip = useCallback(() => {
    const targetId = marketPickerId || selectableFuelMarkets[0]?.id;
    if (!targetId) return;
    setExtraMarketTrips((prev) => [
      ...prev,
      { id: crypto.randomUUID(), marketId: targetId },
    ]);
    setFuelOverrideInput(null);
  }, [marketPickerId, selectableFuelMarkets]);

  const workingAmount = Math.max(0, numAmount - effectiveDebtAmount - effectiveFuelAmount);

  const debtProgress =
    debtConfig.targetAmount > 0
      ? (debtConfig.accumulatedAmount / debtConfig.targetAmount) * 100
      : 0;

  const cogsData = useMemo(() => {
    const targetDates =
      selectedProfitDate === 'all'
        ? availableDates.length > 0
          ? availableDates
          : [new Date().toISOString().split('T')[0]]
        : [selectedProfitDate];

    const dayInventory = dailyInventory.filter((d) =>
      targetDates.includes(d.businessDate)
    );

    let totalCOGS = 0;
    let totalWasteCost = 0;

    dayInventory.forEach((record) => {
      const product = products.find((p) => p.id === record.productId);
      if (!product) return;

      let unitCost = product.cost;
      if (record.variantId && product.variants) {
        const variant = product.variants.find((v) => v.id === record.variantId);
        if (variant?.cost) unitCost = variant.cost;
      }

      totalCOGS += (record.soldQty || 0) * unitCost;
      totalWasteCost += (record.wasteQty || 0) * unitCost;
    });

    let dateDisplayStr = '';
    if (selectedProfitDate === 'all') {
      if (targetDates.length > 1) {
        dateDisplayStr = `สะสม (${targetDates.length} วัน)`;
      } else {
        dateDisplayStr = `วันที่ ${new Date(targetDates[0]).toLocaleDateString('th-TH', {
          day: 'numeric',
          month: 'short',
        })}`;
      }
    } else {
      dateDisplayStr = `วันที่ ${new Date(selectedProfitDate).toLocaleDateString('th-TH', {
        day: 'numeric',
        month: 'short',
      })}`;
    }

    return {
      targetDates,
      dateDisplayStr,
      totalCOGS,
      totalWasteCost,
      total: totalCOGS + totalWasteCost,
    };
  }, [selectedProfitDate, availableDates, dailyInventory, products]);

  // Dynamic allocation distribution via pure math module
  const distribution = useMemo(
    () => calculateAllocationDistribution(workingAmount, currentAllocations, activeJars),
    [workingAmount, currentAllocations, activeJars]
  );

  const remainderJarId = useMemo(
    () => getRemainderJarId(activeJars, currentAllocations),
    [activeJars, currentAllocations]
  );

  const previewAmounts = distribution.jarAmounts;

  useEffect(() => {
    if (allocationSource === 'profit') {
      if (selectedProfitDate === 'all') {
        setAmount(unallocatedBalance.toString());
      } else {
        const profits = getUnallocatedByDate(selectedProfitDate);
        const total = profits.reduce((sum, p) => sum + p.amount, 0);
        setAmount(total.toString());
      }
      setShowPreview(true);
    }
  }, [allocationSource, selectedProfitDate, unallocatedBalance, getUnallocatedByDate]);

  useEffect(() => {
    const targetDate =
      selectedProfitDate === 'all'
        ? availableDates[0] || new Date().toISOString().split('T')[0]
        : selectedProfitDate;
    if (targetDate) {
      fetchDailyInventory(targetDate);
    }
  }, [selectedProfitDate, availableDates, fetchDailyInventory]);

  // Sync amount input strings when switching to amount mode or changing workingAmount/allocations
  useEffect(() => {
    if (isInternalAmountChange.current) {
      isInternalAmountChange.current = false;
      return;
    }
    if (inputMode === 'amount') {
      const nextAmounts: Record<string, string> = {};
      if (workingAmount > 0) {
        const dist = calculateAllocationDistribution(
          workingAmount,
          currentAllocations,
          activeJars
        );
        for (const jar of activeJars) {
          const val = dist.jarAmounts[jar.id] ?? 0;
          nextAmounts[jar.id] =
            jar.id === dist.remainderJarId
              ? Number.isInteger(val)
                ? String(val)
                : val.toFixed(2)
              : val.toFixed(0);
        }
      } else {
        for (const jar of activeJars) {
          nextAmounts[jar.id] = '';
        }
      }
      setCurrentAmounts(nextAmounts);
    }
  }, [inputMode, workingAmount, currentAllocations, activeJars]);

  const totalPercentage: number = useMemo(
    () =>
      activeJars.reduce(
        (sum, jar) => sum + (Number(currentAllocations[jar.id]) || 0),
        0
      ),
    [activeJars, currentAllocations]
  );

  const handleTogglePin = useCallback((jarId: string) => {
    setBalanceError(null);
    setPinnedJarIds((prev) =>
      prev.includes(jarId) ? prev.filter((id) => id !== jarId) : [...prev, jarId]
    );
  }, []);

  const handlePercentageChange = useCallback(
    (jarId: string, rawValue: string) => {
      if (isLocked || pinnedJarIds.includes(jarId)) return;

      const parsed = rawValue.trim() === '' ? 0 : parseFloat(rawValue);
      const nextValue = Number.isFinite(parsed) ? parsed : 0;

      setBalanceError(null);
      setCurrentAllocations((prev) =>
        adjustAllocationWithPins(prev, activeJars, jarId, nextValue, pinnedJarIds)
      );

      const profile = allocationProfiles.find((p) => p.id === selectedProfileId);
      if (profile) {
        setHasUnsavedChanges(true);
      }
      setIsEditing(true);
    },
    [isLocked, pinnedJarIds, activeJars, allocationProfiles, selectedProfileId]
  );

  const handleAmountChange = useCallback(
    (jarId: string, rawValue: string) => {
      if (isLocked) return;

      isInternalAmountChange.current = true;
      setBalanceError(null);

      setCurrentAmounts((prev) => {
        const updatedAmounts = { ...prev, [jarId]: rawValue };

        if (workingAmount > 0) {
          let totalEntered = 0;
          const numericMap: Record<string, number> = {};
          for (const jar of activeJars) {
            const parsed = parseFloat(updatedAmounts[jar.id] || '0');
            const safe = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
            numericMap[jar.id] = safe;
            totalEntered += safe;
          }

          const nextAllocations: Record<string, number> = {};
          for (const jar of activeJars) {
            nextAllocations[jar.id] =
              totalEntered > 0
                ? Math.round((numericMap[jar.id] / totalEntered) * 1000) / 10
                : 0;
          }
          setCurrentAllocations(nextAllocations);
        }

        return updatedAmounts;
      });

      const profile = allocationProfiles.find((p) => p.id === selectedProfileId);
      if (profile) {
        setHasUnsavedChanges(true);
      }
      setIsEditing(true);
    },
    [isLocked, workingAmount, activeJars, allocationProfiles, selectedProfileId]
  );

  const handleAutoBalance = useCallback(() => {
    if (isLocked) return;
    const result = autoBalanceAllocations(currentAllocations, activeJars, pinnedJarIds);
    if (result.error) {
      setBalanceError(result.error);
      return;
    }
    setBalanceError(null);
    setCurrentAllocations(result.allocations);
    const profile = allocationProfiles.find((p) => p.id === selectedProfileId);
    if (profile) {
      setHasUnsavedChanges(true);
    }
    setIsEditing(true);
  }, [
    isLocked,
    currentAllocations,
    activeJars,
    pinnedJarIds,
    allocationProfiles,
    selectedProfileId,
  ]);

  const handleCreateJar = useCallback(
    async (input: {
      name: string;
      description: string;
      color: string;
      icon: string;
      allocationPercent?: number;
    }) => {
      const created = await addJar(input);
      const nextJars = [...activeJars, created];
      setCurrentAllocations((prev) =>
        normalizeAllocationsForJars(
          {
            ...prev,
            [created.id]: input.allocationPercent ?? 0,
          },
          nextJars
        )
      );
      if ((input.allocationPercent ?? 0) > 0) {
        setHasUnsavedChanges(true);
      }
    },
    [addJar, activeJars]
  );

  const handleUpdateJar = useCallback(
    async (
      id: string,
      updates: { name: string; description: string; color: string; icon: string }
    ) => {
      await updateJar(id, updates);
    },
    [updateJar]
  );

  const handleDeleteJar = useCallback(
    async (id: string, transferToJarId?: string) => {
      await deleteJar(id, transferToJarId);
      const remainingJars = activeJars.filter((j) => j.id !== id);
      setPinnedJarIds((prev) => prev.filter((pid) => pid !== id));
      setCurrentAllocations((prev) => normalizeAllocationsForJars(prev, remainingJars));
      setBalanceError(null);
    },
    [deleteJar, activeJars]
  );

  const handleOpenEditJar = useCallback((jar: Jar) => {
    setJarModal({ isOpen: true, mode: 'edit', targetJar: jar });
  }, []);

  const handleOpenDeleteJar = useCallback((jar: Jar) => {
    setJarModal({ isOpen: true, mode: 'delete', targetJar: jar });
  }, []);

  const handleSaveProfile = (isNew: boolean = true) => {
    const normalized = normalizeAllocationsForJars(currentAllocations, activeJars);
    if (isNew) {
      const trimmed = newProfileName.trim();
      if (!trimmed) return;
      const newProfile: AllocationProfile = {
        id: crypto.randomUUID(),
        name: trimmed,
        allocations: normalized,
      };
      saveAllocationProfile(newProfile);
      setSelectedProfileId(newProfile.id);
      setNewProfileName('');
    } else {
      const existingProfile = allocationProfiles.find((p) => p.id === selectedProfileId);
      if (existingProfile) {
        const updatedProfile: AllocationProfile = {
          ...existingProfile,
          allocations: normalized,
        };
        saveAllocationProfile(updatedProfile);
      }
    }
    setIsEditing(false);
    setHasUnsavedChanges(false);
  };

  const handleRevertChanges = () => {
    const profile = allocationProfiles.find((p) => p.id === selectedProfileId);
    if (profile) {
      setCurrentAllocations(normalizeAllocationsForJars(profile.allocations, activeJars));
      setHasUnsavedChanges(false);
      setIsEditing(false);
      setNewProfileName('');
      setBalanceError(null);
    }
  };

  const handleProfileSelect = (id: string) => {
    if (hasUnsavedChanges && id !== selectedProfileId) {
      setPendingProfileSelection(id);
      setShowUnsavedWarning(true);
    } else {
      setSelectedProfileId(id);
    }
  };

  const confirmProfileChange = (discard: boolean) => {
    if (discard && pendingProfileSelection) {
      setSelectedProfileId(pendingProfileSelection);
    }
    setShowUnsavedWarning(false);
    setPendingProfileSelection(null);
  };

  const handleDeleteProfile = (id: string) => {
    if (id === 'default') return;
    if (confirm('คุณต้องการลบโปรไฟล์นี้ใช่หรือไม่?')) {
      deleteAllocationProfile(id);
      if (selectedProfileId === id) setSelectedProfileId('default');
    }
  };

  const handleAllocate = async () => {
    if (isNaN(numAmount) || numAmount <= 0) return;
    if (Math.abs(totalPercentage - 100) > 0.1) {
      setBalanceError('ผลรวมสัดส่วนต้องเท่ากับ 100% ก่อนยืนยันการจัดสรร');
      return;
    }

    let specificProfits: { id: string; amount: number }[] | undefined = undefined;
    if (allocationSource === 'profit' && selectedProfitDate !== 'all') {
      const profits = getUnallocatedByDate(selectedProfitDate);
      specificProfits = profits.map((p) => ({ id: p.id, amount: p.amount }));
    }

    const normalizedAllocations = normalizeAllocationsForJars(currentAllocations, activeJars);
    const activeProfile = allocationProfiles.find((p) => p.id === selectedProfileId);

    const snapshotJars: AllocatedJarSnapshot[] = activeJars.map((jar) => ({
      id: jar.id,
      name: getJarDisplayName(jar),
      color: jar.color || jar.id,
      amount: previewAmounts[jar.id] || 0,
      percentage: normalizedAllocations[jar.id] || 0,
    }));

    setIsAllocating(true);
    try {
      setSuccessAllocatedData({
        amount: numAmount,
        debtDeducted: effectiveDebtAmount,
        fuelDeducted: effectiveFuelAmount,
        workingAmount,
        profileName: activeProfile?.name,
        allocatedJars: snapshotJars,
      });

      await onAllocate(
        numAmount,
        normalizedAllocations,
        allocationSource === 'profit',
        specificProfits,
        effectiveDebtAmount,
        activeProfile?.name,
        effectiveFuelAmount,
        fuelNote
      );

      setShowSuccess(true);

      if (allocationSource === 'manual') {
        setAmount('');
      }
      setFuelOverrideInput(null);
      setExtraMarketTrips([]);
      setExcludedAutoTripKeys([]);
      const emptyAmounts: Record<string, string> = {};
      for (const jar of activeJars) {
        emptyAmounts[jar.id] = '';
      }
      setCurrentAmounts(emptyAmounts);
      setShowPreview(false);
    } catch (error) {
      console.error('Error allocating funds:', error);
      alert('เกิดข้อผิดพลาดในการจัดสรรเงิน กรุณาลองใหม่อีกครั้ง');
    } finally {
      setIsAllocating(false);
    }
  };

  const isTotalExact = Math.abs(totalPercentage - 100) < 0.1;
  const isValidAllocation = numAmount > 0 && isTotalExact && activeJars.length > 0;
  const ribbonDenominator = Math.max(totalPercentage, 100);

  return (
    <div className="bg-[#FFFBF5] rounded-[2rem] shadow-xl shadow-stone-200/50 border border-[#E7DDD1] overflow-hidden relative">
      {/* Decorative Warm Glows */}
      <div className="absolute top-0 right-0 w-64 h-64 bg-amber-100/50 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2 opacity-50 pointer-events-none" />
      <div className="absolute bottom-0 left-0 w-48 h-48 bg-orange-100/40 rounded-full blur-3xl translate-y-1/2 -translate-x-1/2 opacity-50 pointer-events-none" />

      {/* ═══════════════════════════════════════════════════════════════
          HEADER BAR
         ═══════════════════════════════════════════════════════════════ */}
      <div className="relative px-6 sm:px-8 py-6 border-b border-[#E7DDD1]/80 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div className="flex items-center gap-4">
          <div className="relative">
            <div className="absolute inset-0 bg-amber-400 blur-xl opacity-20" />
            <div className="relative bg-gradient-to-br from-amber-500 to-orange-600 p-3.5 rounded-2xl shadow-lg shadow-amber-500/20 text-white">
              <PieChart size={26} strokeWidth={2.3} />
            </div>
          </div>
          <div>
            <h2 className="text-2xl sm:text-3xl font-black text-[#2C1E16] tracking-tight flex items-center gap-2.5">
              Allocation Station
              <Sparkles size={20} className="text-[#B45309]" />
            </h2>
            <p className="text-[#6B5548] text-sm font-medium mt-0.5">
              ศูนย์บัญชาการจัดสรรเงิน • {activeJars.length} กระเป๋าที่ใช้งาน
            </p>
          </div>
        </div>

        {/* Toolbar: History & Undo + Input Mode Toggle + Lock */}
        <div className="flex flex-wrap items-center gap-2">
          {/* History & Undo Button */}
          <button
            type="button"
            onClick={() => setIsHistoryOpen(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-[#DFD2C3] bg-white text-sm font-semibold text-[#2C1E16] hover:bg-[#F6EFE6] hover:border-[#CBB8A3] transition-colors shadow-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309]"
          >
            <History size={16} className="text-[#B45309]" aria-hidden="true" />
            <span>ประวัติ &amp; Undo</span>
            {activeBatchCount > 0 && (
              <span className="inline-flex min-w-[22px] h-5 items-center justify-center rounded-full bg-[#B45309] px-1.5 text-[11px] font-bold tabular-nums text-white">
                {activeBatchCount}
              </span>
            )}
          </button>

          {/* Input Mode Toggle */}
          <div className="bg-[#F6EFE6] p-1 rounded-2xl flex gap-1 border border-[#E7DDD1]">
            <button
              type="button"
              onClick={() => setInputMode('percentage')}
              aria-pressed={inputMode === 'percentage'}
              className={`px-4 py-2 rounded-xl text-sm font-bold transition-all duration-200 flex items-center gap-1.5 ${
                inputMode === 'percentage'
                  ? 'bg-[#2C1E16] text-[#FFFBF5] shadow-sm'
                  : 'text-[#6B5548] hover:text-[#2C1E16] hover:bg-white/60'
              }`}
            >
              <Percent size={15} aria-hidden="true" />
              <span className="hidden sm:inline">เปอร์เซ็นต์</span>
            </button>
            <button
              type="button"
              onClick={() => setInputMode('amount')}
              aria-pressed={inputMode === 'amount'}
              className={`px-4 py-2 rounded-xl text-sm font-bold transition-all duration-200 flex items-center gap-1.5 ${
                inputMode === 'amount'
                  ? 'bg-[#2C1E16] text-[#FFFBF5] shadow-sm'
                  : 'text-[#6B5548] hover:text-[#2C1E16] hover:bg-white/60'
              }`}
            >
              <BadgeDollarSign size={15} aria-hidden="true" />
              <span className="hidden sm:inline">จำนวนเงิน</span>
            </button>
          </div>

          {/* Global Lock Button */}
          <button
            type="button"
            onClick={() => {
              if (isLocked) {
                if (window.confirm('⚠️ ต้องการปลดล็อกการปรับสัดส่วนหรือไม่?')) {
                  setIsLocked(false);
                }
              } else {
                setIsLocked(true);
              }
            }}
            aria-pressed={isLocked}
            aria-label={isLocked ? 'ปลดล็อกการปรับสัดส่วน' : 'ล็อกป้องกันแก้ไขสัดส่วน'}
            className={`p-3 rounded-xl border transition-all duration-200 shadow-xs ${
              isLocked
                ? 'bg-rose-50 border-rose-200 text-rose-600 hover:bg-rose-100'
                : 'bg-white border-[#DFD2C3] text-[#7D6658] hover:text-[#2C1E16] hover:bg-[#F6EFE6]'
            }`}
            title={isLocked ? 'ปลดล็อกสัดส่วน' : 'ล็อกป้องกันแก้ไข'}
          >
            {isLocked ? <Lock size={17} /> : <Unlock size={17} />}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-0">
        {/* ═══════════════════════════════════════════════════════════
            LEFT COLUMN: SOURCE & AMOUNT
           ═══════════════════════════════════════════════════════════ */}
        <div className="lg:col-span-5 p-6 lg:p-8 border-b lg:border-b-0 lg:border-r border-[#E7DDD1] bg-[#F6EFE6]/45">
          <h3 className="text-sm font-bold text-[#B45309] mb-5 flex items-center gap-2.5">
            <span className="w-7 h-7 bg-[#B45309] rounded-full flex items-center justify-center text-xs text-white font-bold shadow-sm">
              1
            </span>
            เลือกแหล่งเงินและจำนวน
          </h3>

          {/* Source Cards */}
          <div className="grid grid-cols-2 gap-3.5 mb-6">
            <button
              type="button"
              onClick={() => setAllocationSource('profit')}
              aria-pressed={allocationSource === 'profit'}
              className={`group relative p-4 rounded-2xl text-sm font-bold transition-all duration-200 flex flex-col items-center gap-3 overflow-hidden ${
                allocationSource === 'profit'
                  ? 'bg-emerald-50 text-emerald-950 shadow-md ring-2 ring-[#047857]'
                  : 'bg-white text-[#6B5548] hover:bg-emerald-50/60 hover:text-emerald-800 border border-[#E7DDD1]'
              }`}
            >
              <div
                className={`p-3.5 rounded-2xl transition-all ${
                  allocationSource === 'profit'
                    ? 'bg-[#047857] text-white shadow-sm'
                    : 'bg-[#F6EFE6] text-[#6B5548] group-hover:bg-emerald-100 group-hover:text-emerald-700'
                }`}
              >
                <Zap size={24} />
              </div>
              <span>จากกำไร</span>
              {unallocatedBalance > 0 && (
                <span className="absolute top-2 right-2 bg-[#047857] text-white text-[11px] px-2 py-0.5 rounded-full font-bold tabular-nums shadow-xs">
                  {formatCurrency(unallocatedBalance)}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setAllocationSource('manual');
                setAmount('');
                setShowPreview(false);
                setManualStackDays(1);
              }}
              aria-pressed={allocationSource === 'manual'}
              className={`group relative p-4 rounded-2xl text-sm font-bold transition-all duration-200 flex flex-col items-center gap-3 ${
                allocationSource === 'manual'
                  ? 'bg-amber-50 text-[#2C1E16] shadow-md ring-2 ring-[#B45309]'
                  : 'bg-white text-[#6B5548] hover:bg-amber-50/60 hover:text-[#B45309] border border-[#E7DDD1]'
              }`}
            >
              <div
                className={`p-3.5 rounded-2xl transition-all ${
                  allocationSource === 'manual'
                    ? 'bg-[#B45309] text-white shadow-sm'
                    : 'bg-[#F6EFE6] text-[#6B5548] group-hover:bg-amber-100 group-hover:text-[#B45309]'
                }`}
              >
                <DollarSign size={24} />
              </div>
              <span>ระบุเอง</span>
            </button>
          </div>

          {/* Amount Input Card */}
          <div className="relative bg-white p-5 rounded-2xl border border-[#E7DDD1] shadow-sm">
            {allocationSource === 'profit' && (
              <div className="mb-5">
                <label className="block text-xs font-semibold text-[#047857] mb-2">
                  เลือกวันที่ของกำไรรอจัดสรร
                </label>
                <select
                  value={selectedProfitDate}
                  onChange={(e) => setSelectedProfitDate(e.target.value)}
                  className="w-full p-3.5 text-sm bg-emerald-50/70 border border-emerald-200 rounded-xl text-emerald-900 outline-none focus:ring-2 focus:ring-emerald-300 transition-all font-bold cursor-pointer tabular-nums"
                >
                  <option value="all">
                    ยอดรวมทั้งหมด ({formatCurrency(unallocatedBalance)})
                  </option>
                  {availableDates.map((date) => (
                    <option key={date} value={date}>
                      {new Date(date).toLocaleDateString('th-TH', {
                        day: 'numeric',
                        month: 'short',
                      })}{' '}
                      -{' '}
                      {formatCurrency(
                        getUnallocatedByDate(date).reduce((sum, p) => sum + p.amount, 0)
                      )}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="text-center">
              <label className="block text-xs font-semibold text-[#7D6658] mb-2.5">
                ยอดเงินที่จะจัดสรร
              </label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-2xl font-black text-[#B45309]">
                  ฿
                </span>
                <NumberInput
                  value={parseFloat(amount) || 0}
                  onChange={(val) => {
                    setAmount(val === 0 ? '' : val.toString());
                    setShowPreview(true);
                  }}
                  disabled={allocationSource === 'profit'}
                  className={`w-full pl-12 pr-4 py-5 text-3xl sm:text-4xl font-black tabular-nums text-center rounded-2xl outline-none transition-all duration-200 ${
                    allocationSource === 'profit'
                      ? 'bg-emerald-50/70 text-[#047857] border-2 border-emerald-200'
                      : 'bg-[#FFFBF5] focus:bg-white focus:ring-2 focus:ring-[#B45309]/25 text-[#2C1E16] border-2 border-[#E7DDD1] focus:border-[#B45309]'
                  }`}
                  placeholder="0"
                  allowDecimals
                />
              </div>
            </div>

            {allocationSource === 'manual' && debtConfig.isEnabled && numAmount > 0 && (
              <div className="mt-4 flex items-center justify-between bg-[#F6EFE6] p-3 rounded-xl border border-[#E7DDD1]">
                <span className="text-xs font-semibold text-[#5E4033]">
                  จำนวนวันหักหนี้สะสม
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setManualStackDays(Math.max(1, manualStackDays - 1))}
                    aria-label="ลดจำนวนวันหักหนี้"
                    className="w-8 h-8 flex items-center justify-center bg-white rounded-lg border border-[#DFD2C3] text-[#2C1E16] hover:bg-[#FFFBF5] font-bold"
                  >
                    -
                  </button>
                  <span className="font-bold tabular-nums text-[#2C1E16] w-8 text-center">
                    {manualStackDays}
                  </span>
                  <button
                    type="button"
                    onClick={() => setManualStackDays(manualStackDays + 1)}
                    aria-label="เพิ่มจำนวนวันหักหนี้"
                    className="w-8 h-8 flex items-center justify-center bg-white rounded-lg border border-[#DFD2C3] text-[#2C1E16] hover:bg-[#FFFBF5] font-bold"
                  >
                    +
                  </button>
                </div>
              </div>
            )}

            {/* Fuel Deduction Controls (Placed right below Debt Stack Days for 1-glance overview) */}
            <div
              className={`mt-4 rounded-2xl border transition-all duration-300 overflow-hidden ${
                vehicleConfig.isFuelDeductionEnabled
                  ? 'bg-[#FFF7ED]/70 border-[#FED7AA]'
                  : 'bg-[#F6EFE6]/45 border-[#E7DDD1]'
              }`}
            >
              <div className="px-4 py-3 flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`p-2 rounded-xl transition-all shrink-0 ${
                      vehicleConfig.isFuelDeductionEnabled
                        ? 'bg-[#C2410C] text-white'
                        : 'bg-[#E7DDD1] text-[#8C7568]'
                    }`}
                  >
                    <Fuel size={16} aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="font-bold text-[#2C1E16] text-xs sm:text-sm">
                        หักค่าน้ำมันไป-กลับตลาด
                      </h3>
                      <span
                        className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${fuelSourceBadge.className}`}
                      >
                        {fuelSourceBadge.label}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#6B5548] truncate mt-0.5">
                      {vehicleConfig.vehicleName || 'รถร้าน'} • {fuelStationLabel} {fuelTypeLabel} •{' '}
                      <strong className="tabular-nums text-[#2C1E16]">
                        ฿{resolvedFuelPrice.price.toFixed(2)}/ลิตร
                      </strong>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {vehicleConfig.isFuelDeductionEnabled && (
                    <button
                      type="button"
                      onClick={handleRefreshOilPrices}
                      disabled={isRefreshingOil}
                      aria-label="อัปเดตราคาน้ำมันล่าสุด"
                      title="อัปเดตราคาน้ำมันล่าสุด"
                      className="inline-flex items-center justify-center rounded-xl border border-[#DFD2C3] bg-white p-2 text-[#5E4033] transition-colors hover:border-[#B45309] hover:text-[#B45309] disabled:opacity-50"
                    >
                      <RefreshCw
                        size={14}
                        className={isRefreshingOil ? 'animate-spin' : ''}
                        aria-hidden="true"
                      />
                    </button>
                  )}

                  <button
                    type="button"
                    role="switch"
                    aria-checked={vehicleConfig.isFuelDeductionEnabled}
                    aria-label="เปิดหรือปิดการหักค่าน้ำมันไป-กลับตลาด"
                    onClick={() =>
                      void updateVehicleConfig({
                        isFuelDeductionEnabled: !vehicleConfig.isFuelDeductionEnabled,
                      })
                    }
                    className={`relative w-12 h-7 rounded-full transition-colors duration-200 ${
                      vehicleConfig.isFuelDeductionEnabled ? 'bg-[#C2410C]' : 'bg-[#D6C7B8]'
                    }`}
                  >
                    <span
                      className={`block absolute top-0.5 w-6 h-6 bg-white rounded-full shadow-sm transition-transform duration-200 ${
                        vehicleConfig.isFuelDeductionEnabled ? 'translate-x-5.5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>
              </div>

              {vehicleConfig.isFuelDeductionEnabled && (
                <div className="px-3.5 pb-3.5 space-y-2.5">
                  <div className="bg-white rounded-xl p-3 border border-[#FED7AA]/80 space-y-3">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-1.5 mb-2">
                        <span className="text-[11px] font-bold text-[#5E4033] flex items-center gap-1">
                          <Route size={13} className="text-[#C2410C]" aria-hidden="true" />
                          <span>
                            {allocationSource === 'profit'
                              ? 'ทริปตลาดที่จับคู่อัตโนมัติ / เพิ่มเอง'
                              : 'ทริปตลาดที่เลือกสำหรับรอบนี้'}
                          </span>
                        </span>
                        <span className="text-[11px] font-semibold tabular-nums text-[#7D6658]">
                          {totalTripCount > 0
                            ? `${totalTripCount} ทริป • ${totalTripDistanceKm.toLocaleString('th-TH')} กม. ≈ ${formatCurrency(calculatedTripFuelCost)}`
                            : 'ยังไม่พบทริป'}
                        </span>
                      </div>

                      {(activeAutoTrips.length > 0 || resolvedExtraTrips.length > 0) ? (
                        <div className="flex flex-wrap gap-1.5">
                          {activeAutoTrips.map((trip) => (
                            <span
                              key={trip.key}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#FED7AA] bg-[#FFF7ED] px-2 py-1 text-[11px] text-[#9A3412]"
                            >
                              <span className="font-semibold">{trip.marketName}</span>
                              {selectedProfitDate === 'all' && trip.date && (
                                <span className="text-[10px] text-[#C2410C]/80">
                                  (
                                  {new Date(trip.date).toLocaleDateString('th-TH', {
                                    day: 'numeric',
                                    month: 'short',
                                  })}
                                  )
                                </span>
                              )}
                              <span className="tabular-nums text-[#7D6658]">
                                {trip.hasDistanceConfigured
                                  ? `${trip.roundTripDistanceKm} กม. • ${formatCurrency(trip.fuelCost)}`
                                  : 'ยังไม่ระบุ กม.'}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setExcludedAutoTripKeys((prev) => [...prev, trip.key]);
                                  setFuelOverrideInput(null);
                                }}
                                aria-label={`นำทริป ${trip.marketName} ออก`}
                                className="ml-0.5 rounded-full p-0.5 text-[#C2410C] hover:bg-[#FFEDD5]"
                              >
                                <X size={11} aria-hidden="true" />
                              </button>
                            </span>
                          ))}

                          {resolvedExtraTrips.map((trip) => (
                            <span
                              key={trip.id}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#FDE68A] bg-[#FEF3C7]/70 px-2 py-1 text-[11px] text-[#92400E]"
                            >
                              <span className="font-semibold">{trip.marketName}</span>
                              <span className="tabular-nums text-[#78350F]">
                                {trip.hasDistanceConfigured
                                  ? `${trip.roundTripDistanceKm} กม. • ${formatCurrency(trip.fuelCost)}`
                                  : 'ยังไม่ระบุ กม.'}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setExtraMarketTrips((prev) =>
                                    prev.filter((item) => item.id !== trip.id)
                                  );
                                  setFuelOverrideInput(null);
                                }}
                                aria-label={`นำทริป ${trip.marketName} ออก`}
                                className="ml-0.5 rounded-full p-0.5 text-[#92400E] hover:bg-[#FDE68A]"
                              >
                                <X size={11} aria-hidden="true" />
                              </button>
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="text-[11px] text-[#8C7568] bg-[#FFFBF5] border border-dashed border-[#DFD2C3] rounded-lg px-2.5 py-2">
                          {allocationSource === 'profit'
                            ? 'ไม่พบชื่อตลาดที่ตรงกับกำไรรอบนี้ — เลือกตลาดเพิ่มหรือกรอกยอดเองด้านล่างได้'
                            : 'เลือกตลาดที่วิ่งไปขายเพื่อคำนวณค่าน้ำมันอัตโนมัติ หรือกรอกยอดเองด้านล่าง'}
                        </p>
                      )}

                      {excludedAutoTripKeys.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setExcludedAutoTripKeys([]);
                            setFuelOverrideInput(null);
                          }}
                          className="mt-1.5 text-[11px] font-semibold text-[#B45309] underline hover:text-[#92400E]"
                        >
                          คืนค่าทริปที่จับคู่อัตโนมัติทั้งหมด
                        </button>
                      )}
                    </div>

                    <div className="space-y-2.5 pt-2.5 border-t border-[#F0E7DC]">
                      <div className="flex flex-col gap-1">
                        <label className="text-[11px] font-medium text-[#6B5548]">
                          เพิ่ม / สลับตลาดสำหรับคำนวณค่าน้ำมัน
                        </label>
                        <div className="flex gap-1.5">
                          <select
                            value={marketPickerId || selectableFuelMarkets[0]?.id || ''}
                            onChange={(e) => setMarketPickerId(e.target.value)}
                            className="flex-1 min-w-0 rounded-xl border border-[#DFD2C3] bg-[#FFFBF5] px-2.5 py-2 text-xs font-medium text-[#2C1E16] outline-none focus:border-[#B45309]"
                          >
                            {selectableFuelMarkets.length === 0 ? (
                              <option value="">ยังไม่มีตลาดนัดในระบบ</option>
                            ) : (
                              selectableFuelMarkets.map((market) => {
                                const km = market.roundTripDistanceKm || 0;
                                const est =
                                  km > 0
                                    ? calculateFuelCost(
                                        km,
                                        vehicleConfig.kmPerLiter,
                                        resolvedFuelPrice.price
                                      ).roundedCost
                                    : 0;
                                return (
                                  <option key={market.id} value={market.id}>
                                    {market.name}
                                    {km > 0 ? ` (${km} กม. • ~฿${est})` : ' (ยังไม่ระบุ กม.)'}
                                  </option>
                                );
                              })
                            )}
                          </select>
                          <button
                            type="button"
                            onClick={handleAddExtraMarketTrip}
                            disabled={selectableFuelMarkets.length === 0}
                            className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[#C2410C] bg-[#FFF7ED] px-2.5 py-2 text-xs font-bold text-[#C2410C] transition-colors hover:bg-[#FFEDD5] disabled:opacity-40"
                          >
                            <Plus size={13} aria-hidden="true" />
                            <span>เพิ่ม</span>
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-col gap-1">
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-[11px] font-medium text-[#6B5548]">
                            แก้ยอดหักค่าน้ำมันหน้างาน (บาท)
                          </label>
                          {fuelOverrideInput !== null && (
                            <button
                              type="button"
                              onClick={() => setFuelOverrideInput(null)}
                              className="text-[11px] font-semibold text-[#B45309] underline hover:text-[#92400E]"
                            >
                              ใช้ยอดอัตโนมัติ
                            </button>
                          )}
                        </div>
                        <div className="relative">
                          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-[#C2410C]">
                            ฿
                          </span>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={
                              fuelOverrideInput !== null
                                ? fuelOverrideInput
                                : calculatedTripFuelCost > 0
                                  ? String(calculatedTripFuelCost)
                                  : ''
                            }
                            onChange={(e) => {
                              const next = e.target.value;
                              if (/^\d*\.?\d*$/.test(next)) {
                                setFuelOverrideInput(next);
                              }
                            }}
                            placeholder="0"
                            className="w-full rounded-xl border border-[#DFD2C3] bg-[#FFFBF5] py-2 pl-7 pr-3 text-sm font-bold tabular-nums text-[#2C1E16] outline-none focus:border-[#C2410C] focus:bg-white"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Debt & Fuel Deduction Waterfall */}
            {numAmount > 0 && (effectiveDebtAmount > 0 || effectiveFuelAmount > 0) && (
              <div className="mt-4 space-y-2">
                {debtConfig.isEnabled && effectiveDebtAmount > 0 && (
                  <div className="bg-rose-50 rounded-xl p-3 border border-rose-200/70 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="p-1.5 bg-rose-100 rounded-lg text-rose-600">
                        <Target size={16} />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-rose-800">หักเข้ากองทุนหนี้</p>
                        <p className="text-[11px] text-rose-600 tabular-nums">
                          {effectiveDebt.days > 1
                            ? `ทบยอด ${effectiveDebt.days} วัน (${formatCurrency(effectiveDebt.perDayAmount)}/วัน)`
                            : `หักรายวัน (${formatCurrency(effectiveDebt.perDayAmount)}/วัน)`}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {effectiveDebt.isBelowThreshold && (
                          <span className="text-[10px] font-bold text-rose-600 bg-rose-100 px-1.5 py-0.5 rounded-md tabular-nums">
                            Safety {debtConfig.safetyRatio * 100}%
                          </span>
                        )}
                        <span className="text-base font-black tabular-nums text-rose-700">
                          -{formatCurrency(effectiveDebtAmount)}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {vehicleConfig.isFuelDeductionEnabled && effectiveFuelAmount > 0 && (
                  <div className="bg-[#FFF7ED] rounded-xl p-3 border border-[#FED7AA] flex items-center justify-between">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="p-1.5 bg-[#FFEDD5] rounded-lg text-[#C2410C] shrink-0">
                        <Fuel size={16} aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#9A3412]">หักค่าน้ำมันไป-กลับตลาด</p>
                        <p className="text-[11px] text-[#C2410C] tabular-nums truncate">
                          {parsedFuelOverride !== null
                            ? 'ระบุยอดเองหน้างาน'
                            : totalTripCount > 0
                              ? `${totalTripCount} ทริป • ${totalTripDistanceKm.toLocaleString('th-TH')} กม. (฿${resolvedFuelPrice.price.toFixed(2)}/ลิตร)`
                              : vehicleConfig.vehicleName}
                        </p>
                      </div>
                    </div>
                    <span className="text-base font-black tabular-nums text-[#C2410C] shrink-0 ml-2">
                      -{formatCurrency(effectiveFuelAmount)}
                    </span>
                  </div>
                )}

                <div className="flex justify-center -my-1 relative z-10">
                  <div className="bg-white rounded-full p-1 border border-[#E7DDD1] text-[#8C7568]">
                    <ChevronDown size={14} />
                  </div>
                </div>

                <div className="bg-[#F6EFE6] rounded-xl p-3 border border-[#E7DDD1] flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 bg-emerald-100 rounded-lg text-[#047857]">
                      <PieChart size={16} />
                    </div>
                    <span className="text-xs font-semibold text-[#5E4033]">
                      ยอดสุทธิแบ่งเข้ากระเป๋า
                    </span>
                  </div>
                  <span className="text-lg font-black tabular-nums text-[#047857]">
                    {formatCurrency(workingAmount)}
                  </span>
                </div>
              </div>
            )}

            {numAmount > 0 && (
              <button
                type="button"
                onClick={() => setShowPreview(!showPreview)}
                className="mt-4 w-full py-3 bg-[#F6EFE6] border border-[#DFD2C3] rounded-xl font-semibold text-sm text-[#2C1E16] flex items-center justify-center gap-2 hover:bg-[#EFE6DA] transition-colors"
              >
                <Eye size={16} className="text-[#B45309]" />
                {showPreview ? 'ซ่อนสรุปยอดจัดสรร' : 'ดูสรุปยอดก่อนยืนยัน'}
                {showPreview ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </button>
            )}
          </div>

          {/* Preview Panel (Dynamic over activeJars) */}
          {showPreview && numAmount > 0 && (
            <div className="mt-5">
              <div className="bg-white rounded-2xl p-5 border border-[#E7DDD1] shadow-sm">
                <div className="flex items-center gap-2.5 mb-3.5">
                  <div className="p-2 bg-[#F6EFE6] rounded-xl text-[#B45309]">
                    <Eye size={16} />
                  </div>
                  <h4 className="font-bold text-[#2C1E16] text-sm">
                    สรุปยอดที่จะเข้าแต่ละกระเป๋า
                  </h4>
                </div>

                {/* Deduction Waterfall Summary inside Preview */}
                <div className="mb-3.5 space-y-1.5 rounded-xl border border-[#EFE6DA] bg-[#FFFBF5] p-3 text-xs">
                  <div className="flex items-center justify-between text-[#5E4033]">
                    <span className="font-medium">ยอดรวมก่อนหัก</span>
                    <span className="font-bold tabular-nums text-[#2C1E16]">
                      {formatCurrency(numAmount)}
                    </span>
                  </div>
                  {effectiveDebtAmount > 0 && (
                    <div className="flex items-center justify-between text-rose-700">
                      <span className="font-medium">หักหนี้ (Debt-First)</span>
                      <span className="font-bold tabular-nums">
                        -{formatCurrency(effectiveDebtAmount)}
                      </span>
                    </div>
                  )}
                  {effectiveFuelAmount > 0 && (
                    <div className="flex items-center justify-between text-[#C2410C]">
                      <span className="font-medium">หักค่าน้ำมันไป-กลับตลาด</span>
                      <span className="font-bold tabular-nums">
                        -{formatCurrency(effectiveFuelAmount)}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between border-t border-[#E7DDD1] pt-1.5 text-sm">
                    <span className="font-bold text-[#2C1E16]">ยอดสุทธิแบ่งเข้ากระเป๋า</span>
                    <span className="font-black tabular-nums text-[#047857]">
                      {formatCurrency(workingAmount)}
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  {activeJars.map((jar) => {
                    const colorToken = getJarColorToken(jar.color || jar.id);
                    const JarIcon = getJarIconComponent(jar.icon || jar.id);
                    const previewAmt = previewAmounts[jar.id] || 0;
                    const percentage = currentAllocations[jar.id] || 0;

                    return (
                      <div
                        key={jar.id}
                        className="flex items-center justify-between bg-[#FFFBF5] rounded-xl px-3 py-2.5 border border-[#EFE6DA]"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`p-1.5 rounded-lg border ${colorToken.surfaceBg} ${colorToken.borderClass} ${colorToken.textClass}`}
                          >
                            <JarIcon size={14} />
                          </div>
                          <span className="font-semibold text-sm text-[#2C1E16] truncate">
                            {getJarDisplayName(jar)}
                          </span>
                          {jar.id === remainderJarId && (
                            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                              รับเศษ
                            </span>
                          )}
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-bold text-sm tabular-nums text-[#2C1E16]">
                            {formatCurrency(previewAmt)}
                          </div>
                          <div className="text-[11px] tabular-nums text-[#7D6658]">
                            {percentage.toFixed(0)}%
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-3.5 pt-3.5 border-t border-[#E7DDD1] flex justify-between items-center">
                  <span className="font-semibold text-sm text-[#5E4033]">ยอดสุทธิเข้ากระเป๋า</span>
                  <span className="text-xl font-black tabular-nums text-[#047857]">
                    {formatCurrency(workingAmount)}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* COGS Display */}
          {allocationSource === 'profit' && (
            <div className="mt-5">
              <div className="bg-amber-50/70 rounded-2xl p-5 border border-amber-200/70">
                <div className="flex items-center gap-2.5 mb-3">
                  <div className="p-2 bg-amber-100 rounded-xl text-[#B45309]">
                    <TrendingUp size={16} />
                  </div>
                  <h4 className="font-bold text-[#2C1E16] text-sm">
                    ต้นทุน{cogsData.dateDisplayStr}
                  </h4>
                </div>

                <div className="space-y-2 text-sm">
                  <div className="flex justify-between items-center bg-white/85 rounded-xl px-3 py-2.5 border border-amber-100">
                    <span className="text-[#5E4033] font-medium">ต้นทุนขาย (COGS)</span>
                    <span className="font-bold tabular-nums text-[#2C1E16]">
                      {formatCurrency(cogsData.totalCOGS)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center bg-rose-50/80 rounded-xl px-3 py-2.5 border border-rose-100">
                    <span className="text-rose-700 font-medium">ต้นทุนของเสีย</span>
                    <span className="font-bold tabular-nums text-rose-700">
                      {formatCurrency(cogsData.totalWasteCost)}
                    </span>
                  </div>
                </div>

                <div className="mt-3 pt-3 border-t border-amber-200/70 flex justify-between items-center">
                  <span className="font-semibold text-sm text-[#78350F]">รวมต้นทุน</span>
                  <span className="text-lg font-black tabular-nums text-[#B45309]">
                    {formatCurrency(cogsData.total)}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Desktop Action Button */}
          <div className="hidden lg:block mt-6">
            <button
              type="button"
              onClick={handleAllocate}
              disabled={!isValidAllocation || isAllocating}
              className={`w-full py-4 rounded-2xl font-bold text-base shadow-lg transition-all duration-200 active:scale-[0.99] flex items-center justify-center gap-2.5 ${
                !isValidAllocation || isAllocating
                  ? 'bg-[#EFE6DA] text-[#9C877A] cursor-not-allowed shadow-none'
                  : allocationSource === 'profit'
                    ? 'bg-[#047857] hover:bg-[#065F46] text-white shadow-emerald-900/15'
                    : 'bg-[#2C1E16] hover:bg-[#3F2C21] text-white shadow-stone-900/15'
              }`}
            >
              {isAllocating ? (
                <>
                  <RefreshCw className="animate-spin" size={19} />
                  กำลังจัดสรรเงิน...
                </>
              ) : (
                <>
                  {allocationSource === 'profit' ? <Sparkles size={19} /> : <Check size={19} />}
                  ยืนยันการจัดสรร
                  <ArrowRight size={19} />
                </>
              )}
            </button>
          </div>
        </div>

        {/* ═══════════════════════════════════════════════════════════
            RIGHT COLUMN: DISTRIBUTION, RIBBON BAR & DYNAMIC JAR CARDS
           ═══════════════════════════════════════════════════════════ */}
        <div className="lg:col-span-7 p-6 lg:p-8 bg-[#FFFBF5]">
          {/* Section Header + Action Controls */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-4">
            <h3 className="text-sm font-bold text-[#2C1E16] flex items-center gap-2.5">
              <span className="w-7 h-7 bg-[#2C1E16] rounded-full flex items-center justify-center text-xs text-white font-bold">
                2
              </span>
              กำหนดสัดส่วนกระเป๋า
            </h3>

            <div className="flex flex-wrap items-center gap-2">
              {/* Auto-Balance Button */}
              <button
                type="button"
                onClick={handleAutoBalance}
                disabled={isLocked || activeJars.length === 0}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DFD2C3] bg-white px-3 py-2 text-xs font-semibold text-[#2C1E16] transition-colors hover:border-[#B45309] hover:bg-[#F6EFE6] hover:text-[#B45309] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309] disabled:cursor-not-allowed disabled:opacity-45"
                title="ปรับสัดส่วนกระเป๋าที่ไม่ได้ปักหมุดให้รวมครบ 100% อัตโนมัติ"
              >
                <Scale size={14} className="text-[#B45309]" aria-hidden="true" />
                เกลี่ยให้ครบ 100%
              </button>

              {/* Add Jar Button */}
              <button
                type="button"
                onClick={() =>
                  setJarModal({ isOpen: true, mode: 'create', targetJar: null })
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#B45309] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#92400E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309]"
              >
                <Plus size={14} aria-hidden="true" />
                เพิ่มกระเป๋า
              </button>
            </div>
          </div>

          {/* ── Stacked Allocation Ribbon Bar ── */}
          <div className="mb-5 rounded-2xl border border-[#E7DDD1] bg-[#F6EFE6]/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#5E4033]">
                <span>แถบสัดส่วนรวม</span>
                {pinnedJarIds.length > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-[#DFD2C3] bg-white px-2 py-0.5 text-[11px] text-[#5E4033] tabular-nums">
                    <Pin size={11} className="text-[#B45309]" aria-hidden="true" />
                    ปักหมุด {pinnedJarIds.length} ใบ
                  </span>
                )}
              </div>

              <span
                className={`text-sm font-black tabular-nums flex items-center gap-1.5 ${
                  isTotalExact
                    ? 'text-[#047857]'
                    : totalPercentage > 100
                      ? 'text-rose-600'
                      : 'text-[#B45309]'
                }`}
              >
                {isTotalExact && <Check size={15} />}
                รวม {totalPercentage.toFixed(1).replace(/\.0$/, '')}%
                {!isTotalExact && (
                  <span className="text-xs font-semibold">
                    (
                    {totalPercentage < 100
                      ? `ขาด ${(100 - totalPercentage).toFixed(1).replace(/\.0$/, '')}%`
                      : `เกิน ${(totalPercentage - 100).toFixed(1).replace(/\.0$/, '')}%`}
                    )
                  </span>
                )}
              </span>
            </div>

            {/* Segmented Ribbon Track */}
            <div
              className="h-3.5 w-full rounded-full bg-[#E7DDD1] overflow-hidden flex shadow-inner"
              role="img"
              aria-label={`สัดส่วนการจัดสรรรวม ${totalPercentage.toFixed(0)} เปอร์เซ็นต์`}
            >
              {activeJars.map((jar) => {
                const pct = Number(currentAllocations[jar.id]) || 0;
                if (pct <= 0) return null;
                const colorToken = getJarColorToken(jar.color || jar.id);
                const widthPct = (pct / ribbonDenominator) * 100;

                return (
                  <div
                    key={jar.id}
                    title={`${getJarDisplayName(jar)}: ${pct}%`}
                    className="h-full transition-all duration-300 first:rounded-l-full last:rounded-r-full border-r border-white/40 last:border-r-0"
                    style={{
                      width: `${widthPct}%`,
                      backgroundColor: colorToken.hex,
                    }}
                  />
                );
              })}
            </div>

            {/* Compact Ribbon Legend */}
            {activeJars.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1">
                {activeJars.map((jar) => {
                  const pct = Number(currentAllocations[jar.id]) || 0;
                  const colorToken = getJarColorToken(jar.color || jar.id);
                  return (
                    <span
                      key={jar.id}
                      className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#5E4033]"
                    >
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: colorToken.hex }}
                      />
                      <span>{getJarDisplayName(jar)}</span>
                      <span className="font-semibold tabular-nums text-[#2C1E16]">
                        {pct.toFixed(1).replace(/\.0$/, '')}%
                      </span>
                    </span>
                  );
                })}
              </div>
            )}

            {/* Inline Balance / Pin Error Alert */}
            {balanceError && (
              <div
                role="alert"
                className="mt-3 flex items-start justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-800"
              >
                <div className="flex items-start gap-2">
                  <AlertTriangle size={15} className="shrink-0 mt-0.5 text-rose-600" />
                  <span>{balanceError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setBalanceError(null)}
                  aria-label="ปิดข้อความแจ้งเตือน"
                  className="text-rose-500 hover:text-rose-700 p-0.5"
                >
                  <X size={14} />
                </button>
              </div>
            )}
          </div>

          {/* ── Accessible Profile Chips ── */}
          <div className="flex flex-wrap items-center gap-2 mb-5">
            {allocationProfiles.map((profile) => {
              const isSelected = selectedProfileId === profile.id;
              return (
                <div
                  key={profile.id}
                  className={`group inline-flex items-center rounded-full border transition-all duration-200 ${
                    isSelected
                      ? 'bg-[#2C1E16] text-white border-[#2C1E16] shadow-sm'
                      : 'bg-white text-[#5E4033] border-[#DFD2C3] hover:border-[#B45309]/50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleProfileSelect(profile.id)}
                    aria-pressed={isSelected}
                    className="inline-flex items-center gap-1.5 pl-3.5 pr-2 py-2 text-xs sm:text-sm font-bold rounded-l-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B45309]"
                  >
                    {defaultProfileId === profile.id && (
                      <Star
                        size={13}
                        className="fill-amber-400 text-amber-400"
                        aria-hidden="true"
                      />
                    )}
                    <span>{profile.name}</span>
                  </button>

                  <div className="flex items-center gap-0.5 pr-2">
                    {defaultProfileId !== profile.id && (
                      <button
                        type="button"
                        onClick={() => setDefaultProfile(profile.id)}
                        aria-label={`ตั้งโปรไฟล์ ${profile.name} เป็นค่าเริ่มต้น`}
                        title="ตั้งเป็นค่าเริ่มต้น"
                        className={`p-1 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-[#B45309] ${
                          isSelected
                            ? 'text-stone-300 hover:text-amber-300 hover:bg-white/15'
                            : 'text-[#8C7568] hover:text-amber-600 hover:bg-[#F6EFE6]'
                        }`}
                      >
                        <Star size={12} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setRenameModal({
                          isOpen: true,
                          profileId: profile.id,
                          currentName: profile.name,
                        })
                      }
                      aria-label={`เปลี่ยนชื่อโปรไฟล์ ${profile.name}`}
                      title="เปลี่ยนชื่อ"
                      className={`p-1 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-[#B45309] ${
                        isSelected
                          ? 'text-stone-300 hover:text-sky-300 hover:bg-white/15'
                          : 'text-[#8C7568] hover:text-sky-700 hover:bg-[#F6EFE6]'
                      }`}
                    >
                      <Edit2 size={12} />
                    </button>
                    {profile.id !== 'default' && (
                      <button
                        type="button"
                        onClick={() => handleDeleteProfile(profile.id)}
                        aria-label={`ลบโปรไฟล์ ${profile.name}`}
                        title="ลบโปรไฟล์"
                        className={`p-1 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-[#B45309] ${
                          isSelected
                            ? 'text-stone-300 hover:text-rose-300 hover:bg-white/15'
                            : 'text-[#8C7568] hover:text-rose-600 hover:bg-rose-50'
                        }`}
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {hasUnsavedChanges ? (
              <div className="flex flex-wrap items-center gap-2 bg-[#F6EFE6] px-3.5 py-1.5 rounded-2xl border border-[#DFD2C3]">
                <span className="text-xs font-bold text-[#B45309] flex items-center gap-1">
                  <AlertTriangle size={13} /> มีการเปลี่ยนแปลง
                </span>
                {selectedProfileId !== 'default' && (
                  <button
                    type="button"
                    onClick={() => handleSaveProfile(false)}
                    className="text-xs font-bold bg-amber-100 text-amber-900 px-2.5 py-1 rounded-lg hover:bg-amber-200 transition-colors"
                  >
                    บันทึกทับ
                  </button>
                )}
                <div className="flex items-center gap-1 bg-white px-2 py-1 rounded-lg border border-[#DFD2C3]">
                  <input
                    className="bg-transparent text-xs outline-none w-24 font-medium text-[#2C1E16]"
                    placeholder="บันทึกชื่อใหม่..."
                    value={newProfileName}
                    onChange={(e) => setNewProfileName(e.target.value)}
                    onKeyDown={(e) =>
                      e.key === 'Enter' && newProfileName.trim() && handleSaveProfile(true)
                    }
                  />
                  <button
                    type="button"
                    onClick={() => handleSaveProfile(true)}
                    disabled={!newProfileName.trim()}
                    aria-label="บันทึกเป็นโปรไฟล์ใหม่"
                    className="bg-[#2C1E16] text-white p-1 rounded hover:bg-[#3F2C21] transition-colors disabled:opacity-40"
                  >
                    <Check size={12} />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleRevertChanges}
                  aria-label="ยกเลิกการเปลี่ยนแปลง"
                  className="text-[#7D6658] hover:text-[#2C1E16] p-1"
                  title="ยกเลิกการเปลี่ยนแปลง"
                >
                  <X size={14} />
                </button>
              </div>
            ) : isEditing ? (
              <div className="flex items-center gap-1.5 bg-[#F6EFE6] px-3 py-1.5 rounded-full border border-[#DFD2C3]">
                <input
                  autoFocus
                  className="bg-transparent text-xs sm:text-sm outline-none w-28 font-medium text-[#2C1E16]"
                  placeholder="ชื่อโปรไฟล์ใหม่..."
                  value={newProfileName}
                  onChange={(e) => setNewProfileName(e.target.value)}
                  onKeyDown={(e) =>
                    e.key === 'Enter' && newProfileName.trim() && handleSaveProfile(true)
                  }
                />
                <button
                  type="button"
                  onClick={() => handleSaveProfile(true)}
                  disabled={!newProfileName.trim()}
                  aria-label="ยืนยันสร้างโปรไฟล์"
                  className="bg-[#2C1E16] text-white p-1.5 rounded-full hover:bg-[#3F2C21] transition-colors disabled:opacity-40"
                >
                  <Check size={12} />
                </button>
                <button
                  type="button"
                  onClick={handleRevertChanges}
                  aria-label="ยกเลิกการสร้างโปรไฟล์"
                  className="text-[#7D6658] hover:text-[#2C1E16] p-1"
                >
                  <X size={14} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="px-3.5 py-2 rounded-full border border-dashed border-[#CBB8A3] text-[#6B5548] text-xs sm:text-sm font-semibold hover:border-[#2C1E16] hover:text-[#2C1E16] hover:bg-[#F6EFE6] flex items-center gap-1.5 transition-colors"
              >
                <Plus size={14} />
                สร้างโปรไฟล์
              </button>
            )}
          </div>

          {/* ── Dynamic Allocation Jar Cards ── */}
          <div className="space-y-3">
            {activeJars.map((jar) => (
              <AllocationJarCard
                key={jar.id}
                jar={jar}
                percentage={currentAllocations[jar.id] ?? 0}
                amountInputValue={currentAmounts[jar.id] ?? ''}
                previewAmount={previewAmounts[jar.id] ?? 0}
                totalInputAmount={workingAmount}
                inputMode={inputMode}
                isGlobalLocked={isLocked}
                isPinned={pinnedJarIds.includes(jar.id)}
                isRemainderJar={jar.id === remainderJarId}
                canDelete={activeJars.length > 1}
                onPercentageChange={handlePercentageChange}
                onAmountChange={handleAmountChange}
                onTogglePin={handleTogglePin}
                onEditJar={handleOpenEditJar}
                onDeleteJar={handleOpenDeleteJar}
              />
            ))}
          </div>

          {/* Mobile Action Button */}
          <div className="lg:hidden mt-6">
            <button
              type="button"
              onClick={handleAllocate}
              disabled={!isValidAllocation || isAllocating}
              className={`w-full py-4 rounded-2xl font-bold text-base shadow-lg transition-all duration-150 active:scale-[0.98] flex items-center justify-center gap-2.5 ${
                !isValidAllocation || isAllocating
                  ? 'bg-[#EFE6DA] text-[#9C877A] shadow-none cursor-not-allowed'
                  : allocationSource === 'profit'
                    ? 'bg-[#047857] text-white'
                    : 'bg-[#2C1E16] text-white'
              }`}
              style={{ touchAction: 'manipulation' }}
            >
              {isAllocating ? (
                <>
                  <RefreshCw className="animate-spin" size={19} />
                  กำลังจัดสรรเงิน...
                </>
              ) : (
                <>
                  {allocationSource === 'profit' ? <Sparkles size={19} /> : <Check size={19} />}
                  ยืนยันการจัดสรร
                  <ArrowRight size={19} />
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════════
          PRIORITY DEDUCTION (DEBT-FIRST)
         ═══════════════════════════════════════════════════════════════ */}
      <div className="mx-6 my-5">
        <div
          className={`rounded-2xl border transition-all duration-300 overflow-hidden ${
            debtConfig.isEnabled
              ? 'bg-[#F6EFE6]/80 border-[#DFD2C3]'
              : 'bg-[#F6EFE6]/35 border-[#E7DDD1]'
          }`}
        >
          <div className="px-5 py-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <div
                className={`p-2.5 rounded-xl transition-all ${
                  debtConfig.isEnabled
                    ? 'bg-[#2C1E16] text-white'
                    : 'bg-[#E7DDD1] text-[#8C7568]'
                }`}
              >
                <Lock size={18} />
              </div>
              <div>
                <h3 className="font-bold text-[#2C1E16] text-sm sm:text-base flex items-center gap-2">
                  หักหนี้ก่อนจัดสรร (Debt-First)
                  {debtConfig.isEnabled && (
                    <span className="text-[11px] px-2 py-0.5 bg-[#2C1E16] text-[#FFFBF5] rounded-full font-medium">
                      เปิดใช้งาน
                    </span>
                  )}
                </h3>
                <p className="text-xs text-[#6B5548]">
                  กันยอดปลดหนี้โดยอัตโนมัติก่อนแบ่งเข้าแต่ละกระเป๋า
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              {debtConfig.isEnabled && (
                <button
                  type="button"
                  onClick={() => setShowDebtSettings(!showDebtSettings)}
                  aria-label="ตั้งค่าการหักหนี้"
                  aria-expanded={showDebtSettings}
                  className={`p-2.5 rounded-xl border transition-colors ${
                    showDebtSettings
                      ? 'bg-[#2C1E16] border-[#2C1E16] text-white'
                      : 'bg-white border-[#DFD2C3] text-[#6B5548] hover:text-[#2C1E16]'
                  }`}
                >
                  <Settings2 size={17} />
                </button>
              )}

              <button
                type="button"
                role="switch"
                aria-checked={debtConfig.isEnabled}
                aria-label="เปิดหรือปิดการหักหนี้ก่อนจัดสรร"
                onClick={() => updateDebtConfig({ isEnabled: !debtConfig.isEnabled })}
                className={`relative w-13 h-7 rounded-full transition-colors duration-200 ${
                  debtConfig.isEnabled ? 'bg-[#2C1E16]' : 'bg-[#D6C7B8]'
                }`}
              >
                <span
                  className={`block absolute top-0.5 w-6 h-6 bg-white rounded-full shadow-sm transition-transform duration-200 ${
                    debtConfig.isEnabled ? 'translate-x-6.5' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>
          </div>

          {debtConfig.isEnabled && (
            <div className="px-5 pb-4">
              <div className="bg-white rounded-xl p-4 border border-[#E7DDD1]">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2">
                    <Target size={15} className="text-[#B45309]" />
                    <span className="text-sm font-semibold text-[#5E4033]">
                      เป้าหมายปลดหนี้
                    </span>
                  </div>
                  <div className="text-right tabular-nums">
                    <span className="text-base font-black text-[#2C1E16]">
                      {formatCurrency(debtConfig.accumulatedAmount)}
                    </span>
                    <span className="text-[#7D6658] text-sm">
                      {' '}
                      / {formatCurrency(debtConfig.targetAmount)}
                    </span>
                    <span className="ml-2 text-xs font-bold text-[#B45309]">
                      ({debtProgress.toFixed(1)}%)
                    </span>
                  </div>
                </div>
                <div className="h-2.5 bg-[#EFE6DA] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      debtProgress >= 100 ? 'bg-[#047857]' : 'bg-[#2C1E16]'
                    }`}
                    style={{ width: `${Math.min(debtProgress, 100)}%` }}
                  />
                </div>
              </div>
            </div>
          )}

          {debtConfig.isEnabled && showDebtSettings && (
            <div className="px-5 pb-4">
              <div className="bg-white rounded-xl p-4 border border-[#E7DDD1] space-y-4">
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3.5">
                  <div>
                    <label className="text-xs font-medium text-[#6B5548] mb-1 block">
                      ยอดหักคงที่
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8C7568] text-sm">
                        ฿
                      </span>
                      <input
                        type="number"
                        value={localDebtConfig.fixedAmount}
                        onChange={(e) =>
                          setLocalDebtConfig((prev) => ({
                            ...prev,
                            fixedAmount: Number(e.target.value),
                          }))
                        }
                        className="w-full pl-7 pr-3 py-2 bg-[#FFFBF5] border border-[#DFD2C3] rounded-xl text-[#2C1E16] font-bold tabular-nums focus:border-[#B45309] outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-medium text-[#6B5548] mb-1 block">
                      จุดปลอดภัย
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8C7568] text-sm">
                        ฿
                      </span>
                      <input
                        type="number"
                        value={localDebtConfig.safetyThreshold}
                        onChange={(e) =>
                          setLocalDebtConfig((prev) => ({
                            ...prev,
                            safetyThreshold: Number(e.target.value),
                          }))
                        }
                        className="w-full pl-7 pr-3 py-2 bg-[#FFFBF5] border border-[#DFD2C3] rounded-xl text-[#2C1E16] font-bold tabular-nums focus:border-[#B45309] outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-medium text-[#6B5548] mb-1 block">
                      สัดส่วน Safety
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        value={localDebtConfig.safetyRatio}
                        onChange={(e) =>
                          setLocalDebtConfig((prev) => ({
                            ...prev,
                            safetyRatio: Number(e.target.value),
                          }))
                        }
                        className="w-full pl-3 pr-7 py-2 bg-[#FFFBF5] border border-[#DFD2C3] rounded-xl text-[#2C1E16] font-bold tabular-nums focus:border-[#B45309] outline-none"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8C7568] text-sm">
                        %
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-medium text-[#6B5548] mb-1 block">
                      เป้าหมาย
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8C7568] text-sm">
                        ฿
                      </span>
                      <input
                        type="number"
                        value={localDebtConfig.targetAmount}
                        onChange={(e) =>
                          setLocalDebtConfig((prev) => ({
                            ...prev,
                            targetAmount: Number(e.target.value),
                          }))
                        }
                        className="w-full pl-7 pr-3 py-2 bg-[#FFFBF5] border border-[#DFD2C3] rounded-xl text-[#2C1E16] font-bold tabular-nums focus:border-[#B45309] outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-medium text-[#6B5548] mb-1 block">
                      ยอดสะสมปัจจุบัน
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#047857] text-sm">
                        ฿
                      </span>
                      <input
                        type="number"
                        value={localDebtConfig.accumulatedAmount}
                        onChange={(e) =>
                          setLocalDebtConfig((prev) => ({
                            ...prev,
                            accumulatedAmount: Number(e.target.value),
                          }))
                        }
                        className="w-full pl-7 pr-3 py-2 bg-emerald-50 border border-emerald-200 rounded-xl text-[#047857] font-bold tabular-nums focus:border-[#047857] outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F0E7DC]">
                  <p className="text-xs text-[#7D6658]">
                    กฎการหัก: กำไร ≥ จุดปลอดภัย → หักยอดคงที่ | กำไร &lt; จุดปลอดภัย → หักตามสัดส่วน
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      updateDebtConfig({
                        fixedAmount: localDebtConfig.fixedAmount,
                        safetyThreshold: localDebtConfig.safetyThreshold,
                        safetyRatio: localDebtConfig.safetyRatio / 100,
                        targetAmount: localDebtConfig.targetAmount,
                        accumulatedAmount: localDebtConfig.accumulatedAmount,
                      });
                      setShowDebtSettings(false);
                    }}
                    className="px-4 py-2 bg-[#2C1E16] text-white rounded-xl font-bold text-xs hover:bg-[#3F2C21] transition-colors flex items-center gap-1.5"
                  >
                    <Check size={15} />
                    บันทึกการตั้งค่า
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════════
          MODALS: JAR MANAGE + ALLOCATION HISTORY + RENAME + UNSAVED + SUCCESS
         ═══════════════════════════════════════════════════════════════ */}
      <JarManageModal
        isOpen={jarModal.isOpen}
        mode={jarModal.mode}
        targetJar={jarModal.targetJar}
        allJars={activeJars}
        onClose={() => setJarModal((prev) => ({ ...prev, isOpen: false }))}
        onCreate={handleCreateJar}
        onUpdate={handleUpdateJar}
        onDelete={handleDeleteJar}
      />

      <AllocationHistoryModal
        isOpen={isHistoryOpen}
        batches={walletBatches}
        jars={jars}
        onClose={() => setIsHistoryOpen(false)}
        onUndoBatch={undoAllocationBatch}
      />

      {/* Rename Profile Modal */}
      {renameModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#2C1E16]/50 backdrop-blur-xs">
          <div className="bg-[#FFFBF5] rounded-2xl shadow-2xl border border-[#E7DDD1] w-full max-w-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E7DDD1] bg-[#F6EFE6]">
              <h3 className="font-bold flex items-center gap-2 text-base text-[#2C1E16]">
                <Edit2 size={17} className="text-[#B45309]" />
                เปลี่ยนชื่อโปรไฟล์
              </h3>
            </div>
            <div className="p-5 space-y-4">
              <input
                autoFocus
                type="text"
                value={renameModal.currentName}
                onChange={(e) =>
                  setRenameModal((prev) => ({ ...prev, currentName: e.target.value }))
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && renameModal.currentName.trim()) {
                    renameAllocationProfile(
                      renameModal.profileId,
                      renameModal.currentName.trim()
                    );
                    setRenameModal({ isOpen: false, profileId: '', currentName: '' });
                  }
                }}
                className="w-full px-4 py-3 bg-white border border-[#DFD2C3] rounded-xl focus:border-[#B45309] focus:ring-2 focus:ring-[#B45309]/20 outline-none text-base font-medium text-[#2C1E16]"
                placeholder="ชื่อโปรไฟล์ใหม่..."
              />
              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    setRenameModal({ isOpen: false, profileId: '', currentName: '' })
                  }
                  className="flex-1 px-4 py-2.5 border border-[#DFD2C3] bg-white rounded-xl text-[#2C1E16] font-semibold text-sm hover:bg-[#F6EFE6] transition-colors flex items-center justify-center gap-1.5"
                >
                  <X size={16} />
                  ยกเลิก
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (renameModal.currentName.trim()) {
                      renameAllocationProfile(
                        renameModal.profileId,
                        renameModal.currentName.trim()
                      );
                      setRenameModal({ isOpen: false, profileId: '', currentName: '' });
                    }
                  }}
                  className="flex-1 px-4 py-2.5 bg-[#B45309] text-white rounded-xl font-semibold text-sm hover:bg-[#92400E] transition-colors flex items-center justify-center gap-1.5"
                >
                  <Check size={16} />
                  บันทึก
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Unsaved Changes Warning Modal */}
      {showUnsavedWarning && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#2C1E16]/50 backdrop-blur-xs">
          <div className="bg-[#FFFBF5] rounded-2xl shadow-2xl border border-[#E7DDD1] w-full max-w-sm overflow-hidden">
            <div className="p-5 bg-amber-50 border-b border-amber-100 flex items-start gap-3">
              <div className="bg-amber-100 p-2 rounded-full text-[#B45309]">
                <AlertTriangle size={22} />
              </div>
              <div>
                <h3 className="font-bold text-base text-[#2C1E16]">
                  มีการเปลี่ยนแปลงที่ยังไม่บันทึก
                </h3>
                <p className="text-xs text-[#6B5548] mt-1 leading-relaxed">
                  คุณได้ปรับสัดส่วนโปรไฟล์นี้ไว้แต่ยังไม่ได้บันทึก หากสลับโปรไฟล์ตอนนี้การปรับแก้จะหายไป
                </p>
              </div>
            </div>
            <div className="p-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowUnsavedWarning(false);
                  setPendingProfileSelection(null);
                }}
                className="w-full py-2.5 bg-[#F6EFE6] text-[#2C1E16] rounded-xl font-semibold text-sm hover:bg-[#EFE6DA] transition-colors"
              >
                กลับไปแก้ไขต่อ
              </button>
              <button
                type="button"
                onClick={() => confirmProfileChange(true)}
                className="w-full py-2.5 bg-rose-50 text-rose-700 rounded-xl font-semibold text-sm hover:bg-rose-100 transition-colors border border-rose-200"
              >
                ทิ้งการเปลี่ยนแปลง
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dynamic Success Modal */}
      <AnimatePresence>
        {showSuccess && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-[#2C1E16]/50 backdrop-blur-sm"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 16 }}
              transition={{ type: 'spring', damping: 25, stiffness: 350 }}
              className="relative w-full max-w-md bg-[#FFFBF5] rounded-3xl shadow-2xl border border-[#E7DDD1] overflow-hidden z-10"
            >
              <div className="relative p-7 flex flex-col items-center text-center">
                <motion.div
                  initial={{ scale: 0, rotate: -20 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ delay: 0.08, type: 'spring', stiffness: 220, damping: 16 }}
                  className="w-20 h-20 bg-[#047857] rounded-full flex items-center justify-center text-white shadow-lg shadow-emerald-900/20 mb-5"
                >
                  <Check size={40} strokeWidth={3} />
                </motion.div>

                <h3 className="text-2xl font-black text-[#2C1E16] tracking-tight">
                  จัดสรรเงินสำเร็จ
                </h3>
                <p className="text-[#6B5548] text-sm font-medium mt-1">
                  {successAllocatedData.profileName
                    ? `บันทึกเข้ากระเป๋าตามโปรไฟล์ “${successAllocatedData.profileName}” เรียบร้อยแล้ว`
                    : 'ระบบได้กระจายเงินเข้ากระเป๋าต่างๆ เรียบร้อยแล้ว'}
                </p>

                <div className="w-full bg-emerald-50/80 rounded-2xl p-4 my-5 border border-emerald-200/70 text-center">
                  <p className="text-xs font-semibold text-[#047857]">ยอดเงินจัดสรรรวม</p>
                  <p className="text-3xl font-black tabular-nums text-[#047857] mt-1">
                    {formatCurrency(successAllocatedData.amount)}
                  </p>
                  {(successAllocatedData.debtDeducted > 0 ||
                    successAllocatedData.fuelDeducted > 0) && (
                    <p className="text-xs font-semibold tabular-nums text-[#5E4033] mt-1.5">
                      ยอดสุทธิแบ่งเข้ากระเป๋า: {formatCurrency(successAllocatedData.workingAmount)}
                    </p>
                  )}
                </div>

                {/* Dynamic Jar Distribution Snapshot */}
                <div className="w-full max-h-60 overflow-y-auto space-y-2 mb-6 pr-0.5">
                  {successAllocatedData.debtDeducted > 0 && (
                    <div className="flex items-center justify-between bg-rose-50/70 rounded-xl px-3.5 py-2.5 border border-rose-200/60">
                      <span className="text-xs font-bold text-rose-700">
                        หักเข้ากองทุนหนี้ (Debt-First)
                      </span>
                      <span className="text-sm font-black tabular-nums text-rose-700">
                        -{formatCurrency(successAllocatedData.debtDeducted)}
                      </span>
                    </div>
                  )}

                  {successAllocatedData.fuelDeducted > 0 && (
                    <div className="flex items-center justify-between bg-[#FFF7ED] rounded-xl px-3.5 py-2.5 border border-[#FED7AA]">
                      <span className="text-xs font-bold text-[#9A3412] flex items-center gap-1.5">
                        <Fuel size={13} aria-hidden="true" />
                        หักค่าน้ำมันไป-กลับตลาด
                      </span>
                      <span className="text-sm font-black tabular-nums text-[#C2410C]">
                        -{formatCurrency(successAllocatedData.fuelDeducted)}
                      </span>
                    </div>
                  )}

                  {successAllocatedData.allocatedJars.map((entry) => {
                    const colorToken = getJarColorToken(entry.color || entry.id);
                    return (
                      <div
                        key={entry.id}
                        className="flex items-center justify-between bg-white rounded-xl px-3.5 py-2.5 border border-[#E7DDD1]"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            aria-hidden="true"
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: colorToken.hex }}
                          />
                          <span className="text-xs font-bold text-[#2C1E16] truncate">
                            {entry.name}
                          </span>
                        </div>
                        <div className="text-right shrink-0 tabular-nums">
                          <span className="text-sm font-black text-[#2C1E16]">
                            {formatCurrency(entry.amount)}
                          </span>
                          <span className="text-[11px] text-[#7D6658] font-semibold ml-1.5">
                            ({entry.percentage.toFixed(0)}%)
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setShowSuccess(false)}
                  className="w-full py-3.5 bg-[#047857] hover:bg-[#065F46] text-white font-bold text-base rounded-2xl shadow-md transition-colors"
                >
                  ตกลง
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
});

AllocationStation.displayName = 'AllocationStation';
