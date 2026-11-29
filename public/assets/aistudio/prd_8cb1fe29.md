# PRD: Integrated Event Operations & Real-Time Incident Response (IEOIR)

Team: **Kinetix**
Version: 1.0 (Hackathon)
Owner: Team Kinetix
Status: Ready for build

---

## 0. How to Use This Document

- Build milestones in order: M0 → M7 (Section 13).
- Items marked **[MUST]** are required for the demo. Items marked **[STRETCH]** may be skipped.
- Anything not stated here is out of scope. If you need an assumption, pick the simplest option and record it in `DECISIONS.md`.
- Use the exact names for enums, routes, and event types defined here. Do not rename them.
- Branding: the product is shown as "IEOIR by Team Kinetix" in the app header, the README, and the pitch deck. The npm package name is `kinetix-ieoir`.

---

## 1. Overview

### 1.1 Problem
Large institutional events in Odisha (university convocations, state sports meets, cultural festivals such as Rath Yatra and the Mukteshwar Dance Festival, government summits) are coordinated through WhatsApp groups, paper checklists, and verbal handoffs. This causes:
- Information gaps: no single source of truth for zone status, staffing, or deliveries.
- Delayed incident response: no clear owner, no acknowledgement tracking, no escalation.
- Post-event accountability failure: no reliable timeline of who did what and when.

### 1.2 Solution
A web platform with three surfaces:
1. **Plan Board:** pre-event setup of zones, staff, tasks, vendors, and deliveries.
2. **Command Center:** live dashboard showing zone occupancy, incidents, alerts, SLA timers, and deliveries.
3. **Field App:** mobile-first view for on-ground staff to complete tasks, submit crowd counts, check in deliveries, and report incidents.

All actions are written to an append-only audit log. A post-event report is generated from that log.

### 1.3 Success Criteria (for demo and judging)
- A Sev-1 incident reported from the Field App appears on the Command Center within 2 seconds.
- Crowd occupancy above 95% in a zone raises a critical alert within 5 seconds of the reading.
- An unacknowledged Sev-1 incident escalates automatically when its acknowledgement SLA expires.
- Every mutation has a corresponding audit row.
- The post-event report shows MTTA, MTTR, SLA compliance, and peak occupancy per zone.
- The full demo runs unattended from the simulator.

---

## 2. Goals and Non-Goals

### 2.1 Goals
- G1 **[MUST]** Single source of truth for event zones, staff, tasks, incidents, and crowd status.
- G2 **[MUST]** Incident lifecycle with routing, acknowledgement, SLA timers, escalation, and timeline.
- G3 **[MUST]** Real-time updates to the Command Center.
- G4 **[MUST]** Rules-based alerts for crowd density, SLA breaches, and overdue tasks.
- G5 **[MUST]** Append-only audit trail and post-event metrics.
- G6 **[MUST]** Repeatable demo via a crowd and incident simulator.
- G7 **[STRETCH]** Deliveries and vendor check-in.
- G8 **[STRETCH]** Offline queueing in the Field App.
- G9 **[STRETCH]** Odia language toggle.

### 2.2 Non-Goals (do not build)
- Ticketing, payments, or attendee registration.
- Real IoT or camera integration. Crowd data comes from manual entry and the simulator.
- Production WhatsApp Business API integration. Use the deep-link channel only.
- Native mobile apps. The Field App is a responsive web page.
- Multi-tenant billing, SSO, or organisation onboarding flows.
- Face recognition or any biometric processing.
- Automated evacuation or emergency-services dispatch. The system notifies humans; it does not dispatch.

---

## 3. Users, Roles, and Permissions

### 3.1 Roles (enum `Role`)

| Role | Description | Typical Surface |
|---|---|---|
| `EVENT_DIRECTOR` | Overall authority; receives all Sev-1 escalations | Command Center |
| `COMMAND_OPERATOR` | Monitors dashboard, assigns incidents, sends broadcasts | Command Center |
| `ZONE_LEAD` | Owns a zone; receives incidents and alerts for that zone | Command Center (zone-scoped), Field App |
| `SECURITY` | Crowd and incident response | Field App |
| `MEDICAL` | Medical incidents | Field App |
| `VENDOR_COORD` | Deliveries and vendor issues | Field App, Plan Board (deliveries) |
| `VOLUNTEER` | General tasks, lost-person reports | Field App |
| `AUDITOR` | Read-only access to audit log and reports | Reports |

### 3.2 Permission Matrix

| Action | EVENT_DIRECTOR | COMMAND_OPERATOR | ZONE_LEAD | SECURITY | MEDICAL | VENDOR_COORD | VOLUNTEER | AUDITOR |
|---|---|---|---|---|---|---|---|---|
| Create event | ✔ | | | | | | | |
| Edit zones, staff, tasks | ✔ | ✔ | own zone | | | | | |
| Create incident | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | |
| Acknowledge / assign incident | ✔ | ✔ | own zone | | | | | |
| Change incident status | ✔ | ✔ | own zone | assigned | assigned | assigned | assigned | |
| Escalate incident | ✔ | ✔ | ✔ | | | | | |
| Submit crowd reading | ✔ | ✔ | own zone | ✔ | | | | |
| Complete task | ✔ | ✔ | own zone | assigned | assigned | assigned | assigned | |
| Send broadcast | ✔ | ✔ | | | | | | |
| Acknowledge alert | ✔ | ✔ | own zone | | | | | |
| View audit log / reports | ✔ | ✔ | | | | | | ✔ |

