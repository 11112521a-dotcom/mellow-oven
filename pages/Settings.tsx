// ============================================================
// Settings Page
// Shop Info and Vehicle/Fuel Configuration
// ============================================================

import React from 'react';
import { ShopInfoForm } from '../src/components/Settings/ShopInfoForm';
import { VehicleFuelForm } from '../src/components/Settings/VehicleFuelForm';
import { Settings } from 'lucide-react';

const SettingsPage: React.FC = () => {
    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="bg-gradient-to-r from-amber-500 to-orange-500 rounded-2xl p-6 text-white">
                <h1 className="text-2xl font-bold flex items-center gap-3">
                    <Settings className="w-8 h-8" />
                    ตั้งค่าระบบ
                </h1>
                <p className="mt-2 text-white/80">
                    จัดการข้อมูลร้านสำหรับเอกสาร และการตั้งค่ารถเพื่อคำนวณค่าน้ำมันไป-กลับตลาด
                </p>
            </div>

            {/* Shop Info Form */}
            <ShopInfoForm />

            {/* Vehicle & Fuel Configuration */}
            <VehicleFuelForm />
        </div>
    );
};

export default SettingsPage;
