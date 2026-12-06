import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useStore } from '@/src/store';
import { useShallow } from 'zustand/react/shallow';
import { Jar, JarType, AllocationProfile } from '@/types';
import { formatCurrency } from '@/src/lib/utils';
import {
  getJarColorToken,
  getJarDisplayName,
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
  calculateFinancialWaterfall,
  evaluateAllocationReadiness,
  matchSalesForProfits,
} from '@/src/lib/finance/waterfallCalculator';
import {
  fetchThaiOilPrices,
  getCachedThaiOilPrices,
  FUEL_STATION_OPTIONS,
  FUEL_TYPE_OPTIONS,
  type ThaiOilPriceData,
} from '@/src/lib/finance/thaiOilPriceService';
import { AllocationJarCard } from './AllocationJarCard';
import { AllocationWaterfallLedger, type ProfitDateOption } from './AllocationWaterfallLedger';
import { AllocationActionFooter } from './AllocationActionFooter';
import { JarManageModal } from './JarManageModal';
import { AllocationHistoryModal } from './AllocationHistoryModal';
import { motion, AnimatePresence } from 'framer-motion';
import {
  PieChart,
  Trash2,
  Percent,
  DollarSign,
  Zap,
  Sparkles,
  Check,
  Plus,
  BadgeDollarSign,
  Lock,
  Unlock,
  Star,
  Edit2,
  X,
  AlertTriangle,
  Scale,
  History,
  Pin,
  Fuel,
} from 'lucide-react';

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
    productSales,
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
      productSales: state.productSales,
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
  const hasUserSelectedProfileRef = useRef(false);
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

  // Sync selectedProfileId with DB defaultProfileId before user explicitly chooses a profile
  useEffect(() => {
    if (!hasUserSelectedProfileRef.current && allocationProfiles.length > 0) {
      const matchedDefault = defaultProfileId
        ? allocationProfiles.find((p) => p.id === defaultProfileId)
        : undefined;
      const targetId = matchedDefault ? matchedDefault.id : allocationProfiles[0].id;
      setSelectedProfileId(targetId);
    }
  }, [allocationProfiles, defaultProfileId]);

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
      ...new Set(
        filteredProfits
          .filter((p) => (Number(p.amount) || 0) > 0)
          .map((p) => p.date)
      ),
    ].sort((a, b) => b.localeCompare(a));
  }, [filteredProfits]);

  const availableDateOptions = useMemo<ProfitDateOption[]>(
    () =>
      availableDates.map((date) => ({
        date,
        amount: getUnallocatedByDate(date).reduce(
          (sum, p) => sum + (Number(p.amount) || 0),
          0
        ),
      })),
    [availableDates, getUnallocatedByDate]
  );

  const unallocatedBalance = getUnallocatedBalance();
  const numAmount = parseFloat(amount) || 0;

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
      return filteredProfits.filter((p) => (Number(p.amount) || 0) > 0);
    }
    return getUnallocatedByDate(selectedProfitDate).filter(
      (p) => (Number(p.amount) || 0) > 0
    );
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

  const parsedFuelOverride = useMemo(() => {
    if (fuelOverrideInput === null) return null;
    const trimmed = fuelOverrideInput.trim();
    if (!trimmed || trimmed === '.') return 0;
    const parsed = Number.parseFloat(trimmed);
    return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed * 100) / 100 : 0;
  }, [fuelOverrideInput]);

  const rawFuelAmount =
    !vehicleConfig.isFuelDeductionEnabled || numAmount <= 0
      ? 0
      : parsedFuelOverride !== null
        ? parsedFuelOverride
        : calculatedTripFuelCost;

  // Unified Financial Waterfall Calculation (POS Sales -> Cost -> Net Profit -> Debt -> Fuel -> Distributable)
  const salesMatch = useMemo(
    () => matchSalesForProfits(activeProfitsForFuel, productSales, markets),
    [activeProfitsForFuel, productSales, markets]
  );

  const waterfall = useMemo(
    () =>
      calculateFinancialWaterfall({
        mode: allocationSource,
        netProfit: numAmount,
        salesMatch,
        debtConfig,
        availableDatesCount: availableDates.length,
        selectedProfitDate,
        manualStackDays,
        fuelEnabled: vehicleConfig.isFuelDeductionEnabled,
        rawFuelAmount,
      }),
    [
      allocationSource,
      numAmount,
      salesMatch,
      debtConfig,
      availableDates.length,
      selectedProfitDate,
      manualStackDays,
      vehicleConfig.isFuelDeductionEnabled,
      rawFuelAmount,
    ]
  );

  const effectiveDebtAmount = waterfall.debtDeducted;
  const effectiveFuelAmount = waterfall.fuelDeducted;
  const workingAmount = waterfall.distributableAmount;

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

  const handleExcludeAutoTrip = useCallback((tripKey: string) => {
    setExcludedAutoTripKeys((prev) => [...prev, tripKey]);
    setFuelOverrideInput(null);
  }, []);

  const handleRestoreAutoTrips = useCallback(() => {
    setExcludedAutoTripKeys([]);
    setFuelOverrideInput(null);
  }, []);

  const handleRemoveExtraTrip = useCallback((tripId: string) => {
    setExtraMarketTrips((prev) => prev.filter((item) => item.id !== tripId));
    setFuelOverrideInput(null);
  }, []);

  const handleManualAmountChange = useCallback((val: number) => {
    setAmount(val === 0 ? '' : val.toString());
  }, []);

  const handleToggleDebt = useCallback(
    (enabled: boolean) => {
      updateDebtConfig({ isEnabled: enabled });
    },
    [updateDebtConfig]
  );

  const handleToggleFuel = useCallback(
    (enabled: boolean) => {
      void updateVehicleConfig({ isFuelDeductionEnabled: enabled });
    },
    [updateVehicleConfig]
  );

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
        const total = profits.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
        setAmount(total.toString());
      }
    }
  }, [allocationSource, selectedProfitDate, unallocatedBalance, getUnallocatedByDate]);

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
      const remainingPinned = pinnedJarIds.filter((pid) => pid !== id);
      setPinnedJarIds(remainingPinned);

      const normalized = normalizeAllocationsForJars(currentAllocations, remainingJars);
      const remainingTotal = remainingJars.reduce(
        (sum, jar) => sum + (Number(normalized[jar.id]) || 0),
        0
      );

      if (remainingJars.length > 0 && Math.abs(remainingTotal - 100) >= 0.1) {
        const balanced = autoBalanceAllocations(
          normalized,
          remainingJars,
          remainingPinned
        );
        if (balanced.error) {
          setCurrentAllocations(normalized);
          setBalanceError(balanced.error);
        } else {
          setCurrentAllocations(balanced.allocations);
          setHasUnsavedChanges(true);
          setBalanceError(null);
        }
      } else {
        setCurrentAllocations(normalized);
        setBalanceError(null);
      }
    },
    [deleteJar, activeJars, pinnedJarIds, currentAllocations]
  );

  const handleOpenEditJar = useCallback((jar: Jar) => {
    setJarModal({ isOpen: true, mode: 'edit', targetJar: jar });
  }, []);

  const handleOpenDeleteJar = useCallback((jar: Jar) => {
    setJarModal({ isOpen: true, mode: 'delete', targetJar: jar });
  }, []);

  const handleSaveProfile = (isNew: boolean = true) => {
    if (Math.abs(totalPercentage - 100) >= 0.1) {
      setBalanceError('ผลรวมสัดส่วนต้องเท่ากับ 100% ก่อนบันทึกโปรไฟล์');
      return;
    }

    hasUserSelectedProfileRef.current = true;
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
    setBalanceError(null);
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
    hasUserSelectedProfileRef.current = true;
    if (hasUnsavedChanges && id !== selectedProfileId) {
      setPendingProfileSelection(id);
      setShowUnsavedWarning(true);
    } else {
      setSelectedProfileId(id);
    }
  };

  const confirmProfileChange = (discard: boolean) => {
    hasUserSelectedProfileRef.current = true;
    if (discard && pendingProfileSelection) {
      setSelectedProfileId(pendingProfileSelection);
    }
    setShowUnsavedWarning(false);
    setPendingProfileSelection(null);
  };

  const handleDeleteProfile = (id: string) => {
    if (id === 'default') return;
    if (confirm('คุณต้องการลบโปรไฟล์นี้ใช่หรือไม่?')) {
      hasUserSelectedProfileRef.current = true;
      deleteAllocationProfile(id);
      if (selectedProfileId === id) {
        const remainingProfiles = allocationProfiles.filter((p) => p.id !== id);
        const nextDefault =
          defaultProfileId && defaultProfileId !== id
            ? remainingProfiles.find((p) => p.id === defaultProfileId)
            : undefined;
        setSelectedProfileId(nextDefault?.id ?? remainingProfiles[0]?.id ?? 'default');
      }
    }
  };

  const readiness = useMemo(
    () =>
      evaluateAllocationReadiness({
        amount: numAmount,
        totalPercentage,
        activeJarsCount: activeJars.length,
        isLocked,
      }),
    [numAmount, totalPercentage, activeJars.length, isLocked]
  );

  const handleAllocate = async () => {
    if (!readiness.canAllocate) {
      if (readiness.message) {
        setBalanceError(readiness.message);
      }
      return;
    }

    let specificProfits: { id: string; amount: number }[] | undefined = undefined;
    if (allocationSource === 'profit' && selectedProfitDate !== 'all') {
      const profits = getUnallocatedByDate(selectedProfitDate);
      specificProfits = profits.map((p) => ({
        id: p.id,
        amount: Number(p.amount) || 0,
      }));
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
    } catch (error) {
      console.error('Error allocating funds:', error);
      alert('เกิดข้อผิดพลาดในการจัดสรรเงิน กรุณาลองใหม่อีกครั้ง');
    } finally {
      setIsAllocating(false);
    }
  };

  const isTotalExact = Math.abs(totalPercentage - 100) < 0.1;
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

          {/* Unified Compact Receipt Ledger */}
          <AllocationWaterfallLedger
            allocationSource={allocationSource}
            selectedProfitDate={selectedProfitDate}
            onSelectProfitDate={setSelectedProfitDate}
            availableDates={availableDateOptions}
            unallocatedBalance={unallocatedBalance}
            manualAmount={numAmount}
            onManualAmountChange={handleManualAmountChange}
            waterfall={waterfall}
            debtConfig={debtConfig}
            onToggleDebt={handleToggleDebt}
            onSaveDebtConfig={updateDebtConfig}
            manualStackDays={manualStackDays}
            onManualStackDaysChange={setManualStackDays}
            vehicleConfig={vehicleConfig}
            onToggleFuel={handleToggleFuel}
            fuelStationLabel={fuelStationLabel}
            fuelTypeLabel={fuelTypeLabel}
            resolvedFuelPrice={resolvedFuelPrice.price}
            fuelSourceBadge={fuelSourceBadge}
            isRefreshingOil={isRefreshingOil}
            onRefreshOilPrices={handleRefreshOilPrices}
            activeAutoTrips={activeAutoTrips}
            excludedAutoTripCount={excludedAutoTripKeys.length}
            onExcludeAutoTrip={handleExcludeAutoTrip}
            onRestoreAutoTrips={handleRestoreAutoTrips}
            extraTrips={resolvedExtraTrips}
            onRemoveExtraTrip={handleRemoveExtraTrip}
            selectableMarkets={selectableFuelMarkets}
            marketPickerId={marketPickerId}
            onMarketPickerChange={setMarketPickerId}
            onAddExtraTrip={handleAddExtraMarketTrip}
            totalTripDistanceKm={totalTripDistanceKm}
            calculatedTripFuelCost={calculatedTripFuelCost}
            fuelOverrideInput={fuelOverrideInput}
            onFuelOverrideChange={setFuelOverrideInput}
            activeJars={activeJars}
            currentAllocations={currentAllocations}
            previewAmounts={previewAmounts}
            remainderJarId={remainderJarId}
          />

          {/* Desktop Action Footer */}
          <AllocationActionFooter
            readiness={readiness}
            allocationSource={allocationSource}
            isAllocating={isAllocating}
            onAllocate={handleAllocate}
            onQuickBalance={handleAutoBalance}
            className="hidden lg:block mt-5"
          />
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
                    disabled={!isTotalExact}
                    title={
                      isTotalExact
                        ? 'บันทึกทับโปรไฟล์นี้'
                        : 'ผลรวมสัดส่วนต้องครบ 100% ก่อนบันทึก'
                    }
                    className="text-xs font-bold bg-amber-100 text-amber-900 px-2.5 py-1 rounded-lg hover:bg-amber-200 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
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
                      e.key === 'Enter' &&
                      newProfileName.trim() &&
                      isTotalExact &&
                      handleSaveProfile(true)
                    }
                  />
                  <button
                    type="button"
                    onClick={() => handleSaveProfile(true)}
                    disabled={!newProfileName.trim() || !isTotalExact}
                    aria-label="บันทึกเป็นโปรไฟล์ใหม่"
                    className="bg-[#2C1E16] text-white p-1 rounded hover:bg-[#3F2C21] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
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
                    e.key === 'Enter' &&
                    newProfileName.trim() &&
                    isTotalExact &&
                    handleSaveProfile(true)
                  }
                />
                <button
                  type="button"
                  onClick={() => handleSaveProfile(true)}
                  disabled={!newProfileName.trim() || !isTotalExact}
                  aria-label="ยืนยันสร้างโปรไฟล์"
                  className="bg-[#2C1E16] text-white p-1.5 rounded-full hover:bg-[#3F2C21] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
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

          {/* Mobile Action Footer */}
          <AllocationActionFooter
            readiness={readiness}
            allocationSource={allocationSource}
            isAllocating={isAllocating}
            onAllocate={handleAllocate}
            onQuickBalance={handleAutoBalance}
            className="lg:hidden mt-6"
          />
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