Permissions are enforced **server-side** on every API route. The UI hides controls as a convenience only.

---

## 4. Glossary

- **Zone:** A physical area of the venue (gate, stage, food court, medical tent, parking, VIP enclosure, general ground).
- **Occupancy %:** Latest crowd count divided by zone capacity, multiplied by 100.
- **Incident:** A reported situation requiring a response. Has type, severity, zone, status, and timeline.
- **Alert:** A system-generated notification from a rule (for example, crowd threshold or SLA breach).
- **SLA:** Time limit for acknowledgement and resolution, by severity.
- **Escalation:** Re-routing an incident to a higher authority when its SLA is breached.
- **Audit event:** An immutable record of a state change.
- **Run-of-show phase:** `SETUP`, `OPERATIONS`, or `TEARDOWN`.

---

## 5. Feature Requirements

### F1. Authentication and Session **[MUST]**

**Description:** Users log in with phone number and 4-digit PIN. A signed HTTP-only cookie holds the session. Seed script creates one user per role.

**User stories**
- As a staff member, I log in with my phone and PIN so I can access my event.
- As a user, I am redirected to the screen appropriate to my role after login.

**Acceptance criteria**
- AC1.1 Given valid phone and PIN, POST `/api/auth/login` returns 200 and sets cookie `ieoir_session`.
- AC1.2 Given an invalid PIN, the response is 401 and does not reveal whether the phone exists.
- AC1.3 After 5 consecutive failed attempts for one phone, login is locked for 5 minutes (return 429).
- AC1.4 `GET /api/auth/me` returns the user and their event assignments.
- AC1.5 `POST /api/auth/logout` clears the cookie.
- AC1.6 `EVENT_DIRECTOR` and `COMMAND_OPERATOR` land on `/command/[eventId]`. All other roles land on `/field/[eventId]`.

---

### F2. Event and Zone Setup (Plan Board) **[MUST]**

**Description:** Create an event and define its zones with capacity and location.

**User stories**
- As an Event Director, I create an event with name, type, venue, start and end times, and expected attendance.
- As an Operator, I define zones with capacity and map coordinates so the system can monitor crowd density.

**Acceptance criteria**
- AC2.1 Event type must be one of: `CONVOCATION`, `SPORTS_MEET`, `CULTURAL_FESTIVAL`, `GOVT_SUMMIT`, `OTHER`.
- AC2.2 Event status transitions: `PLANNING` → `LIVE` → `CLOSED`. Invalid transitions return 409.
- AC2.3 Zones must have `capacity > 0`. Zone types: `GATE`, `STAGE`, `FOOD`, `PARKING`, `MEDICAL`, `VIP`, `GENERAL`.
- AC2.4 Zone `lat` and `lng` are optional. If present, the map displays the zone at that location.
- AC2.5 Deleting a zone with open incidents or crowd readings is blocked (409). Soft-delete is acceptable.

---

### F3. Staff Roster and Task Board **[MUST]**

**Description:** Assign staff to zones and roles. Track setup and operations tasks in a kanban board. This replaces paper checklists.

**User stories**
- As an Operator, I assign each staff member to a zone and role.
- As a Zone Lead, I see my zone's tasks and mark them done.
- As an Event Director, I see overdue tasks across all zones.

**Acceptance criteria**
- AC3.1 Each `StaffAssignment` links a user, an event, a role, and optionally a zone.
- AC3.2 Task statuses: `TODO`, `IN_PROGRESS`, `DONE`, `BLOCKED`.
- AC3.3 Marking a task `DONE` sets `completedAt` and `completedBy` and writes an audit event.
- AC3.4 A task with `dueAt` in the past and status not `DONE` produces a `TASK_OVERDUE` alert once (not repeatedly).
- AC3.5 The kanban board groups tasks by status and filters by phase and zone.

---

### F4. Incident Management **[MUST]**

This is the core feature. Build it first and test it fully.

**Description:** Any authorised staff member can report an incident. The system routes it, starts SLA timers, tracks acknowledgement and resolution, escalates when SLAs are breached, and records a full timeline.

**Incident types (enum `IncidentType`):**
`MEDICAL`, `CROWD_SURGE`, `STAMPEDE_RISK`, `FIGHT_OR_SECURITY`, `FIRE_OR_SMOKE`, `LOST_PERSON`, `VENDOR_ISSUE`, `INFRASTRUCTURE` (power, water, toilets, lighting), `OTHER`.

**Severity (enum `Severity`):**
- `SEV1`: Immediate threat to life or safety.
- `SEV2`: Significant disruption, potential for harm.
- `SEV3`: Minor issue, no immediate risk.

**Statuses (enum `IncidentStatus`):**
`OPEN` → `ACKNOWLEDGED` → `IN_PROGRESS` → `RESOLVED` → `CLOSED`, plus `ESCALATED` as a flag that can be applied while `OPEN`, `ACKNOWLEDGED`, or `IN_PROGRESS`.

**Routing rules (see Section 6.3):** Each incident type maps to one or more teams. The system assigns the incident to an on-duty staff member in the affected zone who holds a matching role. If none is available, it goes to the zone's `ZONE_LEAD`, then to `COMMAND_OPERATOR`.

