import { StateCreator } from 'zustand';
import { AppState, FinanceSlice } from '../types';
import { supabase } from '../../lib/supabase';
import {
    Alert,
    AllocationBatch,
    Jar,
    JarType,
    ProfitDeductionRef,
    Transaction,
    UnallocatedProfit
} from '../../../types';
import { calculateAllocationDistribution } from '../../lib/finance/allocationMath';
import { DEFAULT_VEHICLE_CONFIG } from '../helpers/mappers';

export const createFinanceSlice: StateCreator<AppState, [], [], FinanceSlice> = (set, get) => ({
    jars: [
        { id: 'Working', name: 'เติมทุนหมุน', balance: 0, allocationPercent: 20, description: 'เงินทุนหมุนเวียน', color: 'sky', icon: 'Coins', sortOrder: 0, isActive: true },
        { id: 'CapEx', name: 'อุปกรณ์', balance: 0, allocationPercent: 45, description: 'ลงทุน/ซ่อมแซมอุปกรณ์', color: 'violet', icon: 'Boxes', sortOrder: 1, isActive: true },
        { id: 'Opex', name: 'น้ำไฟแก๊ส', balance: 0, allocationPercent: 10, description: 'ค่าน้ำ ไฟ แก๊ส', color: 'amber', icon: 'Briefcase', sortOrder: 2, isActive: true },
        { id: 'Emergency', name: 'ฉุกเฉิน', balance: 0, allocationPercent: 5, description: 'สำรองฉุกเฉิน', color: 'rose', icon: 'Shield', sortOrder: 3, isActive: true },
        { id: 'Owner', name: 'เจ้าของ', balance: 0, allocationPercent: 20, description: 'กำไรเจ้าของ', color: 'emerald', icon: 'Wallet', sortOrder: 4, isActive: true },
    ],
    transactions: [],
    unallocatedProfits: [],
    goals: [],
    alerts: [],
    jarHistory: [],
    jarCustomizations: [],
    allocationProfiles: [],
    allocationBatches: [],
    defaultProfileId: 'default',

    selectedWalletId: null,
    setSelectedWalletId: (id) => {
        set({ selectedWalletId: id });
        get().recalculateJarBalances();
    },

    recalculateJarBalances: () => {
        const { transactions, selectedWalletId, jars } = get();
        const calculatedBalances: Record<string, number> = {};
        jars.forEach((jar) => {
            calculatedBalances[jar.id] = 0;
        });

        transactions.forEach(tx => {
            // Filter by selected wallet (null = main store, UUID = external shop)
            const isMatch = selectedWalletId ? tx.walletId === selectedWalletId : (!tx.walletId || tx.walletId === 'main');
            if (!isMatch) return;

            if (tx.type === 'INCOME' && tx.toJar) {
                calculatedBalances[tx.toJar] = (calculatedBalances[tx.toJar] || 0) + tx.amount;
            } else if (tx.type === 'EXPENSE' && tx.fromJar) {
                calculatedBalances[tx.fromJar] = (calculatedBalances[tx.fromJar] || 0) - tx.amount;
            } else if (tx.type === 'TRANSFER') {
                if (tx.fromJar) calculatedBalances[tx.fromJar] = (calculatedBalances[tx.fromJar] || 0) - tx.amount;
                if (tx.toJar) calculatedBalances[tx.toJar] = (calculatedBalances[tx.toJar] || 0) + tx.amount;
            }
        });

        set({
            jars: jars.map(jar => ({
                ...jar,
                balance: calculatedBalances[jar.id] || 0
            }))
        });
    },

    addJar: async (input) => {
        const { jars } = get();
        const trimmedName = input.name.trim();
        if (!trimmedName) {
            throw new Error('กรุณาระบุชื่อกระเป๋าเงิน');
        }

        const id = `jar_${crypto.randomUUID().slice(0, 8)}`;
        const maxSortOrder = jars.reduce((max, j, idx) => Math.max(max, j.sortOrder ?? idx), -1);
        const sortOrder = maxSortOrder + 1;
        const now = new Date().toISOString();

        const newJar: Jar = {
            id,
            name: trimmedName,
            description: input.description?.trim() || '',
            color: input.color || 'amber',
            icon: input.icon || 'PiggyBank',
            allocationPercent: input.allocationPercent ?? 0,
            sortOrder,
            isActive: true,
            balance: 0,
        };

        const { error } = await supabase.from('finance_jars').insert({
            id: newJar.id,
            name: newJar.name,
            description: newJar.description,
            color: newJar.color,
            icon: newJar.icon,
            allocation_percent: newJar.allocationPercent,
            sort_order: newJar.sortOrder,
            is_active: true,
            created_at: now,
            updated_at: now,
        });

        if (error) {
            console.error('Error adding jar:', error);
            throw new Error(error.message || 'ไม่สามารถสร้างกระเป๋าเงินได้');
        }

        set((state) => ({
            jars: [...state.jars, newJar].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
        }));
        get().recalculateJarBalances();
        return newJar;
    },

    updateJar: async (id, updates) => {
        const { jars } = get();
        const existing = jars.find((j) => j.id === id);
        if (!existing) {
            throw new Error(`ไม่พบกระเป๋าเงินรหัส ${id}`);
        }

        const dbUpdates: Record<string, unknown> = {
            updated_at: new Date().toISOString(),
        };
        const cleanUpdates: Partial<Jar> = { ...updates };

        if (updates.name !== undefined) {
            const trimmed = updates.name.trim();
            if (!trimmed) throw new Error('กรุณาระบุชื่อกระเป๋าเงิน');
            dbUpdates.name = trimmed;
            cleanUpdates.name = trimmed;
        }
        if (updates.description !== undefined) {
            const trimmedDesc = updates.description.trim();
            dbUpdates.description = trimmedDesc;
            cleanUpdates.description = trimmedDesc;
        }
        if (updates.color !== undefined) dbUpdates.color = updates.color;
        if (updates.icon !== undefined) dbUpdates.icon = updates.icon;
        if (updates.allocationPercent !== undefined) dbUpdates.allocation_percent = updates.allocationPercent;
        if (updates.sortOrder !== undefined) dbUpdates.sort_order = updates.sortOrder;

        const { error } = await supabase.from('finance_jars').update(dbUpdates).eq('id', id);
        if (error) {
            console.error('Error updating jar:', error);
            throw new Error(error.message || 'ไม่สามารถอัปเดตกระเป๋าเงินได้');
        }

        set((state) => ({
            jars: state.jars
                .map((j) => (j.id === id ? { ...j, ...cleanUpdates } : j))
                .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
        }));
    },

    deleteJar: async (id, transferToJarId) => {
        const { jars, selectedWalletId } = get();
        const activeJars = jars.filter((j) => j.isActive !== false);

        if (activeJars.length <= 1) {
            throw new Error('ไม่สามารถลบกระเป๋าใบสุดท้ายได้ ต้องมีกระเป๋าเงินอย่างน้อย 1 กระเป๋า');
        }

        const targetJar = activeJars.find((j) => j.id === id);
        if (!targetJar) {
            throw new Error('ไม่พบกระเป๋าเงินที่ต้องการลบ');
        }

        if (targetJar.balance > 0) {
            if (!transferToJarId || transferToJarId === id) {
                throw new Error('กระเป๋าเงินมียอดคงเหลือ กรุณาเลือกกระเป๋าปลายทางเพื่อโอนยอดก่อนลบ');
            }
            const destJar = activeJars.find((j) => j.id === transferToJarId);
            if (!destJar) {
                throw new Error('ไม่พบกระเป๋าปลายทางสำหรับโอนยอดคงเหลือ');
            }

            const transferTx: Transaction = {
                id: crypto.randomUUID(),
                date: new Date().toISOString(),
                amount: targetJar.balance,
                type: 'TRANSFER',
                fromJar: id,
                toJar: transferToJarId,
                description: `โอนยอดคงเหลือก่อนลบกระเป๋า ${targetJar.name} → ${destJar.name}`,
                category: 'TRANSFER',
                walletId: selectedWalletId || null,
            };

            const { error: txError } = await supabase.from('transactions').insert({
                id: transferTx.id,
                date: transferTx.date,
                amount: transferTx.amount,
                type: transferTx.type,
                from_jar: transferTx.fromJar,
                to_jar: transferTx.toJar,
                description: transferTx.description,
                category: transferTx.category,
                wallet_id: transferTx.walletId,
            });

            if (txError) {
                console.error('Error transferring balance before deleting jar:', txError);
                throw new Error(txError.message || 'ไม่สามารถโอนยอดคงเหลือออกจากกระเป๋าได้');
            }

            set((state) => ({
                transactions: [transferTx, ...state.transactions],
            }));
        }

        const { error: delError } = await supabase
            .from('finance_jars')
            .update({ is_active: false, updated_at: new Date().toISOString() })
            .eq('id', id);

        if (delError) {
            console.error('Error deleting jar:', delError);
            throw new Error(delError.message || 'ไม่สามารถลบกระเป๋าเงินได้');
        }

        set((state) => ({
            jars: state.jars.filter((j) => j.id !== id),
        }));
        get().recalculateJarBalances();
    },

    undoAllocationBatch: async (batchId) => {
        const batch = get().allocationBatches.find((b) => b.id === batchId);
        if (!batch) {
            throw new Error('ไม่พบรายการจัดสรรที่ต้องการย้อนกลับ');
        }
        if (batch.isReverted) {
            return;
        }

        // 1. Delete transactions created by this batch
        if (batch.transactionIds.length > 0) {
            const { error: txDelError } = await supabase
                .from('transactions')
                .delete()
                .in('id', batch.transactionIds);
            if (txDelError) {
                console.error('Error deleting batch transactions:', txDelError);
                throw new Error(txDelError.message || 'ไม่สามารถลบรายการธุรกรรมของรอบจัดสรรนี้ได้');
            }
        }

        // 2. Restore deducted unallocated profits
        const restoredProfitMap = new Map<string, number>();
        if (batch.profitDeductions && batch.profitDeductions.length > 0) {
            const profitIds = batch.profitDeductions.map((d) => d.id);
            const { data: currentRows } = await supabase
                .from('unallocated_profits')
                .select('id, amount')
                .in('id', profitIds);

            const currentById = new Map<string, number>(
                (currentRows || []).map((r: { id: string; amount: number }) => [r.id, Number(r.amount) || 0])
            );

            for (const ref of batch.profitDeductions) {
                const localProfit = get().unallocatedProfits.find((p) => p.id === ref.id);
                const baseAmount = currentById.has(ref.id)
                    ? currentById.get(ref.id)!
                    : (localProfit?.amount ?? 0);
                restoredProfitMap.set(ref.id, baseAmount + ref.deductedAmount);
            }

            const restoreResults = await Promise.all(
                Array.from(restoredProfitMap.entries()).map(([id, amount]) =>
                    supabase.from('unallocated_profits').update({ amount }).eq('id', id)
                )
            );
            const restoreError = restoreResults.find((r) => r.error)?.error;
            if (restoreError) {
                console.error('Error restoring unallocated profits:', restoreError);
                throw new Error(restoreError.message || 'ไม่สามารถคืนยอดกำไรรอจัดสรรได้');
            }
        }

        // 3. Subtract debtDeducted from debtConfig.accumulatedAmount
        let nextDebtAccumulated = get().debtConfig.accumulatedAmount;
        if (batch.debtDeducted > 0) {
            nextDebtAccumulated = Math.max(0, nextDebtAccumulated - batch.debtDeducted);
            const { data: debtRow } = await supabase.from('debt_config').select('id').single();
            if (debtRow?.id) {
                const { error: debtError } = await supabase
                    .from('debt_config')
                    .update({
                        accumulated_amount: nextDebtAccumulated,
                        updated_at: new Date().toISOString(),
                    })
                    .eq('id', debtRow.id);
                if (debtError) {
                    console.error('Error reverting debt accumulated amount:', debtError);
                    throw new Error(debtError.message || 'ไม่สามารถปรับลดยอดสะสมกองทุนหนี้ได้');
                }
            }
        }

        // 4. Mark batch as reverted in allocation_batches
        const revertedAt = new Date().toISOString();
        const { error: batchError } = await supabase
            .from('allocation_batches')
            .update({ is_reverted: true, reverted_at: revertedAt })
            .eq('id', batchId);
        if (batchError) {
            console.error('Error marking allocation batch as reverted:', batchError);
            throw new Error(batchError.message || 'ไม่สามารถอัปเดตสถานะการย้อนกลับได้');
        }

        // 5. Sync local state and recalculate jar balances
        const txIdSet = new Set(batch.transactionIds);
        set((state) => ({
            transactions: state.transactions.filter((tx) => !txIdSet.has(tx.id)),
            unallocatedProfits: restoredProfitMap.size > 0
                ? state.unallocatedProfits.map((p) =>
                    restoredProfitMap.has(p.id) ? { ...p, amount: restoredProfitMap.get(p.id)! } : p
                )
                : state.unallocatedProfits,
            debtConfig: batch.debtDeducted > 0
                ? { ...state.debtConfig, accumulatedAmount: nextDebtAccumulated }
                : state.debtConfig,
            allocationBatches: state.allocationBatches.map((b) =>
                b.id === batchId ? { ...b, isReverted: true, revertedAt } : b
            ),
        }));
        get().recalculateJarBalances();
    },

    // Debt-First Allocation Config (v2.0)
    debtConfig: {
        isEnabled: false,
        fixedAmount: 200,
        safetyThreshold: 400,
        safetyRatio: 0.5,
        targetAmount: 40000,
        accumulatedAmount: 0
    },

    updateDebtConfig: async (config) => {
        set((state) => ({ debtConfig: { ...state.debtConfig, ...config } }));
        const newConfig = { ...get().debtConfig, ...config };

        // Persist to Supabase
        const { data } = await supabase.from('debt_config').select('id').single();
        const dbData = {
            is_enabled: newConfig.isEnabled,
            fixed_amount: newConfig.fixedAmount,
            safety_threshold: newConfig.safetyThreshold,
            safety_ratio: newConfig.safetyRatio,
            target_amount: newConfig.targetAmount,
            accumulated_amount: newConfig.accumulatedAmount,
            updated_at: new Date().toISOString()
        };

        if (data?.id) {
            await supabase.from('debt_config').update(dbData).eq('id', data.id);
        } else {
            await supabase.from('debt_config').insert(dbData);
        }
    },

    addToDebtAccumulated: async (amount) => {
        set((state) => ({
            debtConfig: {
                ...state.debtConfig,
                accumulatedAmount: state.debtConfig.accumulatedAmount + amount
            }
        }));
        const newAccumulated = get().debtConfig.accumulatedAmount;

        const { data } = await supabase.from('debt_config').select('id').single();
        if (data?.id) {
            await supabase.from('debt_config').update({ accumulated_amount: newAccumulated }).eq('id', data.id);
        }
    },

    // Vehicle & Fuel Deduction Config
    vehicleConfig: { ...DEFAULT_VEHICLE_CONFIG },

    updateVehicleConfig: async (config) => {
        const previousConfig = get().vehicleConfig;
        const now = new Date().toISOString();
        const nextConfig = {
            ...previousConfig,
            ...config,
            updatedAt: now,
        };

        set({ vehicleConfig: nextConfig });

        const dbData = {
            vehicle_name: nextConfig.vehicleName,
            fuel_type: nextConfig.fuelType,
            fuel_station: nextConfig.fuelStation,
            km_per_liter: nextConfig.kmPerLiter,
            custom_fuel_price:
                nextConfig.customFuelPrice !== undefined &&
                nextConfig.customFuelPrice !== null &&
                Number(nextConfig.customFuelPrice) > 0
                    ? Number(nextConfig.customFuelPrice)
                    : null,
            is_fuel_deduction_enabled: nextConfig.isFuelDeductionEnabled,
            updated_at: now,
        };

        let targetId = nextConfig.id;
        if (!targetId) {
            const { data: existingRow } = await supabase
                .from('vehicle_config')
                .select('id')
                .limit(1)
                .maybeSingle();
            if (existingRow?.id) {
                targetId = String(existingRow.id);
            }
        }

        if (targetId) {
            const { error } = await supabase
                .from('vehicle_config')
                .update(dbData)
                .eq('id', targetId);
            if (error) {
                console.error('Error updating vehicle_config:', error);
                set({ vehicleConfig: previousConfig });
                throw new Error(error.message || 'ไม่สามารถบันทึกการตั้งค่ารถได้');
            }
            if (!nextConfig.id) {
                set((state) => ({ vehicleConfig: { ...state.vehicleConfig, id: targetId } }));
            }
        } else {
            const { data: inserted, error } = await supabase
                .from('vehicle_config')
                .insert(dbData)
                .select('id')
                .single();
            if (error) {
                console.error('Error inserting vehicle_config:', error);
                set({ vehicleConfig: previousConfig });
                throw new Error(error.message || 'ไม่สามารถบันทึกการตั้งค่ารถได้');
            }
            if (inserted?.id) {
                set((state) => ({ vehicleConfig: { ...state.vehicleConfig, id: String(inserted.id) } }));
            }
        }
    },

    addTransaction: async (transaction) => {
        set((state) => ({ transactions: [transaction, ...state.transactions] }));
        const dbTransaction: Record<string, unknown> = {
            ...transaction,
            from_jar: transaction.fromJar,
            to_jar: transaction.toJar,
            market_id: transaction.marketId,
            wallet_id: transaction.walletId
        };
        delete dbTransaction.fromJar;
        delete dbTransaction.toJar;
        delete dbTransaction.marketId;
        delete dbTransaction.walletId;

        const { error } = await supabase.from('transactions').insert(dbTransaction);
        if (error) {
            console.error('Error adding transaction:', error);
            set((state) => ({ transactions: state.transactions.filter(t => t.id !== transaction.id) }));
        }
    },

    updateTransaction: async (id, updates) => {
        const { transactions } = get();
        const oldTransaction = transactions.find(t => t.id === id);

        set((state) => ({
            transactions: state.transactions.map((tx) => tx.id === id ? { ...tx, ...updates } : tx)
        }));

        const dbUpdates: Record<string, unknown> = { ...updates };
        if (updates.fromJar) { dbUpdates.from_jar = updates.fromJar; delete dbUpdates.fromJar; }
        if (updates.toJar) { dbUpdates.to_jar = updates.toJar; delete dbUpdates.toJar; }

        const { error } = await supabase.from('transactions').update(dbUpdates).eq('id', id);
        if (error && oldTransaction) {
            set((state) => ({
                transactions: state.transactions.map((tx) => tx.id === id ? oldTransaction : tx)
            }));
        }
    },

    deleteTransaction: async (id) => {
        set((state) => ({ transactions: state.transactions.filter((tx) => tx.id !== id) }));
        await supabase.from('transactions').delete().eq('id', id);
    },

    updateJarBalance: (id, amount) => set((state) => ({
        jars: state.jars.map((jar) => jar.id === id ? { ...jar, balance: jar.balance + amount } : jar)
    })),

    transferFunds: (from, to, amount, description) => {
        const { addTransaction, updateJarBalance } = get();
        updateJarBalance(from, -amount);
        updateJarBalance(to, amount);

        addTransaction({
            id: crypto.randomUUID(),
            date: new Date().toISOString(),
            amount: amount,
            type: 'TRANSFER',
            fromJar: from,
            toJar: to,
            description: description || `Transfer from ${from} to ${to}`,
            category: 'TRANSFER'
        });
    },

    addUnallocatedProfit: async (profit) => {
        set((state) => ({ unallocatedProfits: [...state.unallocatedProfits, profit] }));
        const dbProfit = {
            id: profit.id,
            date: profit.date,
            amount: profit.amount,
            source: profit.source,
            created_at: profit.createdAt,
            wallet_id: profit.walletId || null
        };
        const { error } = await supabase.from('unallocated_profits').insert(dbProfit);
        if (error) {
            set((state) => ({ unallocatedProfits: state.unallocatedProfits.filter(p => p.id !== profit.id) }));
        }
    },

    deductUnallocatedProfit: async (id, amount) => {
        const state = get();
        const profit = state.unallocatedProfits.find(p => p.id === id);
        if (!profit) return;

        const newAmount = profit.amount - amount;
        if (newAmount <= 0) {
            // FIX: Don't delete, set to 0 to keep history and prevent re-sync
            await supabase.from('unallocated_profits').update({ amount: 0 }).eq('id', id);
            set((state) => ({
                unallocatedProfits: state.unallocatedProfits.map(p => p.id === id ? { ...p, amount: 0 } : p)
            }));
        } else {
            await supabase.from('unallocated_profits').update({ amount: newAmount }).eq('id', id);
            set((state) => ({
                unallocatedProfits: state.unallocatedProfits.map(p => p.id === id ? { ...p, amount: newAmount } : p)
            }));
        }
    },

    allocateFromProfits: async (amount) => {
        const state = get();
        const targetWalletId = state.selectedWalletId;
        
        // ONLY allocate from the currently selected wallet's profits
        const filteredProfits = state.unallocatedProfits.filter(p => 
            targetWalletId ? p.walletId === targetWalletId : (!p.walletId || p.walletId === 'main')
        );
        
        const sortedProfits = [...filteredProfits].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
        let remaining = amount;

        const dbUpdates: Array<{ id: string; amount: number }> = [];
        const stateUpdates: Record<string, number> = {};

        for (const profit of sortedProfits) {
            if (remaining <= 0) break;
            const currentAmount = Number(profit.amount) || 0;
            const deduct = Math.min(currentAmount, remaining);
            const newAmount = Math.max(0, currentAmount - deduct);

            dbUpdates.push({ id: profit.id, amount: newAmount });
            stateUpdates[profit.id] = newAmount;

            remaining -= deduct;
        }

        if (dbUpdates.length === 0) return;

        // Run database updates in parallel
        const updatePromises = dbUpdates.map(upd => 
            supabase.from('unallocated_profits').update({ amount: upd.amount }).eq('id', upd.id)
        );
        const results = await Promise.all(updatePromises);
        const errors = results.filter(r => r.error);
        if (errors.length > 0) {
            throw new Error(`Failed to update unallocated profits: ${errors.map(e => e.error?.message).join(', ')}`);
        }

        // Update Zustand state in a single batch set call
        set((state) => ({
            unallocatedProfits: state.unallocatedProfits.map(p => 
                stateUpdates[p.id] !== undefined ? { ...p, amount: stateUpdates[p.id] } : p
            )
        }));
    },

    getUnallocatedBalance: () => {
        const state = get();
        const walletId = state.selectedWalletId;
        return state.unallocatedProfits
            .filter(p => walletId ? p.walletId === walletId : (!p.walletId || p.walletId === 'main'))
            .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    },
    getUnallocatedByDate: (date) => {
        const state = get();
        const walletId = state.selectedWalletId;
        return state.unallocatedProfits
            .filter(p => walletId ? p.walletId === walletId : (!p.walletId || p.walletId === 'main'))
            .filter(p => p.date.startsWith(date));
    },

    saveAllocationProfile: async (profile) => {
        set((state) => {
            const existing = state.allocationProfiles.find(p => p.id === profile.id);
            return existing
                ? { allocationProfiles: state.allocationProfiles.map(p => p.id === profile.id ? profile : p) }
                : { allocationProfiles: [...state.allocationProfiles, profile] };
        });
        const dbProfile = {
            id: profile.id,
            name: profile.name,
            allocations: profile.allocations,
            alloc_working: profile.allocations.Working ?? 0,
            alloc_capex: profile.allocations.CapEx ?? 0,
            alloc_opex: profile.allocations.Opex ?? 0,
            alloc_emergency: profile.allocations.Emergency ?? 0,
            alloc_owner: profile.allocations.Owner ?? 0,
            updated_at: new Date().toISOString()
        };
        await supabase.from('allocation_profiles').upsert(dbProfile);
    },

    deleteAllocationProfile: async (id) => {
        set((state) => ({ allocationProfiles: state.allocationProfiles.filter(p => p.id !== id) }));
        await supabase.from('allocation_profiles').delete().eq('id', id);
    },

    setDefaultProfile: async (profileId) => {
        set({ defaultProfileId: profileId });
        await supabase.from('allocation_profiles').update({ is_default: false }).not('id', 'is', null);
        if (profileId) {
            await supabase.from('allocation_profiles').update({ is_default: true }).eq('id', profileId);
        }
    },

    renameAllocationProfile: async (profileId, newName) => {
        set((state) => ({
            allocationProfiles: state.allocationProfiles.map(p => p.id === profileId ? { ...p, name: newName } : p)
        }));
        await supabase.from('allocation_profiles').update({ name: newName }).eq('id', profileId);
    },

    addGoal: (goal) => set((state) => ({ goals: [...state.goals, goal] })),
    updateGoal: (id, updates) => set((state) => ({ goals: state.goals.map(g => g.id === id ? { ...g, ...updates } : g) })),
    removeGoal: (id) => set((state) => ({ goals: state.goals.filter(g => g.id !== id) })),
    updateGoalProgress: (goalId, amount) => set((state) => ({
        goals: state.goals.map(g => g.id === goalId ? { ...g, currentAmount: Math.min(g.targetAmount, g.currentAmount + amount) } : g)
    })),

    addAlert: (alert) => set((state) => ({ alerts: [...state.alerts, alert] })),
    dismissAlert: (id) => set((state) => ({ alerts: state.alerts.filter(a => a.id !== id) })),
    generateAlerts: () => {
        const { ingredients, goals } = get();
        const newAlerts: Alert[] = [];
        ingredients.forEach(ing => {
            if (Number(ing.currentStock) < (Number(ing.minStock) || 10)) {
                newAlerts.push({
                    id: `low-stock-${ing.id}`,
                    type: 'warning',
                    title: `วัตถุดิบใกล้หมด!`,
                    message: `${ing.name} เหลือต่ำกว่ากำหนด`,
                    actionLabel: 'สั่งซื้อ',
                    dismissible: true
                });
            }
        });
        // Goal milestones... (simplified)
        set({ alerts: newAlerts });
    },

    recordDailyHistory: () => {
        const { jars, jarHistory } = get();
        const today = new Date().toISOString().split('T')[0];
        if (!jarHistory.find(h => h.date === today)) {
            const balances: Record<JarType, number> = {};
            jars.forEach(j => { balances[j.id] = j.balance; });
            set(state => ({ jarHistory: [...state.jarHistory, { date: today, balances }] }));
        }
    },

    updateJarCustomization: (jarId, customization) => set((state) => {
        const exists = state.jarCustomizations.find(c => c.jarId === jarId);
        return exists
            ? { jarCustomizations: state.jarCustomizations.map(c => c.jarId === jarId ? { ...c, ...customization } : c) }
            : { jarCustomizations: [...state.jarCustomizations, { jarId, ...customization }] };
    }),

    autoAllocate: (totalAmount) => {
        const { jars, updateJarBalance, addTransaction } = get();
        jars.forEach(jar => {
            const ratio = jar.allocationPercent > 1 ? jar.allocationPercent / 100 : jar.allocationPercent;
            const amount = totalAmount * ratio;
            updateJarBalance(jar.id, amount);
            addTransaction({
                id: crypto.randomUUID(),
                date: new Date().toISOString(),
                amount,
                type: 'INCOME',
                toJar: jar.id,
                description: `Auto-allocation`,
                category: 'INCOME'
            });
        });
    },

    calculateHealthScore: () => {
        // Simplified health score logic
        return 85;
    },

    executeAllocation: async (
        amount,
        allocations,
        fromProfit = false,
        specificProfits,
        manualDebtAmount,
        profileName,
        manualFuelAmount,
        fuelNote
    ) => {
        const { debtConfig, jars, selectedWalletId: currentWalletId } = get();

        // Calculate debt deduction
        let debtDeduction = 0;

        if (manualDebtAmount !== undefined) {
            debtDeduction = Math.max(0, Number.isFinite(manualDebtAmount) ? manualDebtAmount : 0);
        } else if (debtConfig.isEnabled && amount > 0) {
            if (amount >= debtConfig.safetyThreshold) {
                debtDeduction = debtConfig.fixedAmount;
            } else {
                debtDeduction = amount * debtConfig.safetyRatio;
            }
        }

        // Calculate fuel deduction
        const fuelDeduction =
            manualFuelAmount !== undefined && Number.isFinite(manualFuelAmount) && manualFuelAmount > 0
                ? manualFuelAmount
                : 0;

        const workingAmount = Math.max(0, amount - debtDeduction - fuelDeduction);

        // Calculate distribution dynamically using pure math module
        const { jarAmounts: rawAmounts, remainderJarId } = calculateAllocationDistribution(
            workingAmount,
            allocations,
            jars
        );

        const debtTargetJarId: JarType = jars.some(j => j.id === 'Owner' && j.isActive !== false)
            ? 'Owner'
            : (remainderJarId || jars[0]?.id || 'Owner');

        // Step 1: Prepare unallocated profits updates if fromProfit is true
        const profitsToUpsert: UnallocatedProfit[] = [];
        const profitDeductions: ProfitDeductionRef[] = [];
        let updatedUnallocatedProfits = get().unallocatedProfits;

        if (fromProfit) {
            if (specificProfits && specificProfits.length > 0) {
                const updatedMap = new Map<string, number>();
                for (const sp of specificProfits) {
                    const p = updatedUnallocatedProfits.find(x => x.id === sp.id);
                    if (p) {
                        const actualDeduct = Math.min(p.amount, sp.amount);
                        const newAmt = Math.max(0, p.amount - actualDeduct);
                        updatedMap.set(sp.id, newAmt);
                        profitsToUpsert.push({ ...p, amount: newAmt });
                        if (actualDeduct > 0) {
                            profitDeductions.push({ id: p.id, deductedAmount: actualDeduct });
                        }
                    }
                }
                updatedUnallocatedProfits = updatedUnallocatedProfits.map(p => {
                    if (updatedMap.has(p.id)) {
                        return { ...p, amount: updatedMap.get(p.id)! };
                    }
                    return p;
                });
            } else {
                const filteredProfits = updatedUnallocatedProfits.filter(p =>
                    currentWalletId ? p.walletId === currentWalletId : (!p.walletId || p.walletId === 'main')
                );

                const sortedProfits = [...filteredProfits].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
                let remaining = amount;
                const updatedMap = new Map<string, number>();

                for (const profit of sortedProfits) {
                    if (remaining <= 0) break;
                    const deduct = Math.min(profit.amount, remaining);
                    const newAmt = Math.max(0, profit.amount - deduct);
                    updatedMap.set(profit.id, newAmt);
                    profitsToUpsert.push({ ...profit, amount: newAmt });
                    if (deduct > 0) {
                        profitDeductions.push({ id: profit.id, deductedAmount: deduct });
                    }
                    remaining -= deduct;
                }
                updatedUnallocatedProfits = updatedUnallocatedProfits.map(p => {
                    if (updatedMap.has(p.id)) {
                        return { ...p, amount: updatedMap.get(p.id)! };
                    }
                    return p;
                });
            }
        }

        // Step 2: Prepare transactions list
        const transactionsToInsert: Transaction[] = [];
        const timestamp = new Date().toISOString();

        if (debtDeduction > 0) {
            transactionsToInsert.push({
                id: crypto.randomUUID(),
                date: timestamp,
                amount: debtDeduction,
                type: 'INCOME',
                category: 'Debt Repayment',
                description: `หักเข้ากองทุนหนี้ (Priority Deduction)`,
                toJar: debtTargetJarId,
                walletId: currentWalletId || null
            });
        }

        if (fuelDeduction > 0) {
            transactionsToInsert.push({
                id: crypto.randomUUID(),
                date: timestamp,
                amount: fuelDeduction,
                type: 'EXPENSE',
                category: 'FUEL',
                description: fuelNote?.trim() || 'หักค่าน้ำมันไป-กลับตลาด',
                walletId: currentWalletId || null
            });
        }

        Object.entries(rawAmounts).forEach(([jarId, jarAmount]) => {
            if (jarAmount > 0) {
                const percentage = allocations[jarId as JarType] || 0;
                transactionsToInsert.push({
                    id: crypto.randomUUID(),
                    date: timestamp,
                    amount: jarAmount,
                    type: 'INCOME',
                    category: 'Allocation',
                    description: fromProfit
                        ? `จัดสรรจากกำไร (${percentage}%)`
                        : `จัดสรรเงินเข้าระบบ (${percentage}%)`,
                    toJar: jarId as JarType,
                    walletId: currentWalletId || null
                });
            }
        });

        const dbTransactions = transactionsToInsert.map(t => ({
            id: t.id,
            date: t.date,
            amount: t.amount,
            type: t.type,
            description: t.description,
            category: t.category,
            to_jar: t.toJar,
            from_jar: t.fromJar,
            market_id: t.marketId,
            wallet_id: t.walletId || null
        }));

        // Step 2.5: Prepare allocation batch record for history & undo
        const newBatch: AllocationBatch = {
            id: crypto.randomUUID(),
            createdAt: timestamp,
            walletId: currentWalletId || null,
            source: fromProfit ? 'profit' : 'manual',
            totalAmount: amount,
            debtDeducted: debtDeduction,
            fuelDeducted: fuelDeduction,
            allocations: { ...allocations },
            jarAmounts: { ...rawAmounts },
            transactionIds: transactionsToInsert.map(t => t.id),
            profitDeductions,
            profileName: profileName ?? null,
            note: null,
            isReverted: false,
            revertedAt: null
        };

        // Step 3: Prepare local state updates
        const updatedJars = get().jars.map(jar => {
            let added = 0;
            if (jar.id === debtTargetJarId && debtDeduction > 0) {
                added += debtDeduction;
            }
            const allocatedAmt = rawAmounts[jar.id] || 0;
            added += allocatedAmt;

            if (added !== 0) {
                return { ...jar, balance: jar.balance + added };
            }
            return jar;
        });

        const updatedDebtConfig = {
            ...get().debtConfig,
            accumulatedAmount: get().debtConfig.accumulatedAmount + debtDeduction
        };

        // Step 4: Perform DB operations (Parallel and Batch)
        const dbPromises: Promise<unknown>[] = [];

        if (profitsToUpsert.length > 0) {
            const dbUpserts = profitsToUpsert.map(p => ({
                id: p.id,
                date: p.date,
                amount: p.amount,
                source: p.source,
                created_at: p.createdAt,
                wallet_id: p.walletId || null
            }));
            dbPromises.push(Promise.resolve(supabase.from('unallocated_profits').upsert(dbUpserts)));
        }

        if (dbTransactions.length > 0) {
            dbPromises.push(Promise.resolve(supabase.from('transactions').insert(dbTransactions)));
        }

        if (debtDeduction > 0) {
            dbPromises.push(Promise.resolve((async () => {
                const { data: debtConfigData } = await supabase.from('debt_config').select('id').single();
                if (debtConfigData?.id) {
                    return supabase.from('debt_config').update({ accumulated_amount: updatedDebtConfig.accumulatedAmount }).eq('id', debtConfigData.id);
                }
            })()));
        }

        dbPromises.push(Promise.resolve(supabase.from('allocation_batches').insert({
            id: newBatch.id,
            created_at: newBatch.createdAt,
            wallet_id: newBatch.walletId,
            source: newBatch.source,
            total_amount: newBatch.totalAmount,
            debt_deducted: newBatch.debtDeducted,
            fuel_deducted: newBatch.fuelDeducted,
            allocations: newBatch.allocations,
            jar_amounts: newBatch.jarAmounts,
            transaction_ids: newBatch.transactionIds,
            profit_deductions: newBatch.profitDeductions,
            profile_name: newBatch.profileName,
            note: newBatch.note,
            is_reverted: false,
            reverted_at: null
        })));

        const results = await Promise.all(dbPromises);
        for (const res of results as any[]) {
            if (res?.error) {
                console.error('Database write error during allocation:', res.error);
                throw new Error(res.error.message || 'Database write failed');
            }
        }

        // Step 5: Update Zustand state in a single batch set call
        set((state) => ({
            jars: updatedJars,
            transactions: [...transactionsToInsert, ...state.transactions],
            unallocatedProfits: updatedUnallocatedProfits,
            debtConfig: updatedDebtConfig,
            allocationBatches: [newBatch, ...state.allocationBatches]
        }));
    }
});
