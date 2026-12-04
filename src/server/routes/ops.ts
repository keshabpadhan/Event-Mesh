import crypto from 'crypto';
import { Router, type Response as ExpressResponse } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/db';
import {
  AuthenticatedRequest,
  canPerformAction,
  getPrimaryEventRole,
  getZoneLeadZoneIds,
  requireAuth,
  sendApiError,
} from '../../lib/auth';
import { queryAuditLogs, writeAudit } from '../../lib/audit';
import { realtimeBus } from '../../lib/realtime/bus';
import { inAppChannel } from '../../lib/notify/inApp';
import { whatsappLinkChannel } from '../../lib/notify/whatsappLink';
import { computeEventMetrics } from '../../lib/rules/metrics';
import { computeQrsReportSummary } from '../../lib/qrsDb';
import { AlertKind, Role, Roles, RunOfShowPhase, Severity, TaskStatus } from '../../lib/enums';
import { maskPhoneForRole } from '../../lib/format';

const router = Router();

// Broadcast rate limit: 10 per minute per event (AC8.5)
const BROADCAST_WINDOW_MS = 60 * 1000;
const BROADCAST_MAX_PER_WINDOW = 10;
const broadcastTimestamps = new Map<string, number[]>();

export function resetBroadcastRateLimits(): void {
  broadcastTimestamps.clear();
}

function checkBroadcastRateLimit(eventId: string, nowMs: number = Date.now()): boolean {
  const cutoff = nowMs - BROADCAST_WINDOW_MS;
  const list = (broadcastTimestamps.get(eventId) ?? []).filter((ts) => ts > cutoff);
  if (list.length >= BROADCAST_MAX_PER_WINDOW) {
    broadcastTimestamps.set(eventId, list);
    return false;
  }
  list.push(nowMs);
  broadcastTimestamps.set(eventId, list);
  return true;
}

const broadcastSchema = z.object({
  audience: z
    .string()
    .trim()
    .refine(
      (val) =>
        val === 'ALL' ||
        (val.startsWith('ROLE:') && (Roles as readonly string[]).includes(val.slice(5))) ||
        (val.startsWith('ZONE:') && val.slice(5).length > 0),
      'Audience must be ALL, ROLE:<Role>, or ZONE:<zoneId>'
    ),
  message: z.string().trim().min(1).max(500),
});

// Alerts
router.get('/events/:id/alerts', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const eventId = req.params.id;
  if (!user.assignments.some((a) => a.eventId === eventId)) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Not assigned to this event.');
  }

  const activeOnly = req.query.active === 'true';
  const where: Record<string, unknown> = { eventId };
  if (activeOnly) {
    where.ackedAt = null;
  }

  const primaryRole = getPrimaryEventRole(user, eventId);
  if (primaryRole === 'ZONE_LEAD') {
    const ownZones = getZoneLeadZoneIds(user, eventId);
    where.OR = [{ zoneId: { in: ownZones } }, { zoneId: null }];
  }

  const rows = await prisma.alert.findMany({
    where,
    include: {
      zone: { select: { id: true, name: true } },
      acker: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 200,
  });

  return res.status(200).json({
    alerts: rows.map((a) => ({
      id: a.id,
      eventId: a.eventId,
      zoneId: a.zoneId,
      zoneName: a.zone?.name ?? null,
      incidentId: a.incidentId,
      kind: a.kind,
      severity: a.severity,
      message: a.message,
      repeatCount: a.repeatCount,
      ackedBy: a.ackedBy,
      ackedByName: a.acker?.name ?? null,
      ackedAt: a.ackedAt?.toISOString() ?? null,
      createdAt: a.createdAt.toISOString(),
    })),
  });
});

router.post('/alerts/:id/ack', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const alert = await prisma.alert.findUnique({ where: { id: req.params.id } });
  if (!alert) {
    return sendApiError(res, 404, 'NOT_FOUND', 'Alert not found.');
  }

  if (
    !canPerformAction(user, 'ACK_ALERT', {
      eventId: alert.eventId,
      zoneId: alert.zoneId,
    })
  ) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Not authorised to acknowledge this alert.');
  }

  if (alert.ackedAt !== null) {
    return sendApiError(res, 409, 'ALREADY_ACKNOWLEDGED', 'Alert has already been acknowledged.');
  }

  const now = new Date();
  const updated = await prisma.alert.update({
    where: { id: alert.id },
    data: { ackedBy: user.id, ackedAt: now },
  });

  await writeAudit({
    eventId: alert.eventId,
    actorId: user.id,
    action: 'alert.ack',
    entity: 'Alert',
    entityId: alert.id,
    before: { ackedAt: null },
    after: { ackedBy: user.id, ackedAt: now },
  });

  realtimeBus.publish(
    alert.eventId,
    'alert.acked',
    { alertId: alert.id, ackedBy: user.name, ackedAt: now.toISOString() },
    { zoneId: alert.zoneId }
  );

  return res.status(200).json({
    alert: {
      id: updated.id,
      ackedBy: updated.ackedBy,
      ackedAt: updated.ackedAt?.toISOString() ?? null,
    },
  });
});

