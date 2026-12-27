# LabSphere — Procurement Workflow & State Transition Diagram

## 1. Purchase Request Lifecycle

```mermaid
stateDiagram-v2
    [*] --> DRAFT
    DRAFT --> SUBMITTED: Lab In-charge submits
    DRAFT --> CANCELLED: Owner cancels
    SUBMITTED --> UNDER_MAINTENANCE_REVIEW: Maintenance opens review
    UNDER_MAINTENANCE_REVIEW --> CLARIFICATION_REQUIRED: Return with comment
    CLARIFICATION_REQUIRED --> SUBMITTED: Lab resubmits
    UNDER_MAINTENANCE_REVIEW --> REJECTED: Reject with reason
    UNDER_MAINTENANCE_REVIEW --> MAINTENANCE_APPROVED: Approve (Repair/Replace)
    MAINTENANCE_APPROVED --> FINANCE_REVIEW: Forward to Finance
    FINANCE_REVIEW --> CLARIFICATION_REQUIRED: Finance queries
    FINANCE_REVIEW --> REJECTED: Finance rejects
    FINANCE_REVIEW --> FINANCE_APPROVED: Reserve budget
    FINANCE_APPROVED --> PROCUREMENT_PROCESSING: Assign to Procurement
    PROCUREMENT_PROCESSING --> ORDERED: PO Issued (Reserve → Commit)
    ORDERED --> PARTIALLY_DELIVERED: Partial GRN accepted
    PARTIALLY_DELIVERED --> PARTIALLY_DELIVERED: Subsequent partial GRN
    PARTIALLY_DELIVERED --> DELIVERED: Final GRN accepted
    ORDERED --> DELIVERED: Full GRN accepted
    DELIVERED --> INVENTORY_UPDATED: Atomic asset/stock update
    INVENTORY_UPDATED --> COMPLETED: Final reconciliation
    REJECTED --> UNDER_MAINTENANCE_REVIEW: Controlled reopen (Admin)
    SUBMITTED --> CANCELLED: Cancel before approval
    FINANCE_APPROVED --> CANCELLED: Cancel & release reservation
```

## 2. Purchase Order Lifecycle

```mermaid
stateDiagram-v2
    [*] --> DRAFT
    DRAFT --> APPROVED: PO approved
    DRAFT --> CANCELLED: Cancel draft
    APPROVED --> ISSUED: Internal issuance (Commit budget)
    ISSUED --> ACKNOWLEDGED: Vendor ack recorded
    ACKNOWLEDGED --> SHIPPED: Dispatch recorded
    ISSUED --> PARTIALLY_RECEIVED: Partial GRN
    SHIPPED --> PARTIALLY_RECEIVED: Partial GRN
    ACKNOWLEDGED --> PARTIALLY_RECEIVED: Partial GRN
    PARTIALLY_RECEIVED --> RECEIVED: Remaining qty accepted
    ISSUED --> RECEIVED: Full GRN
    SHIPPED --> RECEIVED: Full GRN
    RECEIVED --> CLOSED: Invoices verified & settled
    ISSUED --> CANCELLED: Cancel & release commitment
```

## 3. Financial State Coupling
- `FINANCE_APPROVED`: Budget **Reserved** (`reservedAmount += approvedAmount`).
- `PO ISSUED`: Budget **Committed** (`reservedAmount -= poPortion`, `committedAmount += poAmount`). Any unused reservation is released back to available budget.
- `INVOICE VERIFIED`: Budget **Expended** (`committedAmount -= invoicePortion`, `spentAmount += invoiceAmount`).
- `CANCELLED / CLOSED`: Remaining unused reservations/commitments are released via reversing `budget_transactions`.
- **Internal issuance disclaimer:** LabSphere explicitly labels PO issuance as *internal institutional record issuance* and does not simulate external vendor EDI/payment settlement.
