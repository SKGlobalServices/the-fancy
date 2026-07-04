# Proposal: Employee Payroll Reports

## Intent

Provide the salon owner and accountant with aggregated payroll data per employee per pay period. The commission data already exists per-sale (employeeShare, businessShare) — this change adds the report layer to view, filter, and export totals.

## Scope

### In Scope
- Payroll page at `/dashboard/nomina` with period selector (month/year)
- Employee production table: total services, total commissionBase, total employeeShare, total businessShare
- Row expansion per employee showing individual sales in that period
- Summary footer with grand totals
- Sidebar navigation link for the nómina page

### Out of Scope
- Payment/disbursement tracking (marking commissions as paid)
- PDF generation — print via browser
- Tax deductions or withholdings
- Historical migration — works on existing data

## Capabilities

### New Capabilities
- `payroll-reports`: Period-based employee commission aggregation from existing Sale data

### Modified Capabilities
- `sidebar`: Add payroll navigation link (requires `payroll` role or allow all authenticated)

## Approach

Read-only aggregation page using the existing sales Firestore collection. Filter by date range, group by employeeId, compute sums client-side from already-stored employeeShare/businessShare. TanStack Table for sorting/filtering with row expansion for details.

## Risks

| Risk | Likelihood | Mitigation |
|------|------------|------------|
| Large date ranges load many docs | Low | Default to current month; limit to one year max |
| Employee names change historically | Low | employeeName is snapshotted per sale |

## Success Criteria

- [ ] Payroll page shows per-employee totals for selected month
- [ ] Expanding an employee row shows their individual sales
- [ ] Grand total footer matches sum of sales for the period
- [ ] Sidebar has "Nómina" link
- [ ] All tests pass, build compiles
