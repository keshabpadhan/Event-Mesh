# IEOIR by Team Kinetix

**Integrated Event Operations & Real-Time Incident Response** (`kinetix-ieoir`) — a unified Plan Board, live Command Center, mobile-first Field App, append-only audit log, and post-event accountability report for large institutional events.

## Quick Start

```bash
npm install
npm run db:push
npm run db:seed
npm run dev
```

Open `http://localhost:3000`. All seeded demo accounts for **Bhubaneswar Cultural Festival 2025 (Demo)** use PIN **`1234`**:

| Role | Name | Phone | Default Landing |
|---|---|---|---|
| `EVENT_DIRECTOR` | Dr. Pradeep Mohanty | `+919861000001` | `/command/:eventId` |
| `COMMAND_OPERATOR` | Ananya Dash | `+919861000002` | `/command/:eventId` |
| `ZONE_LEAD` (Main Gate A) | Rajesh Panda | `+919861000003` | `/field/:eventId` |
| `ZONE_LEAD` (Main Gate B) | Sunita Swain | `+919861000004` | `/field/:eventId` |
| `ZONE_LEAD` (Main Stage) | Bikram Nayak | `+919861000005` | `/field/:eventId` |
| `ZONE_LEAD` (Food Court) | Meera Sahoo | `+919861000006` | `/field/:eventId` |
| `SECURITY` | Deepak Jena | `+919861000007` | `/field/:eventId` |
| `SECURITY` | Manoj Behera | `+919861000008` | `/field/:eventId` |
| `MEDICAL` | Dr. Swati Mishra | `+919861000009` | `/field/:eventId` |
| `VENDOR_COORD` | Ramesh Tripathy | `+919861000010` | `/field/:eventId` |
| `VOLUNTEER` | Priya Patra | `+919861000011` | `/field/:eventId` |
| `VOLUNTEER` | Subham Rout | `+919861000012` | `/field/:eventId` |
| `VOLUNTEER` | Kavita Biswal | `+919861000013` | `/field/:eventId` |
| `AUDITOR` | Ashok Rath | `+919861000014` | `/reports/:eventId` |

## Running the Unattended Demo Simulator

With the server running on port 3000:

```bash
npm run demo
```

This runs `scripts/simulate.ts --seed 42 --speed 10`, executing the full 20-minute Bhubaneswar Cultural Festival scenario (Main Gate B crowd surge to 97% at minute 12, Food Court Sev-1 MEDICAL incident at minute 14, and Main Gate B Sev-2 CROWD_SURGE escalation at minute 18). Press `Ctrl-C` to exit cleanly.

## Testing

```bash
npm test
```
