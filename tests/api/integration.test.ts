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

  it('serves showcase demo overview, persists sandbox pulses, and stores waitlist entries in SQLite', async () => {
    const overview = await request(app).get('/api/demo/overview');
    expect(overview.status).toBe(200);
    expect(overview.body.summary.eventsCount).toBeGreaterThanOrEqual(1);
    expect(Array.isArray(overview.body.zones)).toBe(true);

    const pulseRes = await request(app)
      .post('/api/demo/simulate-pulse')
      .send({
        zoneLabel: 'Main Stage North',
        severity: 'CRITICAL',
        deltaCount: 140,
      });
    expect(pulseRes.status).toBe(201);
    expect(pulseRes.body.pulse.zoneLabel).toBe('Main Stage North');
    expect(pulseRes.body.pulse.severity).toBe('CRITICAL');

    const waitlistRes = await request(app)
      .post('/api/demo/waitlist')
      .send({
        name: 'Aarav Sen',
        email: 'aarav.sen@example.org',
        organization: 'Metro Civic Ops',
        eventScale: '25K_TO_100K',
        useCase: 'Multi-venue crowd telemetry',
      });
    expect(waitlistRes.status).toBe(201);
    expect(waitlistRes.body.entry.email).toBe('aarav.sen@example.org');
    expect(waitlistRes.body.totalWaitlist).toBeGreaterThanOrEqual(1);

    const afterOverview = await request(app).get('/api/demo/overview');
    expect(afterOverview.status).toBe(200);
    expect(afterOverview.body.recentPulses.length).toBeGreaterThanOrEqual(1);
    expect(afterOverview.body.summary.waitlistCount).toBeGreaterThanOrEqual(1);
  });

  it('supports QRS dispatch, linked incidents, emergency settings RBAC, and report aggregation', async () => {
    const securityToken = await loginAs('+919861000007'); // Security Gate B
    const volunteerToken = await loginAs('+919861000011'); // Volunteer Gate A
    const commandToken = await loginAs('+919861000002'); // Command Operator
    const auditorToken = await loginAs('+919861000014'); // Auditor

    // 1. Auto-initializes venue_emergency_settings with 112/100/108/101
    const getSettings = await request(app)
      .get(`/api/events/${EVENT_ID}/emergency-settings`)
      .set('Authorization', `Bearer ${securityToken}`);
    expect(getSettings.status).toBe(200);
    expect(getSettings.body.settings.unifiedNumber).toBe('112');
    expect(getSettings.body.settings.policeNumber).toBe('100');
    expect(getSettings.body.settings.ambulanceNumber).toBe('108');
    expect(getSettings.body.settings.fireNumber).toBe('101');
    expect(getSettings.body.settings.zones.length).toBeGreaterThanOrEqual(7);

    // Non-command user cannot update emergency settings
    const forbiddenPut = await request(app)
      .put(`/api/events/${EVENT_ID}/emergency-settings`)
      .set('Authorization', `Bearer ${securityToken}`)
      .send({
        venueName: 'Tampered',
        venueAddress: 'Tampered',
        zones: [],
        unifiedNumber: '999',
        policeNumber: '100',
        ambulanceNumber: '108',
        fireNumber: '101',
      });
    expect(forbiddenPut.status).toBe(403);

    // Command operator can update venue_emergency_settings
    const putSettings = await request(app)
      .put(`/api/events/${EVENT_ID}/emergency-settings`)
      .set('Authorization', `Bearer ${commandToken}`)
      .send({
        venueName: 'Kalinga Cultural Grounds HQ',
        venueAddress: 'Main Gate A Emergency Corridor, Bhubaneswar',
        zones: [{ zoneName: 'Main Stage', entryGate: 'North VIP Fire Lane' }],
        unifiedNumber: '112',
        policeNumber: '100',
        ambulanceNumber: '108',
        fireNumber: '101',
      });
    expect(putSettings.status).toBe(200);
    expect(putSettings.body.settings.venueName).toBe('Kalinga Cultural Grounds HQ');

    // 2. Security triggers Fire Brigade QRS dispatch -> links Incident + quick_alerts row
    const qrsRes = await request(app)
      .post(`/api/events/${EVENT_ID}/qrs`)
      .set('Authorization', `Bearer ${securityToken}`)
      .send({
        serviceType: 'fire',
        zoneId: 'zone_stage',
        zone: 'Main Stage',
        lat: 20.2962,
        lng: 85.8254,
        contextTags: ['Electrical Spark', 'Stage Rigging'],
      });
    expect(qrsRes.status).toBe(201);
    expect(qrsRes.body.alert.serviceType).toBe('fire');
    expect(qrsRes.body.alert.status).toBe('active');
    expect(qrsRes.body.alert.incidentId).toBeTruthy();

    const alertId = qrsRes.body.alert.id as string;

    // Auditor cannot trigger QRS
    const auditorTrigger = await request(app)
      .post(`/api/events/${EVENT_ID}/qrs`)
      .set('Authorization', `Bearer ${auditorToken}`)
      .send({ serviceType: 'police', zoneId: 'zone_gate_a' });
    expect(auditorTrigger.status).toBe(403);

    // 3. Command acknowledges and escalates QRS dispatch
    const ackRes = await request(app)
      .patch(`/api/qrs/${alertId}`)
      .set('Authorization', `Bearer ${commandToken}`)
      .send({ status: 'acknowledged' });
    expect(ackRes.status).toBe(200);
    expect(ackRes.body.alert.status).toBe('acknowledged');
    expect(ackRes.body.alert.acknowledgedByRole).toBe('command_operator');

    const escRes = await request(app)
      .patch(`/api/qrs/${alertId}`)
      .set('Authorization', `Bearer ${commandToken}`)
      .send({ status: 'escalated' });
    expect(escRes.status).toBe(200);
    expect(escRes.body.alert.status).toBe('escalated');

    // 4. Volunteer triggers Security Backup and can self-cancel false alarm, but cannot escalate
    const volQrs = await request(app)
      .post(`/api/events/${EVENT_ID}/qrs`)
      .set('Authorization', `Bearer ${volunteerToken}`)
      .send({
        serviceType: 'security_backup',
        zoneId: 'zone_gate_a',
        contextTags: ['Queue Overflow'],
      });
    expect(volQrs.status).toBe(201);
    const volAlertId = volQrs.body.alert.id as string;

    const forbiddenEsc = await request(app)
      .patch(`/api/qrs/${volAlertId}`)
      .set('Authorization', `Bearer ${volunteerToken}`)
      .send({ status: 'escalated' });
    expect(forbiddenEsc.status).toBe(403);

    const selfCancel = await request(app)
      .patch(`/api/qrs/${volAlertId}`)
      .set('Authorization', `Bearer ${volunteerToken}`)
      .send({ status: 'cancelled' });
    expect(selfCancel.status).toBe(200);
    expect(selfCancel.body.alert.status).toBe('cancelled');

    // 5. Report includes QRS aggregation
    const reportRes = await request(app)
      .get(`/api/events/${EVENT_ID}/report`)
      .set('Authorization', `Bearer ${auditorToken}`);
    expect(reportRes.status).toBe(200);
    expect(reportRes.body.report.qrsSummary.total).toBeGreaterThanOrEqual(2);
    expect(reportRes.body.report.qrsSummary.escalatedCount).toBeGreaterThanOrEqual(1);
  });

  it('supports zero-API-key top-level /api/incidents & /api/quick-alerts aliases, idempotency, and atomic ack', async () => {
    delete process.env.GEMINI_API_KEY;
    const volunteerToken = await loginAs('+919861000011');
    const securityToken = await loginAs('+919861000007');

    // Top-level POST /api/incidents works cleanly with zero external AI key
    const incRes = await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${volunteerToken}`)
      .send({
        eventId: EVENT_ID,
        type: 'MEDICAL',
        severity: 'SEV2',
        zoneId: 'zone_gate_a',
        title: 'Zero-key test fainting near Gate A',
      });
    expect(incRes.status).toBe(201);
    const createdIncId = incRes.body.incident.id as string;

    // Security responder can read cross-zone incident and PATCH /api/incidents/:id
    const listInc = await request(app)
      .get(`/api/incidents?eventId=${EVENT_ID}`)
      .set('Authorization', `Bearer ${securityToken}`);
    expect(listInc.status).toBe(200);
    expect(listInc.body.incidents.some((i: any) => i.id === createdIncId)).toBe(true);

    // Top-level POST /api/quick-alerts with idempotency_key deduplication
    const idemp = `test_idemp_${Date.now()}`;
    const qa1 = await request(app)
      .post('/api/quick-alerts')
      .set('Authorization', `Bearer ${volunteerToken}`)
      .send({
        eventId: EVENT_ID,
        service_type: 'medical_help',
        zoneId: 'zone_gate_a',
        context_tags: ['Dehydration'],
        idempotency_key: idemp,
        client_created_at: new Date(Date.now() - 180_000).toISOString(),
      });
    expect(qa1.status).toBe(201);
    expect(qa1.body.alert.delayedOfflineSync).toBe(true);

    const qa2 = await request(app)
      .post('/api/quick-alerts')
      .set('Authorization', `Bearer ${volunteerToken}`)
      .send({
        eventId: EVENT_ID,
        service_type: 'medical_help',
        zoneId: 'zone_gate_a',
        idempotency_key: idemp,
      });
    expect(qa2.status).toBe(200);
    expect(qa2.body.deduplicated).toBe(true);
    expect(qa2.body.alert.id).toBe(qa1.body.alert.id);

    // Atomic PATCH /api/quick-alerts/:id/ack updates both quick_alerts and linked Incident
    const ackQa = await request(app)
      .patch(`/api/quick-alerts/${qa1.body.alert.id}/ack`)
      .set('Authorization', `Bearer ${securityToken}`)
      .send({});
    expect(ackQa.status).toBe(200);
    expect(ackQa.body.alert.status).toBe('acknowledged');
    expect(ackQa.body.alert.acknowledgedByRole).toBe('security');

    const linkedInc = await request(app)
      .get(`/api/incidents/${qa1.body.alert.incidentId}`)
      .set('Authorization', `Bearer ${volunteerToken}`);
    expect(linkedInc.status).toBe(200);
    expect(linkedInc.body.incident.status).toBe('ACKNOWLEDGED');
  });

  it('supports assignable users, task assignment, reassignment handover, and role-wide tasks', async () => {
    const commandToken = await loginAs('+919861000002');
    const medicalToken = await loginAs('+919861000009');

    // 1. GET /api/users/assignable returns real users with lowercase role
    const assignableRes = await request(app)
      .get(`/api/users/assignable?eventId=${EVENT_ID}`)
      .set('Authorization', `Bearer ${commandToken}`);
    expect(assignableRes.status).toBe(200);
    expect(assignableRes.body.users.some((u: any) => u.id === 'usr_vol_1' && u.role === 'volunteer')).toBe(true);
    expect(assignableRes.body.users.some((u: any) => u.id === 'usr_sec_1' && u.role === 'security')).toBe(true);

    // 2. Create task with snake_case assignee_id -> resolves name & lowercase role
    const createdTask = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${commandToken}`)
      .send({
        eventId: EVENT_ID,
        title: 'Inspect Gate A barrier sensors',
        phase: 'OPERATIONS',
        assignee_id: 'usr_vol_1',
      });
    expect(createdTask.status).toBe(201);
    expect(createdTask.body.task.assigneeId).toBe('usr_vol_1');
    expect(createdTask.body.task.assigneeName).toBe('Priya Patra');
    expect(createdTask.body.task.assignedRole).toBe('volunteer');

    const taskId = createdTask.body.task.id as string;

    // Mark DONE first, then reassign -> status resets to TODO and overwrites assignee & role
    await request(app)
      .patch(`/api/tasks/${taskId}`)
      .set('Authorization', `Bearer ${commandToken}`)
      .send({ status: 'DONE' });

    const reassigned = await request(app)
      .patch(`/api/tasks/${taskId}`)
      .set('Authorization', `Bearer ${commandToken}`)
      .send({ assignee_id: 'usr_sec_1' });
    expect(reassigned.status).toBe(200);
    expect(reassigned.body.task.assigneeId).toBe('usr_sec_1');
    expect(reassigned.body.task.assigneeName).toBe('Deepak Jena');
    expect(reassigned.body.task.assignedRole).toBe('security');
    expect(reassigned.body.task.status).toBe('TODO');

    // 3. Role-wide assignment (assigneeId = null, assignedRole = 'medical')
    const roleTask = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${commandToken}`)
      .send({
        eventId: EVENT_ID,
        title: 'Replenish ORS hydration station',
        phase: 'OPERATIONS',
        assignee_id: null,
        assigned_role: 'Medical',
      });
    expect(roleTask.status).toBe(201);
    expect(roleTask.body.task.assigneeId).toBeNull();
    expect(roleTask.body.task.assignedRole).toBe('medical');

    // Medical user can complete role-wide task
    const completeRoleTask = await request(app)
      .patch(`/api/tasks/${roleTask.body.task.id}`)
      .set('Authorization', `Bearer ${medicalToken}`)
      .send({ status: 'DONE' });
    expect(completeRoleTask.status).toBe(200);
    expect(completeRoleTask.body.task.status).toBe('DONE');
  });

  it('enforces photo proof & zone lead verification gate for volunteer and security tasks', async () => {
    const commandToken = await loginAs('+919861000002');
    const volunteerToken = await loginAs('+919861000011');
    const zoneLeadToken = await loginAs('+919861000003');

    const created = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${commandToken}`)
      .send({
        eventId: EVENT_ID,
        title: 'Inspect Gate A barrier seal',
        priority: 'HIGH',
        assigneeId: 'usr_vol_1',
      });
    expect(created.status).toBe(201);
    const taskId = created.body.task.id as string;

    const blockedDone = await request(app)
      .patch(`/api/tasks/${taskId}`)
      .set('Authorization', `Bearer ${volunteerToken}`)
      .send({ status: 'done' });
    expect(blockedDone.status).toBe(403);

    const tinyJpegBase64 =
      'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';

    const submitProof = await request(app)
      .post(`/api/tasks/${taskId}/submit-proof`)
      .set('Authorization', `Bearer ${volunteerToken}`)
      .send({ imageData: tinyJpegBase64, note: 'Gate A seal locked' });
    expect(submitProof.status).toBe(200);
    expect(submitProof.body.task.status).toBe('PENDING_VERIFICATION');
    expect(submitProof.body.task.has_proof).toBe(true);

    const proofImage = await request(app)
      .get(`/api/tasks/${taskId}/proof-image`)
      .set('Authorization', `Bearer ${zoneLeadToken}`);
    expect(proofImage.status).toBe(200);
    expect(proofImage.headers['content-type']).toContain('image/jpeg');

    const pendingVol = await request(app)
      .get(`/api/tasks/pending-verification?eventId=${EVENT_ID}`)
      .set('Authorization', `Bearer ${volunteerToken}`);
    expect(pendingVol.status).toBe(403);

    const pendingLead = await request(app)
      .get(`/api/tasks/pending-verification?eventId=${EVENT_ID}`)
      .set('Authorization', `Bearer ${zoneLeadToken}`);
    expect(pendingLead.status).toBe(200);
    expect(pendingLead.body.tasks.some((t: { id: string }) => t.id === taskId)).toBe(true);

    const verifyVol = await request(app)
      .patch(`/api/tasks/${taskId}/verify`)
      .set('Authorization', `Bearer ${volunteerToken}`)
      .send({ decision: 'approve' });
    expect(verifyVol.status).toBe(403);

    const rejectRes = await request(app)
      .patch(`/api/tasks/${taskId}/verify`)
      .set('Authorization', `Bearer ${zoneLeadToken}`)
      .send({ decision: 'reject', reason: 'Photo unclear' });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.task.status).toBe('IN_PROGRESS');
    expect(rejectRes.body.task.verificationStatus).toBe('rejected');
    expect(rejectRes.body.task.rejectionReason).toBe('Photo unclear');

    const myWork = await request(app)
      .get(`/api/tasks/my-work?eventId=${EVENT_ID}`)
      .set('Authorization', `Bearer ${volunteerToken}`);
    expect(myWork.status).toBe(200);
    expect(myWork.body.tasks.some((t: { id: string }) => t.id === taskId)).toBe(true);

    const resubmit = await request(app)
      .post(`/api/tasks/${taskId}/submit-proof`)
      .set('Authorization', `Bearer ${volunteerToken}`)
      .send({ imageData: tinyJpegBase64, note: 'Closer clear photo' });
    expect(resubmit.status).toBe(200);
    expect(resubmit.body.task.status).toBe('PENDING_VERIFICATION');

    const approveRes = await request(app)
      .patch(`/api/tasks/${taskId}/verify`)
      .set('Authorization', `Bearer ${zoneLeadToken}`)
      .send({ decision: 'approve' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.task.status).toBe('DONE');
    expect(approveRes.body.task.verificationStatus).toBe('approved');
  });
});
