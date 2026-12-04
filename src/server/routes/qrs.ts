import crypto from 'crypto';
import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/db';
import {
  AuthenticatedRequest,
  canPerformAction,
  getPrimaryEventRole,
  requireAuth,
  sendApiError,
} from '../../lib/auth';
import { writeAudit } from '../../lib/audit';
import { realtimeBus } from '../../lib/realtime/bus';
import {
  IncidentType,
  QrsServiceType,
  QrsServiceTypes,
  QrsStatus,
  QrsStatuses,
  Role,
  Severity,
} from '../../lib/enums';
import { computeSlaDueTimes } from '../../lib/rules/sla';
import { selectIncidentAssignee } from '../../lib/rules/routing';
import { resolveOptionalIncidentTriage } from '../../lib/aiTriage';
import {
  findQuickAlertByIdempotency,
  getOrCreateVenueEmergencySettings,
  getQuickAlertById,
  insertQuickAlert,
  listQuickAlerts,
  updateQuickAlertStatus,
  upsertVenueEmergencySettings,
} from '../../lib/qrsDb';

const router = Router();

const createQrsSchema = z.object({
  eventId: z.string().trim().min(1).optional(),
  serviceType: z.enum(QrsServiceTypes).optional(),
  service_type: z.enum(QrsServiceTypes).optional(),
  zoneId: z.string().trim().min(1).optional(),
  zone: z.string().trim().min(1).max(120).optional(),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  contextTags: z.array(z.string().trim().min(1).max(60)).max(12).optional(),
  context_tags: z.array(z.string().trim().min(1).max(60)).max(12).optional(),
  photoUrl: z.string().trim().max(450_000).nullable().optional(),
  photo_url: z.string().trim().max(450_000).nullable().optional(),
  note: z.string().trim().max(500).optional(),
  linkedIncidentId: z.string().trim().min(1).optional(),
  idempotencyKey: z.string().trim().min(4).max(128).optional(),
  idempotency_key: z.string().trim().min(4).max(128).optional(),
  clientCreatedAt: z.string().datetime().optional(),
  client_created_at: z.string().datetime().optional(),
});

const patchQrsSchema = z.object({
  status: z.enum(QrsStatuses).optional(),
  note: z.string().trim().max(500).optional(),
});

const emergencySettingsSchema = z.object({
  venueName: z.string().trim().min(2).max(180),
  venueAddress: z.string().trim().min(2).max(300),
  zones: z
    .array(
      z.object({
        zoneId: z.string().trim().optional(),
        zoneName: z.string().trim().min(1).max(120),
        entryGate: z.string().trim().min(1).max(160),
        notes: z.string().trim().max(200).optional(),
      })
    )
    .max(60),
  unifiedNumber: z.string().trim().min(2).max(24),
  policeNumber: z.string().trim().min(2).max(24),
  ambulanceNumber: z.string().trim().min(2).max(24),
  fireNumber: z.string().trim().min(2).max(24),
});

const SERVICE_TO_INCIDENT: Record<
  QrsServiceType,
  { type: IncidentType; severity: Severity; label: string }
> = {
  police: { type: 'FIGHT_OR_SECURITY', severity: 'SEV1', label: 'Police Dispatch' },
  ambulance: { type: 'MEDICAL', severity: 'SEV1', label: 'Ambulance Dispatch' },
  fire: { type: 'FIRE_OR_SMOKE', severity: 'SEV1', label: 'Fire Brigade Dispatch' },
  security_backup: { type: 'CROWD_SURGE', severity: 'SEV2', label: 'Security Backup' },
  medical_help: { type: 'MEDICAL', severity: 'SEV2', label: 'Medical Help' },
};

function resolveRequestedEventId(req: AuthenticatedRequest, bodyEventId?: string): string | null {
  if (typeof req.params.id === 'string' && req.params.id) return req.params.id;
  if (typeof bodyEventId === 'string' && bodyEventId) return bodyEventId;
  if (typeof req.query.eventId === 'string' && req.query.eventId) return req.query.eventId;
  return req.authUser?.assignments[0]?.eventId ?? null;
}

