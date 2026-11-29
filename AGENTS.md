# AGENTS.md — IEOIR by Team Kinetix

## Project Rules
- Product Name: **IEOIR by Team Kinetix** (`kinetix-ieoir`).
- Scope: Strict MVP (M0–M7). Do not add out-of-scope features (ticketing, IoT sensors, WhatsApp Business API, biometric/face recognition, auto-dispatch, or S1–S4 stretch modules).
- Architecture Order: Every mutating API route MUST execute in strict order:
  1. Validate request payload with Zod
  2. Enforce server-side RBAC and zone scoping
  3. Execute pure business rules from `src/lib/rules/*`
  4. Persist via Prisma (`src/lib/db.ts`)
  5. Write immutable audit row via `writeAudit` (`src/lib/audit.ts`)
  6. Publish typed SSE event via `realtimeBus.publish` (`src/lib/realtime/bus.ts`)
- Business Logic Purity: Modules under `src/lib/rules/` must have zero database, Express, or network imports.
- Audit Immutability: `AuditLog` may only be written via `writeAudit()` in `src/lib/audit.ts`. Never add UPDATE or DELETE paths on `AuditLog`.
- Exact Naming: Keep exact enum values, API routes, and SSE event names from `PRD.md`.
- Privacy: Mask phone numbers (`+91 ******1234`) in API responses except for `EVENT_DIRECTOR`. Never log PINs.
