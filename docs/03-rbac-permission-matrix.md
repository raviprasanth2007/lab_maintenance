# LabSphere — Role & Permission Matrix

Users may hold **multiple roles** simultaneously. Effective permissions are the union of permissions across all assigned active roles. `LAB_IN_CHARGE` access is strictly scoped to laboratories in `user_lab_assignments` unless the user also holds an institution-wide role (`SUPER_ADMIN`, `MAINTENANCE_ADMIN`, `PROCUREMENT_OFFICER`, `FINANCE_OFFICER`).

| Domain / Permission | Super Admin | Lab In-charge | Maintenance Admin | Procurement Officer | Finance Officer |
|---|:-:|:-:|:-:|:-:|:-:|
| `institution:manage` | ✅ | ❌ | ❌ | ❌ | ❌ |
| `departments:read` | ✅ | ✅ | ✅ | ✅ | ✅ |
| `departments:manage` | ✅ | ❌ | ❌ | ❌ | ❌ |
| `labs:read_all` | ✅ | ❌ (assigned only) | ✅ | ✅ | ✅ |
| `labs:manage` | ✅ | ❌ | ❌ | ❌ | ❌ |
| `users:manage` | ✅ | ❌ | ❌ | ❌ | ❌ |
| `roles:manage` | ✅ | ❌ | ❌ | ❌ | ❌ |
| `settings:manage` | ✅ | ❌ | ❌ | ❌ | ❌ |
| `audit:read` | ✅ | ❌ | ❌ | ❌ | Read finance* |
| `inventory:read` | All labs | Assigned labs | All labs | All labs | All labs |
| `inventory:manage` | ✅ | Assigned (view/add request) | Condition update | ❌ | ❌ |
| `inventory:adjust` | ✅ | Assigned (with reason) | ✅ | ❌ | ❌ |
| `transfers:request` | ✅ | Assigned | ✅ | ❌ | ❌ |
| `transfers:approve` | ✅ | ❌ | ✅ | ❌ | ❌ |
| `requests:create` | ✅ | Assigned | ❌ | ❌ | ❌ |
| `requests:read` | All | Assigned / Own | All | Approved+ | Review+ |
| `requests:maintenance_review` | ✅ | ❌ | ✅ | ❌ | ❌ |
| `requests:finance_review` | ✅ | ❌ | ❌ | ❌ | ✅ |
| `incidents:report` | ✅ | Assigned | ✅ | ❌ | ❌ |
| `incidents:manage` | ✅ | ❌ | ✅ | ❌ | ❌ |
| `maintenance:manage` | ✅ | Read assigned | ✅ | ❌ | ❌ |
| `vendors:read` | ✅ | ❌ | Read | ✅ | Read |
| `vendors:manage` | ✅ | ❌ | ❌ | ✅ | ❌ |
| `quotations:manage` | ✅ | ❌ | ❌ | ✅ | Read |
| `po:manage` | ✅ | ❌ | ❌ | ✅ | Read |
| `po:approve` | ✅ | ❌ | ❌ | ✅ (below threshold) | ✅ (above threshold) |
| `grn:create` | ✅ | Confirm assigned delivery | ❌ | ✅ | Read |
| `invoices:manage` | ✅ | ❌ | ❌ | Record | Verify & Pay |
| `budgets:read` | All | Assigned lab | Summary | Availability | All |
| `budgets:manage` | ✅ | ❌ | ❌ | ❌ | ✅ |
| `reports:read` | All | Assigned lab | Maintenance | Procurement | Financial |

\*Finance Officers can read financial/budget audit entries; Super Admin reads all audit logs.

## Enforcement Guarantees
1. Every protected route attaches `authenticate` middleware (verifies JWT signature, expiry, token type, and active user status).
2. Route declares required permission(s) via `requirePermission(...)`.
3. Endpoints accepting `laboratoryId` or resolving a resource owning a `laboratoryId` invoke `assertLabAccess(user, labId)`. Manipulated `laboratoryId` values return `403 Forbidden` and write a security audit event.
4. No permission list is hardcoded on the frontend as a security boundary; the frontend uses server-returned `permissions` solely for UI visibility.