async function handleGetEmergencySettings(req: AuthenticatedRequest, res: Response) {
  const user = req.authUser!;
  const eventId = resolveRequestedEventId(req);
  if (!eventId || !user.assignments.some((a) => a.eventId === eventId)) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Not assigned to this event.');
  }

  const settings = await getOrCreateVenueEmergencySettings(eventId);
  if (!settings) {
    return sendApiError(res, 404, 'NOT_FOUND', 'Event not found.');
  }

  return res.status(200).json({ settings });
}

async function handleListQrs(req: AuthenticatedRequest, res: Response, activeOnly = false) {
  const user = req.authUser!;
  const eventId = resolveRequestedEventId(req);
  if (!eventId || !user.assignments.some((a) => a.eventId === eventId)) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Not assigned to this event.');
  }

  const [allAlerts, settings] = await Promise.all([
    listQuickAlerts(eventId),
    getOrCreateVenueEmergencySettings(eventId),
  ]);

  let alerts = allAlerts;
  const serviceFilter = typeof req.query.serviceType === 'string' ? req.query.serviceType.toLowerCase() : '';
  const zoneFilter = typeof req.query.zone === 'string' ? req.query.zone.toLowerCase() : '';
  const mineOnly = req.query.mine === 'true';

  if (activeOnly || req.query.active === 'true') {
    alerts = alerts.filter((a) => a.status === 'active' || a.status === 'acknowledged' || a.status === 'escalated');
  }
  if (serviceFilter) {
    alerts = alerts.filter((a) => a.serviceType.toLowerCase() === serviceFilter);
  }
  if (zoneFilter) {
    alerts = alerts.filter((a) => a.zone.toLowerCase() === zoneFilter);
  }
  if (mineOnly) {
    alerts = alerts.filter((a) => a.reporterId === user.id);
  }

  return res.status(200).json({ alerts, quickAlerts: alerts, settings });
}

