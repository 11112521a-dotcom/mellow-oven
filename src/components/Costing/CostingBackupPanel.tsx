import React, { useRef, useState } from 'react';
import {
    Download,
    Upload,
    Database,
    AlertTriangle,
    CheckCircle2,
    AlertCircle,
    Loader2
} from 'lucide-react';
import { CostingBackupPayload } from '@/src/lib/costing/costingTypes';
import { validateCostingBackup } from '@/src/lib/costing/costingEngine';

interface CostingBackupPanelProps {
    categoriesCount: number;
    ingredientsCount: number;
    recipesCount: number;
    onExport: () => CostingBackupPayload;
    onRestore: (
        payload: CostingBackupPayload,
        mode: 'merge' | 'replace'
    ) => Promise<{ categoriesCount: number; ingredientsCount: number; recipesCount: number }>;
    onNotify: (type: 'success' | 'error', message: string) => void;
}

export const CostingBackupPanel: React.FC<CostingBackupPanelProps> = ({
    categoriesCount,
    ingredientsCount,
    recipesCount,
    onExport,
    onRestore,
    onNotify
}) => {
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const [pendingPayload, setPendingPayload] = useState<CostingBackupPayload | null>(null);
    const [parseError, setParseError] = useState<string | null>(null);
    const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');
    const [isRestoring, setIsRestoring] = useState(false);

    const handleDownloadBackup = () => {
        const payload = onExport();
        const json = JSON.stringify(payload, null, 2);
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const dateStamp = new Date().toISOString().split('T')[0];

        const a = document.createElement('a');
        a.href = url;
        a.download = `mellow-oven-costing-${dateStamp}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);

        onNotify('success', 'ดาวน์โหลดไฟล์สำรองข้อมูลเรียบร้อยแล้ว');
    };

    const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setParseError(null);
        setPendingPayload(null);

        try {
            const text = await file.text();
            const parsed: unknown = JSON.parse(text);
            const validation = validateCostingBackup(parsed);
            if ('error' in validation) {
                setParseError(validation.error);
                return;
            }
            setPendingPayload(validation.data);
        } catch {
            setParseError('อ่านไฟล์ไม่สำเร็จ กรุณาเลือกไฟล์ JSON ที่สำรองจากระบบนี้');
        } finally {
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    const handleConfirmRestore = async () => {
        if (!pendingPayload || isRestoring) return;
        setIsRestoring(true);
        try {
            const res = await onRestore(pendingPayload, restoreMode);
            setPendingPayload(null);
            onNotify(
                'success',
                `กู้คืนสำเร็จ: ${res.categoriesCount} หมวดหมู่, ${res.ingredientsCount} วัตถุดิบ, ${res.recipesCount} สูตร`
            );
        } catch (err) {
            onNotify(
                'error',
                err instanceof Error ? err.message : 'กู้คืนข้อมูลไม่สำเร็จ'
            );
        } finally {
            setIsRestoring(false);
        }
    };

    return (
        <div className="space-y-5 max-w-3xl">
            <div className="bg-white rounded-2xl border border-[#E7DDD1] p-5 flex items-start gap-4">
                <div className="w-11 h-11 rounded-2xl bg-[#F6EFE6] border border-[#E7DDD1] flex items-center justify-center text-[#B45309] shrink-0">
                    <Database size={22} />
                </div>
                <div className="space-y-1">
                    <h3 className="text-base font-bold text-[#2C1E16]">
                        ข้อมูลทั้งหมดถูกซิงค์ไว้บนคลาวด์ (Supabase) อัตโนมัติ
                    </h3>
                    <p className="text-xs text-stone-500">
                        สามารถส่งออกเป็นไฟล์ JSON เพื่อสำรองเก็บไว้ หรือย้ายชุดสูตรไปกู้คืนในภายหลังได้ทุกเมื่อ
                    </p>
                    <p className="text-xs font-bold text-[#2C1E16] pt-1 tabular-nums">
                        ข้อมูลปัจจุบัน: {categoriesCount} หมวดหมู่ • {ingredientsCount} วัตถุดิบ • {recipesCount} สูตร
                    </p>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Export */}
                <div className="bg-white rounded-2xl border border-[#E7DDD1] p-5 flex flex-col justify-between gap-4">
                    <div className="space-y-1.5">
                        <h4 className="text-sm font-bold text-[#2C1E16] flex items-center gap-2">
                            <Download size={16} className="text-[#047857]" />
                            สำรองข้อมูล (Backup)
                        </h4>
                        <p className="text-xs text-stone-500">
                            บันทึกหมวดหมู่ วัตถุดิบ ราคา และสูตรทั้งหมดลงเป็นไฟล์ `.json`
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={handleDownloadBackup}
                        className="w-full py-2.5 min-h-[42px] rounded-xl bg-[#047857] text-white text-sm font-bold hover:bg-emerald-800 transition-colors inline-flex items-center justify-center gap-2"
                    >
                        <Download size={16} />
                        ดาวน์โหลดไฟล์สำรอง (.json)
                    </button>
                </div>

                {/* Import */}
                <div className="bg-white rounded-2xl border border-[#E7DDD1] p-5 flex flex-col justify-between gap-4">
                    <div className="space-y-1.5">
                        <h4 className="text-sm font-bold text-[#2C1E16] flex items-center gap-2">
                            <Upload size={16} className="text-[#B45309]" />
                            กู้คืนข้อมูล (Restore)
                        </h4>
                        <p className="text-xs text-stone-500">
                            เลือกไฟล์ `.json` ที่เคยสำรองไว้ ระบบจะตรวจสอบความถูกต้องก่อนนำเข้า
                        </p>
                    </div>

                    <label className="w-full py-2.5 min-h-[42px] rounded-xl bg-[#F6EFE6] border border-[#E7DDD1] text-[#2C1E16] text-sm font-bold hover:bg-amber-100/70 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer">
                        <Upload size={16} className="text-[#B45309]" />
                        เลือกไฟล์สำรอง (.json)
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="application/json,.json"
                            onChange={handleFileSelect}
                            className="hidden"
                        />
                    </label>
                </div>
            </div>

            {parseError && (
                <div className="bg-rose-50 border border-rose-200 text-[#BE123C] p-4 rounded-2xl text-xs font-semibold flex items-center gap-2">
                    <AlertCircle size={16} className="shrink-0" />
                    <span>{parseError}</span>
                </div>
            )}

            {pendingPayload && (
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 space-y-4">
                    <div className="flex items-start gap-2.5">
                        <CheckCircle2 size={18} className="text-[#047857] shrink-0 mt-0.5" />
                        <div className="space-y-1">
                            <p className="text-sm font-bold text-[#2C1E16]">
                                ตรวจสอบไฟล์สำรองผ่านแล้ว พร้อมนำเข้า:
                            </p>
                            <p className="text-xs text-stone-700 tabular-nums">
                                • {pendingPayload.categories.length} หมวดหมู่ • {pendingPayload.ingredients.length} วัตถุดิบ • {pendingPayload.recipes.length} สูตร
                            </p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <button
                            type="button"
                            onClick={() => setRestoreMode('merge')}
                            className={`text-left p-3 rounded-xl border transition-all ${
                                restoreMode === 'merge'
                                    ? 'bg-white border-[#B45309] shadow-xs'
                                    : 'bg-white/60 border-[#E7DDD1]'
                            }`}
                        >
                            <p className="text-xs font-bold text-[#2C1E16]">ผสานข้อมูล (Merge)</p>
                            <p className="text-[11px] text-stone-500 mt-0.5">
                                เก็บข้อมูลเดิมไว้ และอัปเดต/เพิ่มรายการจากไฟล์
                            </p>
                        </button>
                        <button
                            type="button"
                            onClick={() => setRestoreMode('replace')}
                            className={`text-left p-3 rounded-xl border transition-all ${
                                restoreMode === 'replace'
                                    ? 'bg-white border-[#BE123C] shadow-xs'
                                    : 'bg-white/60 border-[#E7DDD1]'
                            }`}
                        >
                            <p className="text-xs font-bold text-[#BE123C] flex items-center gap-1">
                                <AlertTriangle size={12} />
                                เขียนทับทั้งหมด (Replace)
                            </p>
                            <p className="text-[11px] text-stone-500 mt-0.5">
                                ล้างข้อมูลเดิมทั้งหมด แล้วแทนที่ด้วยไฟล์สำรองนี้
                            </p>
                        </button>
                    </div>

                    <div className="flex justify-end gap-2.5">
                        <button
                            type="button"
                            onClick={() => setPendingPayload(null)}
                            disabled={isRestoring}
                            className="px-4 py-2 rounded-xl bg-white border border-[#E7DDD1] text-xs font-bold text-stone-600"
                        >
                            ยกเลิก
                        </button>
                        <button
                            type="button"
                            onClick={handleConfirmRestore}
                            disabled={isRestoring}
                            className={`px-5 py-2 rounded-xl text-white text-xs font-bold inline-flex items-center gap-1.5 ${
                                restoreMode === 'replace'
                                    ? 'bg-[#BE123C] hover:bg-rose-800'
                                    : 'bg-[#B45309] hover:bg-amber-800'
                            } disabled:opacity-60`}
                        >
                            {isRestoring ? (
                                <>
                                    <Loader2 size={14} className="animate-spin" />
                                    กำลังนำเข้า...
                                </>
                            ) : (
                                'ยืนยันนำเข้าข้อมูล'
                            )}
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};
