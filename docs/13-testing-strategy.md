# LabSphere — Testing Strategy

## 1. Test Pyramid
1. **Backend Unit Tests (Jest + ts-jest)**
   - Decimal-safe financial calculations (subtotal, discount, tax, PO total, rounding, zero-budget division).
   - Inventory balance & consumable closing stock formulas.
   - Purchase request & PO state machine valid/invalid transitions.
   - Budget reservation → commitment → expenditure lifecycle rules.
   - Repair-vs-replace advisory logic.
   - RBAC & laboratory isolation policy unit tests.
2. **Backend Integration Tests (Jest + Supertest)**
   - Auth login, refresh rotation, logout, RBAC 403 enforcement, cross-lab ID manipulation rejection.
   - Full API workflow test (Incident → Request → Maintenance Approve → Finance Reserve → PO Issue → Partial & Full GRN → Duplicate GRN Idempotency → Invoice Verify & Pay → Reconciled Balances).
   - Concurrency test simulating parallel approvals against the same budget / request.
   - Note: Integration tests require a live MySQL 8 database matching `TEST_DATABASE_URL` / `DATABASE_URL`.
3. **Frontend Unit Tests (Vitest + React Testing Library)**
   - Formatters, permission helpers, status badge mapping, KPI cards, login & validation forms.
4. **End-to-End Tests (Playwright)**
   - Full browser flow across roles against running frontend + backend + MySQL.
5. **Static & Build Verification**
   - `tsc --noEmit` (backend & frontend), ESLint, Vite production build, backend TypeScript build, `npm audit`.

## 2. Honesty Policy
Every test result reported in the final summary reflects **actual executed commands**. Tests skipped due to unavailable external credentials/daemons are explicitly disclosed.
