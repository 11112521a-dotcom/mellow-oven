// ============================================================
// 📊 Dashboard Overview - REDESIGNED
// Business Command Center with enhanced insights
// 🛡️ Mellow Oven Standards Compliance:
// - #17: Accessibility (aria-labels, semantic HTML)
// - #22: 44px min button size
// - #16: Memoization for performance
// - #19: All constants named
// ============================================================

import React, { useState, useMemo } from 'react';
import { useStore } from '@/src/store';
import { formatCurrency } from '@/src/lib/utils';
import {
  TrendingUp, TrendingDown, AlertTriangle, DollarSign, Activity, Target, Package,
  ShoppingBag, Calendar as CalendarIcon, ArrowRight, Store, ChevronDown,
  ChevronUp, Sparkles, Zap, Award, PieChart, BarChart3, Flame, Percent,
  ArrowUpRight, ArrowDownRight, Wallet, Sun, Moon, CloudSun, Lightbulb,
  AlertCircle, CheckCircle, Info, Trash2, Clock, LayoutGrid, RefreshCw,
  TrendingUp as TrendUp, Minus, ExternalLink, CalendarDays, CheckCircle2, ChevronRight, Truck, ChefHat, Receipt, AlertOctagon
} from 'lucide-react';
import { startOfMonth, endOfMonth, differenceInDays, startOfWeek, startOfDay, endOfDay, format, subDays } from 'date-fns';
import { th } from 'date-fns/locale';
import { GoalCard } from '@/src/components/Finance/GoalCard';
import { GoalModal } from '@/src/components/Finance/GoalModal';
import { DebtProgressWidget } from '@/src/components/Finance/DebtProgressWidget'; // Enhanced import
import { MarketDetailView, ComparisonView, MarketComparisonTable, EnhancedComparisonView, EnhancedMarketDetailView } from '@/src/components/Dashboard';
import { AnimatedSelect } from '@/src/components/ui/AnimatedSelect';
import { AnimatedButton } from '@/src/components/ui/AnimatedButton';
import { calculateDetailedMarketData, DateRange } from '@/src/lib/dashboard/dashboardUtils';
import { getJarColorToken, getJarDisplayName } from '@/src/lib/finance/jarRegistry';

interface DashboardProps { onNavigate?: (page: string) => void; }

// ============================================================
// Constants (Rule #19)
// ============================================================
const MAX_INSIGHTS = 4;
const MAX_LOW_STOCK_DISPLAY = 12;
const TOP_PRODUCTS_COUNT = 5;
const TREND_DAYS = 7;

// ============================================================
// Helper Functions
// ============================================================
const getGreeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return { text: 'Good Morning', icon: <Sun className="text-amber-400" size={24} />, emoji: '☀️' };
  if (hour < 18) return { text: 'Good Afternoon', icon: <CloudSun className="text-amber-500" size={24} />, emoji: '🌤️' };
  return { text: 'Good Evening', icon: <Moon className="text-indigo-400" size={24} />, emoji: '🌙' };
};

// ============================================================
// Enhanced Components
// ============================================================

