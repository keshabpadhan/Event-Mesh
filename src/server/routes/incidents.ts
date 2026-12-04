import { Router, Response } from 'express';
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
import { writeAudit } from '../../lib/audit';
import { realtimeBus } from '../../lib/realtime/bus';
import { createOrIncrementAlert } from '../../lib/scheduler';
import { logStructured } from '../../lib/logger';
import {
  IncidentStatus,
  IncidentStatuses,
  IncidentTypes,
  Role,
  Severities,
  Severity,
} from '../../lib/enums';
import { computeSlaDueTimes } from '../../lib/rules/sla';
import {
  EMERGENCY_VERIFY_TASK_TITLE,
  requiresEmergencyVerifyTask,
  selectIncidentAssignee,
} from '../../lib/rules/routing';
import { validateIncidentTransition } from '../../lib/rules/transitions';
import { getTargetRoleForLevel } from '../../lib/rules/escalation';
import { inAppChannel } from '../../lib/notify/inApp';
import { resolveOptionalIncidentTriage } from '../../lib/aiTriage';

const router = Router();

const createIncidentSchema = z.object({
  type: z.enum(IncidentTypes),
  severity: z.enum(Severities),
  zoneId: z.string().trim().min(1),
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(2000).optional(),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
});

const assignIncidentSchema = z.object({
  assigneeId: z.string().trim().min(1),
});

const statusIncidentSchema = z.object({
  status: z.enum(IncidentStatuses),
  resolutionNote: z.string().trim().max(2000).optional(),
});

const escalateIncidentSchema = z.object({
  reason: z.string().trim().min(3).max(500),
});

const commentSchema = z.object({
  text: z.string().trim().min(1).max(1000),
});

const SEVERITY_ORDER: Record<string, number> = {
  SEV1: 0,
  SEV2: 1,
  SEV3: 2,
};

function formatIncidentSummary(inc: any) {
  return {
    id: inc.id,
    eventId: inc.eventId,
    zoneId: inc.zoneId,
    zoneName: inc.zone?.name ?? '',
    zone: inc.zone?.name ?? '',
    type: inc.type,
    severity: inc.severity,
    title: inc.title,
    description: inc.description,
    status: inc.status,
    escalationLevel: inc.escalationLevel,
    escalated: inc.escalated,
    assignedTeam: inc.assignedTeam,
    assigneeId: inc.assigneeId,
    assigneeName: inc.assignee?.name ?? null,
    reporterId: inc.reporterId,
    reporterName: inc.reporter?.name ?? null,
    reportedAt: inc.reportedAt.toISOString(),
    ackDueAt: inc.ackDueAt.toISOString(),
    ackedAt: inc.ackedAt?.toISOString() ?? null,
    resolveDueAt: inc.resolveDueAt.toISOString(),
    resolvedAt: inc.resolvedAt?.toISOString() ?? null,
    resolutionNote: inc.resolutionNote ?? null,
    lat: inc.lat ?? null,
    lng: inc.lng ?? null,
  };
}

async function listIncidentsHandler(req: AuthenticatedRequest, res: Response) {
  const user = req.authUser!;
  const eventId =
    (typeof req.params.id === 'string' && req.params.id) ||
    (typeof req.query.eventId === 'string' && req.query.eventId) ||
    user.assignments[0]?.eventId;

  if (!eventId || !user.assignments.some((a) => a.eventId === eventId)) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Not assigned to this event.');
  }

  const primaryRole = getPrimaryEventRole(user, eventId);
  const where: Record<string, unknown> = { eventId };

  if (typeof req.query.status === 'string' && req.query.status) {
    where.status = req.query.status;
  }
  if (typeof req.query.severity === 'string' && req.query.severity) {
    where.severity = req.query.severity;
  }
  if (typeof req.query.zoneId === 'string' && req.query.zoneId) {
    where.zoneId = req.query.zoneId;
  }

  // Only restrict by zone when Zone Lead is scoped and no broader filter requested
  if (primaryRole === 'ZONE_LEAD') {
    const ownZones = getZoneLeadZoneIds(user, eventId);
    if (!where.zoneId) {
      where.zoneId = { in: ownZones };
    } else if (!ownZones.includes(where.zoneId as string)) {
      return res.status(200).json({ incidents: [] });
    }
  }

  const rows = await prisma.incident.findMany({
    where,
    include: {
      zone: { select: { id: true, name: true } },
      assignee: { select: { id: true, name: true } },
      reporter: { select: { id: true, name: true } },
    },
    orderBy: { reportedAt: 'asc' },
  });

  // Sort by severity (SEV1 -> SEV2 -> SEV3) then by age (oldest reportedAt first)
  rows.sort((a, b) => {
    const sevDiff = (SEVERITY_ORDER[a.severity] ?? 9) - (SEVERITY_ORDER[b.severity] ?? 9);
    if (sevDiff !== 0) return sevDiff;
    return a.reportedAt.getTime() - b.reportedAt.getTime();
  });

  return res.status(200).json({
    incidents: rows.map(formatIncidentSummary),
  });
}

