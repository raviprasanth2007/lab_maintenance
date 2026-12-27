# LabSphere — User Journeys

## Journey 1: Damaged Equipment Replacement (End-to-End Core Flow)
1. **Lab In-charge** logs in → sees assigned laboratory dashboard → reports damaged oscilloscope with photo evidence.
2. Backend atomically updates the individual asset condition from `AVAILABLE`/`IN_USE` to `DAMAGED` and writes a `stock_movements` entry + `equipment_incidents` record.
3. **Lab In-charge** converts the incident into a **Replacement Purchase Request** (linked via `incident_id` so the asset is NOT deducted a second time). Duplicate-request detection warns if an active request already exists.
4. **Maintenance Admin** inspects the request, reviews repair-vs-replace analysis & warranty eligibility, and approves replacement (`MAINTENANCE_APPROVED`).
5. **Finance Officer** reviews departmental/lab budget availability, verifies no overspend, and approves (`FINANCE_APPROVED`), creating a `RESERVATION` in `budget_transactions`.
6. **Procurement Officer** consolidates compatible approved requests (preserving per-lab allocations), collects vendor quotations, compares totals (lowest valid highlighted), selects a vendor (with justification if not lowest), creates and issues a **Purchase Order** (`ISSUED`). Backend converts the `RESERVATION` into a `COMMITMENT`.
7. Vendor delivers hardware. **Procurement Officer** (or authorized Lab In-charge for confirmation) records a **Goods Receipt Note (GRN)** with an idempotency key. Backend atomically increments accepted quantity, generates new asset tags, writes `stock_movements`, updates PO status (`PARTIALLY_RECEIVED` or `RECEIVED`), updates request fulfillment (`INVENTORY_UPDATED` → `COMPLETED`), and sends notifications.
8. **Finance Officer** records & verifies the vendor invoice; backend converts the corresponding `COMMITMENT` into `ACTUAL_EXPENDITURE` and records payment status.

## Journey 2: Inter-Laboratory Transfer Before New Purchase
1. Lab A needs 5 Arduino Uno kits.
2. On Create Request, the Smart Transfer panel identifies 8 surplus kits in Lab B.
3. Lab A submits an Inter-Laboratory Transfer Request.
4. Maintenance Admin approves → Lab B dispatches → Lab A confirms receipt → atomic stock movement updates both laboratories with zero procurement cost.

## Journey 3: Consumable Replenishment & Expiry Monitoring
1. Chemistry Lab records batch consumption against an active chemical batch.
2. Closing stock drops below reorder threshold → Smart Reorder Suggestion & low-stock notification fire.
3. Batches nearing expiry trigger expiry alert banners and notifications.

## Journey 4: Institutional Governance (Super Admin)
1. Super Admin configures departments, laboratories, financial year, approval thresholds, users, multi-role assignments, and laboratory assignments.
2. Super Admin monitors live institutional KPIs, department utilization, request pipeline, and immutable audit logs.
