# Design: Debts & Credit Tracking

## Technical Approach

New `debts/` Firestore collection following the `products` standalone feature pattern: `types/` → `services/` → `hooks/` → components → pages. Debts track original amount, partial payments via embedded array, due dates, and status. Balance derived client-side.

## Data Flow

```
DebtsPage → useDebts() ← onSnapshot("debts", where deletedAt==null)
  → per debt: balance = totalAmount - sum(payments[].amount)
  → Table: client, total, paid, balance, due date, status
  → Row expansion: payment history
  → Record payment: add to payments[], auto-update status (paid if balance=0)
```

## File Changes

| File | Action |
|------|--------|
| `src/features/debts/types/index.ts` | Create |
| `src/features/debts/services/debt-service.ts` | Create |
| `src/features/debts/hooks/use-debts.ts` | Create |
| `src/features/debts/components/debt-form-dialog.tsx` | Create |
| `src/features/debts/components/payment-form-dialog.tsx` | Create |
| `src/app/[locale]/dashboard/deudas/page.tsx` | Create |
| `src/features/auth/components/sidebar.tsx` | Modify |
| `src/i18n/locales/es.json` | Modify |
| `src/i18n/locales/en.json` | Modify |
