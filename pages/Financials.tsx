import React, { useState, useMemo, useCallback } from 'react';
import { useStore } from '@/src/store';
import { useShallow } from 'zustand/react/shallow';
import { TransactionTable } from '@/src/components/Finance/TransactionTable';
import { TransactionModal } from '@/src/components/Finance/TransactionModal';
import { JarsSection } from '@/src/components/Finance/JarsSection';
import { AllocationStation } from '@/src/components/Finance/AllocationStation';
import { MonthlyReportModal } from '@/src/components/Finance/MonthlyReportModal';
import { JarType } from '@/types';
import { ArrowRightLeft, TrendingUp, TrendingDown, FileText, Plus, Minus, RefreshCw, Wallet, Sparkles, Zap, Store } from 'lucide-react';
import { formatCurrency } from '@/src/lib/utils';
import { AnimatedSelect } from '@/src/components/ui/AnimatedSelect';

const Financials: React.FC = () => {
    const { jars, transactions, executeAllocation, externalShops, selectedWalletId, setSelectedWalletId } = useStore(useShallow(state => ({
        jars: state.jars,
        transactions: state.transactions,
        executeAllocation: state.executeAllocation,
        externalShops: state.externalShops,
        selectedWalletId: state.selectedWalletId,
        setSelectedWalletId: state.setSelectedWalletId
    })));

    const [isTransactionModalOpen, setIsTransactionModalOpen] = useState(false);
    const [isMonthlyReportOpen, setIsMonthlyReportOpen] = useState(false);
    const [transactionMode, setTransactionMode] = useState<'INCOME' | 'EXPENSE' | 'TRANSFER'>('INCOME');
    const [selectedJar, setSelectedJar] = useState<JarType | undefined>(undefined);

    const openTransaction = useCallback((mode: 'INCOME' | 'EXPENSE' | 'TRANSFER', jarId?: JarType) => {
        setTransactionMode(mode);
        setSelectedJar(jarId);
        setIsTransactionModalOpen(true);
    }, []);

    const totalBalance = useMemo(() => jars.reduce((acc, jar) => acc + jar.balance, 0), [jars]);

    // Filter transactions to only show the selected wallet
    const filteredTransactions = useMemo(() => {
        return transactions.filter(tx => {
            if (selectedWalletId) {
                return tx.walletId === selectedWalletId;
            }
            return !tx.walletId || tx.walletId === 'main';
        });
    }, [transactions, selectedWalletId]);

    // Calculate daily stats using filteredTransactions!
    const today = useMemo(() => new Date().toISOString().split('T')[0], []);
    const todayTransactions = useMemo(() => filteredTransactions.filter(t => t.date.startsWith(today)), [filteredTransactions, today]);
    
    const incomeToday = useMemo(() => todayTransactions
        .filter(t => t.type === 'INCOME')
        .reduce((acc, t) => acc + t.amount, 0), [todayTransactions]);
        
    const expenseToday = useMemo(() => todayTransactions
        .filter(t => t.type === 'EXPENSE')
        .reduce((acc, t) => acc + t.amount, 0), [todayTransactions]);

    const handleAllocate = useCallback(async (
        amount: number,
        allocations: Record<JarType, number>,
        fromProfit: boolean = false,
        specificProfits?: { id: string, amount: number }[],
        manualDebtAmount?: number,
        profileName?: string,
        manualFuelAmount?: number,
        fuelNote?: string
    ) => {
        try {
            await executeAllocation(
                amount,
                allocations,
                fromProfit,
                specificProfits,
                manualDebtAmount,
                profileName,
                manualFuelAmount,
                fuelNote
            );
        } catch (error) {
            console.error('Failed to allocate funds:', error);
            throw error;
        }
    }, [executeAllocation]);

    return (
        <div className="space-y-6 animate-in fade-in duration-500 pb-20 p-4 md:p-6 lg:p-8 max-w-[1600px] mx-auto">
            {/* ═══════════════════════════════════════════════════════════
                🌟 HERO SECTION - Allocation First
               ═══════════════════════════════════════════════════════════ */}
            <div className="max-w-5xl mx-auto w-full flex flex-col gap-4">
                {/* 🏦 Multi-Wallet Switcher */}
                <div className="bg-white p-4 rounded-2xl shadow-sm border border-stone-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 z-20">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-stone-100 rounded-xl">
                            <Store className="w-5 h-5 text-stone-600" />
                        </div>
                        <div>
                            <h3 className="font-bold text-stone-800 text-sm">กระเป๋าเงิน (Wallet)</h3>
                            <p className="text-xs text-stone-500">เลือกสาขาเพื่อดูข้อมูลการเงิน</p>
                        </div>
                    </div>
                    <div className="w-full sm:w-64">
                        <AnimatedSelect
                            value={selectedWalletId || ''}
                            onChange={(val) => setSelectedWalletId(val || null)}
                            options={[
                                { value: '', label: '🏪 ร้านหลัก (Main Store)' },
                                ...externalShops.map(shop => ({
                                    value: shop.id,
                                    label: `🏢 สาขา: ${shop.name}`
                                }))
                            ]}
                            icon={Store}
                            placeholder="🏪 ร้านหลัก (Main Store)"
                        />
                    </div>
                </div>

                <AllocationStation onAllocate={handleAllocate} />
            </div>

            {/* ซ่อนส่วนยอดเงินรวม / รายรับ-รายจ่ายวันนี้ / ทำรายการด่วน / กระเป๋าเงิน (Cloud Pockets) ชั่วคราวตามคำขอมาสเตอร์ (คงข้อมูลในฐานข้อมูลและ AllocationStation ไว้ครบถ้วน) */}
            {/*
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-5xl mx-auto">
                ...
            </div>
            <JarsSection
                jars={jars}
                onJarClick={(id) => openTransaction('INCOME', id as JarType)}
            />
            */}

            {/* Transactions Table (Full Width) */}
            <div>
                <h2 className="text-xl font-bold text-stone-800 mb-4 flex items-center gap-2">
                    <ArrowRightLeft size={20} className="text-amber-600" />
                    รายการล่าสุด
                </h2>
                <TransactionTable transactions={filteredTransactions} />
            </div>

            {/* Unified Transaction Modal */}
            <TransactionModal
                isOpen={isTransactionModalOpen}
                onClose={() => setIsTransactionModalOpen(false)}
                mode={transactionMode}
                defaultJar={selectedJar}
            />

            {/* Monthly Report Modal */}
            <MonthlyReportModal
                isOpen={isMonthlyReportOpen}
                onClose={() => setIsMonthlyReportOpen(false)}
            />
        </div>
    );
};

export default Financials;