async function handleCreateQrs(req: AuthenticatedRequest, res: Response) {
  const user = req.authUser!;
  const parsed = createQrsSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendApiError(
      res,
      400,
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message || 'Invalid QRS dispatch payload.'
    );
  }

  const data = parsed.data;
  const serviceType = data.serviceType ?? data.service_type;
  if (!serviceType) {
    return sendApiError(res, 400, 'VALIDATION_ERROR', 'serviceType is required.');
  }

  const eventId = resolveRequestedEventId(req, data.eventId);
  if (!eventId || !canPerformAction(user, 'TRIGGER_QRS', { eventId })) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Not authorised to trigger QRS alerts.');
  }

  const idempotencyKey = data.idempotencyKey ?? data.idempotency_key ?? null;
  if (idempotencyKey) {
    const existing = await findQuickAlertByIdempotency(eventId, idempotencyKey);
    if (existing) {
      const settings = await getOrCreateVenueEmergencySettings(eventId);
      return res.status(200).json({ alert: existing, settings, deduplicated: true });
    }
  }

  const primaryRole = getPrimaryEventRole(user, eventId) ?? 'VOLUNTEER';
  const zones = await prisma.zone.findMany({
    where: { eventId, deletedAt: null },
    orderBy: { name: 'asc' },
  });

  if (zones.length === 0) {
    return sendApiError(res, 404, 'ZONE_NOT_FOUND', 'No active zones configured for this event.');
  }

  const matchedZone =
    (data.zoneId ? zones.find((z) => z.id === data.zoneId) : undefined) ??
    (data.zone
      ? zones.find((z) => z.name.toLowerCase() === data.zone!.toLowerCase())
      : undefined) ??
    zones[0];

  const zoneLabel = data.zone?.trim() || matchedZone.name;
  const now = new Date();
  const meta = SERVICE_TO_INCIDENT[serviceType];
  const tags = data.contextTags ?? data.context_tags ?? [];
  const photoUrl = data.photoUrl ?? data.photo_url ?? null;
  const clientCreatedRaw = data.clientCreatedAt ?? data.client_created_at;
  const clientCreatedAt = clientCreatedRaw ? new Date(clientCreatedRaw) : null;

  // Non-blocking optional AI/rule triage fallback: never blocks or fails incident creation
  const triageHint = await resolveOptionalIncidentTriage(meta.type, meta.severity);

  const staffRows = await prisma.staffAssignment.findMany({
    where: { eventId },
    select: { userId: true, role: true, zoneId: true, onDuty: true },
  });
  const { ackDueAt, resolveDueAt } = computeSlaDueTimes(meta.severity, now);
  const routing = selectIncidentAssignee(
    meta.type,
    matchedZone.id,
    staffRows.map((s) => ({
      userId: s.userId,
      role: s.role as Role,
      zoneId: s.zoneId,
      onDuty: s.onDuty,
    }))
  );

  const alertId = `qrs_${crypto.randomUUID().slice(0, 16)}`;

  const { alert, createdIncident } = await prisma.$transaction(async (tx) => {
    let incidentId: string | null = null;
    let incRecord: any = null;

    if (data.linkedIncidentId) {
      const existingInc = await tx.incident.findFirst({
        where: { id: data.linkedIncidentId, eventId },
        select: { id: true },
      });
      if (existingInc) {
        incidentId = existingInc.id;
      }
    }

    if (!incidentId) {
      const tagSummary = tags.length > 0 ? ` [${tags.join(', ')}]` : '';
      const descParts = [
        `QRS ${meta.label} triggered by ${user.name} (${primaryRole.toLowerCase()}) in ${zoneLabel}.`,
        tags.length > 0 ? `Tags: ${tags.join(', ')}.` : '',
        data.note ? `Note: ${data.note}` : '',
        triageHint.priorityHint ? `Triage: ${triageHint.priorityHint}.` : '',
      ].filter(Boolean);

      incRecord = await tx.incident.create({
        data: {
          eventId,
          zoneId: matchedZone.id,
          type: meta.type,
          severity: meta.severity,
          title: `${meta.label} — ${zoneLabel}${tagSummary}`.slice(0, 200),
          description: descParts.join(' '),
          status: 'OPEN',
          escalationLevel: 0,
          escalated: false,
          assignedTeam: routing.assignedTeam,
          assigneeId: routing.assigneeId,
          reporterId: user.id,
          reportedAt: now,
          ackDueAt,
          resolveDueAt,
          lat: data.lat ?? matchedZone.lat,
          lng: data.lng ?? matchedZone.lng,
        },
        include: {
          zone: { select: { id: true, name: true } },
          assignee: { select: { id: true, name: true } },
          reporter: { select: { id: true, name: true } },
        },
      });

      incidentId = incRecord.id;

      await tx.incidentEvent.createMany({
        data: [
          {
            incidentId: incRecord.id,
            actorId: user.id,
            kind: 'CREATED',
            payload: JSON.stringify({
              type: incRecord.type,
              severity: incRecord.severity,
              zoneName: zoneLabel,
              qrsServiceType: serviceType,
            }),
            at: now,
          },
          {
            incidentId: incRecord.id,
            actorId: null,
            kind: 'ROUTED',
            payload: JSON.stringify({
              assignedTeam: routing.assignedTeam,
              assigneeId: routing.assigneeId,
              reason: routing.reason,
            }),
            at: now,
          },
        ],
      });
    }

    const insertedAlert = await insertQuickAlert(
      {
        id: alertId,
        eventId,
        incidentId,
        serviceType,
        reporterId: user.id,
        reporterName: user.name,
        reporterRole: primaryRole,
        zone: zoneLabel,
        lat: data.lat ?? matchedZone.lat ?? null,
        lng: data.lng ?? matchedZone.lng ?? null,
        contextTags: tags,
        photoUrl,
        status: 'active',
        idempotencyKey,
        clientCreatedAt:
          clientCreatedAt && !Number.isNaN(clientCreatedAt.getTime()) ? clientCreatedAt : null,
        createdAt: now,
      },
      tx
    );

    return { alert: insertedAlert, createdIncident: incRecord };
  });

  const settings = await getOrCreateVenueEmergencySettings(eventId);

  await writeAudit({
    eventId,
    actorId: user.id,
    action: 'qrs.triggered',
    entity: 'QuickAlert',
    entityId: alert.id,
    before: null,
    after: {
      serviceType: alert.serviceType,
      zone: alert.zone,
      incidentId: alert.incidentId,
      contextTags: alert.contextTags,
      delayedOfflineSync: alert.delayedOfflineSync,
    },
  });

  if (createdIncident) {
    const incPayload = {
      id: createdIncident.id,
      eventId: createdIncident.eventId,
      zoneId: createdIncident.zoneId,
      zoneName: createdIncident.zone.name,
      zone: createdIncident.zone.name,
      type: createdIncident.type,
      severity: createdIncident.severity,
      title: createdIncident.title,
      description: createdIncident.description,
      status: createdIncident.status,
      escalationLevel: createdIncident.escalationLevel,
      escalated: createdIncident.escalated,
      assignedTeam: createdIncident.assignedTeam,
      assigneeId: createdIncident.assigneeId,
      assigneeName: createdIncident.assignee?.name ?? null,
      reporterId: createdIncident.reporterId,
      reporterName: createdIncident.reporter?.name ?? user.name,
      reportedAt: createdIncident.reportedAt.toISOString(),
      ackDueAt: createdIncident.ackDueAt.toISOString(),
      ackedAt: null,
      resolveDueAt: createdIncident.resolveDueAt.toISOString(),
      resolvedAt: null,
      lat: createdIncident.lat ?? null,
      lng: createdIncident.lng ?? null,
    };
    realtimeBus.publish(eventId, 'incident.created', incPayload, {
      zoneId: createdIncident.zoneId,
      assigneeId: createdIncident.assigneeId,
    });
    realtimeBus.publish(eventId, 'incident_created', incPayload, {
      zoneId: createdIncident.zoneId,
      assigneeId: createdIncident.assigneeId,
    });
  }

  const ssePayload = { ...alert, alert };
  realtimeBus.publish(eventId, 'qrs.created', ssePayload, {
    zoneId: matchedZone.id,
    reporterId: user.id,
    serviceType: alert.serviceType,
  });
  realtimeBus.publish(eventId, 'quick_alert_created', ssePayload, {
    zoneId: matchedZone.id,
    reporterId: user.id,
    serviceType: alert.serviceType,
  });

  return res.status(201).json({ alert, settings });
}

