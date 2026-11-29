import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const TEST_DB_PATH = path.resolve(process.cwd(), 'prisma', 'test.db');
process.env.DATABASE_URL = `file:${TEST_DB_PATH}`;

// Dynamic imports after DATABASE_URL is configured
let app: ReturnType<(typeof import('../../src/server/app'))['createApiApp']>;
let prisma: (typeof import('../../src/lib/db'))['prisma'];
let runEscalationTick: (typeof import('../../src/lib/scheduler'))['runEscalationTick'];
let resetBroadcastRateLimits: (typeof import('../../src/server/routes/ops'))['resetBroadcastRateLimits'];

const EVENT_ID = 'evt_bhubaneswar_2025';

async function loginAs(phone: string, pin = '1234'): Promise<string> {
  const res = await request(app)
    .post('/api/auth/login')
    .send({ phone, pin });
  expect(res.status).toBe(200);
  return res.body.token as string;
}

describe('IEOIR API Integration & RBAC Tests', () => {
  beforeAll(async () => {
    if (fs.existsSync(TEST_DB_PATH)) {
      fs.unlinkSync(TEST_DB_PATH);
    }
    execSync('npx prisma db push --skip-generate', {
      env: { ...process.env, DATABASE_URL: `file:${TEST_DB_PATH}` },
      stdio: 'pipe',
    });

    const dbMod = await import('../../src/lib/db');
    prisma = dbMod.prisma;
    const seedMod = await import('../../prisma/seed');
    await seedMod.seedDatabase(prisma);

    const appMod = await import('../../src/server/app');
    app = appMod.createApiApp();
    const schedMod = await import('../../src/lib/scheduler');
    runEscalationTick = schedMod.runEscalationTick;
    const opsMod = await import('../../src/server/routes/ops');
    resetBroadcastRateLimits = opsMod.resetBroadcastRateLimits;
  });

  afterAll(async () => {
    await prisma.$disconnect();
    if (fs.existsSync(TEST_DB_PATH)) {
      fs.unlinkSync(TEST_DB_PATH);
    }
  });

  it('returns 200 on /api/health and enforces auth on protected routes', async () => {
    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body.status).toBe('ok');

    const unauth = await request(app).get('/api/auth/me');
    expect(unauth.status).toBe(401);
  });

  it('sets ieoir_session cookie on login and locks account after 5 failed attempts (429)', async () => {
    const ok = await request(app)
      .post('/api/auth/login')
      .send({ phone: '+919861000002', pin: '1234' });
    expect(ok.status).toBe(200);
    expect(ok.headers['set-cookie']?.[0]).toContain('ieoir_session=');

    // Trigger 5 consecutive failures on Volunteer #3 (+919861000013)
    for (let i = 0; i < 4; i++) {
      const fail = await request(app)
        .post('/api/auth/login')
        .send({ phone: '+919861000013', pin: '9999' });
      expect(fail.status).toBe(401);
    }
    const fifth = await request(app)
      .post('/api/auth/login')
      .send({ phone: '+919861000013', pin: '9999' });
    expect(fifth.status).toBe(429);
  });

  it('enforces RBAC & zone scoping (Zone Lead cannot ack incident in another zone)', async () => {
    const fieldToken = await loginAs('+919861000012'); // Volunteer Food Court
    const zlGateAToken = await loginAs('+919861000003'); // Zone Lead Gate A
    const zlGateBToken = await loginAs('+919861000004'); // Zone Lead Gate B
    const auditorToken = await loginAs('+919861000014'); // Auditor

    // Auditor cannot create incident
    const auditorCreate = await request(app)
      .post(`/api/events/${EVENT_ID}/incidents`)
      .set('Authorization', `Bearer ${auditorToken}`)
      .send({
        type: 'MEDICAL',
        severity: 'SEV2',
        zoneId: 'zone_gate_b',
        title: 'Auditor should not create',
      });
    expect(auditorCreate.status).toBe(403);

    // Field volunteer creates incident in Main Gate B
    const created = await request(app)
      .post(`/api/events/${EVENT_ID}/incidents`)
      .set('Authorization', `Bearer ${fieldToken}`)
      .send({
        type: 'CROWD_SURGE',
        severity: 'SEV2',
        zoneId: 'zone_gate_b',
        title: 'Gate B turnstile surge',
      });
    expect(created.status).toBe(201);
    const incId = created.body.incident.id as string;

    // Zone Lead of Gate A CANNOT ack Gate B incident -> 403
    const forbiddenAck = await request(app)
      .post(`/api/incidents/${incId}/ack`)
      .set('Authorization', `Bearer ${zlGateAToken}`);
    expect(forbiddenAck.status).toBe(403);

    // Zone Lead of Gate B CAN ack -> 200; duplicate ack -> 409
    const okAck = await request(app)
      .post(`/api/incidents/${incId}/ack`)
      .set('Authorization', `Bearer ${zlGateBToken}`);
    expect(okAck.status).toBe(200);

    const dupAck = await request(app)
      .post(`/api/incidents/${incId}/ack`)
      .set('Authorization', `Bearer ${zlGateBToken}`);
    expect(dupAck.status).toBe(409);

    // Resolve requires >= 10 chars note
    const badResolve = await request(app)
      .post(`/api/incidents/${incId}/status`)
      .set('Authorization', `Bearer ${zlGateBToken}`)
      .send({ status: 'RESOLVED', resolutionNote: 'too short' });
    expect(badResolve.status).toBe(400);

    // Cannot close before resolved -> 409
    const earlyClose = await request(app)
      .post(`/api/incidents/${incId}/status`)
      .set('Authorization', `Bearer ${zlGateBToken}`)
      .send({ status: 'CLOSED' });
    expect(earlyClose.status).toBe(409);

    // Valid resolve -> 200, then close -> 200
    const resolved = await request(app)
      .post(`/api/incidents/${incId}/status`)
      .set('Authorization', `Bearer ${zlGateBToken}`)
      .send({
        status: 'RESOLVED',
        resolutionNote: 'Opened overflow lanes 5 and 6; queue stabilized.',
      });
    expect(resolved.status).toBe(200);

    const closed = await request(app)
      .post(`/api/incidents/${incId}/status`)
      .set('Authorization', `Bearer ${zlGateBToken}`)
      .send({ status: 'CLOSED' });
    expect(closed.status).toBe(200);
  });

  it('escalates an unacknowledged SEV-1 incident to L1 on scheduler tick', async () => {
    const fieldToken = await loginAs('+919861000012');
    const opToken = await loginAs('+919861000002');

    const created = await request(app)
      .post(`/api/events/${EVENT_ID}/incidents`)
      .set('Authorization', `Bearer ${fieldToken}`)
      .send({
        type: 'MEDICAL',
        severity: 'SEV1',
        zoneId: 'zone_food',
        title: 'Attendee fainted at Food Court',
      });
    expect(created.status).toBe(201);
    const incId = created.body.incident.id as string;

    // Advance time past SEV1 2-minute ack SLA and run escalation tick
    const futureNow = new Date(Date.now() + 3 * 60 * 1000);
    const tickRes = await runEscalationTick(futureNow, prisma);
    expect(tickRes.escalatedCount).toBeGreaterThanOrEqual(1);

    const detail = await request(app)
      .get(`/api/incidents/${incId}`)
      .set('Authorization', `Bearer ${opToken}`);
    expect(detail.status).toBe(200);
    expect(detail.body.incident.escalated).toBe(true);
    expect(detail.body.incident.escalationLevel).toBe(1);
    expect(
      detail.body.incident.timeline.some((t: any) => t.kind === 'ESCALATED')
    ).toBe(true);
  });

  it('enforces crowd hysteresis, single alert on 97% -> 98%, and blocks zone delete with readings (409)', async () => {
    const opToken = await loginAs('+919861000002');

    // Submit 97% on Main Gate B (capacity 1500 -> 1455)
    const r1 = await request(app)
      .post('/api/zones/zone_gate_b/readings')
      .set('Authorization', `Bearer ${opToken}`)
      .send({ count: 1455, source: 'MANUAL' });
    expect(r1.status).toBe(201);
    expect(r1.body.reading.band).toBe('CRITICAL');

    const alertsAfter97 = await prisma.alert.findMany({
      where: { eventId: EVENT_ID, zoneId: 'zone_gate_b', kind: 'CAPACITY_CRITICAL', ackedAt: null },
    });
    expect(alertsAfter97).toHaveLength(1);

    // Submit 98% (1470) -> stays CRITICAL, no second alert
    const r2 = await request(app)
      .post('/api/zones/zone_gate_b/readings')
      .set('Authorization', `Bearer ${opToken}`)
      .send({ count: 1470, source: 'MANUAL' });
    expect(r2.status).toBe(201);
    expect(r2.body.reading.band).toBe('CRITICAL');

    const alertsAfter98 = await prisma.alert.findMany({
      where: { eventId: EVENT_ID, zoneId: 'zone_gate_b', kind: 'CAPACITY_CRITICAL', ackedAt: null },
    });
    expect(alertsAfter98).toHaveLength(1);

    // Drop to 70% (1050) -> clears below 75% hysteresis to NORMAL
    const r3 = await request(app)
      .post('/api/zones/zone_gate_b/readings')
      .set('Authorization', `Bearer ${opToken}`)
      .send({ count: 1050, source: 'MANUAL' });
    expect(r3.status).toBe(201);
    expect(r3.body.reading.band).toBe('NORMAL');

    // Deleting a zone with readings returns 409
    const delZone = await request(app)
      .delete('/api/zones/zone_gate_b')
      .set('Authorization', `Bearer ${opToken}`);
    expect(delZone.status).toBe(409);
  });

  it('targets ZONE:<id> broadcasts with wa.me links and rate-limits 11th broadcast in 1 min (429)', async () => {
    resetBroadcastRateLimits();
    const opToken = await loginAs('+919861000002');

    const first = await request(app)
      .post(`/api/events/${EVENT_ID}/broadcasts`)
      .set('Authorization', `Bearer ${opToken}`)
      .send({
        audience: 'ZONE:zone_gate_b',
        message: 'Open secondary gate overflow lanes immediately.',
      });
    expect(first.status).toBe(201);
    const waDispatches = first.body.broadcast.dispatches.filter(
      (d: any) => d.channel === 'WHATSAPP_LINK'
    );
    expect(waDispatches.length).toBeGreaterThan(0);
    expect(waDispatches[0].payload.url).toContain('https://wa.me/');

    // Send 9 more (total 10 allowed)
    for (let i = 0; i < 9; i++) {
      const res = await request(app)
        .post(`/api/events/${EVENT_ID}/broadcasts`)
        .set('Authorization', `Bearer ${opToken}`)
        .send({ audience: 'ALL', message: `Broadcast #${i + 2}` });
      expect(res.status).toBe(201);
    }

    // 11th must return 429
    const eleventh = await request(app)
      .post(`/api/events/${EVENT_ID}/broadcasts`)
      .set('Authorization', `Bearer ${opToken}`)
      .send({ audience: 'ALL', message: 'Broadcast #11 should fail' });
    expect(eleventh.status).toBe(429);
  });

  it('generates post-event report with metrics, timelines, and paginated audit logs', async () => {
    const auditorToken = await loginAs('+919861000014');

    const reportRes = await request(app)
      .get(`/api/events/${EVENT_ID}/report`)
      .set('Authorization', `Bearer ${auditorToken}`);
    expect(reportRes.status).toBe(200);
    expect(reportRes.body.report.metrics.peakOccupancyByZone.length).toBeGreaterThanOrEqual(7);
    expect(reportRes.body.report.majorIncidents.length).toBeGreaterThanOrEqual(2);

    const auditRes = await request(app)
      .get(`/api/events/${EVENT_ID}/audit?page=1`)
      .set('Authorization', `Bearer ${auditorToken}`);
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.items.length).toBeGreaterThan(0);
    expect(auditRes.body.pageSize).toBe(50);
  });
});
