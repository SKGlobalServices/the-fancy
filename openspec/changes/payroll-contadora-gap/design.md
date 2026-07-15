# Design: Payroll Contadora Gaps

## Technical Approach

Extend the existing payroll page with new aggregated columns and a disbursement tracking system. Gaps 1 & 2 are pure UI changes on existing data. Gap 3 introduces a small new Firestore collection.

## Architecture Decisions

### Decision: Extend existing EmployeeAggregate (not new collection for gaps 1 & 2)

| Option | Tradeoff | Decision |
|--------|----------|----------|
| Extend EmployeeAggregate with new computed fields | Zero new Firestore reads, instant on existing data | ✅ |
| New Firestore aggregation queries | More reads, complex query setup, no benefit at salon scale | ❌ |

### Decision: Disbursement as separate collection (not on Sale)

| Option | Tradeoff | Decision |
|--------|----------|----------|
| New `payroll-disbursements` collection | Clean period-based tracking, one doc per employee per period | ✅ |
| Add `disbursed` field to each Sale | Modifies existing data, harder to track "paid up to date" | ❌ |
| Add `disbursements[]` array on a new document | Same as collection but harder to query | ❌ |

## Data Flow

```
NominaPage → useSales() ← onSnapshot("sales")
  → client-side: groupBy("employeeId")
  → per employee: sum(amount), sum(productDiscount), sum(commissionBase), sum(employeeShare), sum(businessShare)
  → per employee: groupBy("paymentMethod") → paymentMethodBreakdown
  → TanStack Table: employee rows with new columns + expandable detail

NominaPage → useDisbursements(period) ← onSnapshot("payroll-disbursements", period filter)
  → per employee: check if disbursed for this period
  → UI: status badge + "Mark as Paid" button
```

## File Changes

| File | Action | Description |
|------|--------|-------------|
| `src/app/[locale]/dashboard/nomina/page.tsx` | Modify | Add gross amount, product discount, payment method breakdown columns; add disbursement status + mark-as-paid button |
| `src/features/sales/types/sale.ts` | No change | Data already exists on Sale |
| `src/i18n/locales/es.json` | Modify | Add new payroll keys |
| `src/i18n/locales/en.json` | Modify | Add new payroll keys |

## New Firestore Collection: `payroll-disbursements`

```typescript
interface PayrollDisbursement {
  id: string;
  employeeId: string;
  employeeName: string;
  period: string; // "2026-07"
  totalDisbursed: number;
  salesIds: string[];
  paidBy: string; // userId
  paidAt: Timestamp;
  observations?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
```

One document per employee per period. Created when owner clicks "Mark as Paid".

## UI Changes

### Table Columns (before → after)

**Before:**
| Employee | Services | Commission Base | Employee (50%) | Business (50%) |

**After:**
| Employee | Services | Gross Amount | Product Discounts | Commission Base | Employee (50%) | Business (50%) | Payment Methods | Status |

### Payment Methods Column
Show badges for each payment method used by that employee in the period:
- `Cash: 500.00`
- `Card: 1,200.00`
- `Credit: 300.00`

### Status Column
- If disbursed: green badge "Paid" with checkmark
- If not disbursed: yellow badge "Pending" + "Mark as Paid" button

### Mark as Paid Button
- Opens confirmation dialog
- Creates disbursement record in Firestore
- Shows total amount being marked as paid