// Broadcasts
router.get('/events/:id/broadcasts', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const eventId = req.params.id;
  if (!user.assignments.some((a) => a.eventId === eventId)) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Not assigned to this event.');
  }

  const viewerRole = getPrimaryEventRole(user, eventId);
  const broadcasts = await prisma.broadcast.findMany({
    where: { eventId },
    orderBy: { sentAt: 'desc' },
    take: 50,
    include: {
      sender: { select: { id: true, name: true } },
      dispatches: {
        include: { user: { select: { id: true, name: true, phone: true } } },
      },
    },
  });

  return res.status(200).json({
    broadcasts: broadcasts.map((b) => ({
      id: b.id,
      eventId: b.eventId,
      audience: b.audience,
      message: b.message,
      sentBy: b.sentBy,
      sentByName: b.sender.name,
      sentAt: b.sentAt.toISOString(),
      dispatches: b.dispatches.map((d) => ({
        id: d.id,
        userId: d.userId,
        userName: d.user.name,
        userPhone: maskPhoneForRole(d.user.phone, viewerRole),
        channel: d.channel,
        payload: safeJson(d.payload),
        sentAt: d.sentAt.toISOString(),
      })),
    })),
  });
});

router.post('/events/:id/broadcasts', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const eventId = req.params.id;
  if (!canPerformAction(user, 'SEND_BROADCAST', { eventId })) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Only Event Directors and Command Operators can send broadcasts.');
  }

  if (!checkBroadcastRateLimit(eventId)) {
    return sendApiError(
      res,
      429,
      'RATE_LIMITED',
      'Broadcast limit exceeded (max 10 per minute per event).'
    );
  }

  const parsed = broadcastSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendApiError(
      res,
      400,
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message || 'Invalid broadcast payload.'
    );
  }

  const { audience, message } = parsed.data;
  const staff = await prisma.staffAssignment.findMany({
    where: { eventId },
    include: { user: { select: { id: true, name: true, phone: true } } },
  });

  const matchingStaff = staff.filter((s) => {
    if (audience === 'ALL') return true;
    if (audience.startsWith('ROLE:')) {
      return s.role === audience.slice(5);
    }
    if (audience.startsWith('ZONE:')) {
      return s.zoneId === audience.slice(5);
    }
    return false;
  });

  // Deduplicate recipients by userId
  const uniqueUsers = new Map<string, { id: string; name: string; phone: string }>();
  for (const s of matchingStaff) {
    uniqueUsers.set(s.user.id, s.user);
  }

  const now = new Date();
  const broadcast = await prisma.broadcast.create({
    data: {
      eventId,
      audience,
      message,
      sentBy: user.id,
      sentAt: now,
    },
  });

  const dispatchRows = [];
  for (const recipient of uniqueUsers.values()) {
    const inApp = inAppChannel.buildDispatch(
      { userId: recipient.id, name: recipient.name, phone: recipient.phone },
      message
    );
    const wa = whatsappLinkChannel.buildDispatch(
      { userId: recipient.id, name: recipient.name, phone: recipient.phone },
      message
    );

    const [d1, d2] = await Promise.all([
      prisma.notificationDispatch.create({
        data: {
          broadcastId: broadcast.id,
          userId: inApp.userId,
          channel: inApp.channel,
          payload: JSON.stringify(inApp.payload),
          sentAt: now,
        },
      }),
      prisma.notificationDispatch.create({
        data: {
          broadcastId: broadcast.id,
          userId: wa.userId,
          channel: wa.channel,
          payload: JSON.stringify(wa.payload),
          sentAt: now,
        },
      }),
    ]);

    dispatchRows.push(
      {
        id: d1.id,
        userId: recipient.id,
        userName: recipient.name,
        channel: d1.channel,
        payload: inApp.payload,
        sentAt: now.toISOString(),
      },
      {
        id: d2.id,
        userId: recipient.id,
        userName: recipient.name,
        channel: d2.channel,
        payload: wa.payload,
        sentAt: now.toISOString(),
      }
    );
  }

  await writeAudit({
    eventId,
    actorId: user.id,
    action: 'broadcast.sent',
    entity: 'Broadcast',
    entityId: broadcast.id,
    before: null,
    after: {
      audience,
      message,
      recipientCount: uniqueUsers.size,
      dispatchCount: dispatchRows.length,
    },
  });

  const payload = {
    id: broadcast.id,
    eventId,
    audience,
    message,
    sentBy: user.id,
    sentByName: user.name,
    sentAt: now.toISOString(),
    recipientCount: uniqueUsers.size,
    dispatches: dispatchRows,
  };

  realtimeBus.publish(eventId, 'broadcast.created', payload, { audience });

  return res.status(201).json({ broadcast: payload });
});