async function handlePatchQrs(req: AuthenticatedRequest, res: Response, defaultStatus?: QrsStatus) {
  const user = req.authUser!;
  const alertId = req.params.alertId || req.params.id;
  const existing = await getQuickAlertById(alertId);
  if (!existing) {
    return sendApiError(res, 404, 'NOT_FOUND', 'Quick alert not found.');
  }

  const parsed = patchQrsSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return sendApiError(
      res,
      400,
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message || 'Invalid status update payload.'
    );
  }

  const nextStatus = (parsed.data.status ?? defaultStatus) as QrsStatus | undefined;
  if (!nextStatus) {
    return sendApiError(res, 400, 'VALIDATION_ERROR', 'status is required.');
  }

  if (!user.assignments.some((a) => a.eventId === existing.eventId)) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Not assigned to this event.');
  }

  const matchedZone = await prisma.zone.findFirst({
    where: {
      eventId: existing.eventId,
      name: existing.zone,
      deletedAt: null,
    },
    select: { id: true },
  });

  const isReporter = existing.reporterId === user.id;
  const hasManageRights = canPerformAction(user, 'MANAGE_QRS', {
    eventId: existing.eventId,
    zoneId: matchedZone?.id ?? null,
    serviceType: existing.serviceType,
    reporterId: existing.reporterId,
  });

  const reporterCanCancelOrResolve =
    isReporter &&
    (nextStatus === 'cancelled' || nextStatus === 'resolved') &&
    existing.status !== 'cancelled';

  if (!hasManageRights && !reporterCanCancelOrResolve) {
    return sendApiError(
      res,
      403,
      'FORBIDDEN',
      'Not authorised to update this Quick Response alert.'
    );
  }

  const primaryRole = getPrimaryEventRole(user, existing.eventId) ?? 'VOLUNTEER';
  const now = new Date();
  const shouldStampAck =
    nextStatus === 'acknowledged' ||
    nextStatus === 'escalated' ||
    nextStatus === 'resolved';

  const { updatedAlert, updatedIncident } = await prisma.$transaction(async (tx) => {
    const updated = await updateQuickAlertStatus(
      existing.id,
      nextStatus,
      shouldStampAck ? { byName: user.name, byRole: primaryRole, at: now } : undefined,
      tx
    );

    let incSummary: Record<string, unknown> | null = null;
    if (existing.incidentId) {
      const linked = await tx.incident.findUnique({ where: { id: existing.incidentId } });
      if (linked) {
        let changedInc = linked;
        if (nextStatus === 'acknowledged' && linked.status === 'OPEN') {
          changedInc = await tx.incident.update({
            where: { id: linked.id },
            data: { status: 'ACKNOWLEDGED', ackedAt: linked.ackedAt ?? now },
          });
        } else if (nextStatus === 'escalated' && !linked.escalated) {
          changedInc = await tx.incident.update({
            where: { id: linked.id },
            data: {
              escalated: true,
              escalationLevel: Math.max(1, linked.escalationLevel),
              lastEscalatedAt: now,
            },
          });
        } else if (
          nextStatus === 'resolved' &&
          linked.status !== 'RESOLVED' &&
          linked.status !== 'CLOSED'
        ) {
          changedInc = await tx.incident.update({
            where: { id: linked.id },
            data: {
              status: 'RESOLVED',
              resolvedAt: now,
              ackedAt: linked.ackedAt ?? now,
              resolutionNote: parsed.data.note || `QRS dispatch resolved by ${user.name}.`,
            },
          });
        }

        await tx.incidentEvent.create({
          data: {
            incidentId: linked.id,
            actorId: user.id,
            kind:
              nextStatus === 'escalated'
                ? 'ESCALATED'
                : nextStatus === 'resolved'
                ? 'RESOLVED'
                : nextStatus === 'acknowledged'
                ? 'ACKED'
                : 'COMMENT',
            payload: JSON.stringify({
              text: `QRS ${existing.serviceType} marked ${nextStatus} by ${user.name} (${primaryRole.toLowerCase()})${parsed.data.note ? `: ${parsed.data.note}` : ''}`,
            }),
            at: now,
          },
        });

        incSummary = {
          id: changedInc.id,
          eventId: changedInc.eventId,
          zoneId: changedInc.zoneId,
          zone: existing.zone,
          zoneName: existing.zone,
          type: changedInc.type,
          severity: changedInc.severity,
          title: changedInc.title,
          status: changedInc.status,
          escalationLevel: changedInc.escalationLevel,
          escalated: changedInc.escalated,
          assignedTeam: changedInc.assignedTeam,
          assigneeId: changedInc.assigneeId,
          reporterId: changedInc.reporterId,
          reportedAt: changedInc.reportedAt.toISOString(),
          ackDueAt: changedInc.ackDueAt.toISOString(),
          ackedAt: changedInc.ackedAt?.toISOString() ?? null,
          resolveDueAt: changedInc.resolveDueAt.toISOString(),
          resolvedAt: changedInc.resolvedAt?.toISOString() ?? null,
        };
      }
    }

    return { updatedAlert: updated, updatedIncident: incSummary };
  });

  await writeAudit({
    eventId: existing.eventId,
    actorId: user.id,
    action: `qrs.${nextStatus}`,
    entity: 'QuickAlert',
    entityId: existing.id,
    before: { status: existing.status },
    after: {
      status: nextStatus,
      acknowledgedByName: updatedAlert?.acknowledgedByName,
      acknowledgedByRole: updatedAlert?.acknowledgedByRole,
      note: parsed.data.note ?? null,
    },
  });

  if (updatedIncident) {
    realtimeBus.publish(existing.eventId, 'incident.updated', updatedIncident, {
      zoneId: matchedZone?.id ?? null,
    });
    realtimeBus.publish(existing.eventId, 'incident_updated', updatedIncident, {
      zoneId: matchedZone?.id ?? null,
    });
  }

  if (updatedAlert) {
    const ssePayload = { ...updatedAlert, alert: updatedAlert };
    realtimeBus.publish(existing.eventId, 'qrs.updated', ssePayload, {
      zoneId: matchedZone?.id ?? null,
      reporterId: existing.reporterId,
      serviceType: existing.serviceType,
    });
    realtimeBus.publish(existing.eventId, 'quick_alert_updated', ssePayload, {
      zoneId: matchedZone?.id ?? null,
      reporterId: existing.reporterId,
      serviceType: existing.serviceType,
    });
    if (nextStatus === 'escalated') {
      realtimeBus.publish(existing.eventId, 'quick_alert_escalated', ssePayload, {
        zoneId: matchedZone?.id ?? null,
        reporterId: existing.reporterId,
        serviceType: existing.serviceType,
      });
    }
  }

  return res.status(200).json({ alert: updatedAlert });
}

