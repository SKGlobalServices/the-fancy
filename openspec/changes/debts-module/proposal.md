# Proposal: Debts & Credit Tracking

## Intent

Track client debts, partial payments, and due dates. Currently `isCredit` marks credit sales but there's no way to record payments against them or view outstanding balances.

## Scope

### In Scope
- Debts Firestore collection: client, amount, payments, dueDate, status
- Debts page at `/dashboard/deudas` with table of outstanding debts
- Record partial/full payments against a debt
- Auto-calculate balance (total - sum of payments)
- Credit sales auto-create a debt record
- Filter: active/paid/overdue
- Sidebar navigation link

### Out of Scope
- Sending payment reminders
- Interest or late fees
- Integration with accounting/receipts

## Approach

New `debts/` Firestore collection. Debts auto-created from credit sales, or manually. Payments tracked as embedded array. Statuses: active, paid, written-off.
