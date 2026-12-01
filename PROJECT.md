# Project: Mellow Oven Codebase Refactoring

## Architecture
- React 18, TypeScript, Vite, Tailwind CSS
- Single combined Zustand store (`useStore`) composed of 14 domain slices (`src/store/`)
- Component architecture (`src/components/`, `src/pages/`, `src/lib/`, `src/types/`)

## Feature Inventory
| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| 1 | R1 - Data Flow Atomic Selectors | Refactor 60 unselected `useStore()` calls across 46 files to atomic selectors `useStore(s => s.x)` | M1 | Survey |
| 2 | R3 - Accessibility Button Conversion | Convert 38 `<div onClick>` elements across 21 files to `<button type="button">` with keyboard/a11y support | M2 | Survey |
| 3 | R4 - Sticky Zero UX Hygiene | Refactor 143 number input parsing lines across 25 files to allow `""` state when cleared | M2 | Survey |
| 4 | R2 - Strict Type Safety | Replace 126 `: any` / `as any` across 46 active files with proper interfaces, types, or `unknown` | M3 | Survey |
| 5 | E2E & Static Verification Audit | Run static checks (0 grep matches for R1/R3/R2) & `npx tsc --noEmit` build verification | M4 | Survey |

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| 1 | M1: Data Flow & Zustand Selectors | Refactor all 60 unselected `useStore()` calls across 46 files | None | DONE |
| 2 | M2: UI/UX Accessibility & Sticky Zero | Convert 38 `<div onClick>` to `<button>` & fix 143 R4 input lines | None | IN_PROGRESS |
| 3 | M3: TypeScript Strictness | Replace 126 `: any` / `as any` across 46 active files & extend `src/types/index.ts` | M1, M2 | PLANNED |
| 4 | M4: Final Verification & Audit | E2E static verification, `npx tsc --noEmit` build check, forensic audit | M1, M2, M3 | PLANNED |

## Interface Contracts
### Data Flow ↔ Components
- Components subscribe to `useStore(s => s.selector)` or individual atomic calls `const x = useStore(s => s.x)`
- Store action references are stable across state updates

### UI/UX ↔ Accessibility
- `<button type="button" className="w-full text-left [original-classes]" onClick={fn}>` for block elements
- Number input fields accept state type `number | ''` and convert `""` to `0` only on calculation/submit

### Type Definitions (`src/types/index.ts`)
- Extend `Product` interface with `dailyTarget?: number; isHidden?: boolean;`
- Extend `ProductionForecast` interface with `momentumTrend?: number; isHighVolatility?: boolean; patternAdjustments?: PatternAdjustment[]; explanation?: string[];`
- Add Supabase row interfaces (`SupabaseTransactionRow`, `SupabaseProductRow`, `SupabaseInvoiceRow`, etc.)

## Code Layout
- `src/store/`: Zustand main store and 14 domain slices
- `src/components/`: Modular UI component subsystems (Consignment, Dashboard, Finance, Inventory, Invoice, POS, Production, Promotion, Quotation, SnackBox, Stock)
- `src/lib/`: Business logic, analytics, forecasting engine
- `src/types/index.ts`: Global TypeScript interfaces and domain types