// Event-scoped routes
router.get('/events/:id/emergency-settings', requireAuth, handleGetEmergencySettings);

router.put('/events/:id/emergency-settings', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const eventId = req.params.id;
  if (!canPerformAction(user, 'EDIT_EMERGENCY_SETTINGS', { eventId })) {
    return sendApiError(
      res,
      403,
      'FORBIDDEN',
      'Only Event Directors and Command Operators can update emergency settings.'
    );
  }

  const event = await prisma.event.findUnique({ where: { id: eventId } });
  if (!event) {
    return sendApiError(res, 404, 'NOT_FOUND', 'Event not found.');
  }

  const parsed = emergencySettingsSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendApiError(
      res,
      400,
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message || 'Invalid emergency settings payload.'
    );
  }

  const before = await getOrCreateVenueEmergencySettings(eventId);
  const settings = await upsertVenueEmergencySettings(eventId, parsed.data);

  await writeAudit({
    eventId,
    actorId: user.id,
    action: 'qrs.settings_updated',
    entity: 'VenueEmergencySettings',
    entityId: settings.id,
    before,
    after: settings,
  });

  realtimeBus.publish(eventId, 'qrs.updated', { kind: 'settings', settings });
  realtimeBus.publish(eventId, 'quick_alert_updated', { kind: 'settings', settings });

  return res.status(200).json({ settings });
});

router.get('/events/:id/qrs', requireAuth, (req: AuthenticatedRequest, res) =>
  handleListQrs(req, res, false)
);
router.post('/events/:id/qrs', requireAuth, handleCreateQrs);
router.patch('/qrs/:alertId', requireAuth, (req: AuthenticatedRequest, res) =>
  handlePatchQrs(req, res)
);

// Normalized top-level quick-alerts aliases
router.get('/quick-alerts', requireAuth, (req: AuthenticatedRequest, res) =>
  handleListQrs(req, res, false)
);
router.get('/quick-alerts/active', requireAuth, (req: AuthenticatedRequest, res) =>
  handleListQrs(req, res, true)
);
router.post('/quick-alerts', requireAuth, handleCreateQrs);
router.patch('/quick-alerts/:id/ack', requireAuth, (req: AuthenticatedRequest, res) =>
  handlePatchQrs(req, res, 'acknowledged')
);

export default router;
