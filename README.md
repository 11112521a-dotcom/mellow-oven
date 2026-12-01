# Mellow Oven — Bakery & Cafe Management System

ระบบบริหารจัดการร้านเบเกอรี่และคาเฟ่ครบวงจร (PWA) รองรับการขายหน้าร้าน (POS), การเงินและกระเป๋าเงิน (Finance & Jars), สต็อกวัตถุดิบและเมนู, ระบบฝากขาย (Consignment), ออเดอร์พิเศษ/Snack Box, และการพยากรณ์การผลิตอัจฉริยะ (Smart Production Forecasting)

## Tech Stack

- **Frontend:** React 19, TypeScript (~5.8), Vite 6, Tailwind CSS 4, Framer Motion
- **State Management:** Zustand 5 (Store-First Architecture พร้อม Domain Slices)
- **Backend & Database:** Supabase (PostgreSQL, Auth, Realtime, Storage)
- **Charts & Analytics:** Recharts, `date-fns`, `simple-statistics`
- **PWA:** `vite-plugin-pwa`
- **Testing:** Vitest

## Project Structure

```text
.
├── App.tsx                     # Root application & tab routing
├── index.tsx                   # Entry point
├── types.ts                    # Shared domain types & interfaces
├── pages/                      # Top-level page views (Dashboard, Sales, Financials, Production, etc.)
├── src/
│   ├── components/             # Modular UI components (POS, MenuStock, Production, Finance, Consignment, SnackBox, etc.)
│   ├── hooks/                  # Custom React hooks
│   ├── lib/                    # Business logic, analytics, forecasting engine, Supabase client
│   │   └── __tests__/          # Vitest unit tests
│   ├── pages/                  # Auth / auxiliary pages
│   ├── store/                  # Zustand root store & domain slices (src/store/slices/)
│   └── utils/                  # Pure utility helpers (e.g. Thai Baht text)
├── sql/                        # Database schemas & migrations (sql/legacy/ for historical scripts)
├── supabase/                   # Supabase project files & migrations
├── .agent/workflows/           # Engineering standards (mellow-oven-standards.md)
└── vitest.config.ts            # Vitest configuration
```

## Getting Started

### Prerequisites
- Node.js 20+ และ npm

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
คัดลอกไฟล์ `.env.example` เป็น `.env` แล้วใส่ค่าจริงของคุณ (ห้าม commit ไฟล์ `.env` เข้า Git):

```bash
cp .env.example .env
```

ตัวแปรที่จำเป็นใน `.env`:
- `VITE_SUPABASE_URL` — URL ของโปรเจกต์ Supabase
- `VITE_SUPABASE_ANON_KEY` — Anon public key ของ Supabase
- `GEMINI_API_KEY` — (Optional) API key สำหรับฟีเจอร์ AI

## Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | รันเซิร์ฟเวอร์พัฒนาที่ `http://localhost:3000` |
| `npm run typecheck` | ตรวจสอบประเภทข้อมูล TypeScript (`tsc --noEmit`) |
| `npm run test` | รัน Vitest ในโหมด watch |
| `npm run test:run` | รันชุด Unit Tests ทั้งหมดแบบครั้งเดียว |
| `npm run build` | สร้าง Production build (`dist/`) |
| `npm run preview` | พรีวิว Production build |

## Engineering Standards

มาตรฐานการพัฒนาโค้ด ความปลอดภัย (RLS, Input Sanitization) และแนวทางการทดสอบทั้งหมดกำหนดไว้ใน [`.agent/workflows/mellow-oven-standards.md`](.agent/workflows/mellow-oven-standards.md)