// Metrics
router.get('/events/:id/metrics', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const eventId = req.params.id;
  if (!user.assignments.some((a) => a.eventId === eventId)) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Not assigned to this event.');
  }

  const metrics = await buildEventMetrics(eventId);
  return res.status(200).json({ metrics });
});

// Post-Event Report
router.get('/events/:id/report', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const eventId = req.params.id;
  if (!canPerformAction(user, 'VIEW_AUDIT_REPORTS', { eventId })) {
    return sendApiError(
      res,
      403,
      'FORBIDDEN',
      'Only Auditors, Command Operators, and Event Directors can access reports.'
    );
  }

  const event = await prisma.event.findUnique({ where: { id: eventId } });
  if (!event) {
    return sendApiError(res, 404, 'NOT_FOUND', 'Event not found.');
  }

  const [metrics, majorIncidents, totalAuditEvents, qrsSummary] = await Promise.all([
    buildEventMetrics(eventId),
    prisma.incident.findMany({
      where: {
        eventId,
        severity: { in: ['SEV1', 'SEV2'] },
      },
      orderBy: { reportedAt: 'asc' },
      include: {
        zone: { select: { id: true, name: true } },
        assignee: { select: { id: true, name: true } },
        reporter: { select: { id: true, name: true } },
        events: {
          orderBy: { at: 'asc' },
          include: { actor: { select: { id: true, name: true } } },
        },
      },
    }),
    prisma.auditLog.count({ where: { eventId } }),
    computeQrsReportSummary(eventId),
  ]);

  return res.status(200).json({
    report: {
      generatedAt: new Date().toISOString(),
      event: {
        id: event.id,
        name: event.name,
        type: event.type,
        venue: event.venue,
        status: event.status,
        startsAt: event.startsAt.toISOString(),
        endsAt: event.endsAt.toISOString(),
        expectedAttendance: event.expectedAttendance,
      },
      totalAuditEvents,
      metrics,
      qrsSummary,
      majorIncidents: majorIncidents.map((inc) => ({
        id: inc.id,
        title: inc.title,
        type: inc.type,
        severity: inc.severity,
        status: inc.status,
        escalated: inc.escalated,
        escalationLevel: inc.escalationLevel,
        zoneName: inc.zone.name,
        reporterName: inc.reporter.name,
        assigneeName: inc.assignee?.name ?? null,
        reportedAt: inc.reportedAt.toISOString(),
        ackDueAt: inc.ackDueAt.toISOString(),
        ackedAt: inc.ackedAt?.toISOString() ?? null,
        resolveDueAt: inc.resolveDueAt.toISOString(),
        resolvedAt: inc.resolvedAt?.toISOString() ?? null,
        resolutionNote: inc.resolutionNote,
        timeline: inc.events.map((ev) => ({
          id: ev.id,
          kind: ev.kind,
          actorName: ev.actor?.name ?? 'System',
          payload: safeJson(ev.payload),
          at: ev.at.toISOString(),
        })),
      })),
    },
  });
});

// Audit Log (paginated 50/page)
router.get('/events/:id/audit', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const eventId = req.params.id;
  if (!canPerformAction(user, 'VIEW_AUDIT_REPORTS', { eventId })) {
    return sendApiError(
      res,
      403,
      'FORBIDDEN',
      'Only Auditors, Command Operators, and Event Directors can view audit logs.'
    );
  }

  const entity = typeof req.query.entity === 'string' && req.query.entity ? req.query.entity : undefined;
  const from =
    typeof req.query.from === 'string' && req.query.from ? new Date(req.query.from) : undefined;
  const to = typeof req.query.to === 'string' && req.query.to ? new Date(req.query.to) : undefined;
  const page = Number(req.query.page ?? 1);

  const result = await queryAuditLogs({
    eventId,
    entity,
    from: from && !Number.isNaN(from.getTime()) ? from : undefined,
    to: to && !Number.isNaN(to.getTime()) ? to : undefined,
    page: Number.isFinite(page) ? page : 1,
    pageSize: 50,
  });

  return res.status(200).json(result);
});

