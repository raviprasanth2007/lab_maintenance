# LabSphere — API Endpoint Documentation

Base URL: `/api/v1`  
Interactive OpenAPI/Swagger UI: `/api/v1/docs` (spec JSON at `/api/v1/docs.json`)

## Standard Response Envelope
Success:
```json
{
  "success": true,
  "data": { ... },
  "meta": { "page": 1, "limit": 20, "total": 124, "totalPages": 7 }
}
```
Error:
```json
{
  "success": false,
  "error": {
    "code": "CONFLICT",
    "message": "Invalid status transition from DRAFT to FINANCE_APPROVED",
    "details": []
  },
  "requestId": "uuid"
}
```

## Major Endpoint Groups
- **Health**: `GET /health`
- **Auth**: `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `POST /auth/change-password`, `POST /auth/forgot-password`, `POST /auth/reset-password`, `GET /auth/me`, `GET /auth/sessions`, `DELETE /auth/sessions/:id`
- **Admin**: `/institutions`, `/departments`, `/laboratories`, `/users`, `/roles`, `/permissions`, `/settings`, `/audit-logs`
- **Inventory**: `/categories`, `/equipment-catalog`, `/inventory`, `/inventory/import`, `/inventory/export`, `/inventory/:id/adjust`, `/assets`, `/assets/qr/:token`, `/assets/:id/qr`, `/consumables`, `/consumables/:id/consume`, `/stock-movements`
- **Incidents & Maintenance**: `/incidents`, `/incidents/:id/confirm`, `/incidents/:id/classify`, `/incidents/:id/convert-to-request`, `/maintenance`, `/maintenance/analysis/:equipmentId`, `/maintenance/warranties`
- **Transfers**: `/transfers`, `/transfers/suggestions`, `/transfers/:id/approve`, `/transfers/:id/reject`, `/transfers/:id/dispatch`, `/transfers/:id/receive`
- **Requests**: `/requests`, `/requests/check-duplicates`, `/requests/:id`, `/requests/:id/submit`, `/requests/:id/transition`, `/requests/:id/cancel`, `/requests/:id/reopen`, `/requests/approval-queue`
- **Vendors & Quotations**: `/vendors`, `/vendors/:id`, `/quotations`, `/quotations/compare`, `/quotations/:id/select`
- **Purchase Orders & GRN**: `/purchase-orders`, `/purchase-orders/consolidate`, `/purchase-orders/:id/approve`, `/purchase-orders/:id/issue`, `/purchase-orders/:id/status`, `/purchase-orders/:id/print`, `/goods-receipts`, `/goods-receipts/:id/print`
- **Finance**: `/financial-years`, `/budgets`, `/budgets/:id/transactions`, `/budgets/summary`, `/invoices`, `/invoices/:id/verify`, `/invoices/:id/payments`
- **Shared**: `/dashboards/super-admin`, `/dashboards/lab`, `/dashboards/maintenance`, `/dashboards/procurement`, `/dashboards/finance`, `/reports/:type`, `/reports/:type/export`, `/notifications`, `/notifications/read-all`, `/notifications/preferences`, `/attachments`

Headers:
- `Authorization: Bearer <accessToken>`
- `Idempotency-Key: <uuid>` (required/supported on GRN, payment, and stock adjustment mutations)