router.get('/events/:id/incidents', requireAuth, listIncidentsHandler);
router.get('/incidents', requireAuth, listIncidentsHandler);

async function createIncidentHandler(req: AuthenticatedRequest, res: Response) {
  const user = req.authUser!;
  const eventId =
    (typeof req.params.id === 'string' && req.params.id) ||
    (typeof req.body?.eventId === 'string' && req.body.eventId) ||
    user.assignments[0]?.eventId;

  if (!eventId || !canPerformAction(user, 'CREATE_INCIDENT', { eventId })) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Not authorised to create incidents.');
  }

  const parsed = createIncidentSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendApiError(
      res,
      400,
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message || 'Invalid incident payload.'
    );
  }

  const data = parsed.data;
  const zone = await prisma.zone.findUnique({ where: { id: data.zoneId } });
  if (!zone || zone.eventId !== eventId || zone.deletedAt) {
    return sendApiError(res, 404, 'ZONE_NOT_FOUND', 'Target zone not found in this event.');
  }

  const staffRows = await prisma.staffAssignment.findMany({
    where: { eventId },
    include: { user: { select: { id: true, name: true, phone: true } } },
  });

  // Step 1: Pure Rules + non-blocking optional AI triage fallback (never fails on missing API key)
  const now = new Date();
  await resolveOptionalIncidentTriage(data.type, data.severity);
  const { ackDueAt, resolveDueAt } = computeSlaDueTimes(data.severity as Severity, now);
  const routing = selectIncidentAssignee(
    data.type,
    zone.id,
    staffRows.map((s) => ({
      userId: s.userId,
      role: s.role as Role,
      zoneId: s.zoneId,
      onDuty: s.onDuty,
    }))
  );
  const needsEmergencyTask = requiresEmergencyVerifyTask(data.type);

  // Step 2: Persist Incident + Timeline Events (+ manual emergency task if required)
  const incident = await prisma.incident.create({
    data: {
      eventId,
      zoneId: zone.id,
      type: data.type,
      severity: data.severity,
      title: data.title,
      description: data.description ?? '',
      status: 'OPEN',
      escalationLevel: 0,
      escalated: false,
      assignedTeam: routing.assignedTeam,
      assigneeId: routing.assigneeId,
      reporterId: user.id,
      reportedAt: now,
      ackDueAt,
      resolveDueAt,
      lat: data.lat ?? zone.lat,
      lng: data.lng ?? zone.lng,
    },
    include: {
      zone: { select: { id: true, name: true } },
      assignee: { select: { id: true, name: true } },
      reporter: { select: { id: true, name: true } },
    },
  });

  await prisma.incidentEvent.createMany({
    data: [
      {
        incidentId: incident.id,
        actorId: user.id,
        kind: 'CREATED',
        payload: JSON.stringify({
          type: incident.type,
          severity: incident.severity,
          zoneName: zone.name,
          title: incident.title,
        }),
        at: now,
      },
      {
        incidentId: incident.id,
        actorId: null,
        kind: 'ROUTED',
        payload: JSON.stringify({
          assignedTeam: routing.assignedTeam,
          assigneeId: routing.assigneeId,
          assigneeName: incident.assignee?.name ?? null,
          fallbackTriggered: routing.fallbackTriggered,
          reason: routing.reason,
        }),
        at: now,
      },
    ],
  });

  if (needsEmergencyTask) {
    const operator = staffRows.find((s) => s.role === 'COMMAND_OPERATOR' && s.onDuty);
    const emergencyTask = await prisma.task.create({
      data: {
        eventId,
        zoneId: zone.id,
        phase: 'OPERATIONS',
        title: EMERGENCY_VERIFY_TASK_TITLE,
        description: `Manual verification required for ${data.type} incident "${data.title}" in ${zone.name}. System does not contact external services automatically.`,
        dueAt: new Date(now.getTime() + 5 * 60 * 1000),
        status: 'TODO',
        assigneeId: operator?.userId ?? null,
      },
      include: {
        zone: { select: { id: true, name: true } },
        assignee: { select: { id: true, name: true } },
      },
    });

    await writeAudit({
      eventId,
      actorId: null,
      action: 'task.emergency_verify_created',
      entity: 'Task',
      entityId: emergencyTask.id,
      before: null,
      after: emergencyTask,
    });

    realtimeBus.publish(
      eventId,
      'task.updated',
      {
        id: emergencyTask.id,
        eventId: emergencyTask.eventId,
        zoneId: emergencyTask.zoneId,
        zoneName: emergencyTask.zone?.name ?? null,
        phase: emergencyTask.phase,
        title: emergencyTask.title,
        description: emergencyTask.description,
        dueAt: emergencyTask.dueAt?.toISOString() ?? null,
        status: emergencyTask.status,
        assigneeId: emergencyTask.assigneeId,
        assigneeName: emergencyTask.assignee?.name ?? null,
        completedAt: null,
        completedBy: null,
        overdue: false,
      },
      { zoneId: emergencyTask.zoneId, assigneeId: emergencyTask.assigneeId }
    );
  }

  // Step 3: Audit
  await writeAudit({
    eventId,
    actorId: user.id,
    action: 'incident.created',
    entity: 'Incident',
    entityId: incident.id,
    before: null,
    after: formatIncidentSummary(incident),
  });

  // Alerts (Sev-1 and Routing Fallback per confirmed policy)
  if (routing.fallbackTriggered) {
    await createOrIncrementAlert({
      eventId,
      zoneId: zone.id,
      incidentId: incident.id,
      kind: 'ROUTING_FALLBACK',
      severity: 'WARN',
      message: `Routing fallback triggered for "${incident.title}" in ${zone.name}; assigned to Command Operator.`,
      actorId: user.id,
    });
  }

  if (incident.severity === 'SEV1') {
    const { alert } = await createOrIncrementAlert({
      eventId,
      zoneId: zone.id,
      incidentId: incident.id,
      kind: 'INCIDENT_SEV1',
      severity: 'CRITICAL',
      message: `SEV-1 ${incident.type} reported in ${zone.name}: ${incident.title}`,
      actorId: user.id,
    });

    // Notify EVENT_DIRECTOR and zone's ZONE_LEAD via in-app dispatch (AC4.3)
    const notifyTargets = staffRows.filter(
      (s) =>
        s.role === 'EVENT_DIRECTOR' ||
        (s.role === 'ZONE_LEAD' && s.zoneId === zone.id)
    );
    const seenUsers = new Set<string>();
    for (const target of notifyTargets) {
      if (seenUsers.has(target.userId)) continue;
      seenUsers.add(target.userId);
      const dispatch = inAppChannel.buildDispatch(
        {
          userId: target.user.id,
          name: target.user.name,
          phone: target.user.phone,
        },
        alert.message
      );
      await prisma.notificationDispatch.create({
        data: {
          alertId: alert.id,
          userId: dispatch.userId,
          channel: dispatch.channel,
          payload: JSON.stringify(dispatch.payload),
          sentAt: now,
        },
      });
    }
  }

  logStructured('info', 'incident.created', {
    eventId,
    incidentId: incident.id,
    severity: incident.severity,
    type: incident.type,
    zoneId: incident.zoneId,
    assignedTeam: incident.assignedTeam,
    assigneeId: incident.assigneeId,
  });

  // Step 4: Publish
  const summary = formatIncidentSummary(incident);
  realtimeBus.publish(eventId, 'incident.created', summary, {
    zoneId: incident.zoneId,
    assigneeId: incident.assigneeId,
  });
  realtimeBus.publish(eventId, 'incident_created', summary, {
    zoneId: incident.zoneId,
    assigneeId: incident.assigneeId,
  });

  return res.status(201).json({ incident: summary });
}

