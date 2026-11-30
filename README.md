# Event Mesh (K.O.R.E.)

**Integrated Event Operations & Real-Time Incident Response** — a unified Plan Board, live Command Center, mobile-first Field App, append-only audit log, and post-event accountability report for large institutional events.

## Tech Stack

- **Framework:** React 19 + React Router DOM 7
- **Build Tool:** Vite 8
- **Server:** Express (via `tsx` on port 3000) with Vite middleware in dev
- **Database:** SQLite via Prisma ORM (auto-seeded on startup)
- **Realtime:** Server-Sent Events (SSE) with in-process pub/sub
- **Styling:** Tailwind CSS 4 + custom design tokens
- **Icons:** Lucide React
- **Charts:** Recharts
- **Forms:** Zod validation
- **Testing:** Vitest

## Project Structure

```
IEOIR-Demo/
├── src/
│   ├── pages/          # Login, Command Center, Plan Board, Field App, Reports, Incident Detail
│   ├── components/     # AppShell, AmbientGradientBackground, ZoneLeafletMap
│   ├── context/        # AuthContext
│   ├── hooks/          # useEventStream
│   ├── lib/            # api, db, audit, rules, format, i18n, enums, realtime
│   ├── server/         # Express API routes
│   ├── main.tsx        # React entry point
│   └── index.css       # Tailwind + Kinetics design tokens
├── prisma/             # Prisma schema + seed
├── scripts/            # simulate.ts (demo simulator)
├── tests/              # API, E2E, and rules tests
├── public/             # Static assets (favicon.svg)
├── index.html          # Vite entry HTML
├── server.ts           # Express + Vite bootstrap
├── vite.config.ts      # Vite configuration
├── tsconfig.json       # TypeScript configuration
├── vitest.config.ts    # Vitest configuration
└── package.json        # Dependencies & scripts
```

## Quick Start

### Prerequisites

- Node.js 18+
- npm (or bun)

### Installation & Setup

```bash
# Install dependencies
npm install

# Push Prisma schema to SQLite database
npm run db:push

# Seed the database with demo event data
npm run db:seed

# Start the development server
npm run dev
```

Open `http://localhost:3000` in your browser.

### Alternative: Using Bun

```bash
bun install
bun run db:push
bun run db:seed
bun run dev
```

## Available Scripts

| Script | Description |
|--------|-------------|
| `npm run dev` | Start development server (Express + Vite with HMR) |
| `npm run start` | Start production server (Node.js) |
| `npm run build` | Build for production (Vite) |
| `npm run preview` | Preview production build locally |
| `npm run lint` | Type-check with TypeScript (`tsc --noEmit`) |
| `npm run test` | Run test suite (Vitest) |
| `npm run db:push` | Push Prisma schema to database |
| `npm run db:seed` | Seed database with demo event data |
| `npm run demo` | Run unattended demo simulator |
| `npm run clean` | Remove `dist/` and `server.js` |

## Demo Accounts

All seeded demo accounts for **Bhubaneswar Cultural Festival 2025 (Demo)** use PIN **`1234`**:

| Role | Name | Phone | Landing Page |
|------|------|-------|-------------|
| `EVENT_DIRECTOR` | Dr. Pradeep Mohanty | `+919861000001` | `/command/:eventId` |
| `COMMAND_OPERATOR` | Ananya Dash | `+919861000002` | `/command/:eventId` |
| `ZONE_LEAD` | Rajesh Panda | `+919861000003` | `/field/:eventId` |
| `ZONE_LEAD` | Sunita Swain | `+919861000004` | `/field/:eventId` |
| `ZONE_LEAD` | Bikram Nayak | `+919861000005` | `/field/:eventId` |
| `ZONE_LEAD` | Meera Sahoo | `+919861000006` | `/field/:eventId` |
| `SECURITY` | Deepak Jena | `+919861000007` | `/field/:eventId` |
| `SECURITY` | Manoj Behera | `+919861000008` | `/field/:eventId` |
| `MEDICAL` | Dr. Swati Mishra | `+919861000009` | `/field/:eventId` |
| `VENDOR_COORD` | Ramesh Tripathy | `+919861000010` | `/field/:eventId` |
| `VOLUNTEER` | Priya Patra | `+919861000011` | `/field/:eventId` |
| `VOLUNTEER` | Subham Rout | `+919861000012` | `/field/:eventId` |
| `VOLUNTEER` | Kavita Biswal | `+919861000013` | `/field/:eventId` |
| `AUDITOR` | Ashok Rath | `+919861000014` | `/reports/:eventId` |

## Pages

| Page | Route | Description |
|------|-------|-------------|
| **Login** | `/login` | Phone + PIN sign-in with demo staff roster |
| **Command Center** | `/command/:eventId` | Live operations dashboard: KPIs, zone map, incident feed, alerts, broadcast composer |
| **Plan Board** | `/plan/:eventId` | Kanban task board, zone management, staff roster, event lifecycle |
| **Field App** | `/field/:eventId` | Mobile-first incident reporting, task management, crowd counter |
| **Reports** | `/reports/:eventId` | Post-event accountability report, audit log, metrics |
| **Incident Detail** | `/command/:eventId/incidents/:id` | Incident timeline, resolution, escalation, reassignment |

## Running the Demo Simulator

With the server running on port 3000:

```bash
npm run demo
```

This runs `scripts/simulate.ts --seed 42 --speed 10`, executing the full 20-minute Bhubaneswar Cultural Festival scenario:
- Main Gate B crowd surge to 97% at minute 12
- Food Court Sev-1 MEDICAL incident at minute 14
- Main Gate B Sev-2 CROWD_SURGE escalation at minute 18

Press `Ctrl-C` to exit cleanly.

## Environment Variables

Create a `.env` file based on `.env.example`:

```bash
cp .env.example .env
```

| Variable | Default | Description |
|----------|---------|-------------|
| `DATABASE_URL` | `file:./dev.db` | SQLite database connection string |
| `PORT` | `3000` | Server port |
| `APP_URL` | `http://localhost:3000` | Public application URL |

## Testing

```bash
# Run all tests
npm test
```

## Production Build

```bash
npm run build
npm run preview
```

The production build outputs static assets to `dist/`. Serve them with any static file host or the built-in Express server via `npm run start`.

## Cleanup

```bash
# Remove build artifacts
npm run clean
```

## Project Rules

- **Strict MVP scope** — No ticketing, IoT sensors, WhatsApp Business API, biometric recognition, or auto-dispatch
- **Architecture order** for mutating routes: Zod validation → RBAC/zone scoping → business rules → Prisma persistence → audit log → SSE publish
- **Audit immutability** — `AuditLog` is append-only via `writeAudit()`; no UPDATE/DELETE paths
- **Privacy** — Phone numbers masked as `+91 ******1234` except for `EVENT_DIRECTOR`; PINs are never logged