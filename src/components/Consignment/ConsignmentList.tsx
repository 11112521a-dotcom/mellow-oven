import React, { useState, useEffect } from 'react';
import { useStore } from '../../store';
import { Store, Plus, Search, Check, Package, MapPin, Phone, Truck, Clock, AlertCircle, BarChart3, ChevronRight, Printer, Filter } from 'lucide-react';
import { ConsignmentOrderStatus, ConsignmentOrder } from '../../../types';
import { AnimatedSelect } from '@/src/components/ui/AnimatedSelect';
import { CreateConsignmentModal } from './CreateConsignmentModal';
import { ConsignmentSettleModal } from './ConsignmentSettleModal';
import { ExternalShopsManagerModal } from './ExternalShopsManagerModal';
import { ConsignmentDashboard } from './ConsignmentDashboard';
import { ConsignmentPendingStock } from './ConsignmentPendingStock';
import { ConsignmentDetailsModal } from './ConsignmentDetailsModal';
import { ConsignmentThermalReceipt } from './ConsignmentThermalReceipt';

export interface PendingCarryOverItem {
    id: string;
    name: string;
    price: number;
    amount: number;
}

const statusConfig: Record<ConsignmentOrderStatus, { label: string; color: string; icon: React.ReactNode }> = {
    pending: { label: 'รอส่ง', color: 'bg-yellow-50 text-yellow-700 border-yellow-100', icon: <Clock className="w-3.5 h-3.5" /> },
    shipped: { label: 'ส่งแล้ว', color: 'bg-blue-50 text-blue-700 border-blue-100', icon: <Truck className="w-3.5 h-3.5" /> },
    settled: { label: 'เคลียร์ยอดแล้ว', color: 'bg-emerald-50 text-emerald-700 border-emerald-100', icon: <Check className="w-3.5 h-3.5" /> },
    cancelled: { label: 'ยกเลิก', color: 'bg-rose-50 text-rose-700 border-rose-100', icon: <AlertCircle className="w-3.5 h-3.5" /> }
};

const formatDateSafe = (dateVal: string | Date | number | null | undefined) => {
    if (!dateVal) return '-';
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return '-';
    return d.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
};