router.post('/events/:id/incidents', requireAuth, createIncidentHandler);
router.post('/incidents', requireAuth, createIncidentHandler);

router.get('/incidents/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const incident = await prisma.incident.findUnique({
    where: { id: req.params.id },
    include: {
      zone: { select: { id: true, name: true } },
      assignee: { select: { id: true, name: true } },
      reporter: { select: { id: true, name: true } },
      events: {
        orderBy: { at: 'asc' },
        include: {
          actor: { select: { id: true, name: true } },
        },
      },
    },
  });

  if (!incident) {
    return sendApiError(res, 404, 'NOT_FOUND', 'Incident not found.');
  }

  if (!user.assignments.some((a) => a.eventId === incident.eventId)) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Not assigned to this event.');
  }

  const primaryRole = getPrimaryEventRole(user, incident.eventId);
  if (primaryRole === 'ZONE_LEAD') {
    const ownZones = getZoneLeadZoneIds(user, incident.eventId);
    if (!ownZones.includes(incident.zoneId) && incident.assigneeId !== user.id) {
      return sendApiError(res, 403, 'FORBIDDEN', 'Zone Lead cannot inspect incidents outside their assigned zone.');
    }
  }

  return res.status(200).json({
    incident: {
      ...formatIncidentSummary(incident),
      timeline: incident.events.map((ev) => ({
        id: ev.id,
        kind: ev.kind,
        actorId: ev.actorId,
        actorName: ev.actor?.name ?? 'System',
        payload: safeJson(ev.payload),
        at: ev.at.toISOString(),
      })),
    },
  });
});

