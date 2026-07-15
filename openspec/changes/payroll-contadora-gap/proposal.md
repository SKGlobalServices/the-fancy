# Proposal: Payroll Contadora Gaps

## Intent

Complete the payroll module so the accountant has all information needed for payslips: gross amounts, product deductions, payment method breakdown, and disbursement tracking.

## Scope

### In Scope
- Add gross amount (totalGrossAmount) and product deductions (totalProductDiscount) columns to payroll table
- Add payment method breakdown per employee (cash/card/credit totals)
- Add disbursement tracking: new Firestore collection, "Mark as Paid" button, status badges
- CSV export includes new fields
- Print report includes new fields

### Out of Scope
- Tax deductions or withholdings (per original proposal)
- PDF generation (print via browser)
- Historical migration

## Capabilities

### New Capabilities
- `payroll-disbursements`: Track when employee commissions have been paid for a period

### Modified Capabilities
- `payroll-reports`: Add gross amount, product deductions, payment method breakdown columns

## Approach

1. **Gaps 1 & 2** (UI-only): Extend EmployeeAggregate type with `totalGrossAmount`, `totalProductDiscount`, `paymentMethodBreakdown`. Compute in existing useMemo. Add columns to TanStack Table.

2. **Gap 3** (new collection): Create `payroll-disbursements` Firestore collection. One document per employee per period. Service layer with `markDisbursed()`, `listenDisbursements()`, `removeDisbursement()`. UI with "Mark as Paid" button and status badge.

## Risks

| Risk | Likelihood | Mitigation |
|------|------------|------------|
| New Firestore collection adds complexity | Low | Follows same patterns as debts |
| Payment method names change historically | Low | Snapshotted per sale |
