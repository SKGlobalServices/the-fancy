# Design: Employee Payroll Reports

## Technical Approach

Read-only aggregation page using the existing sales Firestore collection. Reuse `sale-service.listenSales()` (year-filtered) and compute per-employee aggregates client-side. TanStack Table for display with row expansion for individual sales. No new Firestore collections or mutations.

## Architecture Decisions

### Decision: Client-side aggregation

| Option | Tradeoff | Decision |
|--------|----------|----------|
| Client-side from existing sales listener | Zero new Firestore reads, instant on existing data | ✅ |
| New Firestore aggregation queries | More reads, complex query setup, no benefit at salon scale | ❌ |

### Decision: Month selector uses existing year data

| Option | Tradeoff | Decision |
|--------|----------|----------|
| Load full year, filter month client-side | One listener per year, trivial filter | ✅ |
| New date-range query per month change | Unnecessary Firestore reads on month toggle | ❌ |

## Data Flow

```
NominaPage → useSales() ← onSnapshot("sales", year filter)
  → client-side: groupBy("employeeId")
  → per employee: sum(commissionBase), sum(employeeShare), sum(businessShare), count(sales)
  → TanStack Table: employee rows + expandable detail sub-rows
```

## File Changes

| File | Action | Description |
|------|--------|-------------|
| `src/app/[locale]/dashboard/nomina/page.tsx` | Create | Payroll page with month/year selector, employee aggregation table, expandable details, total footer |
| `src/features/auth/components/sidebar.tsx` | Modify | Add "Nómina" nav item linking to `/dashboard/nomina` with ReceiptText or DollarSign icon |
| `src/i18n/locales/es.json` | Modify | Add sidebar.nomina, payroll namespace keys |
| `src/i18n/locales/en.json` | Modify | Add translations |
