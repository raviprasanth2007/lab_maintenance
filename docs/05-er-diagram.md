# LabSphere — Database ER Diagram

```mermaid
erDiagram
    institutions ||--o{ departments : has
    departments ||--o{ laboratories : has
    users ||--o{ user_roles : has
    roles ||--o{ user_roles : assigned
    roles ||--o{ role_permissions : grants
    permissions ||--o{ role_permissions : granted
    users ||--o{ user_lab_assignments : assigned
    laboratories ||--o{ user_lab_assignments : includes
    users ||--o{ refresh_tokens : owns

    equipment_categories ||--o{ equipment_catalog : classifies
    laboratories ||--o{ laboratory_inventory : holds
    equipment_catalog ||--o{ laboratory_inventory : stocked_as
    laboratory_inventory ||--o{ individual_assets : tracks
    laboratory_inventory ||--o{ consumable_batches : batches
    laboratory_inventory ||--o{ stock_movements : logs

    laboratories ||--o{ equipment_incidents : reports
    equipment_catalog ||--o{ equipment_incidents : involves
    equipment_incidents ||--o{ maintenance_records : serviced_by

    laboratories ||--o{ inventory_transfers : source_or_dest
    inventory_transfers ||--o{ inventory_transfer_items : contains

    laboratories ||--o{ purchase_requests : requests
    purchase_requests ||--o{ purchase_request_items : contains
    purchase_requests ||--o{ request_status_history : transitions
    purchase_requests ||--o{ request_approvals : reviewed_by

    vendors ||--o{ quotations : submits
    quotations ||--o{ quotation_items : details
    vendors ||--o{ purchase_orders : receives
    purchase_orders ||--o{ purchase_order_items : orders
    purchase_order_items ||--o{ purchase_order_allocations : allocates_to_lab

    purchase_orders ||--o{ goods_receipts : fulfilled_by
    goods_receipts ||--o{ goods_receipt_items : receives
    purchase_orders ||--o{ invoices : billed_by
    invoices ||--o{ invoice_items : lines
    invoices ||--o{ payments : paid_by

    financial_years ||--o{ budgets : scopes
    departments ||--o{ budgets : allocated
    laboratories ||--o{ budgets : allocated
    budgets ||--o{ budget_transactions : records

    users ||--o{ notifications : receives
    audit_logs }o--|| users : actor
```
