# Kinetix — Event Mesh

**Integrated Event Operations & Real-Time Incident Response**

A unified platform for institutional event planning, live crowd monitoring, SLA-tracked incident escalation, and post-event accountability reporting.

Kinetix brings together a **Plan Board**, live **Command Center**, mobile-first **Field App**, append-only **audit log**, and **post-event accountability reports** into a single real-time operations plane — built for large-scale events where every second counts.

---

## ✨ What It Does

| Module | Purpose |
|--------|---------|
| **Command Center** | Live operations dashboard — KPIs, zone map, incident feed, alerts, and broadcast composer |
| **Plan Board** | Kanban task board, zone management, staff roster, and event lifecycle control |
| **Field App** | Mobile-first incident reporting, task management, and crowd counting |
| **Reports** | Post-event accountability reporting, audit log, and metrics |
| **Audit Log** | Append-only, tamper-evident record of every system action |

---

## 🛠 Tech Stack

| Layer | Technology |
|-------|------------|
| **Framework** | React 19 + React Router DOM 7 |
| **Build Tool** | Vite 8 |
| **Server** | Express (via `tsx`, port 3000) with Vite middleware in dev |
| **Database** | SQLite via Prisma ORM |
| **Realtime** | Server-Sent Events (SSE) with in-process pub/sub |
| **Styling** | Tailwind CSS 4 + custom design tokens |
| **Icons** | Lucide React |
| **Charts** | Recharts |
| **Forms** | Zod validation |
| **Testing** | Vitest |
| **AI** | Google GenAI SDK |
| **Maps** | Leaflet |
| **3D** | Spline |

---

## 📁 Project Structure

```
IEOIR-Demo/
├── src/
│   ├── pages/          # Login, Command Center, Plan Board, Field App, Reports, Incident Detail
│   ├── components/     # AppShell, AmbientGradientBackground, ZoneLeafletMap
│   ├── context/        # AuthContext
│   ├── hooks/          # useEventStream
│   ├── lib/            # api, db, audit, rules, format, i18n, enums, realtime, logger, scheduler, theme
│   ├── server/         # Express API routes
│   ├── App.tsx         # App shell + routing
│   ├── main.tsx        # React entry point
│   └── index.css       # Tailwind + Kinetics design tokens
├── prisma/             # Prisma schema + seed
├── scripts/            # Demo simulator
├── tests/              # API, E2E, and rules tests
├── public/             # Static assets (favicon.svg)
├── index.html          # Vite entry HTML
├── server.ts           # Express + Vite bootstrap
├── vite.config.ts      # Vite configuration
├── tsconfig.json       # TypeScript configuration
├── vitest.config.ts    # Vitest configuration
├── package.json        # Dependencies & scripts
└── README.md
```

---

## 🚀 Quick Start

### Prerequisites

- Node.js 18+
- npm (or bun)

### Install & Run

```bash
# Install dependencies
npm install

# Push the Prisma schema to SQLite
npm run db:push

# Start the development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Using Bun

```bash
bun install
bun run db:push
bun run dev
```

---

## 📜 Available Scripts

| Script | Description |
|--------|-------------|
| `npm run dev` | Start development server (Express + Vite with HMR) |
| `npm run start` | Start production server (Node.js) |
| `npm run build` | Build for production (Vite) |
| `npm run preview` | Preview production build locally |
| `npm run lint` | Type-check with TypeScript (`tsc --noEmit`) |
| `npm run test` | Run test suite (Vitest) |
| `npm run db:push` | Push Prisma schema to database |
| `npm run clean` | Remove `dist/` and `server.js` |

---

## ⚙️ Environment Variables

Create a `.env` file based on `.env.example`:

```bash
cp .env.example .env
```

| Variable | Default | Description |
|----------|---------|-------------|
| `DATABASE_URL` | `file:./dev.db` | SQLite database connection string |
| `PORT` | `3000` | Server port |
| `APP_URL` | `http://localhost:3000` | Public application URL |

---

## 🗺 Pages & Routes

| Page | Route | Description |
|------|-------|-------------|
| **Login** | `/login` | Phone + PIN sign-in |
| **Command Center** | `/command/:eventId` | Live operations dashboard |
| **Plan Board** | `/plan/:eventId` | Kanban task board & event lifecycle |
| **Field App** | `/field/:eventId` | Mobile-first incident reporting |
| **Reports** | `/reports/:eventId` | Post-event accountability report |
| **Incident Detail** | `/command/:eventId/incidents/:id` | Incident timeline & escalation |

---

## 🧪 Testing

```bash
# Run all tests
npm test
```

---

## 🏗 Production Build

```bash
npm run build
npm run preview
```

Production assets are output to `dist/`. Serve them with any static file host, or with the built-in Express server via `npm run start`.

---

## 🧹 Cleanup

```bash
# Remove build artifacts
npm run clean
```

---

## 📐 Project Rules

- **Strict MVP scope** — No ticketing, IoT sensors, WhatsApp Business API, biometric recognition, or auto-dispatch
- **Architecture order** for mutating routes: Zod validation → RBAC/zone scoping → business rules → Prisma persistence → audit log → SSE publish
- **Audit immutability** — Audit log is append-only via `writeAudit()`; no UPDATE/DELETE paths
- **Privacy** — Phone numbers masked except for `EVENT_DIRECTOR`; PINs are never logged

---

Built with ⚡ React · Vite · Express · Prisma · Tailwind CSS