// Realtime SSE Stream (PRD Section 8.3)
router.get('/events/:id/stream', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const eventId = req.params.id;
  const eventAssignments = user.assignments.filter((a) => a.eventId === eventId);
  if (eventAssignments.length === 0) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Not assigned to this event.');
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const subId = crypto.randomUUID();
  const roles = Array.from(new Set(eventAssignments.map((a) => a.role as Role)));
  const zoneIds = Array.from(
    new Set(eventAssignments.filter((a) => a.zoneId).map((a) => a.zoneId!))
  );

  const unsubscribe = realtimeBus.subscribe({
    id: subId,
    eventId,
    userId: user.id,
    roles,
    zoneIds,
    res,
  });

  res.write(`: connected ${subId}\n\n`);

  const heartbeat = setInterval(() => {
    try {
      res.write(`: ping ${Date.now()}\n\n`);
    } catch {
      clearInterval(heartbeat);
      unsubscribe();
    }
  }, 20_000);

  req.on('close', () => {
    clearInterval(heartbeat);
    unsubscribe();
  });
});

function attachTopLevelSseStream(req: AuthenticatedRequest, res: ExpressResponse) {
  const user = req.authUser!;
  const requestedEventId =
    (typeof req.query.eventId === 'string' && req.query.eventId) ||
    user.assignments[0]?.eventId ||
    null;
  if (!requestedEventId) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Not assigned to any event.');
  }
  const eventAssignments = user.assignments.filter((a) => a.eventId === requestedEventId);
  if (eventAssignments.length === 0) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Not assigned to this event.');
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const subId = crypto.randomUUID();
  const roles = Array.from(new Set(eventAssignments.map((a) => a.role as Role)));
  const zoneIds = Array.from(
    new Set(eventAssignments.filter((a) => a.zoneId).map((a) => a.zoneId!))
  );

  const unsubscribe = realtimeBus.subscribe({
    id: subId,
    eventId: requestedEventId,
    userId: user.id,
    roles,
    zoneIds,
    res,
  });

  res.write(`: connected ${subId}\n\n`);

  const heartbeat = setInterval(() => {
    try {
      res.write(`: ping ${Date.now()}\n\n`);
    } catch {
      clearInterval(heartbeat);
      unsubscribe();
    }
  }, 20_000);

  req.on('close', () => {
    clearInterval(heartbeat);
    unsubscribe();
  });
}

router.get('/quick-alerts/stream', requireAuth, attachTopLevelSseStream);
router.get('/incidents/stream', requireAuth, attachTopLevelSseStream);

async function buildEventMetrics(eventId: string) {
  const [incidents, zones, alerts, tasks] = await Promise.all([
    prisma.incident.findMany({ where: { eventId } }),
    prisma.zone.findMany({ where: { eventId, deletedAt: null } }),
    prisma.alert.findMany({ where: { eventId } }),
    prisma.task.findMany({ where: { eventId } }),
  ]);

  const zoneIds = zones.map((z) => z.id);
  const readings = await prisma.crowdReading.findMany({
    where: { zoneId: { in: zoneIds } },
    orderBy: { recordedAt: 'asc' },
  });

  return computeEventMetrics({
    incidents: incidents.map((i) => ({
      id: i.id,
      severity: i.severity as Severity,
      reportedAt: i.reportedAt,
      ackDueAt: i.ackDueAt,
      ackedAt: i.ackedAt,
      resolveDueAt: i.resolveDueAt,
      resolvedAt: i.resolvedAt,
      escalated: i.escalated,
      status: i.status,
    })),
    zones: zones.map((z) => ({
      id: z.id,
      name: z.name,
      capacity: z.capacity,
    })),
    readings: readings.map((r) => ({
      zoneId: r.zoneId,
      count: r.count,
      recordedAt: r.recordedAt,
    })),
    alerts: alerts.map((a) => ({
      kind: a.kind as AlertKind,
      createdAt: a.createdAt,
    })),
    tasks: tasks.map((t) => ({
      phase: t.phase as RunOfShowPhase,
      status: t.status as TaskStatus,
    })),
  });
}

function safeJson(raw: string): Record<string, unknown> {
  try {
    return JSON.parse(raw);
  } catch {
    return { raw };
  }
}

export default router;
