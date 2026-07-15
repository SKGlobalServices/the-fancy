# Tasks: Payroll Contadora Gaps

## Phase 1: EmployeeAggregate + New Columns (Gaps 1 & 2)

- [ ] 1.1 Extend `EmployeeAggregate` interface in `nomina/page.tsx` with:
  - `totalGrossAmount: number`
  - `totalProductDiscount: number`
  - `paymentMethodBreakdown: Map<string, number>`

- [ ] 1.2 Update `employeeData` useMemo to compute new fields from existing sales

- [ ] 1.3 Add new table columns:
  - Gross Amount (totalGrossAmount)
  - Product Discounts (totalProductDiscount)
  - Payment Methods (breakdown badges)

- [ ] 1.4 Update summary footer totals for new columns

## Phase 2: Disbursement Tracking (Gap 3)

- [ ] 2.1 Create `src/features/payroll/types/disbursement.ts` with PayrollDisbursement interface + zod schema

- [ ] 2.2 Create `src/features/payroll/services/disbursement-service.ts` with:
  - `listenDisbursements(db, period, onData, onError)`
  - `markDisbursed(db, data, userId)`
  - `removeDisbursement(db, id)`

- [ ] 2.3 Create `src/features/payroll/hooks/use-disbursements.ts`

- [ ] 2.4 Add disbursement status column to payroll table
  - Green badge "Paid" if disbursed
  - Yellow badge "Pending" if not

- [ ] 2.5 Add "Mark as Paid" button with confirmation dialog
  - Shows total amount and employee name
  - Creates disbursement record on confirm

- [ ] 2.6 Update CSV export to include new columns (gross, discounts, payment methods, status)

## Phase 3: i18n

- [ ] 3.1 Add Spanish translations for new payroll keys

- [ ] 3.2 Add English translations for new payroll keys

## Phase 4: Verification

- [ ] 4.1 Run `pnpm build` — fix TypeScript/lint errors

- [ ] 4.2 Run `pnpm test` — all tests pass
