import React, { useEffect, useRef } from 'react';
import {
    BarChart3,
    Calendar,
    LayoutGrid,
    Sparkles,
    Store,
} from 'lucide-react';

export type SalesReportTabId = 'overview' | 'daily' | 'menu' | 'markets' | 'patterns';

interface SalesReportTabsProps {
    activeTab: SalesReportTabId;
    onTabChange: (tabId: SalesReportTabId) => void;
    dailyCount: number;
    menuCount: number;
}

interface TabDef {
    id: SalesReportTabId;
    label: string;
    Icon: React.FC<{ size?: number; className?: string }>;
}

const TABS: TabDef[] = [
    { id: 'overview', label: 'ภาพรวม & กราฟ', Icon: BarChart3 },
    { id: 'daily', label: 'รายวัน', Icon: Calendar },
    { id: 'menu', label: 'รายเมนู', Icon: LayoutGrid },
    { id: 'markets', label: 'ตลาด & เปรียบเทียบ', Icon: Store },
    { id: 'patterns', label: 'วิเคราะห์ AI', Icon: Sparkles },
];

export const SalesReportTabs: React.FC<SalesReportTabsProps> = ({
    activeTab,
    onTabChange,
    dailyCount,
    menuCount,
}) => {
    const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

    useEffect(() => {
        const activeIndex = TABS.findIndex((t) => t.id === activeTab);
        const el = tabRefs.current[activeIndex];
        if (el && typeof el.scrollIntoView === 'function') {
            el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
        }
    }, [activeTab]);

    const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
        let nextIndex: number | null = null;
        if (e.key === 'ArrowRight') {
            nextIndex = (currentIndex + 1) % TABS.length;
        } else if (e.key === 'ArrowLeft') {
            nextIndex = (currentIndex - 1 + TABS.length) % TABS.length;
        } else if (e.key === 'Home') {
            nextIndex = 0;
        } else if (e.key === 'End') {
            nextIndex = TABS.length - 1;
        }

        if (nextIndex !== null) {
            e.preventDefault();
            tabRefs.current[nextIndex]?.focus();
        }
    };

    const getBadgeCount = (id: SalesReportTabId): number | null => {
        if (id === 'daily') return dailyCount;
        if (id === 'menu') return menuCount;
        return null;
    };

    return (
        <div className="bg-[#FFFBF5] border border-[#E7DDD1] rounded-2xl px-2 sm:px-3 pt-1 shadow-sm">
            <div
                role="tablist"
                aria-label="หมวดหมู่รายงานการขาย"
                className="flex flex-nowrap items-center gap-1 overflow-x-auto snap-x snap-proximity scroll-px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
                {TABS.map((tab, index) => {
                    const isSelected = activeTab === tab.id;
                    const badge = getBadgeCount(tab.id);
                    const { Icon } = tab;

                    return (
                        <button
                            key={tab.id}
                            ref={(el) => {
                                tabRefs.current[index] = el;
                            }}
                            type="button"
                            role="tab"
                            id={`sales-tab-${tab.id}`}
                            aria-selected={isSelected}
                            tabIndex={isSelected ? 0 : -1}
                            onClick={() => onTabChange(tab.id)}
                            onKeyDown={(e) => handleKeyDown(e, index)}
                            className={`relative shrink-0 snap-start min-h-[48px] px-4 py-3 text-sm font-medium whitespace-nowrap inline-flex items-center gap-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B45309] rounded-t-xl ${
                                isSelected
                                    ? "text-[#B45309] bg-[#F6EFE6]/70 after:content-[''] after:absolute after:inset-x-2 after:bottom-0 after:border-b-[3px] after:border-[#B45309]"
                                    : 'text-[#7A6657] hover:text-[#2C1E16] hover:bg-[#F6EFE6]/40'
                            }`}
                        >
                            <Icon
                                size={17}
                                className={isSelected ? 'text-[#B45309]' : 'text-[#7A6657]'}
                                aria-hidden="true"
                            />
                            <span>{tab.label}</span>
                            {badge !== null && (
                                <span
                                    className={`px-2 py-0.5 rounded-full text-xs tabular-nums ${
                                        isSelected
                                            ? 'bg-[#B45309] text-white'
                                            : 'bg-[#EFE5D8] text-[#6B5548]'
                                    }`}
                                >
                                    {badge.toLocaleString()}
                                </span>
                            )}
                        </button>
                    );
                })}
            </div>
        </div>
    );
};
