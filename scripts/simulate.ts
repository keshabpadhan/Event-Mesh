/**
 * Deterministic Crowd & Incident Simulator (PRD Section 12.2)
 * Usage: tsx scripts/simulate.ts --seed 42 --speed 10
 */

const BASE_URL = process.env.SIM_BASE_URL || 'http://127.0.0.1:3000';
const DEMO_EVENT_ID = 'evt_bhubaneswar_2025';
const OPERATOR_PHONE = '+919861000002';
const FIELD_PHONE = '+919861000012'; // Subham Rout (Volunteer, Food Court)
const PIN = '1234';

function parseArgs() {
  const args = process.argv.slice(2);
  let seed = 42;
  let speed = 10;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--seed' && args[i + 1]) {
      seed = Number(args[i + 1]) || 42;
    }
    if (args[i] === '--speed' && args[i + 1]) {
      speed = Math.max(1, Number(args[i + 1]) || 10);
    }
  }
  return { seed, speed };
}

// Deterministic Mulberry32 PRNG
function createPrng(seed: number) {
  let state = seed >>> 0;
  return function next(): number {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function apiFetch<T = any>(
  path: string,
  options: { method?: string; token?: string; body?: unknown } = {}
): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: options.method ?? 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} ${path}: ${json?.error?.message || res.statusText}`);
  }
  return json as T;
}

let stopping = false;
process.on('SIGINT', () => {
  stopping = true;
  console.log('\n[simulator] Received SIGINT — shutting down cleanly.');
});
process.on('SIGTERM', () => {
  stopping = true;
  console.log('\n[simulator] Received SIGTERM — shutting down cleanly.');
});

async function sleep(ms: number): Promise<void> {
  const step = 200;
  let elapsed = 0;
  while (elapsed < ms && !stopping) {
    const chunk = Math.min(step, ms - elapsed);
    await new Promise((r) => setTimeout(r, chunk));
    elapsed += chunk;
  }
}

async function main() {
  const { seed, speed } = parseArgs();
  const rng = createPrng(seed);
  const minuteMs = Math.max(500, Math.round(60_000 / speed));

  console.log(
    `[simulator] Starting IEOIR demo scenario (seed=${seed}, speed=${speed}x, 1 sim-min = ${minuteMs}ms)`
  );

  // Authenticate service accounts
  const opLogin = await apiFetch<{ token: string }>('/api/auth/login', {
    method: 'POST',
    body: { phone: OPERATOR_PHONE, pin: PIN },
  });
  const fieldLogin = await apiFetch<{ token: string }>('/api/auth/login', {
    method: 'POST',
    body: { phone: FIELD_PHONE, pin: PIN },
  });

  const { zones } = await apiFetch<{
    zones: Array<{ id: string; name: string; capacity: number }>;
  }>(`/api/events/${DEMO_EVENT_ID}/zones`, { token: opLogin.token });

  const gateB = zones.find((z) => z.name === 'Main Gate B') ?? zones[1];
  const foodCourt = zones.find((z) => z.name === 'Food Court') ?? zones[3];

  for (let simMinute = 1; simMinute <= 20; simMinute++) {
    if (stopping) break;

    console.log(`[simulator] Minute ${String(simMinute).padStart(2, '0')}/20`);

    for (const zone of zones) {
      if (stopping) break;
      const jitter = (rng() - 0.5) * 0.04; // ±2% deterministic variance
      let ratio: number;

      if (zone.id === gateB.id) {
        // Main Gate B climbs steadily, then surges rapidly to 97% at minute 12
        if (simMinute < 10) {
          ratio = 0.35 + (simMinute / 10) * 0.38 + jitter;
        } else if (simMinute === 10) {
          ratio = 0.78;
        } else if (simMinute === 11) {
          ratio = 0.81;
        } else if (simMinute === 12) {
          ratio = 0.97; // Triggers CAPACITY_CRITICAL + Rapid build-up (+16+ pts in 5 min)
        } else if (simMinute <= 15) {
          ratio = 0.96 - (simMinute - 12) * 0.03;
        } else {
          ratio = 0.72 + jitter; // Drops below 75% hysteresis threshold to clear
        }
      } else {
        // All other zones stay smoothly between 40% and 75%
        const ramp = Math.min(1, simMinute / 12);
        ratio = 0.42 + ramp * 0.28 + jitter;
        ratio = Math.max(0.4, Math.min(0.74, ratio));
      }

      const count = Math.round(zone.capacity * ratio);
      await apiFetch(`/api/zones/${zone.id}/readings`, {
        method: 'POST',
        token: opLogin.token,
        body: { count, source: 'SIMULATED' },
      });
    }

    // Minute 14: Sev-1 MEDICAL incident in Food Court reported by field staffer
    if (simMinute === 14 && foodCourt && !stopping) {
      const res = await apiFetch<{ incident: { id: string; title: string } }>(
        `/api/events/${DEMO_EVENT_ID}/incidents`,
        {
          method: 'POST',
          token: fieldLogin.token,
          body: {
            type: 'MEDICAL',
            severity: 'SEV1',
            zoneId: foodCourt.id,
            title: 'Attendee collapsed near Food Court north stalls',
            description:
              'Unconscious adult near hydration counter; crowd gathering around patient. Immediate medical response required.',
          },
        }
      );
      console.log(`[simulator] Minute 14: Created SEV-1 MEDICAL incident (${res.incident.id})`);
    }

    // Minute 18: Sev-2 CROWD_SURGE at Main Gate B left unacknowledged so escalation triggers
    if (simMinute === 18 && gateB && !stopping) {
      const res = await apiFetch<{ incident: { id: string; title: string } }>(
        `/api/events/${DEMO_EVENT_ID}/incidents`,
        {
          method: 'POST',
          token: fieldLogin.token,
          body: {
            type: 'CROWD_SURGE',
            severity: 'SEV2',
            zoneId: gateB.id,
            title: 'Queue compression at Main Gate B turnstiles',
            description:
              'Incoming procession wave pushing against lane 3-4 barricades. Zone Lead acknowledgment pending.',
          },
        }
      );
      console.log(`[simulator] Minute 18: Created SEV-2 CROWD_SURGE incident (${res.incident.id})`);
    }

    if (simMinute < 20) {
      await sleep(minuteMs);
    }
  }

  console.log('[simulator] Demo scenario completed cleanly.');
}

main().catch((err) => {
  console.error('[simulator] Error:', err instanceof Error ? err.message : err);
  process.exit(1);
});
