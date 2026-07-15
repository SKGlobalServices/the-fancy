# Exploration: Payroll Contadora Gaps

## Current State

The payroll page (`/dashboard/nomina`) shows per-employee aggregation:
- Employee name, service count, commissionBase, employeeShare (50%), businessShare (50%)
- Expandable rows with individual sales detail
- CSV export and print button

Data comes from the `sales` Firestore collection. Each Sale already has:
- `amount` (gross service price)
- `productDiscount` (total product deductions)
- `commissionBase` (amount - productDiscount)
- `employeeShare` (50% of commissionBase)
- `businessShare` (50% of commissionBase)
- `paymentMethod` (string key referencing payment method)
- `paymentMethodName` (denormalized display name)

## Affected Areas

- `src/app/[locale]/dashboard/nomina/page.tsx` — main payroll page, needs new columns + disbursement UI
- `src/features/sales/types/sale.ts` — Sale interface (no changes needed, data already exists)
- `src/features/debts/types/index.ts` — reference for disbursement pattern (array of payments)
- `src/i18n/locales/es.json` — new i18n keys
- `src/i18n/locales/en.json` — new i18n keys

## Gaps to Address

### Gap 1: Gross amount + product deductions per employee
- `amount` is already stored per sale but NOT aggregated in the payroll table
- `productDiscount` is already stored per sale but NOT aggregated
- Need: `totalGrossAmount` and `totalProductDiscount` in EmployeeAggregate
- UI: Add two new columns to the table

### Gap 2: Payment method breakdown per employee
- `paymentMethod` is stored per sale
- Need: Group sales by paymentMethod per employee, show breakdown
- UI: Expandable sub-section or badge list showing cash/card/credit totals

### Gap 3: Disbursement tracking
- No disbursement tracking exists
- Need: New Firestore collection `payroll-disbursements` to mark when employee commissions have been paid
- Pattern: One document per employee per period (month/year) with totalDisbursed, salesIds[], paidBy, paidAt
- UI: "Mark as Paid" button + status badge (paid/pending)

## Approaches

### Gap 1 & 2: Client-side aggregation (no new Firestore reads)
- Add `totalGrossAmount`, `totalProductDiscount`, `paymentMethodBreakdown` to EmployeeAggregate
- Compute from existing sales in useMemo
- Effort: Low

### Gap 3: New Firestore collection
- Create `payroll-disbursements` collection
- One doc per employee per period: `{ employeeId, period: "2026-07", totalDisbursed, salesIds, paidBy, paidAt }`
- Service: `markDisbursed()`, `listenDisbursements()`, `removeDisbursement()`
- UI: Button to mark period as paid, badge showing status
- Effort: Medium

## Recommendation

Proceed with all 3 gaps. Gaps 1 & 2 are pure UI changes on existing data. Gap 3 requires a small new Firestore collection but follows the same patterns as debts.

## Risks

- Gap 3 introduces a new Firestore collection — but follows established patterns (debts)
- Payment method names are denormalized strings — aggregation works fine with them
- Large periods with many sales — client-side aggregation is fine at salon scale