router.post('/incidents/:id/ack', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const existing = await prisma.incident.findUnique({
    where: { id: req.params.id },
    include: { zone: { select: { id: true, name: true } } },
  });
  if (!existing) {
    return sendApiError(res, 404, 'NOT_FOUND', 'Incident not found.');
  }

  if (
    !canPerformAction(user, 'ACK_OR_ASSIGN_INCIDENT', {
      eventId: existing.eventId,
      zoneId: existing.zoneId,
    })
  ) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Not authorised to acknowledge this incident.');
  }

  if (existing.ackedAt !== null || existing.status !== 'OPEN') {
    return sendApiError(
      res,
      409,
      'ALREADY_ACKNOWLEDGED',
      'Incident has already been acknowledged or transitioned.'
    );
  }

  const now = new Date();
  const updated = await prisma.incident.update({
    where: { id: existing.id },
    data: {
      ackedAt: now,
      status: 'ACKNOWLEDGED',
    },
    include: {
      zone: { select: { id: true, name: true } },
      assignee: { select: { id: true, name: true } },
      reporter: { select: { id: true, name: true } },
    },
  });

  await prisma.incidentEvent.create({
    data: {
      incidentId: existing.id,
      actorId: user.id,
      kind: 'ACKED',
      payload: JSON.stringify({
        ackedBy: user.name,
        withinSla: now.getTime() <= existing.ackDueAt.getTime(),
      }),
      at: now,
    },
  });

  await writeAudit({
    eventId: existing.eventId,
    actorId: user.id,
    action: 'incident.ack',
    entity: 'Incident',
    entityId: existing.id,
    before: { status: existing.status, ackedAt: existing.ackedAt },
    after: { status: updated.status, ackedAt: updated.ackedAt },
  });

  logStructured('info', 'incident.ack', {
    eventId: existing.eventId,
    incidentId: existing.id,
    actorId: user.id,
  });

  const summary = formatIncidentSummary(updated);
  realtimeBus.publish(existing.eventId, 'incident.updated', summary, {
    zoneId: updated.zoneId,
    assigneeId: updated.assigneeId,
  });
  realtimeBus.publish(existing.eventId, 'incident_updated', summary, {
    zoneId: updated.zoneId,
    assigneeId: updated.assigneeId,
  });

  return res.status(200).json({ incident: summary });
});

router.patch('/incidents/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const existing = await prisma.incident.findUnique({ where: { id: req.params.id } });
  if (!existing) {
    return sendApiError(res, 404, 'NOT_FOUND', 'Incident not found.');
  }

  const hasStatusAccess = canPerformAction(user, 'CHANGE_INCIDENT_STATUS', {
    eventId: existing.eventId,
    zoneId: existing.zoneId,
    assigneeId: existing.assigneeId,
  });
  const primaryRole = getPrimaryEventRole(user, existing.eventId);
  const responderRoleOverride = primaryRole === 'SECURITY' || primaryRole === 'MEDICAL';

  if (!hasStatusAccess && !responderRoleOverride) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Not authorised to update this incident.');
  }

  const parsed = statusIncidentSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendApiError(
      res,
      400,
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message || 'Invalid status payload.'
    );
  }

  const validation = validateIncidentTransition(
    existing.status as IncidentStatus,
    parsed.data.status,
    parsed.data.resolutionNote
  );
  if (!validation.valid) {
    return sendApiError(res, 409, 'INVALID_TRANSITION', validation.error!);
  }

  const now = new Date();
  const updated = await prisma.incident.update({
    where: { id: existing.id },
    data: {
      status: parsed.data.status,
      ...(parsed.data.status === 'ACKNOWLEDGED' && !existing.ackedAt ? { ackedAt: now } : {}),
      ...(parsed.data.status === 'RESOLVED'
        ? {
            resolvedAt: now,
            ackedAt: existing.ackedAt ?? now,
            resolutionNote: parsed.data.resolutionNote!.trim(),
          }
        : {}),
    },
    include: {
      zone: { select: { id: true, name: true } },
      assignee: { select: { id: true, name: true } },
      reporter: { select: { id: true, name: true } },
    },
  });

  await prisma.incidentEvent.create({
    data: {
      incidentId: existing.id,
      actorId: user.id,
      kind: parsed.data.status === 'RESOLVED' ? 'RESOLVED' : 'STATUS_CHANGED',
      payload: JSON.stringify({
        from: existing.status,
        to: updated.status,
        resolutionNote: updated.resolutionNote ?? undefined,
      }),
      at: now,
    },
  });

  const summary = formatIncidentSummary(updated);
  realtimeBus.publish(existing.eventId, 'incident.updated', summary, {
    zoneId: updated.zoneId,
    assigneeId: updated.assigneeId,
  });
  realtimeBus.publish(existing.eventId, 'incident_updated', summary, {
    zoneId: updated.zoneId,
    assigneeId: updated.assigneeId,
  });

  return res.status(200).json({ incident: summary });
});

