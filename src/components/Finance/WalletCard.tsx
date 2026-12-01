import React, { useState } from 'react';
import { ArrowRightLeft, Edit2, Target, Plus } from 'lucide-react';
import { Jar, JarType, Goal } from '@/types';
import { formatCurrency } from '@/src/lib/utils';
import { getJarColorToken, getJarDisplayName } from '@/src/lib/finance/jarRegistry';
import { useStore } from '@/src/store';
import { GoalCard } from './GoalCard';
import { GoalModal } from './GoalModal';

interface WalletCardProps {
    jar: Jar;
    onTransfer: (jar: JarType) => void;
    onEdit: (jar: JarType) => void;
}

export const WalletCard: React.FC<WalletCardProps> = ({ jar, onTransfer, onEdit }) => {
    const { id, balance, allocationPercent, description } = jar;
    const { goals } = useStore();
    const [isGoalModalOpen, setIsGoalModalOpen] = useState(false);
    const [editingGoal, setEditingGoal] = useState<Goal | null>(null);

    const jarGoals = goals.filter(g => g.jarId === id);
    const colorToken = getJarColorToken(jar.color || id);
    const displayName = getJarDisplayName(jar);
    const displayPercent =
        allocationPercent > 0 && allocationPercent < 1
            ? Math.round(allocationPercent * 100)
            : allocationPercent;

    const handleAddGoal = () => {
        setEditingGoal(null);
        setIsGoalModalOpen(true);
    };

    const handleEditGoal = (goal: Goal) => {
        setEditingGoal(goal);
        setIsGoalModalOpen(true);
    };

    return (
        <>
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-cafe-100 hover:shadow-md transition-shadow relative overflow-hidden group">
                <div
                    aria-hidden="true"
                    className="absolute top-0 right-0 w-24 h-24 -mr-8 -mt-8 rounded-full opacity-15"
                    style={{ backgroundColor: colorToken.hex }}
                />

                <div className="relative z-10">
                    <div className="flex justify-between items-start mb-4">
                        <div>
                            <h3 className="text-lg font-bold text-cafe-800">{displayName}</h3>
                            <p className="text-xs text-cafe-500">{description}</p>
                        </div>
                        <div className={`px-2 py-1 rounded text-xs font-semibold tabular-nums ${colorToken.badgeBg}`}>
                            {displayPercent.toFixed(0)}%
                        </div>
                    </div>

                    <div className="mb-6">
                        <span className="text-3xl font-bold tabular-nums text-cafe-900">{formatCurrency(balance)}</span>
                    </div>

                    {/* Goals Section */}
                    {jarGoals.length > 0 && (
                        <div className="mb-4 space-y-2">
                            <div className="flex items-center gap-2 text-xs font-medium text-cafe-600 mb-2">
                                <Target size={14} />
                                เป้าหมาย ({jarGoals.length})
                            </div>
                            {jarGoals.map((goal) => (
                                <GoalCard
                                    key={goal.id}
                                    goal={goal}
                                    onEdit={() => handleEditGoal(goal)}
                                />
                            ))}
                        </div>
                    )}

                    {/* Action Buttons */}
                    <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                            type="button"
                            onClick={() => onTransfer(id)}
                            className="flex-1 flex items-center justify-center gap-2 bg-cafe-600 text-white py-2 rounded-lg text-sm hover:bg-cafe-700 transition-colors"
                        >
                            <ArrowRightLeft size={16} /> โยกเงิน
                        </button>
                        <button
                            type="button"
                            onClick={handleAddGoal}
                            className="p-2 bg-green-100 text-green-600 rounded-lg hover:bg-green-200 transition-colors"
                            title="เพิ่มเป้าหมาย"
                            aria-label="เพิ่มเป้าหมาย"
                        >
                            <Plus size={16} />
                        </button>
                        <button
                            type="button"
                            onClick={() => onEdit(id)}
                            className="p-2 bg-cafe-100 text-cafe-600 rounded-lg hover:bg-cafe-200 transition-colors"
                            title="แก้ไขกระเป๋า"
                            aria-label="แก้ไขกระเป๋า"
                        >
                            <Edit2 size={16} />
                        </button>
                    </div>
                </div>
            </div>

            <GoalModal
                isOpen={isGoalModalOpen}
                onClose={() => setIsGoalModalOpen(false)}
                jarId={id}
                editGoal={editingGoal}
            />
        </>
    );
};