**User stories**
- As a field staffer, I report an incident in under 30 seconds from my phone.
- As a Command Operator, I see new incidents at the top of the feed with severity colours and SLA countdowns.
- As a Zone Lead, I acknowledge an incident and it stops the acknowledgement timer.
- As an Event Director, I am notified immediately of any Sev-1 incident.
- As an AUDITOR, I can see the exact timeline of every action on an incident.

**Acceptance criteria**
- AC4.1 POST `/api/events/:id/incidents` with type, severity, zoneId, and title creates an incident with `status=OPEN` and `reportedAt=now`.
- AC4.2 On creation, routing assigns `assignedTeam` and `assigneeId` per Section 6.3, and creates an audit event `CREATED` and an alert.
- AC4.3 Sev-1 creation generates an `INCIDENT_SEV1` alert, notifies `EVENT_DIRECTOR` and the zone's `ZONE_LEAD`, and publishes `incident.created` on the realtime channel within 2 seconds.
- AC4.4 `ackDueAt = reportedAt + ackSLA(severity)`. `resolveDueAt = reportedAt + resolveSLA(severity)`. Values from Section 6.2.
- AC4.5 POST `/api/incidents/:id/ack` sets `ackedAt`, changes status to `ACKNOWLEDGED`, and writes a timeline event. Acknowledging an already-acknowledged incident returns 409.
- AC4.6 POST `/api/incidents/:id/status` validates transitions. Setting `RESOLVED` requires a `resolutionNote` of at least 10 characters and sets `resolvedAt`.
- AC4.7 Reassigning an incident (POST `/api/incidents/:id/assign`) is allowed for `COMMAND_OPERATOR` and `EVENT_DIRECTOR` and writes a timeline event with the old and new assignee.
- AC4.8 If `now > ackDueAt` and `ackedAt` is null, the escalation engine sets `ESCALATED`, raises the target to the next level (Section 6.4), and writes a timeline event `ESCALATED`. This runs on a 15-second scheduler tick.
- AC4.9 Comments can be added at any time (POST `/api/incidents/:id/comments`). Comments are immutable once posted.
- AC4.10 Incident detail shows the complete timeline in chronological order.
- AC4.11 An incident cannot be closed until it is `RESOLVED`.

---

### F5. Field App **[MUST]**

**Description:** A mobile-first web page for on-ground staff at `/field/[eventId]`.

**Screens**
1. **My Board:** Assigned tasks as large checkboxes. Current zone's status (occupancy colour). Open incidents assigned to me.
2. **Report Incident:** Big red "Report Incident" button. Form has type (icon grid), severity (three large buttons), zone (auto-selected from GPS if available, otherwise dropdown), and a one-line description.
3. **Crowd Counter (for Zone Lead and Security):** Current count with +10, +50, −10, −50 buttons and a "Save reading" button. Shows last-updated time.
4. **Deliveries (STRETCH):** Check-in button for expected deliveries.

**Acceptance criteria**
- AC5.1 Layout works at 360px width. All tap targets are at least 44px.
- AC5.2 Submitting an incident shows a confirmation within 1 second, even on a slow connection (optimistic UI, with retry on failure).
- AC5.3 If the device has no network, the incident is stored in `localStorage` and retried every 10 seconds until it succeeds. (Required for MUST; the full offline sync is STRETCH.)
- AC5.4 Crowd counter submission stores a reading with source `MANUAL`.

---

### F6. Command Center Dashboard **[MUST]**

**Description:** The live operations screen at `/command/[eventId]`.

**Panels**
1. **KPI strip:** Open incidents, Sev-1 open, SLA breaches, overdue tasks, zones at CRITICAL, deliveries delayed.
2. **Zone map or zone grid:** Each zone coloured by occupancy band (green < 80%, amber 80–94%, red ≥ 95%, grey = stale). Click a zone to see its sparkline and recent incidents.
3. **Incident feed:** Sorted by severity then by age. Each row shows type, zone, severity, status, and SLA countdown.
4. **Alert panel:** Unacknowledged alerts with an "Acknowledge" button.
5. **Broadcast composer:** Send a message to all staff, a role, or a zone.

**Acceptance criteria**
- AC6.1 Panels update in real time (Section 8.3) without page refresh.
- AC6.2 SLA countdowns update every second and turn red at 0.
- AC6.3 Clicking an incident opens the incident detail view with the timeline and actions.
- AC6.4 Zone colours update within 5 seconds of a new crowd reading.
- AC6.5 A stale zone (no reading for 10 minutes) displays grey with the label "No data for 10 min".

---

### F7. Crowd Monitoring and Alerts **[MUST]**

**Description:** Store crowd readings, compute occupancy, and raise alerts by rule.

**Acceptance criteria**
- AC7.1 POST `/api/zones/:id/readings` with `count` (integer ≥ 0) stores a `CrowdReading`. Counts above `1.5 × capacity` are accepted but flagged `suspect=true` and generate an alert asking for verification.
- AC7.2 Occupancy band is computed by the rules engine (Section 6.1).
- AC7.3 Entering CRITICAL creates a `CAPACITY_CRITICAL` alert. Entering WARN creates a `CAPACITY_WARN` alert. Alerts are not repeated while the zone remains in the same band.
- AC7.4 Rapid build-up: if occupancy rises by 15 or more percentage points within any 5-minute window, raise `CAPACITY_CRITICAL` with message "Rapid build-up".
- AC7.5 Clearing: a zone returns to normal only when occupancy falls below 75% (hysteresis). Prevents flapping.
- AC7.6 GET `/api/events/:id/crowd/current` returns the latest reading and band for every zone.
- AC7.7 GET `/api/events/:id/crowd/history?zoneId=&minutes=` returns time-series data for sparklines.