router.post('/incidents/:id/assign', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const existing = await prisma.incident.findUnique({
    where: { id: req.params.id },
    include: {
      assignee: { select: { id: true, name: true } },
    },
  });
  if (!existing) {
    return sendApiError(res, 404, 'NOT_FOUND', 'Incident not found.');
  }

  const primaryRole = getPrimaryEventRole(user, existing.eventId);
  if (primaryRole !== 'EVENT_DIRECTOR' && primaryRole !== 'COMMAND_OPERATOR') {
    return sendApiError(
      res,
      403,
      'FORBIDDEN',
      'Only Command Operators and Event Directors can reassign incidents.'
    );
  }

  const parsed = assignIncidentSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendApiError(res, 400, 'VALIDATION_ERROR', 'assigneeId is required.');
  }

  const targetStaff = await prisma.staffAssignment.findFirst({
    where: { eventId: existing.eventId, userId: parsed.data.assigneeId },
    include: { user: { select: { id: true, name: true } } },
  });
  if (!targetStaff) {
    return sendApiError(res, 404, 'ASSIGNEE_NOT_FOUND', 'Selected staff member is not assigned to this event.');
  }

  const now = new Date();
  const updated = await prisma.incident.update({
    where: { id: existing.id },
    data: {
      assigneeId: targetStaff.userId,
      assignedTeam: targetStaff.role,
    },
    include: {
      zone: { select: { id: true, name: true } },
      assignee: { select: { id: true, name: true } },
      reporter: { select: { id: true, name: true } },
    },
  });

  await prisma.incidentEvent.create({
    data: {
      incidentId: existing.id,
      actorId: user.id,
      kind: 'ASSIGNED',
      payload: JSON.stringify({
        oldAssigneeId: existing.assigneeId,
        oldAssigneeName: existing.assignee?.name ?? null,
        newAssigneeId: targetStaff.user.id,
        newAssigneeName: targetStaff.user.name,
        newTeam: targetStaff.role,
      }),
      at: now,
    },
  });

  await writeAudit({
    eventId: existing.eventId,
    actorId: user.id,
    action: 'incident.assigned',
    entity: 'Incident',
    entityId: existing.id,
    before: { assigneeId: existing.assigneeId, assignedTeam: existing.assignedTeam },
    after: { assigneeId: updated.assigneeId, assignedTeam: updated.assignedTeam },
  });

  logStructured('info', 'incident.assigned', {
    eventId: existing.eventId,
    incidentId: existing.id,
    newAssigneeId: updated.assigneeId,
  });

  const summary = formatIncidentSummary(updated);
  realtimeBus.publish(existing.eventId, 'incident.updated', summary, {
    zoneId: updated.zoneId,
    assigneeId: updated.assigneeId,
  });
  realtimeBus.publish(existing.eventId, 'incident_updated', summary, {
    zoneId: updated.zoneId,
    assigneeId: updated.assigneeId,
  });

  return res.status(200).json({ incident: summary });
});

router.patch('/incidents/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const existing = await prisma.incident.findUnique({ where: { id: req.params.id } });
  if (!existing) {
    return sendApiError(res, 404, 'NOT_FOUND', 'Incident not found.');
  }

  const hasStatusAccess = canPerformAction(user, 'CHANGE_INCIDENT_STATUS', {
    eventId: existing.eventId,
    zoneId: existing.zoneId,
    assigneeId: existing.assigneeId,
  });
  const primaryRole = getPrimaryEventRole(user, existing.eventId);
  const responderRoleOverride = primaryRole === 'SECURITY' || primaryRole === 'MEDICAL';

  if (!hasStatusAccess && !responderRoleOverride) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Not authorised to update this incident.');
  }

  const parsed = statusIncidentSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendApiError(
      res,
      400,
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message || 'Invalid status payload.'
    );
  }

  const validation = validateIncidentTransition(
    existing.status as IncidentStatus,
    parsed.data.status,
    parsed.data.resolutionNote
  );
  if (!validation.valid) {
    return sendApiError(res, 409, 'INVALID_TRANSITION', validation.error!);
  }

  const now = new Date();
  const updated = await prisma.incident.update({
    where: { id: existing.id },
    data: {
      status: parsed.data.status,
      ...(parsed.data.status === 'ACKNOWLEDGED' && !existing.ackedAt ? { ackedAt: now } : {}),
      ...(parsed.data.status === 'RESOLVED'
        ? {
            resolvedAt: now,
            ackedAt: existing.ackedAt ?? now,
            resolutionNote: parsed.data.resolutionNote!.trim(),
          }
        : {}),
    },
    include: {
      zone: { select: { id: true, name: true } },
      assignee: { select: { id: true, name: true } },
      reporter: { select: { id: true, name: true } },
    },
  });

  await prisma.incidentEvent.create({
    data: {
      incidentId: existing.id,
      actorId: user.id,
      kind: parsed.data.status === 'RESOLVED' ? 'RESOLVED' : 'STATUS_CHANGED',
      payload: JSON.stringify({
        from: existing.status,
        to: updated.status,
        resolutionNote: updated.resolutionNote ?? undefined,
      }),
      at: now,
    },
  });

  const summary = formatIncidentSummary(updated);
  realtimeBus.publish(existing.eventId, 'incident.updated', summary, {
    zoneId: updated.zoneId,
    assigneeId: updated.assigneeId,
  });
  realtimeBus.publish(existing.eventId, 'incident_updated', summary, {
    zoneId: updated.zoneId,
    assigneeId: updated.assigneeId,
  });

  return res.status(200).json({ incident: summary });
});

