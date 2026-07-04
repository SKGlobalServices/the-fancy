# Tasks: Add Discountable Products to Services

## Review Workload Forecast

| Field | Value |
|-------|-------|
| Estimated changed lines | ~800–1100 |
| 400-line budget risk | High |
| Chained PRs recommended | Yes |
| Suggested split | PR 1 (Foundation) → PR 2 (Hooks+Components) → PR 3 (i18n+Wiring) |
| Delivery strategy | ask-on-risk |
| Chain strategy | pending |

Decision needed before apply: Yes
Chained PRs recommended: Yes
Chain strategy: pending
400-line budget risk: High

### Suggested Work Units

| Unit | Goal | Likely PR | Notes |
|------|------|-----------|-------|
| 1 | Foundation: Product types, service, sale type extensions + tests | PR 1 | Base branch: main. No UI — types + services only |
| 2 | Hooks + UI: useProducts, sale-form product section, sales-table columns + tests | PR 2 | Depends on PR 1 |
| 3 | i18n keys + final build verification | PR 3 | Depends on PR 2 |

## Phase 1: Foundation — Types & Services

- [x] 1.1 Create `src/features/products/types/index.ts` — `Product` interface, `productSchema` Zod, `ProductCategory`/`ProductUnit` enums per design
- [x] 1.2 Test: `productSchema` Zod validates valid/invalid shapes, units, categories, prices
- [x] 1.3 Create `src/features/products/services/product-service.ts` — Firestore CRUD (`create`, `update`, `softDelete`) + `listen` (onSnapshot ordered by name) per `payment-method-service` pattern
- [x] 1.4 Test: product service CRUD + listen + error propagation (mock Firestore)
- [x] 1.5 Extend `src/features/sales/types/sale.ts` — add `ProductLine` interface, `productLineSchema` Zod, extend `Sale`/`SaleFormData` with optional `productLines` + derived fields (`productDiscount`, `commissionBase`, `employeeShare`, `businessShare`)
- [x] 1.6 Test: `productLineSchema` Zod validates line totals, zero/negative qty edge cases
- [x] 1.7 Extend `src/features/sales/services/sale-service.ts` — compute derived fields (`productDiscount`, `commissionBase`, `employeeShare`, `businessShare`), snapshot `productName`/`unit`/`unitValue` per line, include in write payload
- [x] 1.8 Test: sale service with products — verify snapshotted values, derived fields written, legacy read defaults
- [x] 1.9 Extend `src/features/sales/hooks/use-sales.ts` — accept optional `products` in catalogs for `addSale`

## Phase 2: Hooks & Components

- [x] 2.1 Create `src/features/products/hooks/use-products.ts` — `products`, `isLoading`, `error`, `activeProducts`, `addProduct`, `editProduct`, `removeProduct` per `usePaymentMethods` pattern
- [x] 2.2 Test: use-products hook loading/error/data states + mutation integration (mock onSnapshot)
- [x] 2.3 Extend `src/features/sales/components/sale-form.tsx` — new "Productos" section: product select (from `useProducts()`), qty Input, line total display, add/remove buttons, summary showing `productDiscount` + `commissionBase` + 50/50 splits
- [x] 2.4 Test: sale-form product section — add lines, change quantities, remove lines, verify auto-calculated totals, empty state
- [x] 2.5 Extend `src/features/sales/components/sales-table.tsx` — 4 new columns (`productDiscount`, `commissionBase`, `employeeShare`, `businessShare`); row expansion for `productLines` via TanStack `getExpandedRowModel`
- [x] 2.6 Test: sales-table new columns — render legacy (defaults) and new sales, verify row expansion

## Phase 3: Integration & i18n

- [x] 3.1 Add translation keys to `src/i18n/locales/es.json` — product form labels ("Productos", "Producto", "Cantidad", "Total línea", "Descuento productos", "Base comisión"), column headers, toast messages, empty states
- [x] 3.2 Add translation keys to `src/i18n/locales/en.json` — same structure as es.json in English
- [x] 3.3 Run `pnpm build` — fix any TypeScript/lint errors
- [x] 3.4 Run full test suite — all Zod, service, hook, and component tests pass
