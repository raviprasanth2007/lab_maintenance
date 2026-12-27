# LabSphere — System Architecture

## 1. High-Level Architecture

```mermaid
flowchart LR
    Browser["Web Client (React + Vite + TS)"]
    Nginx["Nginx Reverse Proxy"]
    API["Backend API (Node.js + Express + TS)"]
    Worker["Outbox & Alert Processor (In-Process Job)"]
    DB[("MySQL 8 (InnoDB)")]
    Uploads[("Protected Upload Volume")]

    Browser -->|HTTPS / HTTP| Nginx
    Nginx -->|Static SPA| Browser
    Nginx -->|/api/v1/*| API
    API -->|Prisma ORM + Raw Locks| DB
    API -->|Validated Files| Uploads
    Worker -->|Poll notification_outbox| DB
```

## 2. Backend Layering
Each feature module under `backend/src/modules/<feature>/` follows clean separation of concerns:
- `*.routes.ts`: Express route definitions, middleware chaining (auth, RBAC, lab scope, validation, idempotency).
- `*.controller.ts`: Thin HTTP adapters translating `req` into service calls and formatting standard responses.
- `*.service.ts`: Business rules, decimal-safe calculations, state machines, transactions, audit & outbox writes.
- `*.validator.ts`: Zod schemas for body, query, and params.
- `*.policy.ts` (where needed): Row-level/laboratory-level authorization helpers.

Shared backend infrastructure:
- `config/`: Environment validation (Zod), Prisma client, Swagger/OpenAPI spec, logger.
- `common/`: Custom HTTP error hierarchy, response envelope helpers, `decimal.js` wrappers, pagination helpers, idempotency service, audit writer, outbox writer.
- `middleware/`: JWT authentication, RBAC permission checks, lab-scope guard, rate limiting, Helmet/CORS, Multer secure upload validation, centralized error handler.

## 3. Frontend Architecture
- **React 19 / TypeScript / Vite** SPA styled with **Tailwind CSS** and custom shadcn/ui-pattern accessible components.
- **React Router v6** for declarative, role-guarded routing.
- **TanStack Query v5** for server-state caching, pagination, invalidation, and optimistic UX where safe.
- **React Hook Form + Zod** for validated multi-step and modal forms.
- **Recharts** for live database-driven analytics charts.
- **Axios** client with automatic single-flight access-token refresh using HttpOnly refresh cookie.

## 4. Deployment Architecture
Docker Compose orchestrates:
1. `mysql` (MySQL 8.0 with persistent volume & healthcheck)
2. `backend` (Node 22 Alpine multi-stage build, runs migrations, serves `/api/v1`)
3. `frontend` (Static Vite production build served by Nginx)
4. `nginx` (Unified reverse proxy routing `/` to frontend and `/api/` to backend)