router.post('/incidents/:id/status', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const existing = await prisma.incident.findUnique({ where: { id: req.params.id } });
  if (!existing) {
    return sendApiError(res, 404, 'NOT_FOUND', 'Incident not found.');
  }

  if (
    !canPerformAction(user, 'CHANGE_INCIDENT_STATUS', {
      eventId: existing.eventId,
      zoneId: existing.zoneId,
      assigneeId: existing.assigneeId,
    })
  ) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Not authorised to update this incident status.');
  }

  const parsed = statusIncidentSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendApiError(res, 400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid status payload.');
  }

  const validation = validateIncidentTransition(
    existing.status as IncidentStatus,
    parsed.data.status,
    parsed.data.resolutionNote
  );
  if (!validation.valid) {
    const isNoteMissing =
      parsed.data.status === 'RESOLVED' &&
      (existing.status === 'ACKNOWLEDGED' || existing.status === 'IN_PROGRESS');
    return sendApiError(
      res,
      isNoteMissing ? 400 : 409,
      isNoteMissing ? 'VALIDATION_ERROR' : 'INVALID_TRANSITION',
      validation.error!
    );
  }

  const now = new Date();
  const updateData: Record<string, unknown> = {
    status: parsed.data.status,
  };
  if (parsed.data.status === 'ACKNOWLEDGED' && !existing.ackedAt) {
    updateData.ackedAt = now;
  }
  if (parsed.data.status === 'RESOLVED') {
    updateData.resolvedAt = now;
    updateData.resolutionNote = parsed.data.resolutionNote!.trim();
    if (!existing.ackedAt) {
      updateData.ackedAt = now;
    }
  }

  const updated = await prisma.incident.update({
    where: { id: existing.id },
    data: updateData,
    include: {
      zone: { select: { id: true, name: true } },
      assignee: { select: { id: true, name: true } },
      reporter: { select: { id: true, name: true } },
    },
  });

  await prisma.incidentEvent.create({
    data: {
      incidentId: existing.id,
      actorId: user.id,
      kind: parsed.data.status === 'RESOLVED' ? 'RESOLVED' : 'STATUS_CHANGED',
      payload: JSON.stringify({
        from: existing.status,
        to: updated.status,
        resolutionNote: updated.resolutionNote ?? undefined,
      }),
      at: now,
    },
  });

  await writeAudit({
    eventId: existing.eventId,
    actorId: user.id,
    action: 'incident.status_changed',
    entity: 'Incident',
    entityId: existing.id,
    before: { status: existing.status, resolutionNote: existing.resolutionNote },
    after: { status: updated.status, resolutionNote: updated.resolutionNote, resolvedAt: updated.resolvedAt },
  });

  logStructured('info', 'incident.status_changed', {
    eventId: existing.eventId,
    incidentId: existing.id,
    from: existing.status,
    to: updated.status,
  });

  const summary = formatIncidentSummary(updated);
  realtimeBus.publish(existing.eventId, 'incident.updated', summary, {
    zoneId: updated.zoneId,
    assigneeId: updated.assigneeId,
  });
  realtimeBus.publish(existing.eventId, 'incident_updated', summary, {
    zoneId: updated.zoneId,
    assigneeId: updated.assigneeId,
  });

  return res.status(200).json({ incident: summary });
});

