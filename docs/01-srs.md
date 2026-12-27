# LabSphere — Software Requirements Specification (SRS)

**Tagline:** Manage Assets. Simplify Procurement. Empower Laboratories.  
**Version:** 1.0.0  
**Status:** Baseline  

## 1. Purpose
LabSphere is a centralized, database-driven institutional platform for colleges and universities to manage laboratory equipment, consumables, incidents (damage/missing), maintenance, purchase requests, vendors, quotations, purchase orders, goods receipts, invoices, budgets, and expenditure across multiple departments and laboratories.

## 2. Scope & Objectives
- Eliminate manual paperwork, duplicate purchase requests, inaccurate stock balances, unauthorized cross-laboratory access, unnecessary purchases, and untracked expenditure.
- Maintain independent inventories and assigned lab in-charges per laboratory.
- Provide institution-wide visibility to Super Admin, Maintenance Admin, Procurement Officer, and Finance Officer roles.
- Enforce strict backend RBAC, laboratory-scoped data isolation, transactional integrity, decimal-safe financial math, and immutable audit trails.

## 3. Institutional Hierarchy
`Institution → Department → Laboratory → Equipment Category → Equipment Catalog → Individual Asset / Consumable Batch`

Default configurable departments include:
- Artificial Intelligence and Data Science (AIDS)
- Artificial Intelligence and Machine Learning (AIML)
- Information Technology (IT)
- Computer Science and Engineering (CSE)
- Electronics and Communication Engineering (ECE)
- Electrical and Electronics Engineering (EEE)
- Mechanical Engineering (MECH)
- Civil Engineering (CIVIL)
- Physics (PHY)
- Chemistry (CHEM)
- Biotechnology (BT)
- Other configurable departments

## 4. Functional Requirements Summary
| ID | Module | Requirement |
|---|---|---|
| FR-01 | Auth & Sessions | Email/employee ID login, bcrypt hashing, JWT access + rotating HttpOnly refresh token, first-login password change, reset flow, rate limiting, failed-login lockout, session revocation. |
| FR-02 | Hierarchy & Admin | Dynamic CRUD and soft-deactivation for departments, laboratories, users, roles, permissions, and lab assignments. |
| FR-03 | Inventory | Track both individual serialized assets and quantity-based consumables/batches; stock movements with mandatory reason; QR code generation; CSV import/export; low-stock, warranty, and expiry alerts. |
| FR-04 | Requests | Multi-line purchase, replacement, repair, consumable, upgrade, and emergency requests with duplicate detection and enforced state-machine transitions. |
| FR-05 | Incidents & Maintenance | Report damage/missing/failure incidents; atomic condition updates; avoid double-deduction on replacement conversion; repair vs. replace analysis; warranty tracking; repair costs and downtime. |
| FR-06 | Procurement | Consolidate approved requests preserving lab allocations; vendor directory; quotations & comparison (lowest valid highlighted, justified override); PO lifecycle; printable PO/GRN. |
| FR-07 | Goods Receipt | Atomic MySQL transaction GRN processing with idempotency keys; partial deliveries; accepted/rejected split; automatic asset tag generation and stock updates. |
| FR-08 | Budgets & Finance | Financial-year, department, lab, and category budgets; DECIMAL(15,2) arithmetic; reservation → commitment → actual expenditure lifecycle without double counting; invoice verification and payment tracking. |
| FR-09 | Transfers | Inter-laboratory surplus discovery and transfer request/approval/completion workflow. |
| FR-10 | Notifications & Outbox | Persistent in-app notifications, preferences, read tracking, and transactional outbox for reliable event dispatch. |
| FR-11 | Dashboards & Reports | Role-specific live DB dashboards, filterable reports, printable views, CSV/Excel exports matching active filters and permissions. |
| FR-12 | Audit & Compliance | Immutable audit logs for all mutations, authentication events, approvals, adjustments, and financial transactions. |

## 5. Non-Functional Requirements
- **Security:** OWASP Top 10 protections, Helmet, strict CORS, Zod validation, parameterized Prisma queries, secure file uploads, no secrets in code.
- **Data Integrity:** MySQL 8 InnoDB, foreign keys, unique/check constraints, row-level locking (`SELECT ... FOR UPDATE`), optimistic concurrency (`version` column), idempotency keys.
- **Performance:** Server-side pagination, composite indexes, TanStack Query caching, gzip via Nginx.
- **Accessibility & UX:** WCAG AA contrast, semantic HTML, keyboard navigation, responsive desktop/tablet/mobile layouts, skeleton/empty/error states.
- **Observability:** Structured JSON logging with sensitive-field redaction, correlation IDs, `/api/v1/health` readiness endpoint.
