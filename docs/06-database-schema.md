# LabSphere — Database Schema & Relationships

Engine: **MySQL 8.0 (InnoDB)**, managed via **Prisma ORM** (`backend/prisma/schema.prisma`) with version-controlled migrations and supplemental SQL CHECK constraints in `database/init/`.

## Core Table Groups
1. **Organization & Security**
   - `institutions`, `departments`, `laboratories`
   - `users`, `roles`, `permissions`, `user_roles`, `role_permissions`, `user_lab_assignments`, `refresh_tokens`
   - `system_settings`, `audit_logs`, `idempotency_keys`, `attachments`
2. **Inventory & Assets**
   - `equipment_categories` (hierarchical via `parentId`)
   - `equipment_catalog` (global item definitions; `trackingMode`: `INDIVIDUAL` | `CONSUMABLE`)
   - `laboratory_inventory` (unique `[laboratoryId, equipmentId]`; stores cached reconciled balances + `version` for optimistic concurrency)
   - `individual_assets` (unique `assetTag`, optional `serialNumber`, `condition`, `warrantyExpiry`, `qrToken`, `purchasePrice DECIMAL(15,2)`)
   - `consumable_batches` (`batchNumber`, `expiryDate`, `quantityReceived`, `quantityConsumed`, `quantityRemaining`, `reorderThreshold`, `sdsAttachmentId`, `storageClass`)
   - `stock_movements` (immutable ledger of every stock delta, reference entity, and mandatory `reason`)
3. **Incidents, Maintenance & Transfers**
   - `equipment_incidents` (`DAMAGE`, `FUNCTIONAL_FAILURE`, `ELECTRICAL_FAILURE`, `MISSING`, `BROKEN_CONSUMABLE`, `WEAR_AND_TEAR`, `OTHER`; classification; `linkedRequestId`)
   - `maintenance_records` (`repairCost DECIMAL(15,2)`, `technicianName`, `downtimeHours`, `serviceDate`, `completedDate`)
   - `inventory_transfers` & `inventory_transfer_items`
4. **Requests & Approvals**
   - `purchase_requests` (unique `requestNumber`, `status`, `version`, `totalEstimatedAmount DECIMAL(15,2)`)
   - `purchase_request_items` (multi-line; supports `incidentId`, `equipmentId`, `requestedQty`, `estimatedUnitPrice`, `estimatedTotal`)
   - `request_status_history` (immutable transition log)
   - `request_approvals` (stage, decision, comments, amount)
5. **Procurement, GRN & Billing**
   - `vendors` (unique `vendorCode`, GSTIN, categories JSON, ratings)
   - `quotations` & `quotation_items` (decimal pricing, discount, tax rate, delivery charge, warranty, lead time, `isSelected`, `selectionJustification`)
   - `purchase_orders`, `purchase_order_items`, `purchase_order_allocations` (tracks `orderedQty`, `acceptedReceivedQty`, `cancelledQty` per lab/request item)
   - `goods_receipts` (unique `grnNumber`, unique `idempotencyKey`) & `goods_receipt_items`
   - `invoices`, `invoice_items`, `payments`
6. **Budgets & Notifications**
   - `financial_years`
   - `budgets` (unique scope key; `allocatedAmount`, `reservedAmount`, `committedAmount`, `spentAmount`, `version` — all `DECIMAL(15,2)`)
   - `budget_transactions` (immutable double-entry-style ledger: `RESERVE`, `RELEASE_RESERVATION`, `COMMIT`, `RELEASE_COMMITMENT`, `EXPEND`, `REVERSAL`, `ALLOCATION_ADJUSTMENT`)
   - `notifications`, `notification_preferences`, `notification_outbox`

## Integrity Guarantees
- **No negative stock:** Enforced in service layer inside transactions using `SELECT ... FOR UPDATE` AND non-negative integer/decimal constraints.
- **No hard deletion of financial/procurement/audit records:** Approved requests, POs, GRNs, invoices, payments, budget transactions, stock movements, and audit logs are immutable/soft-cancelled with reversing entries.
- **Money precision:** `DECIMAL(15, 2)` for currency amounts, `DECIMAL(7, 4)` for tax/discount percentages, `DECIMAL(12, 3)` for consumable quantities.
