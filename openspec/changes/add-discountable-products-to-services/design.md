# Design: Add Discountable Products to Services

## Technical Approach

Extend the existing sales module with embedded product lines and a new `products/` Firestore collection. Product data follows the `payment-methods` standalone-feature pattern: `types/` → `services/` → `hooks/` → (no context, consumed directly by sale form). Product lines stored as an array on the Sale doc (max ~5 items, mitigated by proposal). Line items snapshot `productName`, `unit`, and `unitValue` at sale creation for historical accuracy. Derived fields (`productDiscount`, `commissionBase`, `employeeShare`, `businessShare`) computed client-side in `sale-service.ts` before write, just like `amount` and `paymentFeePct` are today. Legacy sales without these fields get defaults on read (`productDiscount: 0`, `commissionBase: amount`, `employeeShare/businessShare: amount * 0.5`).

No `allowsDiscountableProducts` flag on service types — products can be added to any sale, keeping the schema simple and the decision with the cashier.

## Architecture Decisions

### Decision: Product lines storage

| Option | Tradeoff | Decision |
|--------|----------|----------|
| Array on Sale doc | Simpler reads, Firestore 1MiB limit fine for ~5 lines | ✅ |
| Subcollection | Extra reads per sale, complex queries, harder migration | ❌ |

**Rationale**: Array field `productLines: ProductLine[]`. Firestore limits a doc to 1MiB — at ~150 bytes/line, 5 lines = ~750 bytes, negligible. Sale queries remain a single collection read.

### Decision: Product catalog as standalone feature

| Option | Tradeoff | Decision |
|--------|----------|----------|
| `src/features/products/` | Consistent with `payment-methods` pattern, zero-dependency | ✅ |
| Embedded in `sales/types/` | Cohesion sapped when inventory features arrive | ❌ |

**Rationale**: Módulo 15 (inventory) is future — a standalone `features/products/` prevents refactoring later. Products are referenced by ID from sales but managed independently.

### Decision: Snapshot vs live-lookup for prices

| Option | Tradeoff | Decision |
|--------|----------|----------|
| Snapshot `unitValue` at sale creation | Stale if price changes, but historically accurate | ✅ |
| Live lookup from products/collection | Price changes alter historical commission calculations | ❌ |

**Rationale**: Same pattern as `amount` on Sale (copied from serviceType.price). Historical accuracy matters for commission disputes.

### Decision: Derived fields computed in service layer

| Option | Tradeoff | Decision |
|--------|----------|----------|
| Compute in `sale-service.ts` | Consistent with existing `amount`/`paymentFeePct` derivation | ✅ |
| Compute in Firestore function | Added latency, server dependency, offline breaks | ❌ |

**Rationale**: Every existing product-aware field (`productDiscount`, `commissionBase`, `employeeShare`, `businessShare`) is derived synchronously from form data at write time, identical to how `amount` is derived from `serviceType.price`.

### Decision: No `allowsDiscountableProducts` flag

| Option | Tradeoff | Decision |
|--------|----------|----------|
| Flag on service type | More config, another UI field, service-type schema change | ❌ |
| Allow on all sales | Simpler, cashier decides per sale | ✅ |

**Rationale**: The proposal's optional dependency on `service-catalog` is dropped. Products are always addable; if a service makes no sense with products (e.g., haircut), the cashier simply skips the product section.

## Data Flow

```
[Sale Form + Product Lines section]
  │ user fills sale fields (existing) + adds product lines (new)
  │ product line: select product → qty auto-calculates lineTotal
  │ productDiscount = sum(lineTotal)
  │ commissionBase = amount - productDiscount
  │ employeeShare = commissionBase * 0.5
  │ businessShare = commissionBase * 0.5
  ▼
[Zod validation] → saleFormSchema + productLinesSchema
  │
  ▼
[sale-service.ts createSale()]
  │ reads catalogs (existing + product units/values)
  │ writes to Firestore with productLines[], productDiscount,
  │   commissionBase, employeeShare, businessShare
  ▼
[onSnapshot listener] → [useSales hook] → [SalesTable]
  │   new columns: productDiscount, commissionBase,
  │   employeeShare, businessShare
  ▼
[Row expansion: product line details]
```

```
  SaleForm ──→ useProducts() ──→ productService.listen()
       │                                    │
       └──────── product data ──────────────┘
```

## File Changes