---

### F8. Alerts and Broadcasts **[MUST]**

**Acceptance criteria**
- AC8.1 Alerts have `kind`, `severity` (`INFO`, `WARN`, `CRITICAL`), `zoneId` (optional), `message`, `createdAt`, `ackedBy`, `ackedAt`.
- AC8.2 POST `/api/alerts/:id/ack` marks an alert acknowledged. Acknowledged alerts leave the active panel but remain in history.
- AC8.3 POST `/api/events/:id/broadcasts` with `audience` (`ALL`, `ROLE:<Role>`, `ZONE:<zoneId>`) and `message` (max 500 chars) creates a broadcast, publishes `broadcast.created`, and generates `NotificationDispatch` records for each recipient.
- AC8.4 Each dispatch records `channel` (`IN_APP` or `WHATSAPP_LINK`). For `WHATSAPP_LINK`, the system generates a `wa.me` URL with the pre-filled message. Clicking it in the dashboard opens WhatsApp for the operator to send manually.
- AC8.5 Broadcasts are rate-limited to 10 per minute per event.

---

### F9. Logistics: Vendors and Deliveries **[STRETCH]**

**Acceptance criteria**
- AC9.1 Deliveries have `expectedAt`, `status` (`EXPECTED`, `ARRIVED`, `DELAYED`, `RECEIVED`, `REJECTED`), `vendorId`, and `gateZoneId`.
- AC9.2 POST `/api/deliveries/:id/checkin` sets `arrivedAt` and status `ARRIVED`.
- AC9.3 If `now > expectedAt + 30 min` and status is still `EXPECTED`, set status `DELAYED` and raise `DELIVERY_DELAY` alert once.
- AC9.4 Dashboard shows count of delayed deliveries in the KPI strip.

---

### F10. Audit Log and Post-Event Report **[MUST]**

**Acceptance criteria**
- AC10.1 Every mutating API call writes an `AuditLog` row: `actorId`, `action`, `entity`, `entityId`, `before` (JSON, nullable), `after` (JSON), `at`.
- AC10.2 The audit table has no UPDATE or DELETE paths in the codebase. Enforce with a lint rule or a repository wrapper.
- AC10.3 GET `/api/events/:id/audit?entity=&from=&to=` is paginated (50 per page) and readable by `AUDITOR`, `COMMAND_OPERATOR`, and `EVENT_DIRECTOR`.
- AC10.4 GET `/api/events/:id/report` returns JSON containing the metrics in Section 9.2. The page `/reports/[eventId]` renders the same data and has a "Print" button that produces a clean print layout.
- AC10.5 The report includes a chronological list of all Sev-1 and Sev-2 incidents with their timelines.

---

## 6. Business Rules (implement as pure functions in `/lib/rules`)

### 6.1 Occupancy Bands

```
occupancyPct = count / capacity * 100
band =
  STALE     if no reading in last 10 minutes
  CRITICAL  if occupancyPct >= 95
  WARN      if occupancyPct >= 80
  NORMAL    otherwise

Hysteresis: a zone currently in CRITICAL stays CRITICAL until < 75.
            a zone currently in WARN stays WARN until < 70.
Rapid build-up: (occupancyPct_now - occupancyPct_5minAgo) >= 15  → CRITICAL
```

### 6.2 SLA Table

| Severity | Acknowledge within | Resolve within |
|---|---|---|
| SEV1 | 2 minutes | 30 minutes |
| SEV2 | 5 minutes | 60 minutes |
| SEV3 | 15 minutes | 240 minutes |

### 6.3 Routing Table

| Incident Type | Primary Team | Secondary Team |
|---|---|---|
| MEDICAL | MEDICAL | ZONE_LEAD |
| CROWD_SURGE | SECURITY | ZONE_LEAD |
| STAMPEDE_RISK | SECURITY | ZONE_LEAD |
| FIGHT_OR_SECURITY | SECURITY | ZONE_LEAD |
| FIRE_OR_SMOKE | SECURITY | ZONE_LEAD |
| LOST_PERSON | VOLUNTEER | SECURITY |
| VENDOR_ISSUE | VENDOR_COORD | ZONE_LEAD |
| INFRASTRUCTURE | ZONE_LEAD | VOLUNTEER |
| OTHER | ZONE_LEAD | COMMAND_OPERATOR |

Selection: prefer an on-duty staff member with the primary team role assigned to the incident's zone. If none, use the secondary team. If none, assign to the zone's `ZONE_LEAD`. If none, assign to `COMMAND_OPERATOR` and raise a `ROUTING_FALLBACK` alert.

FIRE_OR_SMOKE and STAMPEDE_RISK also create a **manual task** on the Command Operator's board: "Verify external emergency services contact." The system does not contact external services.

### 6.4 Escalation Ladder

| Level | Target | Trigger |
|---|---|---|
| L0 | Assigned responder | Initial routing |
| L1 | Zone Lead for the zone | Ack SLA breached |
| L2 | Command Operator | Ack SLA breached by a further 2 minutes, or Sev-1 with no L1 ack |
| L3 | Event Director | Sev-1 with no ack after L2, or any incident unresolved past 2× resolve SLA |

Each escalation writes an audit event and an alert. Re-notify the current target every 2 minutes, up to 3 times.

