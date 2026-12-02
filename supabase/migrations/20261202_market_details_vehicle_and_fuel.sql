-- ============================================================
-- Market Details, Vehicle Config & Fuel Deduction Migration
-- Date: 2026-12-02
-- Idempotent migration matching production Supabase schema
-- ============================================================

-- 1. Extend markets table with 9 operational/travel detail columns
ALTER TABLE public.markets
    ADD COLUMN IF NOT EXISTS round_trip_distance_km NUMERIC DEFAULT 0,
    ADD COLUMN IF NOT EXISTS stall_fee NUMERIC DEFAULT 0,
    ADD COLUMN IF NOT EXISTS open_time TEXT,
    ADD COLUMN IF NOT EXISTS close_time TEXT,
    ADD COLUMN IF NOT EXISTS contact_name TEXT,
    ADD COLUMN IF NOT EXISTS contact_phone TEXT,
    ADD COLUMN IF NOT EXISTS zone_slot TEXT,
    ADD COLUMN IF NOT EXISTS field_notes TEXT,
    ADD COLUMN IF NOT EXISTS google_maps_url TEXT;

-- 2. Vehicle Config table (single-vehicle fuel configuration)
CREATE TABLE IF NOT EXISTS public.vehicle_config (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vehicle_name TEXT NOT NULL DEFAULT 'รถขนส่งร้าน',
    fuel_type TEXT NOT NULL DEFAULT 'gasohol_95',
    fuel_station TEXT NOT NULL DEFAULT 'ptt',
    km_per_liter NUMERIC NOT NULL DEFAULT 12,
    custom_fuel_price NUMERIC,
    is_fuel_deduction_enabled BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable Row Level Security on vehicle_config (matching existing app policy)
ALTER TABLE public.vehicle_config ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'vehicle_config'
          AND policyname = 'Allow all operations on vehicle_config'
    ) THEN
        CREATE POLICY "Allow all operations on vehicle_config"
            ON public.vehicle_config
            FOR ALL
            USING (true)
            WITH CHECK (true);
    END IF;
END $$;

-- Seed 1 default vehicle row if table is empty
INSERT INTO public.vehicle_config (
    vehicle_name,
    fuel_type,
    fuel_station,
    km_per_liter,
    is_fuel_deduction_enabled
)
SELECT 'รถขนส่งร้าน', 'gasohol_95', 'ptt', 12, true
WHERE NOT EXISTS (SELECT 1 FROM public.vehicle_config);

-- 3. Extend allocation_batches with fuel_deducted column
ALTER TABLE public.allocation_batches
    ADD COLUMN IF NOT EXISTS fuel_deducted NUMERIC NOT NULL DEFAULT 0;
