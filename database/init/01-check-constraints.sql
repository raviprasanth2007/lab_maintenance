-- LabSphere MySQL 8 Supplemental Integrity Constraints
-- Run after `prisma migrate deploy` or during Docker database initialization.

ALTER TABLE laboratory_inventory
  ADD CONSTRAINT chk_lab_inv_nonneg CHECK (
    availableQty >= 0 AND inUseQty >= 0 AND damagedQty >= 0 AND
    underRepairQty >= 0 AND missingQty >= 0 AND retiredQty >= 0 AND disposedQty >= 0
  );

ALTER TABLE consumable_batches
  ADD CONSTRAINT chk_batch_nonneg CHECK (
    quantityReceived >= 0 AND quantityConsumed >= 0 AND quantityRemaining >= 0
  );

ALTER TABLE budgets
  ADD CONSTRAINT chk_budget_nonneg CHECK (
    allocatedAmount >= 0 AND reservedAmount >= 0 AND committedAmount >= 0 AND spentAmount >= 0
  );

ALTER TABLE purchase_order_items
  ADD CONSTRAINT chk_po_item_nonneg CHECK (
    orderedQty > 0 AND acceptedReceivedQty >= 0 AND rejectedQty >= 0 AND cancelledQty >= 0
  );

ALTER TABLE invoices
  ADD CONSTRAINT chk_invoice_nonneg CHECK (
    totalAmount >= 0 AND paidAmount >= 0
  );