### 6.5 Alert Deduplication
An alert with the same `kind` and `zoneId` (or `incidentId`) that is still unacknowledged is not re-created. Instead, increment `repeatCount` on the existing alert.

### 6.6 Task Overdue
Checked every 60 seconds. Create `TASK_OVERDUE` once per task.

---

## 7. Data Model

Use Prisma. Field names below are the contract. Add `createdAt` and `updatedAt` to every table unless stated.

**User**
- `id` (cuid), `name`, `phone` (unique), `pinHash`, `failedLogins` (int), `lockedUntil` (datetime, nullable)

**Event**
- `id`, `name`, `type` (EventType), `venue`, `startsAt`, `endsAt`, `status` (PLANNING | LIVE | CLOSED), `expectedAttendance` (int)

**Zone**
- `id`, `eventId`, `name`, `type` (ZoneType), `capacity` (int), `lat` (float, nullable), `lng` (float, nullable), `deletedAt` (nullable)

**StaffAssignment**
- `id`, `eventId`, `userId`, `role` (Role), `zoneId` (nullable), `onDuty` (boolean)

**Task**
- `id`, `eventId`, `zoneId` (nullable), `phase` (SETUP | OPERATIONS | TEARDOWN), `title`, `description`, `dueAt` (nullable), `status` (TaskStatus), `assigneeId` (nullable), `completedAt`, `completedBy`, `overdueAlertedAt`

**CrowdReading**
- `id`, `zoneId`, `count` (int), `source` (MANUAL | SIMULATED | SENSOR), `suspect` (boolean), `recordedAt`, `recordedBy` (nullable)

**Incident**
- `id`, `eventId`, `zoneId`, `type` (IncidentType), `severity` (Severity), `title`, `description`, `status` (IncidentStatus), `escalationLevel` (int, 0–3), `escalated` (boolean), `assignedTeam` (Role), `assigneeId` (nullable), `reporterId`, `reportedAt`, `ackDueAt`, `ackedAt`, `resolveDueAt`, `resolvedAt`, `resolutionNote`, `lat`, `lng`

**IncidentEvent** (timeline; append-only)
- `id`, `incidentId`, `actorId` (nullable for system), `kind` (CREATED | ROUTED | ACKED | ASSIGNED | STATUS_CHANGED | COMMENT | ESCALATED | RESOLVED | NOTIFIED), `payload` (JSON), `at`

**Alert**
- `id`, `eventId`, `zoneId` (nullable), `incidentId` (nullable), `kind` (AlertKind), `severity` (INFO | WARN | CRITICAL), `message`, `repeatCount` (int), `ackedBy` (nullable), `ackedAt` (nullable)

**Broadcast**
- `id`, `eventId`, `audience` (string), `message` (max 500), `sentBy`, `sentAt`

**NotificationDispatch**
- `id`, `broadcastId` (nullable), `alertId` (nullable), `userId`, `channel` (IN_APP | WHATSAPP_LINK), `payload`, `sentAt`, `readAt`

**Vendor** [STRETCH]: `id`, `eventId`, `name`, `category`, `contactPhone`
**Delivery** [STRETCH]: `id`, `eventId`, `vendorId`, `description`, `expectedAt`, `arrivedAt`, `gateZoneId`, `status` (DeliveryStatus)

**AuditLog**
- `id`, `eventId`, `actorId` (nullable), `action` (string, e.g. `incident.ack`), `entity`, `entityId`, `before` (JSON, nullable), `after` (JSON), `at`

**Enums:** EventType, ZoneType, Role, TaskStatus, IncidentType, Severity, IncidentStatus, AlertKind (`CAPACITY_WARN`, `CAPACITY_CRITICAL`, `INCIDENT_SEV1`, `INCIDENT_SLA_BREACH`, `INCIDENT_ESCALATED`, `TASK_OVERDUE`, `DELIVERY_DELAY`, `ROUTING_FALLBACK`, `SUSPECT_COUNT`, `RAPID_BUILDUP`), DeliveryStatus.

---

## 8. API and Realtime Contract

All responses are JSON. Errors use `{ "error": { "code": "STRING", "message": "..." } }`. Validate every request body with Zod.

### 8.1 REST Endpoints

**Auth**
- POST `/api/auth/login`
- POST `/api/auth/logout`
- GET `/api/auth/me`

**Events**
- GET `/api/events`
- POST `/api/events`
- GET `/api/events/:id`
- PATCH `/api/events/:id/status`

**Zones**
- GET `/api/events/:id/zones`
- POST `/api/events/:id/zones`
- PATCH `/api/zones/:id`
- DELETE `/api/zones/:id`

**Staff**
- GET `/api/events/:id/staff`
- POST `/api/events/:id/staff`
- PATCH `/api/staff/:id` (toggle `onDuty`)

**Tasks**
- GET `/api/events/:id/tasks?phase=&zoneId=&status=`
- POST `/api/events/:id/tasks`
- PATCH `/api/tasks/:id`

**Crowd**
- POST `/api/zones/:id/readings`
- GET `/api/events/:id/crowd/current`
- GET `/api/events/:id/crowd/history?zoneId=&minutes=`

**Incidents**
- GET `/api/events/:id/incidents?status=&severity=&zoneId=`
- POST `/api/events/:id/incidents`
- GET `/api/incidents/:id` (includes timeline)
- POST `/api/incidents/:id/ack`
- POST `/api/incidents/:id/assign` body: `{ assigneeId }`
- POST `/api/incidents/:id/status` body: `{ status, resolutionNote? }`
- POST `/api/incidents/:id/escalate` body: `{ reason }` (manual escalation)
- POST `/api/incidents/:id/comments` body: `{ text }`

