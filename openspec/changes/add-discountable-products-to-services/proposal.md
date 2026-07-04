# Proposal: Add Discountable Products to Services

## Intent

Add support for discountable products consumed during services (dye, bleach, keratin, etc.) that are deducted from the service amount **before** calculating employee commission. Currently the sale `amount` is used directly for 50/50 split; Módulo 13 requires: `commissionBase = amount - productDiscount`, then 50/50 split on that base.

## Scope

### In Scope
- Add `discountableProducts` subcollection/array to Sale entity with: productType, quantity, unitValue, totalDiscount
- New `productDiscount` field on Sale (derived sum)
- New `commissionBase` field on Sale (amount - productDiscount)
- Service type catalog: mark which services support discountable products (or allow all)
- Product catalog: unit prices for dye, bleach/spoon, keratin/oz, amino/oz, straightening/oz
- Sale form: inline product lines with quantity + auto-calculated line totals
- Sales table: show productDiscount, commissionBase, employeeShare, businessShare columns
- Commission calculation uses `commissionBase` instead of `amount`
- Soft-delete cascade for product lines

### Out of Scope
- Inventory decrement/stock control (Módulo 15)
- Product purchase/entry tracking (Módulo 6)
- Commission payout/payroll generation (Módulo 14)
- Historical migration of existing sales (handled separately in Módulo 23)

## Capabilities

### New Capabilities
- `discountable-product-catalog`: Product types (dye, bleach, keratin, amino, straightening) with unit prices
- `sale-discountable-products`: Subcollection/array on Sale for product lines consumed during service
- `sale-commission-calculation`: Derived fields `productDiscount`, `commissionBase`, `employeeShare`, `businessShare` on Sale

### Modified Capabilities
- `sales-registry`: Sale entity gains `discountableProducts[]`, `productDiscount`, `commissionBase`, `employeeShare`, `businessShare` fields; `amount` remains original sale price
- `sales-table`: New columns for productDiscount, commissionBase, employeeShare, businessShare; product lines visible in row expansion

## Approach

Extend `sales-registry` spec with new Sale fields and product line sub-schema. Add `discountable-product-catalog` spec for product type master data. Update `sales-table` spec with new columns and row-expansion for product lines. Commission logic moves from `amount * 0.5` to `commissionBase * 0.5` where `commissionBase = amount - productDiscount`. Product lines are optional — services without products work exactly as before.

## Affected Areas

| Area | Impact | Description |
|------|--------|-------------|
| `openspec/specs/sales-registry/spec.md` | Modified | Sale entity fields, validation, derived calculations |
| `openspec/specs/sales-table/spec.md` | Modified | New columns, row expansion for product lines |
| `openspec/specs/discountable-product-catalog/spec.md` | New | Product type catalog with unit prices |
| `openspec/specs/sale-discountable-products/spec.md` | New | Product line sub-schema, validation, totals |
| `src/features/sales/` | Modified | Form, table, hooks, services |
| `src/lib/validators/` | Modified | Zod schemas for Sale + product lines |
| `src/lib/constants/` | Modified | Product type enum, unit price defaults |

## Risks

| Risk | Likelihood | Mitigation |
|------|------------|------------|
| Existing sales lack new fields → commission reports break | High | Default `productDiscount=0`, `commissionBase=amount` for legacy reads |
| Product line subcollection increases Firestore reads | Medium | Use array on Sale doc (max ~5 lines); migrate to subcollection only if >10 lines |
| Unit price changes affect historical accuracy | Low | Store `unitValue` snapshot on each product line at sale creation |

## Rollback Plan

1. Deploy field additions as optional with defaults (`productDiscount: 0`)
2. If commission reports break: feature flag `enableProductDiscounts` → false
3. Full rollback: remove fields from Sale schema, drop new specs, revert sales-registry/sales-table to prior spec versions

## Dependencies

- `service-catalog` spec: service types may need `allowsDiscountableProducts` flag (optional)
- `employee-catalog` spec: unchanged, but commission reports will use new fields

## Success Criteria

- [ ] Sale form allows adding 1–5 product lines with type, qty, unit value
- [ ] `productDiscount` = sum(line.totalDiscount) auto-calculated
- [ ] `commissionBase` = `amount - productDiscount` auto-calculated
- [ ] `employeeShare` = `businessShare` = `commissionBase * 0.5`
- [ ] Sales table shows new columns with correct values
- [ ] Existing sales (no products) show `productDiscount=0`, `commissionBase=amount`, 50/50 split unchanged
- [ ] Unit tests cover: zero products, one product, multiple products, edge case (discount > amount → commissionBase = 0)