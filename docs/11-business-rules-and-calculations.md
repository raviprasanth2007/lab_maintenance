# LabSphere — Business Logic & Calculation Rules

All authoritative calculations run **exclusively on the backend** using `decimal.js` (`precision: 20`, rounding mode `ROUND_HALF_UP`, currency scale `2` for INR). Frontend calculations serve only as interactive previews.

## 1. Inventory Balance Rules
For **Individual Assets**:
- `physicalQty = availableQty + inUseQty + damagedQty + underRepairQty`
- `accountedActiveQty = physicalQty + missingQty`
- `retiredQty` and `disposedQty` are excluded from active inventory totals.

For **Consumables**:
- `closingStock = openingStock + receivedQty + positiveAdjustments - consumedQty - negativeAdjustments`
- Must always satisfy `closingStock >= 0`.

## 2. Purchase Order & Quotation Line Rules
- `lineSubtotal = round2(quantity × unitPrice)`
- `discountAmount = round2(lineSubtotal × discountPercent / 100)` (or fixed discount capped at `lineSubtotal`)
- `taxableAmount = round2(lineSubtotal - discountAmount)`
- `taxAmount = round2(taxableAmount × taxRate / 100)`
- `lineTotal = round2(taxableAmount + taxAmount)`
- `poTotal = round2(sum(lineTotals) + additionalCharges)`
- `outstandingQty = orderedQty - acceptedReceivedQty - cancelledQty`

## 3. Budget Accounting Rules
- `availableBudget = round2(allocatedBudget - activeReservations - outstandingCommitments - actualExpenditure)`
- `utilizationPercent = allocatedBudget > 0 ? round2((actualExpenditure / allocatedBudget) × 100) : null` (display `"Not Allocated"` when `allocatedBudget == 0`)
- Parent department budgets represent the department ceiling; laboratory allocations are tracked as child sub-budgets. Institutional rollups **do not sum both parent and child together** (preventing double counting).
- No amount may simultaneously exist in `reserved`, `committed`, and `spent`.

## 4. Incident-to-Replacement Rule
- Reporting and confirming a damaged/missing asset transitions that asset's condition and updates cached counts atomically.
- Converting an incident to a replacement purchase request links `incidentId` on the request item and **never deducts stock a second time**.

## 5. Goods Receipt Atomicity
- Stock increases **only** when a GRN is recorded with `acceptedQty > 0` inside a MySQL transaction with `SELECT ... FOR UPDATE` on `purchase_order_items`, `purchase_order_allocations`, and `laboratory_inventory`, guarded by a unique `idempotencyKey`.

## 6. Smart Intelligence Rules
- **Duplicate Request Detection:** Flags active (non-closed/non-rejected/non-cancelled) requests for the same `(laboratoryId, equipmentId)`.
- **Smart Reorder Suggestions:** Recommends replenishment when `availableQty <= minStockThreshold` (or `quantityRemaining <= reorderThreshold` for consumables).
- **Transfer Recommendations:** Finds other laboratories with `availableQty > minStockThreshold + requestedQty` for the same catalog item.
- **Repair vs. Replace Analysis:** Computes `repairToReplaceRatio = estimatedRepairCost / replacementCost`. Recommends `WARRANTY_CLAIM` if active warranty, `REPLACE` if ratio ≥ 0.60 or asset age ≥ 5 years with ratio ≥ 0.45, else `REPAIR`. Advisory only.
