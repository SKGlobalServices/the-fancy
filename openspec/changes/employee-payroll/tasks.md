# Tasks: Employee Payroll Reports

## Phase 1: Payroll Page

- [x] 1.1 Create `src/app/[locale]/dashboard/nomina/page.tsx` — payroll page with:
  - Month/year selector (dropdowns or date picker)
  - Read sales from existing context/hook for the selected year
  - Filter sales by selected month client-side
  - Group by employee, compute aggregates (totalServices, totalCommissionBase, totalEmployeeShare, totalBusinessShare)
  - TanStack Table with employee rows
  - Expandable detail rows showing individual sales per employee
  - Summary footer with grand totals

- [x] 1.2 Add sidebar link for "Nómina" in `src/features/auth/components/sidebar.tsx`

- [x] 1.3 Add i18n keys for sidebar and payroll page (es.json + en.json)

## Phase 2: Verification

- [x] 2.1 Run `pnpm build` — fix TypeScript/lint errors
- [x] 2.2 Run `pnpm test` — all tests pass