router.patch('/incidents/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const existing = await prisma.incident.findUnique({ where: { id: req.params.id } });
  if (!existing) {
    return sendApiError(res, 404, 'NOT_FOUND', 'Incident not found.');
  }

  const hasStatusAccess = canPerformAction(user, 'CHANGE_INCIDENT_STATUS', {
    eventId: existing.eventId,
    zoneId: existing.zoneId,
    assigneeId: existing.assigneeId,
  });
  const primaryRole = getPrimaryEventRole(user, existing.eventId);
  const responderRoleOverride = primaryRole === 'SECURITY' || primaryRole === 'MEDICAL';

  if (!hasStatusAccess && !responderRoleOverride) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Not authorised to update this incident.');
  }

  const parsed = statusIncidentSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendApiError(
      res,
      400,
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message || 'Invalid status payload.'
    );
  }

  const validation = validateIncidentTransition(
    existing.status as IncidentStatus,
    parsed.data.status,
    parsed.data.resolutionNote
  );
  if (!validation.valid) {
    return sendApiError(res, 409, 'INVALID_TRANSITION', validation.error!);
  }

  const now = new Date();
  const updated = await prisma.incident.update({
    where: { id: existing.id },
    data: {
      status: parsed.data.status,
      ...(parsed.data.status === 'ACKNOWLEDGED' && !existing.ackedAt ? { ackedAt: now } : {}),
      ...(parsed.data.status === 'RESOLVED'
        ? {
            resolvedAt: now,
            ackedAt: existing.ackedAt ?? now,
            resolutionNote: parsed.data.resolutionNote!.trim(),
          }
        : {}),
    },
    include: {
      zone: { select: { id: true, name: true } },
      assignee: { select: { id: true, name: true } },
      reporter: { select: { id: true, name: true } },
    },
  });

  await prisma.incidentEvent.create({
    data: {
      incidentId: existing.id,
      actorId: user.id,
      kind: parsed.data.status === 'RESOLVED' ? 'RESOLVED' : 'STATUS_CHANGED',
      payload: JSON.stringify({
        from: existing.status,
        to: updated.status,
        resolutionNote: updated.resolutionNote ?? undefined,
      }),
      at: now,
    },
  });

  const summary = formatIncidentSummary(updated);
  realtimeBus.publish(existing.eventId, 'incident.updated', summary, {
    zoneId: updated.zoneId,
    assigneeId: updated.assigneeId,
  });
  realtimeBus.publish(existing.eventId, 'incident_updated', summary, {
    zoneId: updated.zoneId,
    assigneeId: updated.assigneeId,
  });

  return res.status(200).json({ incident: summary });
});

router.post('/incidents/:id/escalate', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const existing = await prisma.incident.findUnique({
    where: { id: req.params.id },
    include: { zone: { select: { id: true, name: true } } },
  });
  if (!existing) {
    return sendApiError(res, 404, 'NOT_FOUND', 'Incident not found.');
  }

  if (!canPerformAction(user, 'ESCALATE_INCIDENT', { eventId: existing.eventId })) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Not authorised to escalate incidents.');
  }

  if (existing.status === 'RESOLVED' || existing.status === 'CLOSED') {
    return sendApiError(res, 409, 'INVALID_STATE', 'Cannot escalate a resolved or closed incident.');
  }

  const parsed = escalateIncidentSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendApiError(res, 400, 'VALIDATION_ERROR', 'Escalation reason (min 3 chars) is required.');
  }

  const nextLevel = Math.min(3, existing.escalationLevel + 1);
  const targetRole = getTargetRoleForLevel(nextLevel) ?? 'EVENT_DIRECTOR';
  const staff = await prisma.staffAssignment.findMany({
    where: { eventId: existing.eventId, onDuty: true },
    include: { user: { select: { id: true, name: true, phone: true } } },
  });
  const targetStaff =
    targetRole === 'ZONE_LEAD'
      ? staff.find((s) => s.role === 'ZONE_LEAD' && s.zoneId === existing.zoneId) ??
        staff.find((s) => s.role === 'COMMAND_OPERATOR')
      : staff.find((s) => s.role === targetRole);

  const now = new Date();
  const updated = await prisma.incident.update({
    where: { id: existing.id },
    data: {
      escalated: true,
      escalationLevel: nextLevel,
      assignedTeam: targetRole,
      assigneeId: targetStaff?.userId ?? existing.assigneeId,
      lastEscalatedAt: now,
      lastNotifiedAt: now,
      notifyCount: 1,
    },
    include: {
      zone: { select: { id: true, name: true } },
      assignee: { select: { id: true, name: true } },
      reporter: { select: { id: true, name: true } },
    },
  });

  await prisma.incidentEvent.create({
    data: {
      incidentId: existing.id,
      actorId: user.id,
      kind: 'ESCALATED',
      payload: JSON.stringify({
        manual: true,
        fromLevel: existing.escalationLevel,
        toLevel: nextLevel,
        targetRole,
        reason: parsed.data.reason,
      }),
      at: now,
    },
  });

  await writeAudit({
    eventId: existing.eventId,
    actorId: user.id,
    action: 'incident.manual_escalate',
    entity: 'Incident',
    entityId: existing.id,
    before: { escalationLevel: existing.escalationLevel, escalated: existing.escalated },
    after: { escalationLevel: updated.escalationLevel, escalated: true, reason: parsed.data.reason },
  });

  await createOrIncrementAlert({
    eventId: existing.eventId,
    zoneId: existing.zoneId,
    incidentId: existing.id,
    kind: 'INCIDENT_ESCALATED',
    severity: existing.severity === 'SEV1' ? 'CRITICAL' : 'WARN',
    message: `Manual escalation to L${nextLevel} (${targetRole}) for "${existing.title}": ${parsed.data.reason}`,
    actorId: user.id,
  });

  logStructured('warn', 'incident.manual_escalate', {
    eventId: existing.eventId,
    incidentId: existing.id,
    toLevel: nextLevel,
    actorId: user.id,
  });

  const summary = formatIncidentSummary(updated);
  realtimeBus.publish(existing.eventId, 'incident.updated', summary, {
    zoneId: updated.zoneId,
    assigneeId: updated.assigneeId,
  });
  realtimeBus.publish(existing.eventId, 'incident_updated', summary, {
    zoneId: updated.zoneId,
    assigneeId: updated.assigneeId,
  });

  return res.status(200).json({ incident: summary });
});

