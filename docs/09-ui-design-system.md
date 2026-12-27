# LabSphere — UI Design System

## 1. Aesthetic Direction
Enterprise institutional ERP: crisp, high-density, low-noise, desktop-first with responsive tablet and mobile layouts. Zero gimmicks, zero glassmorphism, zero emojis.

## 2. Color Tokens
| Token | Hex | Usage |
|---|---|---|
| Primary Navy | `#0F172A` | Sidebar background, primary headings, high-emphasis headers |
| Primary Blue | `#2563EB` | Primary actions, active nav state, links, focus rings |
| Background | `#F8FAFC` | Main app canvas |
| Surface | `#FFFFFF` | Cards, tables, modals, top bar |
| Text Primary | `#1E293B` | Body text, cell values |
| Text Secondary | `#64748B` | Captions, labels, metadata |
| Border | `#E2E8F0` | Dividers, table rows, card borders |
| Success | `#16A34A` | Approved, Available, Received, Verified |
| Warning | `#D97706` | Pending, Clarification, Low Stock, Expiring |
| Danger | `#DC2626` | Damaged, Missing, Rejected, Over Budget, Critical |

## 3. Typography
- Font family: `Inter`, system sans-serif fallback.
- Numeric tabular alignment (`tabular-nums`) for all currency, quantities, percentages, and IDs.
- Hierarchy: Page Title `20px/28px Semibold`, Section Title `15px/22px Semibold`, Card Label `12px/16px Medium`, Body `14px/20px Regular`, Table Cell `13px/18px`.

## 4. Layout Shell
- Collapsible left sidebar (`248px` expanded / `72px` collapsed) in Primary Navy (`#0F172A`).
- Top bar (`60px`): Breadcrumbs, global search trigger, notification bell with live unread badge, user avatar & role menu.
- Content canvas: max-width flexible with `24px` gutters (`16px` on mobile).

## 5. Core Components
- `KpiCard`: Icon, metric label, tabular value, optional sub-label/trend.
- `StatusBadge`: Semantic soft-tint pill with border matching status map.
- `DataTable`: Server-side pagination, sortable columns, skeleton loading, empty & error states.
- `Timeline`: Vertical lifecycle history showing status transition, actor, timestamp, and comments.
- `FilterBar`, `ConfirmDialog`, `Modal`, `Drawer`, `Toast`, `MoneyDisplay` (INR formatted).

## 6. Accessibility
- Semantic HTML landmarks (`nav`, `main`, `header`, `table`).
- Visible keyboard focus outlines (`ring-2 ring-blue-600`).
- Form labels linked via `htmlFor`/`id`, `aria-invalid`, and inline error text.
- WCAG AA contrast ratio maintained across badges, buttons, and sidebar navigation.
