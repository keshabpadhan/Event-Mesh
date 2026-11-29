# Architecture & Product Decisions — IEOIR by Team Kinetix

## D1. Unified Express + Vite Full-Stack Runtime
- **Decision**: Run Express (`server.ts` via `tsx`) on port 3000 serving all REST `/api/*` endpoints, authenticated SSE streams, and the in-process background scheduler, with Vite middleware mounted in dev and static `dist/` in production.
- **Rationale**: Matches this workspace's native React + Vite + Express toolchain while preserving every PRD URL route, REST contract, SSE stream, and scheduler interval.

## D2. SQLite + Prisma with App-Level Enum Enforcement
- **Decision**: Use local SQLite via Prisma with automatic demo seeding on startup. Store PRD enums as `String` columns in SQLite and validate strictly via Zod schemas and TypeScript const unions in `src/lib/enums.ts`.
- **Rationale**: Prisma's SQLite connector does not support native database enum types; centralizing enum definitions in `src/lib/enums.ts` enforces exact PRD Section 17 values across API, rules, and UI.

## D3. Persisted Zone Band State & Escalation Re-Notify Tracking
- **Decision**: Persist `currentBand` and `lastReadingAt` on `Zone`, and `lastEscalatedAt`, `lastNotifiedAt`, and `notifyCount` on `Incident`.
- **Rationale**: Ensures crowd hysteresis (`CRITICAL` clears `<75%`, `WARN` clears `<70%`), non-repeating band alerts across acknowledgements, and 2-minute escalation re-notifications (up to 3×) survive server restarts.

## D4. Incident Alert Generation Policy
- **Decision**: Reserve automated incident alerts for `INCIDENT_SEV1`, `INCIDENT_SLA_BREACH`, `INCIDENT_ESCALATED`, and `ROUTING_FALLBACK` (alongside crowd alerts `CAPACITY_WARN`, `CAPACITY_CRITICAL`, `SUSPECT_COUNT`, `RAPID_BUILDUP` and `TASK_OVERDUE`).
- **Rationale**: Matches PRD Section 7 `AlertKind` enum exactly and prevents alert fatigue on routine Sev-2/Sev-3 reports while guaranteeing immediate visibility on critical incidents, SLA breaches, escalations, and routing fallbacks.

## D5. Escalated State Representation
- **Decision**: Model `ESCALATED` as the boolean flag `escalated` combined with `escalationLevel` (0–3) while keeping `IncidentStatus` strictly to `OPEN | ACKNOWLEDGED | IN_PROGRESS | RESOLVED | CLOSED`.
- **Rationale**: Aligns PRD Section 5 F4 ("`ESCALATED` as a flag") with Section 7 and Section 17 data model contracts.

## D6. Realtime Transport (Q1)
- **Decision**: Use Server-Sent Events (`GET /api/events/:id/stream`) backed by an in-process typed pub/sub bus (`src/lib/realtime/bus.ts`) with server-side role and zone-scope filtering and client auto-reconnect + full state refetch.
- **Rationale**: Native browser `EventSource` keeps the Field App bundle lightweight (`<300 KB` gzipped) and satisfies the `<2s` delivery requirement with zero external infrastructure.

## D7. Timezone & Storage (Q2)
- **Decision**: Store all timestamps in UTC in SQLite and display formatted timestamps in `Asia/Kolkata` (IST) across all screens and printed reports.

## D8. Data Retention & Privacy (DPDP Act 2023)
- **Decision**: Store only operational staff fields (name, phone, hashed PIN, event/zone assignment). Mask phone numbers as `+91 ******1234` in API responses for all roles except `EVENT_DIRECTOR`. Never log PINs. Retain operational event records and audit logs for 90 days post-event closure for institutional accountability review, after which personally identifiable staff contact numbers are anonymized while preserving aggregate metrics.

## D9. Scope Discipline
- **Decision**: Strict MVP scope (M0–M7). Stretch milestones S1–S4 (Vendors/Deliveries, Full Offline Sync, Odia toggle, Incident Photo Upload) and all PRD Non-Goals are intentionally excluded.