router.patch('/incidents/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const existing = await prisma.incident.findUnique({ where: { id: req.params.id } });
  if (!existing) {
    return sendApiError(res, 404, 'NOT_FOUND', 'Incident not found.');
  }

  const hasStatusAccess = canPerformAction(user, 'CHANGE_INCIDENT_STATUS', {
    eventId: existing.eventId,
    zoneId: existing.zoneId,
    assigneeId: existing.assigneeId,
  });
  const primaryRole = getPrimaryEventRole(user, existing.eventId);
  const responderRoleOverride = primaryRole === 'SECURITY' || primaryRole === 'MEDICAL';

  if (!hasStatusAccess && !responderRoleOverride) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Not authorised to update this incident.');
  }

  const parsed = statusIncidentSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendApiError(
      res,
      400,
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message || 'Invalid status payload.'
    );
  }

  const validation = validateIncidentTransition(
    existing.status as IncidentStatus,
    parsed.data.status,
    parsed.data.resolutionNote
  );
  if (!validation.valid) {
    return sendApiError(res, 409, 'INVALID_TRANSITION', validation.error!);
  }

  const now = new Date();
  const updated = await prisma.incident.update({
    where: { id: existing.id },
    data: {
      status: parsed.data.status,
      ...(parsed.data.status === 'ACKNOWLEDGED' && !existing.ackedAt ? { ackedAt: now } : {}),
      ...(parsed.data.status === 'RESOLVED'
        ? {
            resolvedAt: now,
            ackedAt: existing.ackedAt ?? now,
            resolutionNote: parsed.data.resolutionNote!.trim(),
          }
        : {}),
    },
    include: {
      zone: { select: { id: true, name: true } },
      assignee: { select: { id: true, name: true } },
      reporter: { select: { id: true, name: true } },
    },
  });

  await prisma.incidentEvent.create({
    data: {
      incidentId: existing.id,
      actorId: user.id,
      kind: parsed.data.status === 'RESOLVED' ? 'RESOLVED' : 'STATUS_CHANGED',
      payload: JSON.stringify({
        from: existing.status,
        to: updated.status,
        resolutionNote: updated.resolutionNote ?? undefined,
      }),
      at: now,
    },
  });

  const summary = formatIncidentSummary(updated);
  realtimeBus.publish(existing.eventId, 'incident.updated', summary, {
    zoneId: updated.zoneId,
    assigneeId: updated.assigneeId,
  });
  realtimeBus.publish(existing.eventId, 'incident_updated', summary, {
    zoneId: updated.zoneId,
    assigneeId: updated.assigneeId,
  });

  return res.status(200).json({ incident: summary });
});

router.post('/incidents/:id/comments', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const existing = await prisma.incident.findUnique({ where: { id: req.params.id } });
  if (!existing) {
    return sendApiError(res, 404, 'NOT_FOUND', 'Incident not found.');
  }

  const primaryRole = getPrimaryEventRole(user, existing.eventId);
  if (!primaryRole || primaryRole === 'AUDITOR') {
    return sendApiError(res, 403, 'FORBIDDEN', 'Not authorised to post comments on incidents.');
  }

  const parsed = commentSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendApiError(res, 400, 'VALIDATION_ERROR', 'Comment text is required.');
  }

  const now = new Date();
  const commentEvent = await prisma.incidentEvent.create({
    data: {
      incidentId: existing.id,
      actorId: user.id,
      kind: 'COMMENT',
      payload: JSON.stringify({ text: parsed.data.text }),
      at: now,
    },
    include: {
      actor: { select: { id: true, name: true } },
    },
  });

  await writeAudit({
    eventId: existing.eventId,
    actorId: user.id,
    action: 'incident.comment_added',
    entity: 'IncidentEvent',
    entityId: commentEvent.id,
    before: null,
    after: { incidentId: existing.id, text: parsed.data.text },
  });

  realtimeBus.publish(
    existing.eventId,
    'incident.updated',
    {
      id: existing.id,
      commentAdded: true,
      latestComment: parsed.data.text,
    },
    { zoneId: existing.zoneId, assigneeId: existing.assigneeId }
  );

  return res.status(201).json({
    comment: {
      id: commentEvent.id,
      kind: commentEvent.kind,
      actorId: commentEvent.actorId,
      actorName: commentEvent.actor?.name ?? user.name,
      payload: { text: parsed.data.text },
      at: commentEvent.at.toISOString(),
    },
  });
});

function safeJson(raw: string): Record<string, unknown> {
  try {
    return JSON.parse(raw);
  } catch {
    return { raw };
  }
}

export default router;
