# LabSphere — Security Architecture

## 1. Authentication & Session Security
- Passwords hashed with **bcryptjs** (cost factor 12; configurable via env).
- Short-lived JWT Access Token (`15m`, HS256, signed with dedicated `JWT_ACCESS_SECRET`).
- Rotating Refresh Token (`7d`) stored hashed (SHA-256) in `refresh_tokens` table and delivered via `HttpOnly`, `SameSite=Lax`, `Secure` (in production) cookie.
- Reuse detection: presenting a revoked refresh token revokes the entire token family for that user and logs a security audit event.
- Failed login lockout: tracks `failedLoginAttempts` and sets `lockedUntil` after 5 consecutive failures.
- First-login password change (`mustChangePassword`) enforced before accessing non-auth endpoints.

## 2. Authorization & Data Isolation
- Every route verifies JWT + active user status + required permission(s).
- Laboratory-scoped endpoints enforce `assertLabAccess(req.user, targetLabId)` on every read and write.
- QR code endpoint (`/assets/qr/:token`) requires valid authentication and verifies lab authorization — tokens are opaque random UUIDs exposing zero sensitive payload.

## 3. Input, Transport & File Security
- Zod schemas validate `body`, `query`, and `params` on every endpoint.
- Prisma ORM uses parameterized SQL queries; raw SQL (used for `FOR UPDATE` locking) uses tagged templates (`Prisma.sql`).
- Helmet sets secure HTTP headers; CORS restricted to configured `CORS_ORIGIN`.
- Rate limiting via `express-rate-limit` (stricter on `/auth/login`, `/auth/forgot-password`, `/auth/reset-password`).
- Multer upload validation checks allowlisted MIME types (JPEG, PNG, WebP, PDF), extensions, and 10 MB size cap; stores files with generated UUID names outside the static web root and serves via authenticated endpoint.
- Production error handler strips stack traces and internal SQL errors.
- Structured logger redacts `password`, `token`, `authorization`, `cookie`, and `secret` keys.

## 4. Concurrency & Integrity Controls
- Transactions with row-level locks (`FOR UPDATE`) for budget reservations/commitments/expenditures, GRN receipts, stock adjustments, and transfers.
- Optimistic concurrency (`version` field) on `purchase_requests`, `budgets`, and `laboratory_inventory`.
- Unique `idempotency_keys` table protects retried GRN, payment, and stock mutations.
