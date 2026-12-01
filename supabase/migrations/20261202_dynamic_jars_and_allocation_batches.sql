-- ============================================================
-- Allocation Station v3: Dynamic Jars & Allocation Batches
-- Date: 2026-12-02
-- Idempotent migration matching production Supabase schema
-- ============================================================

-- 1. Dynamic Finance Jars table
CREATE TABLE IF NOT EXISTS public.finance_jars (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT DEFAULT '',
    color TEXT DEFAULT 'amber',
    icon TEXT DEFAULT 'PiggyBank',
    allocation_percent NUMERIC DEFAULT 0,
    sort_order INT DEFAULT 0,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Seed the 5 original default jars (safe no-op if already present)
INSERT INTO public.finance_jars (id, name, description, color, icon, allocation_percent, sort_order, is_active)
VALUES
    ('Working', 'เติมทุนหมุน', 'เงินทุนหมุนเวียน', 'sky', 'Coins', 20, 0, true),
    ('CapEx', 'อุปกรณ์', 'ลงทุน/ซ่อมแซมอุปกรณ์', 'violet', 'Boxes', 45, 1, true),
    ('Opex', 'น้ำไฟแก๊ส', 'ค่าน้ำ ไฟ แก๊ส', 'amber', 'Briefcase', 10, 2, true),
    ('Emergency', 'ฉุกเฉิน', 'สำรองฉุกเฉิน', 'rose', 'Shield', 5, 3, true),
    ('Owner', 'เจ้าของ', 'กำไรเจ้าของ', 'emerald', 'Wallet', 20, 4, true)
ON CONFLICT (id) DO NOTHING;

-- 2. Extend allocation_profiles with dynamic JSONB allocations column + backfill
ALTER TABLE public.allocation_profiles
    ADD COLUMN IF NOT EXISTS allocations JSONB;

UPDATE public.allocation_profiles
SET allocations = jsonb_build_object(
    'Working', COALESCE(alloc_working, 0),
    'CapEx', COALESCE(alloc_capex, 0),
    'Opex', COALESCE(alloc_opex, 0),
    'Emergency', COALESCE(alloc_emergency, 0),
    'Owner', COALESCE(alloc_owner, 0)
)
WHERE allocations IS NULL;

-- 3. Allocation Batches table (History & Atomic Undo)
CREATE TABLE IF NOT EXISTS public.allocation_batches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    wallet_id UUID,
    source TEXT NOT NULL DEFAULT 'manual',
    total_amount NUMERIC NOT NULL DEFAULT 0,
    debt_deducted NUMERIC NOT NULL DEFAULT 0,
    allocations JSONB NOT NULL DEFAULT '{}'::jsonb,
    jar_amounts JSONB NOT NULL DEFAULT '{}'::jsonb,
    transaction_ids TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    profit_deductions JSONB NOT NULL DEFAULT '[]'::jsonb,
    profile_name TEXT,
    note TEXT,
    is_reverted BOOLEAN NOT NULL DEFAULT false,
    reverted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_allocation_batches_created_at
    ON public.allocation_batches (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_allocation_batches_wallet_id
    ON public.allocation_batches (wallet_id);

CREATE INDEX IF NOT EXISTS idx_finance_jars_sort_order
    ON public.finance_jars (sort_order ASC);

-- 4. Enable Row Level Security (matching existing public app access pattern)
ALTER TABLE public.finance_jars ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.allocation_batches ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'finance_jars' AND policyname = 'Allow all operations on finance_jars'
    ) THEN
        CREATE POLICY "Allow all operations on finance_jars"
            ON public.finance_jars
            FOR ALL
            USING (true)
            WITH CHECK (true);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'allocation_batches' AND policyname = 'Allow all operations on allocation_batches'
    ) THEN
        CREATE POLICY "Allow all operations on allocation_batches"
            ON public.allocation_batches
            FOR ALL
            USING (true)
            WITH CHECK (true);
    END IF;
END $$;