// Quick Summary Banner - Shows daily performance at a glance
const QuickSummaryBanner: React.FC<{
  todayRevenue: number;
  yesterdayRevenue: number;
  todayProfit: number;
  yesterdayProfit: number;
  sellThrough: number;
}> = ({ todayRevenue, yesterdayRevenue, todayProfit, yesterdayProfit, sellThrough }) => {
  const revenueChange = yesterdayRevenue > 0 ? ((todayRevenue - yesterdayRevenue) / yesterdayRevenue) * 100 : 0;

  const isPositive = revenueChange >= 0;
  const emoji = isPositive ? '📈' : '📉';
  const message = todayRevenue === 0
    ? 'ยังไม่มียอดขายวันนี้'
    : isPositive
      ? `วันนี้ดีกว่าเมื่อวาน ${Math.abs(revenueChange).toFixed(0)}%`
      : `วันนี้ต่ำกว่าเมื่อวาน ${Math.abs(revenueChange).toFixed(0)}%`;

  return (
    <div className={`rounded-2xl p-4 border ${isPositive
      ? 'bg-gradient-to-r from-emerald-50 to-teal-50 border-emerald-200'
      : 'bg-gradient-to-r from-amber-50 to-orange-50 border-amber-200'
      }`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className={`w-12 h-12 rounded-xl flex items-center justify-center text-2xl ${isPositive ? 'bg-emerald-100' : 'bg-amber-100'}`}>
            {emoji}
          </div>
          <div>
            <p className={`text-lg font-bold ${isPositive ? 'text-emerald-800' : 'text-amber-800'}`}>
              {message}
            </p>
            <p className="text-sm text-stone-500">
              รายรับ {formatCurrency(todayRevenue)} • กำไร {formatCurrency(todayProfit)}
            </p>
          </div>
        </div>

        {sellThrough > 0 && (
          <div className="flex items-center gap-2 bg-white/60 rounded-xl px-4 py-2">
            <span className="text-sm text-stone-500">Sell-Through</span>
            <span className={`text-lg font-bold ${sellThrough >= 80 ? 'text-emerald-600' : sellThrough >= 50 ? 'text-amber-600' : 'text-rose-600'}`}>
              {sellThrough.toFixed(0)}%
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

// 7-Day Mini Trend Chart
const MiniTrendChart: React.FC<{
  data: { date: string; revenue: number; profit: number }[];
  height?: number;
}> = ({ data, height = 60 }) => {
  if (data.length === 0) return null;

  const maxRevenue = Math.max(...data.map(d => d.revenue), 1);
  const barWidth = 100 / data.length;

  return (
    <div className="bg-white rounded-2xl p-4 border border-stone-200">
      <div className="flex items-center justify-between mb-3">
        <h4 className="text-sm font-bold text-stone-700 flex items-center gap-2">
          <BarChart3 size={16} className="text-indigo-500" />
          แนวโน้ม 7 วัน
        </h4>
        <span className="text-xs text-stone-400">รายรับ</span>
      </div>

      <div className="flex items-end gap-1" style={{ height }}>
        {data.map((day, idx) => {
          const barHeight = (day.revenue / maxRevenue) * 100;
          const isToday = idx === data.length - 1;
          return (
            <div
              key={day.date}
              className="flex-1 flex flex-col items-center"
              title={`${day.date}: ${formatCurrency(day.revenue)}`}
            >
              <div
                className={`w-full rounded-t-sm transition-all ${isToday
                  ? 'bg-gradient-to-t from-indigo-500 to-violet-500'
                  : 'bg-indigo-200 hover:bg-indigo-300'
                  }`}
                style={{ height: `${Math.max(barHeight, 5)}%` }}
              />
            </div>
          );
        })}
      </div>

      <div className="flex justify-between mt-2 text-xs text-stone-400">
        {data.length > 0 && (
          <>
            <span>{format(new Date(data[0].date), 'd MMM', { locale: th })}</span>
            <span>{format(new Date(data[data.length - 1].date), 'd MMM', { locale: th })}</span>
          </>
        )}
      </div>
    </div>
  );
};

// Enhanced Stat Card with spark indicator
const StatCard: React.FC<{
  label: string; value: string; subValue?: string; icon: React.ReactNode;
  color: string; trend?: { value: number; label: string };
  highlight?: boolean;
}> = ({ label, value, subValue, icon, color, trend, highlight }) => (
  <div className={`rounded-2xl p-5 border shadow-sm hover:shadow-md transition-all duration-300 ${highlight
    ? 'bg-gradient-to-br from-emerald-50 to-teal-50 border-emerald-200'
    : 'bg-white border-stone-100'
    }`}>
    <div className="flex items-start justify-between mb-3">
      <div className={`p-2.5 rounded-xl ${color}`}>
        {icon}
      </div>
      {trend && trend.value !== 0 && (
        <span className={`flex items-center gap-1 text-xs font-bold px-2 py-1 rounded-full ${trend.value > 0 ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'
          }`}>
          {trend.value > 0 ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
          {Math.abs(trend.value).toFixed(0)}%
        </span>
      )}
    </div>
    <p className="text-sm text-stone-500 mb-1">{label}</p>
    <p className="text-2xl font-bold text-stone-800">{value}</p>
    {subValue && <p className="text-xs text-stone-400 mt-1">{subValue}</p>}
  </div>
);

// Progress Ring Component
const ProgressRing: React.FC<{ value: number; size?: number; strokeWidth?: number; color?: string }> = ({
  value, size = 80, strokeWidth = 8, color = '#10b981'
}) => {
  const radius = (size - strokeWidth) / 2;
  const circumference = radius * 2 * Math.PI;
  const offset = circumference - (Math.min(value, 100) / 100) * circumference;

  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg className="transform -rotate-90" width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={radius} stroke="#e5e7eb" strokeWidth={strokeWidth} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={radius} stroke={color} strokeWidth={strokeWidth} fill="none"
          strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={offset}
          className="transition-all duration-500" />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="text-xl font-bold text-stone-800">{value.toFixed(0)}%</span>
      </div>
    </div>
  );
};

// Insight Alert - Clean minimal
const InsightAlert: React.FC<{ type: 'success' | 'warning' | 'info'; message: string }> = ({ type, message }) => {
  const styles = {
    success: { bg: 'bg-emerald-50', border: 'border-emerald-200', text: 'text-emerald-700', icon: <CheckCircle size={16} className="text-emerald-500" /> },
    warning: { bg: 'bg-amber-50', border: 'border-amber-200', text: 'text-amber-700', icon: <AlertCircle size={16} className="text-amber-500" /> },
    info: { bg: 'bg-sky-50', border: 'border-sky-200', text: 'text-sky-700', icon: <Lightbulb size={16} className="text-sky-500" /> }
  };
  const s = styles[type];
  return (
    <div className={`flex items-center gap-3 px-4 py-3 rounded-xl ${s.bg} border ${s.border}`}>
      {s.icon}
      <span className={`text-sm font-medium ${s.text}`}>{message}</span>
    </div>
  );
};

// Section Header - Clean
const SectionHeader: React.FC<{ title: string; icon: React.ReactNode; action?: { label: string; onClick: () => void } }> = ({ title, icon, action }) => (
  <div className="flex items-center justify-between mb-4">
    <h3 className="font-bold text-stone-700 flex items-center gap-2">
      {icon} {title}
    </h3>
    {action && (
      <button onClick={action.onClick} className="text-sm text-amber-600 hover:text-amber-700 font-medium flex items-center gap-1 hover:underline min-h-[44px] px-2">
        {action.label} <ArrowRight size={14} />
      </button>
    )}
  </div>
);

// Market Performance Bar
const MarketBar: React.FC<{
  marketId: string;
  name: string;
  revenue: number;
  profit: number;
  maxRevenue: number;
  rank: number;
  onClick?: (id: string) => void;
}> = ({ marketId, name, revenue, profit, maxRevenue, rank, onClick }) => {
  const width = maxRevenue > 0 ? (revenue / maxRevenue) * 100 : 0;
  const rankColors = ['bg-amber-400', 'bg-stone-300', 'bg-amber-600'];

  return (
    <div
      className="group cursor-pointer p-1 -mx-1 rounded-xl hover:bg-stone-50 transition-all duration-200"
      onClick={() => onClick?.(marketId)}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onClick?.(marketId); }}
      role="button"
      tabIndex={0}
      aria-label={`ดูรายละเอียดตลาด ${name}`}
    >
      <div className="flex items-center justify-between mb-1.5">
        <div className="flex items-center gap-2">
          {rank <= 3 && (
            <span className={`w-5 h-5 rounded-full text-[10px] font-bold text-white flex items-center justify-center ${rankColors[rank - 1] || 'bg-stone-400'}`}>
              {rank}
            </span>
          )}
          <span className="font-semibold text-stone-700 text-sm group-hover:text-amber-600 transition-colors">{name}</span>
        </div>
        <div className="text-right">
          <span className="font-bold text-stone-800">{formatCurrency(revenue)}</span>
          <span className="text-[10px] text-emerald-600 ml-2 font-medium">+{formatCurrency(profit)}</span>
        </div>
      </div>
      <div className="h-2 bg-stone-100 rounded-full overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-sky-400 to-indigo-500 rounded-full transition-all duration-500 group-hover:from-amber-400 group-hover:to-orange-500 shadow-sm"
          style={{ width: `${width}%` }}
        />
      </div>
    </div>
  );
};

// Financial Health Jar Card
const JarCard: React.FC<{
  name: string;
  balance: number;
  totalBalance: number;
  colorHex: string;
}> = ({ name, balance, totalBalance, colorHex }) => {
  const percentage = totalBalance > 0 ? (balance / totalBalance) * 100 : 0;

  return (
    <div className="bg-white rounded-xl p-4 text-center border border-amber-100 hover:shadow-md transition-all group">
      <p className="text-xs text-stone-500 mb-1 truncate">{name}</p>
      <p className="text-lg font-bold tabular-nums text-stone-800">{formatCurrency(balance)}</p>
      <div className="mt-2 h-1.5 bg-stone-100 rounded-full overflow-hidden">
        <div
          className="h-full transition-all rounded-full"
          style={{ width: `${percentage}%`, backgroundColor: colorHex }}
        />
      </div>
      <p className="text-xs tabular-nums text-stone-400 mt-1">{percentage.toFixed(0)}%</p>
    </div>
  );
};

// ============================================================
// Main Dashboard Component
// ============================================================
const Dashboard: React.FC<DashboardProps> = ({ onNavigate }) => {
  // 🛡️ Rule #4: Selective Zustand subscriptions
  const products = useStore((state) => state.products);
  const ingredients = useStore((state) => state.ingredients);
  const markets = useStore((state) => state.markets);
  const productSales = useStore((state) => state.productSales);
  const goals = useStore((state) => state.goals);
  const jars = useStore((state) => state.jars);
  const dailyInventory = useStore((state) => state.dailyInventory);
  const unallocatedProfits = useStore((state) => state.unallocatedProfits);
  const purchaseOrders = useStore((state) => state.purchaseOrders);
  const stockLogs = useStore((state) => state.stockLogs);
  const debtConfig = useStore((state) => state.debtConfig); // New Debt Config
  const specialOrders = useStore((state) => state.specialOrders); // 🆕 Added specialOrders for Action Center

  const [isGoalModalOpen, setIsGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<any>(null);
  const [showLowStock, setShowLowStock] = useState(false);
  const globalDateFilter = useStore((state) => state.globalDateFilter);
  const setGlobalDateFilter = useStore((state) => state.setGlobalDateFilter);

  const dateRange = useMemo(() => ({
    from: new Date(`${globalDateFilter.fromDate}T00:00:00`),
    to: new Date(`${globalDateFilter.toDate}T23:59:59`),
    label: globalDateFilter.label
  }), [globalDateFilter]);

  const [selectedMarket, setSelectedMarket] = useState<string>('all');

  // Tab navigation
  const [activeTab, setActiveTab] = useState<'overview' | 'markets' | 'comparison'>('overview');
  const [selectedMarketForDetail, setSelectedMarketForDetail] = useState<string | null>(null);
  const [comparisonMarketId, setComparisonMarketId] = useState<string | undefined>(undefined);

  const greeting = getGreeting();
  const todayStr = new Date().toISOString().split('T')[0];

  const applyQuickDate = (preset: string) => {
    const today = new Date();
    let from: Date, to: Date, label: string;
    switch (preset) {
      case 'today': from = to = startOfDay(today); label = 'วันนี้'; break;
      case 'yesterday': const y = new Date(today); y.setDate(y.getDate() - 1); from = to = startOfDay(y); label = 'เมื่อวาน'; break;
      case 'week': from = startOfWeek(today, { weekStartsOn: 1 }); to = endOfDay(today); label = 'สัปดาห์นี้'; break;
      case 'month': from = startOfMonth(today); to = endOfMonth(today); label = 'เดือนนี้'; break;
      default: return;
    }
    setGlobalDateFilter({
      preset,
      fromDate: format(from, 'yyyy-MM-dd'),
      toDate: format(to, 'yyyy-MM-dd'),
      label
    });
  };

  // FILTER SALES DATA
  const filteredSales = useMemo(() => productSales.filter(sale => {
    const matchDate = sale.saleDate >= dateRange.from.toISOString().split('T')[0] && sale.saleDate <= dateRange.to.toISOString().split('T')[0];
    const matchMarket = selectedMarket === 'all' || sale.marketId === selectedMarket;
    return matchDate && matchMarket;
  }), [productSales, dateRange, selectedMarket]);

  // KEY METRICS WITH YESTERDAY COMPARISON
  const { metrics, yesterdayMetrics, trends } = useMemo(() => {
    const revenue = filteredSales.reduce((sum, s) => sum + s.totalRevenue, 0);
    const cost = filteredSales.reduce((sum, s) => sum + s.totalCost, 0);
    const profit = filteredSales.reduce((sum, s) => sum + s.grossProfit, 0);
    const sold = filteredSales.reduce((sum, s) => sum + s.quantitySold, 0);
    const days = differenceInDays(dateRange.to, dateRange.from) || 1;
    const currentMetrics = { revenue, cost, profit, sold, margin: revenue > 0 ? (profit / revenue) * 100 : 0, perDay: revenue / days };

    // Calculate yesterday for comparison
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = yesterday.toISOString().split('T')[0];
    const yesterdaySales = productSales.filter(s => s.saleDate === yesterdayStr);
    const yRevenue = yesterdaySales.reduce((sum, s) => sum + s.totalRevenue, 0);
    const yProfit = yesterdaySales.reduce((sum, s) => sum + s.grossProfit, 0);
    const ySold = yesterdaySales.reduce((sum, s) => sum + s.quantitySold, 0);
    const yesterdayData = { revenue: yRevenue, profit: yProfit, sold: ySold };

    // Calculate trends (only for 'today' filter)
    const calcTrend = (current: number, previous: number) => {
      if (previous === 0) return current > 0 ? 100 : 0;
      return ((current - previous) / previous) * 100;
    };
    const showTrend = dateRange.label === 'วันนี้';
    const trendData = showTrend ? {
      revenue: calcTrend(revenue, yRevenue),
      profit: calcTrend(profit, yProfit),
      sold: calcTrend(sold, ySold)
    } : { revenue: 0, profit: 0, sold: 0 };

    return { metrics: currentMetrics, yesterdayMetrics: yesterdayData, trends: trendData };
  }, [filteredSales, dateRange, productSales]);

  // 7-DAY TREND DATA
  const sevenDayTrend = useMemo(() => {
    const data: { date: string; revenue: number; profit: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const date = subDays(new Date(), i);
      const dateStr = format(date, 'yyyy-MM-dd');
      const daySales = productSales.filter(s => s.saleDate === dateStr);
      data.push({
        date: dateStr,
        revenue: daySales.reduce((sum, s) => sum + s.totalRevenue, 0),
        profit: daySales.reduce((sum, s) => sum + s.grossProfit, 0)
      });
    }
    return data;
  }, [productSales]);

  // JARS SUMMARY
  const totalBalance = useMemo(() => jars.reduce((sum, j) => sum + j.balance, 0), [jars]);
  const unallocatedTotal = useMemo(() => unallocatedProfits.reduce((sum, p) => sum + p.amount, 0), [unallocatedProfits]);

  // PENDING PURCHASE ORDERS
  const pendingPOs = useMemo(() =>
    purchaseOrders.filter(po => po.status === 'PENDING').length
    , [purchaseOrders]);

  // RECENT STOCK MOVEMENTS (last 5)
  const recentStockMovements = useMemo(() =>
    stockLogs
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, 5)
      .map(log => {
        const ing = ingredients.find(i => i.id === log.ingredientId);
        return { ...log, ingredientName: ing?.name || 'Unknown', unit: ing?.unit || '' };
      })
    , [stockLogs, ingredients]);

  // TODAY'S INVENTORY - Sell-Through & Waste
  const todayInventory = useMemo(() => dailyInventory.filter(d => d.businessDate === todayStr), [dailyInventory, todayStr]);
  const productionStats = useMemo(() => {
    const produced = todayInventory.reduce((sum, d) => sum + d.producedQty, 0);
    const toShop = todayInventory.reduce((sum, d) => sum + d.toShopQty, 0);
    const sold = todayInventory.reduce((sum, d) => sum + d.soldQty, 0);
    const waste = todayInventory.reduce((sum, d) => sum + (d.wasteQty || 0), 0);
    const sellThrough = toShop > 0 ? (sold / toShop) * 100 : 0;
    const wasteRate = produced > 0 ? (waste / produced) * 100 : 0;

    // Calculate waste cost
    let wasteCost = 0;
    todayInventory.forEach(record => {
      const product = products.find(p => p.id === record.productId);
      if (product && record.wasteQty) {
        let unitCost = product.cost;
        if (record.variantId && product.variants) {
          const variant = product.variants.find(v => v.id === record.variantId);
          if (variant?.cost) unitCost = variant.cost;
        }
        wasteCost += (record.wasteQty || 0) * unitCost;
      }
    });

    return { produced, toShop, sold, waste, sellThrough, wasteRate, wasteCost };
  }, [todayInventory, products]);

  // LOW STOCK ITEMS
  const lowStockItems = useMemo(() =>
    ingredients.filter(ing => ing.currentStock <= (ing.minStock || 10))
      .sort((a, b) => (a.currentStock / (a.minStock || 10)) - (b.currentStock / (b.minStock || 10)))
    , [ingredients]);

  // TOP PRODUCTS
  const topProducts = useMemo(() => {
    const map: Record<string, { name: string; revenue: number; profit: number; sold: number }> = {};
    filteredSales.forEach(s => {
      const key = s.variantId || s.productId;
      const name = s.variantName ? `${s.productName} - ${s.variantName}` : s.productName;
      if (!map[key]) map[key] = { name, revenue: 0, profit: 0, sold: 0 };
      map[key].revenue += s.totalRevenue;
      map[key].profit += s.grossProfit;
      map[key].sold += s.quantitySold;
    });
    return Object.values(map).sort((a, b) => b.profit - a.profit).slice(0, 5);
  }, [filteredSales]);

  // MARKET PERFORMANCE
  const marketPerformance = useMemo(() => {
    const map: Record<string, { id: string; name: string; revenue: number; profit: number }> = {};
    filteredSales.forEach(s => {
      if (!map[s.marketId]) map[s.marketId] = { id: s.marketId, name: s.marketName, revenue: 0, profit: 0 };
      map[s.marketId].revenue += s.totalRevenue;
      map[s.marketId].profit += s.grossProfit;
    });
    return Object.values(map).sort((a, b) => b.revenue - a.revenue);
  }, [filteredSales]);

  const maxMarketRevenue = useMemo(() =>
    Math.max(...marketPerformance.map(m => m.revenue), 1)
    , [marketPerformance]);

  // SMART INSIGHTS
  const insights = useMemo(() => {
    const alerts: { type: 'success' | 'warning' | 'info'; message: string }[] = [];

    // Sell-through insight
    if (productionStats.sellThrough >= 90) {
      alerts.push({ type: 'success', message: `ขายได้ ${productionStats.sellThrough.toFixed(0)}% แล้ว! เกือบหมดสต็อก 🎉` });
    } else if (productionStats.sellThrough < 50 && productionStats.toShop > 0) {
      alerts.push({ type: 'warning', message: `ขายได้แค่ ${productionStats.sellThrough.toFixed(0)}% - อาจผลิตเยอะไป` });
    }

    // Waste insight
    if (productionStats.wasteRate > 10) {
      alerts.push({ type: 'warning', message: `ของเสียสูง ${productionStats.wasteRate.toFixed(0)}% (${formatCurrency(productionStats.wasteCost)})` });
    }

    // Profit insight
    if (metrics.margin > 40) {
      alerts.push({ type: 'success', message: `Profit Margin ดีมาก ${metrics.margin.toFixed(0)}%` });
    }

    // Unallocated profit
    if (unallocatedTotal > 0) {
      alerts.push({ type: 'info', message: `มีกำไรรอจัดสรร ${formatCurrency(unallocatedTotal)}` });
    }

    // Pending Snack Box / Special Orders (Action Center)
    const todayOrders = specialOrders.filter(o => o.deliveryDate === todayStr && (o.status === 'pending' || o.status === 'confirmed' || o.status === 'producing'));
    if (todayOrders.length > 0) {
      alerts.push({ type: 'warning', message: `วันนี้มี ${todayOrders.length} ออเดอร์พิเศษที่ต้องเตรียมส่ง!` });
    }

    return alerts.slice(0, MAX_INSIGHTS);
  }, [productionStats, metrics, unallocatedTotal, lowStockItems, specialOrders, todayStr]);

  const activeJars = useMemo(() => jars.filter((j) => j.isActive !== false), [jars]);

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-20 md:pb-12">
      {/* ═══════════════════════════════════════════════════════════════
          🎨 WARM CAFE HEADER - Clean & Minimal
         ═══════════════════════════════════════════════════════════════ */}
      <div className="relative rounded-3xl bg-gradient-to-br from-amber-50 via-orange-50 to-yellow-50 border border-amber-100 p-6 sm:p-8 z-20">
        {/* Subtle decorative elements */}
        <div className="absolute inset-0 overflow-hidden rounded-3xl pointer-events-none z-0">
            <div className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-br from-amber-200/30 to-transparent rounded-full -translate-y-1/2 translate-x-1/2 blur-3xl" />
            <div className="absolute bottom-0 left-0 w-48 h-48 bg-gradient-to-tr from-orange-200/20 to-transparent rounded-full translate-y-1/2 -translate-x-1/2 blur-2xl" />
        </div>

        <div className="relative z-10">
          {/* Greeting */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 bg-gradient-to-br from-amber-400 to-orange-500 rounded-2xl flex items-center justify-center shadow-lg shadow-amber-200/50">
                <Activity size={28} className="text-white" />
              </div>
              <div>
                <div className="flex items-center gap-2 text-amber-600 mb-1">
                  {greeting.icon}
                  <span className="text-sm font-medium">{greeting.text}</span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-bold text-stone-800 flex items-center gap-2">
                  Business Command Center
                  <Sparkles className="text-amber-500" size={20} />
                </h1>
              </div>
            </div>

            {/* Date in header */}
            <div className="text-right">
              <p className="text-sm text-stone-500">
                {new Date().toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
              </p>
            </div>
          </div>

          {/* Quick Date Filters - Clean pills */}
          <div className="flex flex-wrap gap-2">
            {[
              { key: 'today', label: 'วันนี้', check: 'วันนี้' },
              { key: 'yesterday', label: 'เมื่อวาน', check: 'เมื่อวาน' },
              { key: 'week', label: 'สัปดาห์', check: 'สัปดาห์นี้' },
              { key: 'month', label: 'เดือนนี้', check: 'เดือนนี้' }
            ].map(({ key, label, check }) => (
              <AnimatedButton
                key={key}
                onClick={() => applyQuickDate(key)}
                variant={dateRange.label === check ? 'primary' : 'outline'}
                className="min-h-[44px]"
                glow={dateRange.label === check}
              >
                {label}
              </AnimatedButton>
            ))}

            {/* Market Filter */}
            {markets.length > 1 && (
              <div className="min-w-[140px]">
                <AnimatedSelect
                  value={selectedMarket}
                  onChange={(val) => setSelectedMarket(val)}
                  icon={Store}
                  options={[
                    { value: 'all', label: '🏪 ทุกตลาด' },
                    ...markets.map(m => ({ value: m.id, label: m.name }))
                  ]}
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 🏪 MARKET DETAIL PAGE MODE (FULL SCREEN OVERLAY) */}
      {selectedMarketForDetail ? (
        <EnhancedMarketDetailView
          marketId={selectedMarketForDetail}
          marketName={markets.find(m => m.id === selectedMarketForDetail)?.name || ''}
          sales={productSales}
          totalRevenue={productSales.filter(s => s.saleDate >= format(dateRange.from, 'yyyy-MM-dd') && s.saleDate <= format(dateRange.to, 'yyyy-MM-dd')).reduce((sum, s) => sum + s.totalRevenue, 0)}
          fromDate={format(dateRange.from, 'yyyy-MM-dd')}
          toDate={format(dateRange.to, 'yyyy-MM-dd')}
          onClose={() => setSelectedMarketForDetail(null)}
          isModal={false}
        />
      ) : (
        <div className="space-y-6">
          {/* 🚨 ACTION CENTER - Unified Urgent Tasks */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* Quick Summary Banner (Takes up full/most width based on grid) */}
            <div className="lg:col-span-1">
              <QuickSummaryBanner
                todayRevenue={metrics.revenue}
                yesterdayRevenue={yesterdayMetrics.revenue}
                todayProfit={metrics.profit}
                yesterdayProfit={yesterdayMetrics.profit}
                sellThrough={productionStats.sellThrough}
              />
            </div>

            {/* Snack Box / Special Orders Alert */}
            <div className={`p-4 rounded-2xl border transition-all ${specialOrders.filter(o => o.deliveryDate === todayStr && (o.status === 'pending' || o.status === 'confirmed' || o.status === 'producing')).length > 0
              ? 'bg-amber-50 border-amber-200'
              : 'bg-white border-stone-100'
              }`}>
              <div className="flex items-start gap-4">
                <div className={`p-3 rounded-xl ${specialOrders.filter(o => o.deliveryDate === todayStr && (o.status === 'pending' || o.status === 'confirmed' || o.status === 'producing')).length > 0
                  ? 'bg-amber-100 text-amber-600'
                  : 'bg-stone-50 text-stone-400'
                  }`}>
                  <Package size={24} />
                </div>
                <div className="flex-1">
                  <h4 className="font-bold text-stone-800 text-sm mb-1">ออเดอร์พิเศษวันนี้</h4>
                  <p className="text-xs text-stone-500 mb-2">
                    {specialOrders.filter(o => o.deliveryDate === todayStr && (o.status === 'pending' || o.status === 'confirmed' || o.status === 'producing')).length} ออเดอร์ที่ต้องจัดส่ง
                  </p>
                  <button
                    onClick={() => onNavigate?.('promotion')}
                    className="text-xs font-medium text-amber-600 hover:text-amber-700 flex items-center gap-1 min-h-[44px] px-2 -ml-2 rounded-lg hover:bg-amber-100/50"
                  >
                    ดูรายละเอียด <ArrowRight size={14} />
                  </button>
                </div>
              </div>
            </div>

            {/* Low Stock Alert */}
            <div className={`p-4 rounded-2xl border transition-all ${lowStockItems.length > 0
              ? 'bg-rose-50 border-rose-200'
              : 'bg-white border-stone-100'
              }`}>
              <div className="flex items-start gap-4">
                <div className={`p-3 rounded-xl ${lowStockItems.length > 0
                  ? 'bg-rose-100 text-rose-600'
                  : 'bg-stone-50 text-stone-400'
                  }`}>
                  <AlertOctagon size={24} />
                </div>
                <div className="flex-1">
                  <h4 className="font-bold text-stone-800 text-sm mb-1">สต็อกเตือนใกล้หมด</h4>
                  <p className="text-xs text-stone-500 mb-2">
                    {lowStockItems.length} วัตถุดิบวิกฤต
                  </p>
                  <button
                    onClick={() => onNavigate?.('inventory')}
                    className="text-xs font-medium text-rose-600 hover:text-rose-700 flex items-center gap-1 min-h-[44px] px-2 -ml-2 rounded-lg hover:bg-rose-100/50"
                  >
                    สั่งซื้อทันที <ArrowRight size={14} />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* 📊 KEY METRICS + 7-DAY TREND */}
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
            {/* Metrics - 3 columns on large screens */}
            <div className="lg:col-span-3 grid grid-cols-2 md:grid-cols-4 gap-4">
              <StatCard
                label="💰 รายรับรวม"
                value={formatCurrency(metrics.revenue)}
                subValue={`${formatCurrency(metrics.perDay)}/วัน`}
                icon={<DollarSign size={20} className="text-sky-600" />}
                color="bg-sky-100"
                trend={trends.revenue !== 0 ? { value: trends.revenue, label: 'vs เมื่อวาน' } : undefined}
              />
              <StatCard
                label="📈 กำไรสุทธิ"
                value={formatCurrency(metrics.profit)}
                subValue={`Margin ${metrics.margin.toFixed(0)}%`}
                icon={<TrendingUp size={20} className="text-emerald-600" />}
                color="bg-emerald-100"
                trend={trends.profit !== 0 ? { value: trends.profit, label: 'vs เมื่อวาน' } : undefined}
                highlight={metrics.margin > 30}
              />
              <StatCard
                label="📦 ขายได้"
                value={`${metrics.sold} ชิ้น`}
                icon={<ShoppingBag size={20} className="text-violet-600" />}
                color="bg-violet-100"
                trend={trends.sold !== 0 ? { value: trends.sold, label: 'vs เมื่อวาน' } : undefined}
              />
              <StatCard
                label="🏦 ยอดเงินรวม"
                value={formatCurrency(totalBalance)}
                subValue={unallocatedTotal > 0 ? `รอจัดสรร ${formatCurrency(unallocatedTotal)}` : undefined}
                icon={<Wallet size={20} className="text-amber-600" />}
                color="bg-amber-100"
              />
            </div>

            {/* 7-Day Trend Chart */}
            <div className="lg:col-span-1">
              <MiniTrendChart data={sevenDayTrend} height={80} />
            </div>
          </div>

          {/* 🧠 SMART INSIGHTS - Clean Alerts */}
          {insights.length > 0 && (
            <div className="space-y-2">
              <SectionHeader title="Smart Insights" icon={<Lightbulb className="text-amber-500" size={20} />} />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {insights.map((alert, i) => (
                  <InsightAlert key={i} type={alert.type} message={alert.message} />
                ))}
              </div>
            </div>
          )}

          {/* ═══════════════════════════════════════════════════════════════
              🚀 QUICK ACTIONS PANEL (Control Center)
             ═══════════════════════════════════════════════════════════════ */}
          <div>
            <SectionHeader title="แผงควบคุมสั่งการด่วน" icon={<Zap className="text-amber-500" size={20} />} />
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
              <button
                onClick={() => onNavigate?.('sales')}
                className="group flex flex-col items-center justify-center p-4 bg-white rounded-2xl border border-stone-100 hover:border-emerald-200 hover:bg-emerald-50 transition-all duration-300 shadow-sm hover:shadow-md"
              >
                <div className="w-12 h-12 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center mb-3 group-hover:scale-110 group-hover:bg-emerald-500 group-hover:text-white transition-all">
                  <Receipt size={24} />
                </div>
                <span className="font-bold text-stone-700 text-sm">รับเงิน/ขายหน้าร้าน</span>
              </button>

              <button
                onClick={() => onNavigate?.('financials')}
                className="group flex flex-col items-center justify-center p-4 bg-white rounded-2xl border border-stone-100 hover:border-rose-200 hover:bg-rose-50 transition-all duration-300 shadow-sm hover:shadow-md"
              >
                <div className="w-12 h-12 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center mb-3 group-hover:scale-110 group-hover:bg-rose-500 group-hover:text-white transition-all">
                  <Minus size={24} />
                </div>
                <span className="font-bold text-stone-700 text-sm">บันทึกรายจ่ายด่วน</span>
              </button>

              <button
                onClick={() => onNavigate?.('production')}
                className="group flex flex-col items-center justify-center p-4 bg-white rounded-2xl border border-stone-100 hover:border-sky-200 hover:bg-sky-50 transition-all duration-300 shadow-sm hover:shadow-md"
              >
                <div className="w-12 h-12 rounded-xl bg-sky-100 text-sky-600 flex items-center justify-center mb-3 group-hover:scale-110 group-hover:bg-sky-500 group-hover:text-white transition-all">
                  <ChefHat size={24} />
                </div>
                <span className="font-bold text-stone-700 text-sm">บันทึกผลผลิต</span>
              </button>

              <button
                onClick={() => onNavigate?.('salesreport')}
                className="group flex flex-col items-center justify-center p-4 bg-white rounded-2xl border border-stone-100 hover:border-violet-200 hover:bg-violet-50 transition-all duration-300 shadow-sm hover:shadow-md"
              >
                <div className="w-12 h-12 rounded-xl bg-violet-100 text-violet-600 flex items-center justify-center mb-3 group-hover:scale-110 group-hover:bg-violet-500 group-hover:text-white transition-all">
                  <PieChart size={24} />
                </div>
                <span className="font-bold text-stone-700 text-sm">ดูรายงานวันนี้</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* ═══════════════════════════════════════════════════════════════
                👩‍🍳 PRODUCTION LIVE-FEED (Today's Plan)
               ═══════════════════════════════════════════════════════════════ */}
            <div className="bg-white rounded-2xl p-5 border border-stone-100 shadow-sm flex flex-col">
              <SectionHeader
                title="สถานะการผลิตวันนี้"
                icon={<Activity className="text-sky-500" size={20} />}
                action={{ label: 'จัดการเมนูสต็อก', onClick: () => onNavigate?.('menustock') }}
              />

              <div className="flex-1 flex flex-col justify-center">
                <div className="flex items-center gap-6 mb-6">
                  <ProgressRing
                    value={productionStats.produced > 0 ? (productionStats.produced / Math.max(productionStats.toShop, 1)) * 100 : 0}
                    color="#0ea5e9"
                  />
                  <div className="flex-1 space-y-2">
                    <div className="flex justify-between text-sm">
                      <span className="text-stone-500">ผลิตเสร็จแล้ว</span>
                      <span className="font-bold text-sky-600">{productionStats.produced} ชิ้น</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-stone-500">วางขายหน้าร้าน</span>
                      <span className="font-bold text-stone-700">{productionStats.toShop} ชิ้น</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-stone-500">ของเสียวันนี้</span>
                      <span className="font-bold text-rose-600">{productionStats.waste} ชิ้น</span>
                    </div>
                  </div>
                </div>

                {todayInventory.length > 0 ? (
                  <div className="bg-sky-50 rounded-xl p-4 border border-sky-100">
                    <h4 className="font-bold text-sky-800 text-sm mb-2 flex items-center gap-2">
                      <Flame size={16} className="text-orange-500" />
                      รายการกำลังผลิต/ขายดีสุด
                    </h4>
                    <div className="space-y-2">
                      {todayInventory.slice(0, 3).map((item, i) => (
                        <div key={item.id} className="flex items-center justify-between text-sm">
                          <span className="text-stone-700 truncate">{products.find(p => p.id === item.productId)?.name || 'Product'}</span>
                          <span className="font-medium text-emerald-600">{item.soldQty} / {item.toShopQty}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-6 bg-stone-50 rounded-xl text-stone-400 text-sm">
                    ยังไม่มีการบันทึกการผลิตสำหรับวันนี้
                  </div>
                )}
              </div>
            </div>

            {/* ═══════════════════════════════════════════════════════════════
                💲 LIVE FINANCIAL PULSE
               ═══════════════════════════════════════════════════════════════ */}
            <div className="bg-white rounded-2xl p-5 border border-stone-100 shadow-sm flex flex-col">
              <SectionHeader
                title="ชีพจรการเงิน"
                icon={<DollarSign className="text-emerald-500" size={20} />}
              />

              <div className="grid grid-cols-2 gap-4 mb-6">
                <div className="bg-emerald-50 rounded-xl p-4 border border-emerald-100">
                  <p className="text-xs text-stone-500 mb-1">รายรับรวม</p>
                  <p className="text-2xl font-bold text-emerald-700">{formatCurrency(metrics.revenue)}</p>
                  <p className={`text-xs mt-1 ${trends.revenue >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {trends.revenue >= 0 ? '+' : ''}{trends.revenue.toFixed(1)}% vs เมื่อวาน
                  </p>
                </div>
                <div className="bg-emerald-50/50 rounded-xl p-4 border border-emerald-100/50">
                  <p className="text-xs text-stone-500 mb-1">กำไรสุทธิ</p>
                  <p className="text-2xl font-bold text-emerald-600">{formatCurrency(metrics.profit)}</p>
                  <p className="text-xs mt-1 text-emerald-600">Margin {metrics.margin.toFixed(0)}%</p>
                </div>
              </div>

              <div className="space-y-4">
                {/* Unallocated Profit Alert */}
                {unallocatedTotal > 0 && (
                  <div className="flex items-center justify-between bg-amber-50 p-3 rounded-xl border border-amber-200">
                    <div className="flex items-center gap-3">
                      <Wallet className="text-amber-500" size={20} />
                      <div>
                        <p className="font-bold text-amber-800 text-sm">กำไรพร้อมจัดสรร!</p>
                        <p className="text-xs text-amber-700">{formatCurrency(unallocatedTotal)}</p>
                      </div>
                    </div>
                    <button
                      onClick={() => onNavigate?.('financials')}
                      className="px-3 py-1.5 bg-amber-500 text-white text-xs font-bold rounded-lg shadow-sm hover:bg-amber-600 transition"
                    >
                      จัดเข้าโถ
                    </button>
                  </div>
                )}

                {/* Sell-Through Indicator */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-medium text-stone-500">อัตราการขายออก (Sell-Through)</span>
                    <span className={`text-xs font-bold ${productionStats.sellThrough >= 80 ? 'text-emerald-600' : productionStats.sellThrough >= 50 ? 'text-amber-600' : 'text-rose-600'}`}>
                      {productionStats.sellThrough.toFixed(1)}%
                    </span>
                  </div>
                  <div className="h-2 w-full bg-stone-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-1000 ${productionStats.sellThrough >= 80 ? 'bg-emerald-500' : productionStats.sellThrough >= 50 ? 'bg-amber-500' : 'bg-rose-500'}`}
                      style={{ width: `${Math.min(productionStats.sellThrough, 100)}%` }}
                    />
                  </div>
                </div>

                {/* 7-Day Trend Miniature */}
                <div className="mt-4 border-t border-stone-100 pt-4">
                  <MiniTrendChart data={sevenDayTrend} height={50} />
                </div>
              </div>
            </div>
          </div>

          {/* 🛡️ DEBT PROGRESS WIDGET */}
          <DebtProgressWidget config={debtConfig} />

          {/* 🏦 FINANCIAL JARS */}
          <div className="bg-gradient-to-br from-amber-50 to-orange-50 rounded-2xl p-5 border border-amber-100">
            <SectionHeader
              title="สุขภาพการเงิน"
              icon={<Wallet className="text-amber-600" size={20} />}
              action={{ label: 'จัดการโถ', onClick: () => onNavigate?.('jars') }}
            />
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
              {activeJars.map((jar) => (
                <JarCard
                  key={jar.id}
                  name={getJarDisplayName(jar)}
                  balance={jar.balance}
                  totalBalance={totalBalance}
                  colorHex={getJarColorToken(jar.color || jar.id).hex}
                />
              ))}
            </div>
          </div>

          {/* 📈 INSIGHTS GRID - 2 Columns */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* TOP PRODUCTS */}
            <div className="bg-white rounded-2xl p-5 border border-stone-100 shadow-sm">
              <SectionHeader
                title="Top 5 สินค้าทำกำไร"
                icon={<Award className="text-amber-500" size={20} />}
                action={{ label: 'ดูท้ังหมด', onClick: () => onNavigate?.('salesreport') }}
              />
              {topProducts.length > 0 ? (
                <div className="space-y-3">
                  {topProducts.map((p, i) => (
                    <div key={i} className="flex items-center justify-between p-3 bg-stone-50 rounded-xl hover:bg-stone-100 transition-colors">
                      <div className="flex items-center gap-3">
                        <span className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm ${i === 0 ? 'bg-amber-100 text-amber-700' : i === 1 ? 'bg-stone-200 text-stone-600' : i === 2 ? 'bg-orange-100 text-orange-700' : 'bg-stone-100 text-stone-500'}`}>
                          {i + 1}
                        </span>
                        <div>
                          <p className="font-medium text-stone-700 text-sm">{p.name}</p>
                          <p className="text-xs text-stone-400">{p.sold} ชิ้น</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-emerald-600">{formatCurrency(p.profit)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-center py-8 text-stone-400">ไม่มีข้อมูล</p>
              )}
            </div>

            {/* MARKET PERFORMANCE - Bar Chart Style */}
            <div className="bg-white rounded-2xl p-5 border border-stone-100 shadow-sm">
              <SectionHeader
                title="เปรียบเทียบตลาด"
                icon={<Store className="text-sky-500" size={20} />}
                action={{ label: 'ดูละเอียด', onClick: () => onNavigate?.('salesreport') }}
              />
              {marketPerformance.length > 0 ? (
                <div className="space-y-4">
                  {marketPerformance.map((m, i) => (
                    <MarketBar
                      key={i}
                      marketId={m.id}
                      name={m.name}
                      revenue={m.revenue}
                      profit={m.profit}
                      maxRevenue={maxMarketRevenue}
                      rank={i + 1}
                      onClick={(id) => setSelectedMarketForDetail(id)}
                    />
                  ))}
                </div>
              ) : (
                <p className="text-center py-8 text-stone-400">ไม่มีข้อมูล</p>
              )}
            </div>
          </div>

          {/* 🎯 GOALS SECTION */}
          {goals.length > 0 && (
            <div>
              <SectionHeader title="เป้าหมายทางการเงิน" icon={<Target className="text-amber-600" size={20} />} />
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {goals.map(goal => (
                  <GoalCard key={goal.id} goal={goal} onEdit={() => { setEditingGoal(goal); setIsGoalModalOpen(true); }} />
                ))}
              </div>
            </div>
          )}

          <GoalModal
            isOpen={isGoalModalOpen}
            onClose={() => { setIsGoalModalOpen(false); setEditingGoal(null); }}
            jarId={editingGoal?.jarId || activeJars[0]?.id || 'Working'}
            editGoal={editingGoal}
          />
        </div>
      )}
    </div>
  );
};

export default Dashboard;