**Alerts**
- GET `/api/events/:id/alerts?active=true`
- POST `/api/alerts/:id/ack`

**Broadcasts**
- GET `/api/events/:id/broadcasts`
- POST `/api/events/:id/broadcasts`

**Logistics [STRETCH]**
- GET `/api/events/:id/deliveries`
- POST `/api/events/:id/deliveries`
- POST `/api/deliveries/:id/checkin`

**Reports and Audit**
- GET `/api/events/:id/metrics`
- GET `/api/events/:id/report`
- GET `/api/events/:id/audit`

**System**
- GET `/api/health`

### 8.2 Status Codes
200 OK, 201 Created, 400 validation error, 401 unauthenticated, 403 forbidden (role or zone scope), 404 not found, 409 invalid state transition or conflict, 429 rate limited.

### 8.3 Realtime (SSE)

Endpoint: `GET /api/events/:id/stream` (authenticated; server filters events by the user's role and zone scope).

Each message uses this envelope:
```
{ "type": "<event>", "eventId": "...", "at": "ISO-8601", "data": { ... } }
```

| Type | Data | Subscribers |
|---|---|---|
| `incident.created` | incident summary | Command, field staff in zone |
| `incident.updated` | incident summary | Command, assignee |
| `alert.created` | alert | Command, zone leads |
| `alert.acked` | alertId | Command |
| `crowd.updated` | zoneId, count, pct, band | All |
| `task.updated` | task summary | Assignee, Command |
| `broadcast.created` | broadcast | All in audience |
| `delivery.updated` [STRETCH] | delivery summary | Command, VENDOR_COORD |

Client reconnects automatically. On reconnect, the client refetches the current state.

---

## 9. Screens and Metrics

### 9.1 Routes

| Route | Purpose | Roles |
|---|---|---|
| `/login` | Phone and PIN login | All |
| `/command/[eventId]` | Command Center | Director, Operator, Zone Lead (scoped) |
| `/command/[eventId]/incidents/[id]` | Incident detail and timeline | Director, Operator, Zone Lead (scoped), assignee |
| `/plan/[eventId]` | Zones, staff, task board, deliveries | Director, Operator, Zone Lead (scoped) |
| `/field/[eventId]` | Field App | All field roles |
| `/reports/[eventId]` | Post-event report | Director, Operator, Auditor |

### 9.2 Metrics (computed from data, not stored)

- **MTTA** (mean time to acknowledge) per severity: average of `ackedAt - reportedAt`.
- **MTTR** (mean time to resolve) per severity: average of `resolvedAt - reportedAt`.
- **SLA compliance %** per severity: percentage of incidents where `ackedAt <= ackDueAt` and `resolvedAt <= resolveDueAt`.
- **Peak occupancy** per zone: maximum `occupancyPct` and the time it occurred.
- **Alert count** by kind and time bucket (15 minutes).
- **Task completion %** by phase.
- **On-time delivery %** [STRETCH].
- **Escalation count** and the percentage of escalations that ended in resolution.

---

## 10. Non-Functional Requirements

- **Performance:** Local API p95 < 300 ms for list endpoints with up to 500 incidents. Realtime delivery < 2 s from write to dashboard.
- **Reliability:** Scheduler jobs (escalation, overdue tasks, delivery delays, stale zones) must survive a restart. They read state from the database and do not rely on in-memory timers alone.
- **Security:** Server-side RBAC on every route. Passwords and PINs are hashed (argon2 or bcrypt). PINs are never logged. Rate limit login. Session cookie is HTTP-only, SameSite=Lax, and Secure in production.
- **Privacy:** Phone numbers are masked on the Command Center (`+91 ******1234`) except for `EVENT_DIRECTOR`. Store only what is needed. Design with the Digital Personal Data Protection Act, 2023 in mind. Document the data retention policy in `DECISIONS.md`.
- **Accessibility:** Colour is never the only signal (use icons and text labels). Keyboard navigable on the command screen. Minimum contrast 4.5:1.
- **Responsiveness:** Command Center works on a 1366px laptop and a 1920px monitor. Field App works at 360px.
- **Localisation:** All user-facing strings live in `/lib/i18n/en.json`. Odia (`or.json`) is a STRETCH item.
- **Low bandwidth:** Keep the Field App bundle under 300 KB gzipped on the field route. Lazy-load the map.
- **Observability:** Structured JSON logs for every incident state change and alert. One `/api/health` endpoint.

---

## 11. Tech Stack and Repository Structure

**Stack**
- Next.js (App Router), TypeScript (strict), Tailwind CSS, shadcn/ui
- Prisma with SQLite for development; PostgreSQL for deployment
- Zod for validation
- Leaflet + react-leaflet for maps; Recharts for sparklines
- Vitest for unit tests; Playwright for one smoke test
- Scheduler: a `lib/scheduler.ts` module started from a Next.js instrumentation hook, running tick functions every 15 s (escalation), 60 s (overdue tasks, stale zones, delivery delays)

**Structure**
```
/app
  /login
  /command/[eventId]/page.tsx
  /command/[eventId]/incidents/[id]/page.tsx
  /plan/[eventId]/page.tsx
  /field/[eventId]/page.tsx
  /reports/[eventId]/page.tsx
  /api/... (route handlers, one folder per resource)
/components
/lib
  db.ts                 (Prisma client)
  auth.ts               (session, RBAC helpers)
  audit.ts              (audit writer; only write path)
  realtime/bus.ts       (in-process pub/sub; SSE fan-out)
  rules/
    occupancy.ts        (bands, hysteresis, rapid build-up)
    sla.ts              (due-time calculations)
    routing.ts          (team and assignee selection)
    escalation.ts       (ladder and transitions)
    alerts.ts           (dedup and repeatCount)
  notify/
    channel.ts          (interface)
    inApp.ts
    whatsappLink.ts     (wa.me URL builder)
  scheduler.ts
  i18n/en.json
/prisma
  schema.prisma
  seed.ts
/scripts
  simulate.ts           (crowd and incident simulator)
/tests
  rules/*.test.ts
  api/*.test.ts
  e2e/smoke.spec.ts
/AGENTS.md
/DECISIONS.md
/PRD.md
/README.md
```

**Rule:** Business logic lives in `/lib/rules` as pure functions with no database or network access. Route handlers call the rules, then persist, then audit, then publish. Keep this order.

---

## 12. Seed Data and Simulator

### 12.1 Seed (`prisma/seed.ts`)
- One event: "Bhubaneswar Cultural Festival 2025 (Demo)", type `CULTURAL_FESTIVAL`, status `LIVE`, expected attendance 12,000. Clearly labelled as demo data.
- Seven zones:
  - Main Gate A (GATE, capacity 1,500)
  - Main Gate B (GATE, capacity 1,500)
  - Main Stage (STAGE, capacity 6,000)
  - Food Court (FOOD, capacity 800)
  - Medical Tent (MEDICAL, capacity 60)
  - Parking P1 (PARKING, capacity 400)
  - VIP Enclosure (VIP, capacity 300)
- Users (phone / PIN "1234" for all demo accounts):
  - Event Director, Command Operator, one Zone Lead per gate and for the stage, two Security, one Medical, one Vendor Coordinator, three Volunteers, one Auditor.
- 25 tasks across SETUP and OPERATIONS phases, with 2 overdue.
- Two vendors and four deliveries [STRETCH].

### 12.2 Simulator (`scripts/simulate.ts`)
Runs against the local API using a service account. It must be deterministic when given a seed (`--seed 42`).
- **Crowd curve:** Each gate follows a ramp (0 → peak over 20 min), a plateau, and an optional surge. Main Gate B surges to 97% at minute 12 of the demo. Other zones stay between 40% and 75%.
- **Incident script:** At minute 14, a Sev-1 MEDICAL incident is created in Food Court by a field staffer. At minute 18, the Zone Lead for Main Gate B does not acknowledge a Sev-2 CROWD_SURGE, so it escalates.
- **Speed control:** `--speed 1` for real time, `--speed 10` for a fast demo run.
- **Stop control:** Ctrl-C ends the run cleanly.

---

## 13. Milestones (build in order)

Each milestone has a Definition of Done (DoD). Do not start the next milestone until the current DoD checks all pass and the code is committed with the milestone ID in the message.

### M0: Scaffold
- Next.js, TypeScript, Tailwind, shadcn/ui, Prisma, Zod, Vitest installed
- Schema migrated; seed runs
- Login page and `/api/auth/login`, `/api/auth/me`, `/api/auth/logout` working
- `/api/health` returns 200
- **DoD:** A seeded user can log in and see a role-appropriate placeholder page. `npm test` runs (even if empty). `AGENTS.md`, `PRD.md`, and `DECISIONS.md` exist.

### M1: Plan Board
- Event and zone CRUD (F2)
- Staff assignment (F3)
- Task CRUD and kanban (F3)
- Audit writer used by all mutations (F10 partial)
- **DoD:** Kanban shows seeded tasks grouped by status. Marking a task done writes an audit row. Overdue tasks are identified (no alert yet). Unit tests for event status transitions pass.

### M2: Incident Lifecycle (core)
- Incident create, routing, SLA due times, ack, assign, status changes, resolution, comments, timeline (F4)
- Field App "Report Incident" screen (F5 part)
- Escalation engine and scheduler tick (F4 AC4.8)
- Alerts for Sev-1 and escalation (F8 partial)
- **DoD:** Unit tests cover all of Section 6.2, 6.3, 6.4. An integration test creates a Sev-1, does not ack it, and sees escalation to L1 within the tick. Incident detail shows the full timeline. Field App submits an incident in under 30 seconds.

### M3: Realtime
- SSE endpoint and in-process bus (Section 8.3)
- Command Center with KPI strip, incident feed, alert panel (F6 partial)
- Client reconnect and refetch
- **DoD:** Creating an incident from one browser window shows it in another within 2 seconds. Ack updates the countdown everywhere. Killing and restarting the dev server reconnects the client.

### M4: Crowd and Map
- Crowd readings, occupancy bands, hysteresis, rapid build-up (F7)
- Zone map or grid with colours, sparklines, stale state (F6)
- Field App crowd counter (F5)
- Crowd alerts with deduplication (F8)
- **DoD:** Submitting a reading of 97% for a zone turns it red within 5 seconds and creates one `CAPACITY_CRITICAL` alert. Submitting 98% again does not create a second alert. Dropping to 70% clears the state (hysteresis). Unit tests cover every band boundary and the hysteresis rule.

### M5: Broadcasts and Alerts Management
- Broadcast composer and dispatch (F8)
- WhatsApp deep-link generation (F8 AC8.4)
- Alert acknowledgement flow (F8 AC8.2)
- Rate limit (AC8.5)
- **DoD:** A broadcast to `ZONE:<id>` reaches only that zone's staff and generates the right dispatch records. The WhatsApp link opens with the message pre-filled. Rate limit returns 429 on the 11th broadcast in a minute.

### M6: Audit and Report
- Audit query endpoint (F10)
- Metrics computation (Section 9.2)
- Report page with print layout (F10)
- **DoD:** After a demo run, the report shows non-empty MTTA and MTTR per severity, peak occupancy per zone, and a timeline for each Sev-1 and Sev-2 incident. The print view fits on A4 in portrait.

### M7: Simulator and Polish
- `scripts/simulate.ts` with seeded determinism (Section 12.2)
- Empty, loading, and error states on every screen
- Responsive check at 360px and 1366px
- Playwright smoke test: login → create incident → ack → resolve
- **DoD:** `npm run demo` runs the full 20-minute scenario at `--speed 10` without manual input. The smoke test passes. No console errors on the command screen during the demo.

### STRETCH Milestones (only after M7 DoD)
- S1: Deliveries and vendors (F9)
- S2: Field App offline queue with full sync (F5 AC5.3 extended)
- S3: Odia localisation (`or.json`)
- S4: Incident photo upload

---

## 14. Testing Requirements

- **Unit (Vitest), required:**
  - Occupancy bands, boundaries (79.9, 80, 94.9, 95), hysteresis (75 and 70 thresholds), rapid build-up
  - SLA due times for all three severities
  - Routing: primary available, primary missing (secondary used), none available (fallback alert)
  - Escalation ladder transitions and timing
  - Alert deduplication
  - Event and incident status transition validation
- **API integration (Vitest with test database), required:**
  - Each endpoint in Section 8.1 returns the documented status codes for success, validation failure, unauthenticated, forbidden, and invalid state
  - Scope enforcement: a Zone Lead cannot ack an incident in another zone
- **E2E (Playwright), required:** One smoke test covering login, incident creation, ack, and resolution.
- **Manual, required before demo:** Run the simulator, watch the command screen, check the audit log matches what the screen showed.

---

## 15. Demo Scenario (acceptance test for the whole product)

1. Log in as Command Operator. Show the command screen with all zones green.
2. Start `npm run demo`. Main Gate B climbs to amber, then red at minute 12. A `CAPACITY_CRITICAL` alert appears and shows "Rapid build-up" in its message.
3. Log in as Zone Lead (Main Gate B) on a second device. Acknowledge the alert. The alert leaves the active panel.
4. At minute 14, a Sev-1 MEDICAL incident appears from Food Court. The Medical team is routed and the countdown starts. Event Director receives an in-app notification.
5. Do not acknowledge it for 2 minutes. It escalates to L1 (Zone Lead for Food Court). Show the timeline entry.
6. Acknowledge at L1. Resolve with a note of 10 or more characters.
7. Open the post-event report after the run completes. Verify MTTA, MTTR, and the timeline match what was displayed live.

**Pass condition:** All seven steps complete with no manual database edits and no page refreshes.

---

## 16. Assumptions and Open Questions

- **A1:** Crowd counts come from manual entry and simulation. No sensor integration is in scope.
- **A2:** The system informs humans and does not contact external emergency services.
- **A3:** WhatsApp messages are sent manually by a human using deep links. Automated sending requires WhatsApp Business API approval, which is out of scope.
- **A4:** One event runs at a time per deployment for the hackathon. Multi-event isolation is by `eventId` filtering only.
- **A5:** Staff are pre-registered by the Event Director. Self-registration is out of scope.
- **Q1 (decide at M0):** Use Socket.IO instead of SSE if the team has prior experience with it. Record the decision in `DECISIONS.md`.
- **Q2 (decide at M1):** Store the event timezone as `Asia/Kolkata` for all time displays.

---

## 17. Glossary of Enums (quick reference)

- EventType: `CONVOCATION`, `SPORTS_MEET`, `CULTURAL_FESTIVAL`, `GOVT_SUMMIT`, `OTHER`
- ZoneType: `GATE`, `STAGE`, `FOOD`, `PARKING`, `MEDICAL`, `VIP`, `GENERAL`
- Role: `EVENT_DIRECTOR`, `COMMAND_OPERATOR`, `ZONE_LEAD`, `SECURITY`, `MEDICAL`, `VENDOR_COORD`, `VOLUNTEER`, `AUDITOR`
- TaskStatus: `TODO`, `IN_PROGRESS`, `DONE`, `BLOCKED`
- IncidentType: `MEDICAL`, `CROWD_SURGE`, `STAMPEDE_RISK`, `FIGHT_OR_SECURITY`, `FIRE_OR_SMOKE`, `LOST_PERSON`, `VENDOR_ISSUE`, `INFRASTRUCTURE`, `OTHER`
- Severity: `SEV1`, `SEV2`, `SEV3`
- IncidentStatus: `OPEN`, `ACKNOWLEDGED`, `IN_PROGRESS`, `RESOLVED`, `CLOSED`
- DeliveryStatus: `EXPECTED`, `ARRIVED`, `DELAYED`, `RECEIVED`, `REJECTED`