export const ConsignmentList: React.FC = () => {
    const { consignmentOrders, isLoadingConsignments, fetchConsignmentOrders, fetchExternalShops, updateConsignmentOrderStatus, externalShops } = useStore();
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState<ConsignmentOrderStatus | 'all'>('all');
    const [shopFilter, setShopFilter] = useState<string>('all');
    const [activeTab, setActiveTab] = useState<'dashboard' | 'bills' | 'shops' | 'stock' | 'create' | 'settle' | 'details'>('dashboard');
    
    const [createModalInitialData, setCreateModalInitialData] = useState<{ shopId: string; items: PendingCarryOverItem[] } | null>(null);
    const [settleOrder, setSettleOrder] = useState<ConsignmentOrder | null>(null);
    const [selectedOrder, setSelectedOrder] = useState<ConsignmentOrder | null>(null);
    const [printReceiptOrder, setPrintReceiptOrder] = useState<ConsignmentOrder | null>(null);

    useEffect(() => {
        fetchConsignmentOrders();
        fetchExternalShops();
    }, []);

    const handleOpenNextDayBill = (shopId: string, items: PendingCarryOverItem[]) => {
        setCreateModalInitialData({ shopId, items });
        setActiveTab('create');
    };

    const handleStartCreate = () => {
        setCreateModalInitialData(null);
        setActiveTab('create');
    };

    const handleStartSettle = (order: ConsignmentOrder) => {
        setSettleOrder(order);
        setActiveTab('settle');
    };

    const handleViewDetails = (order: ConsignmentOrder) => {
        setSelectedOrder(order);
        setActiveTab('details');
    };

    const handleBackToBills = () => {
        setActiveTab('bills');
        setSettleOrder(null);
        setSelectedOrder(null);
        setCreateModalInitialData(null);
    };

    const filteredOrders = consignmentOrders.filter(order => {
        const matchesSearch = order.shopName.toLowerCase().includes(searchTerm.toLowerCase()) || 
                              order.orderNumber.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesStatus = statusFilter === 'all' || order.status === statusFilter;
        const matchesShop = shopFilter === 'all' || order.shopId === shopFilter;
        return matchesSearch && matchesStatus && matchesShop;
    });

    return (
        <div className="space-y-6">
            {/* Tab Navigation */}
            <div className="flex gap-2 sm:gap-6 overflow-x-auto scrollbar-none bg-white/60 backdrop-blur-md p-2 rounded-2xl shadow-sm border border-stone-200">
                {[
                    { id: 'dashboard' as const, label: 'แดชบอร์ด & วิเคราะห์', icon: BarChart3 },
                    { id: 'stock' as const, label: 'สต็อกคงค้าง', icon: Package },
                    { id: 'bills' as const, label: 'บิลฝากขายทั้งหมด', icon: Package },
                    { id: 'shops' as const, label: 'สาขา & ร้านค้า', icon: Store },
                ].map(tab => (
                    <button
                        key={tab.id}
                        onClick={() => {
                            setActiveTab(tab.id);
                            setSettleOrder(null);
                            setSelectedOrder(null);
                        }}
                        className={`py-2 px-4 text-sm font-bold flex items-center gap-2 rounded-xl transition-all min-h-[40px] cursor-pointer ${
                            (activeTab === tab.id || (tab.id === 'bills' && (activeTab === 'create' || activeTab === 'settle' || activeTab === 'details')))
                                ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/20'
                                : 'text-stone-500 hover:bg-stone-100 hover:text-stone-700'
                            }`}
                    >
                        <tab.icon size={16} />
                        <span className="whitespace-nowrap">{tab.label}</span>
                        {tab.id === 'bills' && consignmentOrders.length > 0 && (
                            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                                (activeTab === 'bills' || activeTab === 'create' || activeTab === 'settle' || activeTab === 'details')
                                    ? 'bg-white text-emerald-600' 
                                    : 'bg-stone-200 text-stone-600'
                            }`}>
                                {consignmentOrders.length}
                            </span>
                        )}
                    </button>
                ))}
            </div>

            {/* In-Page Views for Sub-Actions */}
            {activeTab === 'create' && (
                <div className="animate-in fade-in duration-300">
                    <CreateConsignmentModal
                        isModal={false}
                        onClose={handleBackToBills}
                        initialShopId={createModalInitialData?.shopId}
                        initialCarryOverItems={createModalInitialData?.items}
                    />
                </div>
            )}

            {activeTab === 'settle' && settleOrder && (
                <div className="animate-in fade-in duration-300">
                    <ConsignmentSettleModal
                        isModal={false}
                        order={settleOrder}
                        onClose={handleBackToBills}
                    />
                </div>
            )}

            {activeTab === 'details' && selectedOrder && (
                <div className="animate-in fade-in duration-300">
                    <ConsignmentDetailsModal
                        isModal={false}
                        order={selectedOrder}
                        onClose={handleBackToBills}
                        onSettleClick={(ord) => {
                            setSettleOrder(ord);
                            setActiveTab('settle');
                        }}
                    />
                </div>
            )}

            {/* Tab Contents */}
            {activeTab === 'dashboard' && (
                <ConsignmentDashboard />
            )}

            {activeTab === 'stock' && (
                <ConsignmentPendingStock onOpenNextDayBill={handleOpenNextDayBill} />
            )}

            {activeTab === 'shops' && (
                <div className="animate-in fade-in duration-300">
                    <ExternalShopsManagerModal isModal={false} />
                </div>
            )}

            {activeTab === 'bills' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                    {/* Header Controls */}
                    <div className="flex flex-col md:flex-row justify-between gap-4">
                        <div className="flex flex-col sm:flex-row gap-3 flex-grow md:max-w-3xl items-center">
                            <div className="relative flex-grow w-full">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400" />
                                <input
                                    type="text"
                                    placeholder="ค้นหาชื่อร้าน หรือ เลขที่บิล..."
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    className="w-full pl-9 pr-4 py-2.5 border border-stone-200 rounded-xl focus:ring-2 focus:ring-emerald-300 focus:border-emerald-400 focus:outline-none text-sm bg-white shadow-sm hover:border-emerald-300 transition-colors"
                                />
                            </div>

                            {/* Shop Filter - AnimatedSelect */}
                            <div className="w-full sm:w-52">
                                <AnimatedSelect
                                    value={shopFilter}
                                    onChange={setShopFilter}
                                    options={[
                                        { value: 'all', label: 'ทุกสาขา / ร้านค้า' },
                                        ...externalShops.map(s => ({ value: s.id, label: s.name }))
                                    ]}
                                    icon={Store}
                                    placeholder="ทุกสาขา / ร้านค้า"
                                />
                            </div>

                            {/* Status Filter - AnimatedSelect */}
                            <div className="w-full sm:w-48">
                                <AnimatedSelect
                                    value={statusFilter}
                                    onChange={(val) => setStatusFilter(val as any)}
                                    options={[
                                        { value: 'all', label: 'ทุกสถานะ' },
                                        { value: 'pending', label: '⏳ รอส่ง (Pending)' },
                                        { value: 'shipped', label: '🚚 ส่งแล้ว (Shipped)' },
                                        { value: 'settled', label: '✅ เคลียร์ยอดแล้ว' },
                                        { value: 'cancelled', label: '❌ ยกเลิก (Cancelled)' }
                                    ]}
                                    icon={Filter}
                                    placeholder="ทุกสถานะ"
                                />
                            </div>
                        </div>
                        <div className="flex gap-2">
                            <button
                                onClick={() => setActiveTab('shops')}
                                className="px-5 py-2.5 bg-stone-100 text-stone-700 font-bold rounded-xl hover:bg-stone-200 transition-colors flex items-center justify-center gap-2 min-h-[44px] flex-1 sm:flex-none text-base md:text-sm cursor-pointer"
                            >
                                <Store className="w-5 h-5 text-stone-500" />
                                จัดการสาขา
                            </button>
                            <button
                                onClick={handleStartCreate}
                                className="px-6 py-2.5 bg-emerald-500 text-white font-bold rounded-xl hover:bg-emerald-600 transition-all shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 min-h-[44px] flex-grow sm:flex-none text-base md:text-sm hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
                            >
                                <Plus className="w-5 h-5" />
                                เปิดบิลฝากขาย
                            </button>
                        </div>
                    </div>

                    {/* Bills Grid */}
                    {isLoadingConsignments ? (
                        <div className="flex justify-center py-20 text-stone-400">
                            <Clock className="w-6 h-6 animate-spin mr-2 text-emerald-500" /> กำลังโหลดข้อมูล...
                        </div>
                    ) : filteredOrders.length === 0 ? (
                        <div className="text-center py-20 bg-white rounded-3xl border border-stone-200/80 shadow-sm">
                            <Store className="w-14 h-14 text-stone-300 mx-auto mb-4" />
                            <p className="text-stone-800 font-bold text-lg">ไม่พบบิลฝากขาย</p>
                            <p className="text-stone-400 text-sm mt-1 font-medium">ลองเปลี่ยนเงื่อนไขค้นหา หรือสร้างบิลใหม่</p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                            {filteredOrders.map(order => (
                                <div 
                                    key={order.id} 
                                    onClick={() => handleViewDetails(order)}
                                    className="bg-white rounded-3xl border border-stone-200/90 p-5 sm:p-6 shadow-[0_4px_24px_-8px_rgba(0,0,0,0.06)] hover:shadow-[0_8px_30px_-6px_rgba(0,0,0,0.1)] transition-all duration-300 flex flex-col justify-between group cursor-pointer gap-4"
                                >
                                    <div>
                                        {/* Card Top: Shop Name & Status Badge */}
                                        <div className="flex justify-between items-start gap-3 mb-4">
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center gap-2">
                                                    <div className="w-7 h-7 bg-stone-100 rounded-lg flex items-center justify-center shrink-0 group-hover:bg-emerald-50 transition-colors">
                                                        <Store size={14} className="text-stone-600 group-hover:text-emerald-600 transition-colors" />
                                                    </div>
                                                    <h3 className="font-black text-base sm:text-lg text-stone-850 truncate tracking-tight group-hover:text-emerald-700 transition-colors">
                                                        {order.shopName}
                                                    </h3>
                                                </div>
                                                <p className="text-[11px] font-bold text-stone-400 mt-1 pl-9 font-mono tracking-wider">{order.orderNumber}</p>
                                            </div>
                                            <span className={`px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1.5 border shrink-0 shadow-2xs ${statusConfig[order.status].color}`}>
                                                {statusConfig[order.status].icon}
                                                {statusConfig[order.status].label}
                                            </span>
                                        </div>

                                        {/* Card Details */}
                                        <div className="space-y-2.5 mb-2 bg-stone-50/70 p-3.5 rounded-2xl border border-stone-150/70">
                                            <div className="flex items-center justify-between text-xs">
                                                <span className="text-stone-400 font-semibold flex items-center gap-1.5">
                                                    <Clock size={13} className="text-stone-400" /> วันที่ส่ง:
                                                </span>
                                                <strong className="text-stone-700 font-bold">{formatDateSafe(order.deliveryDate)}</strong>
                                            </div>
                                            
                                            {order.settleDate && (
                                                <div className="flex items-center justify-between text-xs">
                                                    <span className="text-stone-400 font-semibold flex items-center gap-1.5">
                                                        <Check size={13} className="text-emerald-500" /> เคลียร์ยอด:
                                                    </span>
                                                    <strong className="text-emerald-700 font-bold">{formatDateSafe(order.settleDate)}</strong>
                                                </div>
                                            )}

                                            <div className="flex items-center justify-between text-xs pt-1 border-t border-stone-200/60">
                                                <span className="text-stone-400 font-semibold flex items-center gap-1.5">
                                                    <Package size={13} className="text-stone-400" /> ยอดส่งรวม:
                                                </span>
                                                <span className="bg-amber-50 text-amber-900 border border-amber-200/80 px-2 py-0.5 rounded-lg text-xs font-black">
                                                    {order.totalQuantitySent} ชิ้น
                                                </span>
                                            </div>

                                            {order.status === 'settled' && (
                                                <div className="flex items-center justify-between text-[11px] pt-1.5 border-t border-stone-200/60 text-stone-500 font-medium">
                                                    <span>คืน / เสีย / แจก</span>
                                                    <span className="font-bold text-stone-600">
                                                        {order.totalQuantityReturned} / {order.totalQuantityWaste} / {order.totalQuantityGiveaway} ชิ้น
                                                    </span>
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* Action Buttons */}
                                    <div className="flex gap-2 pt-2 border-t border-stone-100" onClick={e => e.stopPropagation()}>
                                        <button
                                            onClick={() => handleViewDetails(order)}
                                            className="flex-1 py-2.5 px-3 bg-stone-100/80 hover:bg-stone-200/80 text-stone-700 rounded-xl text-xs font-bold transition-all min-h-[40px] flex items-center justify-center gap-1.5 cursor-pointer hover:text-stone-900"
                                        >
                                            <span>รายละเอียด</span>
                                            <ChevronRight size={14} className="text-stone-400" />
                                        </button>

                                        <button
                                            onClick={() => setPrintReceiptOrder(order)}
                                            className="py-2.5 px-3 bg-white hover:bg-emerald-50 text-stone-700 hover:text-emerald-700 rounded-xl text-xs font-bold transition-all min-h-[40px] flex items-center justify-center gap-1.5 border border-stone-200/80 hover:border-emerald-300 shadow-2xs cursor-pointer"
                                            title="พิมพ์สลิปส่งของ 57mm"
                                        >
                                            <Printer className="w-3.5 h-3.5 text-emerald-600" />
                                            <span>สลิป</span>
                                        </button>

                                        {order.status === 'pending' && (
                                            <button
                                                onClick={() => updateConsignmentOrderStatus(order.id, 'shipped')}
                                                className="flex-1 py-2.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-xl text-xs font-bold transition-all min-h-[40px] flex items-center justify-center gap-1.5 border border-blue-200/80 cursor-pointer shadow-2xs"
                                            >
                                                <Truck className="w-3.5 h-3.5" />
                                                <span>บันทึกส่งของ</span>
                                            </button>
                                        )}
                                        {order.status === 'shipped' && (
                                            <button
                                                onClick={() => handleStartSettle(order)}
                                                className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all min-h-[40px] flex items-center justify-center gap-1.5 shadow-md shadow-emerald-600/20 hover:shadow-emerald-600/30 cursor-pointer hover:-translate-y-0.5 active:translate-y-0"
                                            >
                                                <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                                                <span>เคลียร์ยอดบิล</span>
                                            </button>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* Thermal Slip Output */}
            {printReceiptOrder && (
                <ConsignmentThermalReceipt
                    order={printReceiptOrder}
                    onClose={() => setPrintReceiptOrder(null)}
                />
            )}
        </div>
    );
};