| File | Action | Description |
|------|--------|-------------|
| `src/features/products/types/index.ts` | Create | `Product` interface + Zod schema: `id`, `name`, `unit`, `unitPrice`, `category`, `isActive`, timestamps |
| `src/features/products/services/product-service.ts` | Create | Firestore CRUD + `listen` (onSnapshot) for `products/` collection |
| `src/features/products/hooks/use-products.ts` | Create | Hook per `usePaymentMethods` pattern: `products`, `isLoading`, `error`, `activeProducts` filter |
| `src/features/sales/types/sale.ts` | Modify | Add `ProductLine` interface, `productLineSchema` Zod, extend `Sale`/`SaleFormData` with product lines + derived fields |
| `src/features/sales/services/sale-service.ts` | Modify | Compute derived fields, snapshot product values at creation, include in write payload |
| `src/features/sales/hooks/use-sales.ts` | Modify | Add `products` to catalogs parameter for `addSale` |
| `src/features/sales/components/sale-form.tsx` | Modify | New "Productos" section: product select, qty Input, line total display, add/remove buttons, summary showing productDiscount + commissionBase + splits |
| `src/features/sales/components/sales-table.tsx` | Modify | 4 new columns (`productDiscount`, `commissionBase`, `employeeShare`, `businessShare`); row expansion for product lines via TanStack `getExpandedRowModel` |
| `src/i18n/locales/es.json` | Modify | Add product form keys + new column labels |
| `src/i18n/locales/en.json` | Modify | Add product form keys + new column labels |

## Interfaces / Contracts

```typescript
// ── src/features/products/types/index.ts ──

export type ProductCategory = "dye" | "bleach" | "keratin" | "amino" | "straightening" | "other";
export type ProductUnit = "spoon" | "oz" | "ml" | "unit";

export interface Product {
  id: string;
  name: string;
  unit: ProductUnit;
  unitPrice: number;
  category: ProductCategory;
  isActive: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export const productSchema = z.object({
  name: z.string().min(1, "El nombre es obligatorio"),
  unit: z.enum(["spoon", "oz", "ml", "unit"]),
  unitPrice: z.number().positive("El precio debe ser mayor a 0"),
  category: z.enum(["dye", "bleach", "keratin", "amino", "straightening", "other"]),
  isActive: z.boolean().default(true),
});
```

```typescript
// ── Additions to src/features/sales/types/sale.ts ──

export interface ProductLine {
  productId: string;
  productName: string;      // snapshot
  unit: string;             // snapshot
  quantity: number;
  unitValue: number;        // snapshot of unitPrice at sale time
  totalDiscount: number;    // quantity * unitValue
}

export const productLineSchema = z.object({
  productId: z.string().min(1),
  productName: z.string().min(1),
  unit: z.enum(["spoon", "oz", "ml", "unit"]),
  quantity: z.number().positive("La cantidad debe ser mayor a 0"),
  unitValue: z.number().min(0),
  totalDiscount: z.number().min(0),
});

// Extended Sale interface (additive — existing fields unchanged)
export interface Sale {
  // ... existing fields ...
  productLines?: ProductLine[];       // new
  productDiscount?: number;           // new — sum of line totals
  commissionBase?: number;            // new — amount - productDiscount
  employeeShare?: number;             // new — commissionBase * 0.5
  businessShare?: number;             // new — commissionBase * 0.5
}

// Extended form data
export interface SaleFormData {
  // ... existing fields ...
  productLines?: ProductLine[];
}
```

## Testing Strategy

| Layer | What | Approach |
|-------|------|----------|
| Unit | `productSchema` Zod | Validate valid product shapes, invalid units/categories/prices |
| Unit | `productLineSchema` Zod | Validate line totals, zero/negative qty edge cases |
| Unit | Derived fields logic | `productDiscount = sum(lines)`, `commissionBase = max(0, amount - discount)`, 50/50 split |
| Unit | Sale service with products | Mock Firestore, verify product names/unit/unitValue are snapshotted, derived fields written |
| Component | SaleForm product section | Add lines, change quantities, verify auto-calculated totals render; remove lines; verify empty state |
| Component | SalesTable new columns | Render with legacy (no fields→defaults) and new sales; verify row expansion |

## Migration / Rollout

**No data migration required.** Existing Sale docs lack `productLines[]`, `productDiscount`, `commissionBase`, `employeeShare`, `businessShare` — all are optional fields. Components handle absence via:
- `productDiscount ?? 0`
- `commissionBase ?? amount`
- `employeeShare ?? amount * 0.5`
- `businessShare ?? amount * 0.5`

New sales always include all fields. Products collection starts empty — user populates via UI or Firestore console.

**Rollback**: Revert Sale type additions, service changes, form/table updates. Products collection persists for future inventory features.

## Open Questions

None — all decisions resolved per proposal and existing patterns.
