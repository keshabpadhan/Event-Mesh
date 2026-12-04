import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/db';
import {
  AuthenticatedRequest,
  canPerformAction,
  getPrimaryEventRole,
  getZoneLeadZoneIds,
  hashPin,
  requireAuth,
  sendApiError,
} from '../../lib/auth';
import { writeAudit } from '../../lib/audit';
import { realtimeBus } from '../../lib/realtime/bus';
import {
  EventStatuses,
  EventTypes,
  Role,
  Roles,
  RunOfShowPhases,
  TaskStatuses,
  toLowerRole,
  ZoneTypes,
} from '../../lib/enums';
import {
  applyTaskVerificationDecision,
  ensureTaskAssigneeColumns,
  getLatestTaskProof,
  insertTaskProofAndMarkPending,
  persistTaskAssigneeMeta,
  readTaskAssigneeMeta,
  TaskExtraMeta,
} from '../../lib/taskDb';
import { canTransitionEventStatus } from '../../lib/rules/transitions';
import { computeOccupancyPct, isZoneStale } from '../../lib/rules/occupancy';
import { maskPhoneForRole } from '../../lib/format';

const router = Router();

const createEventSchema = z.object({
  name: z.string().trim().min(2).max(160),
  type: z.enum(EventTypes),
  venue: z.string().trim().min(2).max(200),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  expectedAttendance: z.number().int().positive(),
});

const patchEventStatusSchema = z.object({
  status: z.enum(EventStatuses),
});

const createZoneSchema = z.object({
  name: z.string().trim().min(1).max(120),
  type: z.enum(ZoneTypes),
  capacity: z.number().int().positive(),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
});

const updateZoneSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  type: z.enum(ZoneTypes).optional(),
  capacity: z.number().int().positive().optional(),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
});

const createStaffSchema = z.object({
  userId: z.string().trim().min(1).optional(),
  name: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().min(4).max(32).optional(),
  pin: z.string().trim().regex(/^\d{4}$/).optional(),
  role: z.enum(Roles),
  zoneId: z.string().trim().min(1).nullable().optional(),
  onDuty: z.boolean().optional(),
});

const patchStaffSchema = z.object({
  onDuty: z.boolean().optional(),
  role: z.enum(Roles).optional(),
  zoneId: z.string().trim().min(1).nullable().optional(),
});

const createTaskSchema = z.object({
  eventId: z.string().trim().min(1).optional(),
  event_id: z.string().trim().min(1).optional(),
  zoneId: z.string().trim().min(1).nullable().optional(),
  zone_id: z.string().trim().min(1).nullable().optional(),
  phase: z.enum(RunOfShowPhases).default('OPERATIONS'),
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(1000).optional(),
  dueAt: z.string().datetime().nullable().optional(),
  due_at: z.string().datetime().nullable().optional(),
  assigneeId: z.string().trim().nullable().optional(),
  assignee_id: z.string().trim().nullable().optional(),
  assignedTo: z.string().trim().nullable().optional(),
  assigneeName: z.string().trim().nullable().optional(),
  assignee_name: z.string().trim().nullable().optional(),
  assignedRole: z.string().trim().nullable().optional(),
  assigned_role: z.string().trim().nullable().optional(),
});

const patchTaskSchema = z.object({
  title: z.string().trim().min(2).max(200).optional(),
  description: z.string().trim().max(1000).optional(),
  phase: z.enum(RunOfShowPhases).optional(),
  status: z.string().trim().optional(),
  zoneId: z.string().trim().min(1).nullable().optional(),
  zone_id: z.string().trim().min(1).nullable().optional(),
  dueAt: z.string().datetime().nullable().optional(),
  due_at: z.string().datetime().nullable().optional(),
  assigneeId: z.string().trim().nullable().optional(),
  assignee_id: z.string().trim().nullable().optional(),
  assignedTo: z.string().trim().nullable().optional(),
  assigneeName: z.string().trim().nullable().optional(),
  assignee_name: z.string().trim().nullable().optional(),
  assignedRole: z.string().trim().nullable().optional(),
  assigned_role: z.string().trim().nullable().optional(),
});

// Events
router.get('/events', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const eventIds = Array.from(new Set(user.assignments.map((a) => a.eventId)));
  const events = await prisma.event.findMany({
    where: { id: { in: eventIds } },
    orderBy: { startsAt: 'desc' },
  });
  return res.status(200).json({ events });
});

router.post('/events', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  if (!canPerformAction(user, 'CREATE_EVENT')) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Only Event Directors can create events.');
  }

  const parsed = createEventSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendApiError(res, 400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid event payload.');
  }

  const data = parsed.data;
  const created = await prisma.event.create({
    data: {
      name: data.name,
      type: data.type,
      venue: data.venue,
      startsAt: new Date(data.startsAt),
      endsAt: new Date(data.endsAt),
      status: 'PLANNING',
      expectedAttendance: data.expectedAttendance,
    },
  });

  await prisma.staffAssignment.create({
    data: {
      eventId: created.id,
      userId: user.id,
      role: 'EVENT_DIRECTOR',
      zoneId: null,
      onDuty: true,
    },
  });

  await writeAudit({
    eventId: created.id,
    actorId: user.id,
    action: 'event.created',
    entity: 'Event',
    entityId: created.id,
    before: null,
    after: created,
  });

  return res.status(201).json({ event: created });
});

router.get('/events/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const eventId = req.params.id;
  if (!user.assignments.some((a) => a.eventId === eventId)) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Not assigned to this event.');
  }

  const event = await prisma.event.findUnique({
    where: { id: eventId },
    include: {
      _count: {
        select: {
          zones: { where: { deletedAt: null } },
          tasks: true,
          incidents: true,
          assignments: true,
        },
      },
    },
  });
  if (!event) {
    return sendApiError(res, 404, 'NOT_FOUND', 'Event not found.');
  }
  return res.status(200).json({ event });
});

router.patch('/events/:id/status', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const eventId = req.params.id;
  if (!canPerformAction(user, 'EDIT_EVENT_PLAN', { eventId })) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Insufficient permissions to change event status.');
  }

  const parsed = patchEventStatusSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendApiError(res, 400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid status.');
  }

  const event = await prisma.event.findUnique({ where: { id: eventId } });
  if (!event) {
    return sendApiError(res, 404, 'NOT_FOUND', 'Event not found.');
  }

  if (!canTransitionEventStatus(event.status as any, parsed.data.status)) {
    return sendApiError(
      res,
      409,
      'INVALID_TRANSITION',
      `Cannot transition event status from ${event.status} to ${parsed.data.status}.`
    );
  }

  const updated = await prisma.event.update({
    where: { id: eventId },
    data: { status: parsed.data.status },
  });

  await writeAudit({
    eventId,
    actorId: user.id,
    action: 'event.status_changed',
    entity: 'Event',
    entityId: eventId,
    before: { status: event.status },
    after: { status: updated.status },
  });

  return res.status(200).json({ event: updated });
});

// Zones
router.get('/events/:id/zones', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const eventId = req.params.id;
  if (!user.assignments.some((a) => a.eventId === eventId)) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Not assigned to this event.');
  }

  const now = new Date();
  const zones = await prisma.zone.findMany({
    where: { eventId, deletedAt: null },
    orderBy: { name: 'asc' },
    include: {
      crowdReadings: {
        orderBy: { recordedAt: 'desc' },
        take: 1,
      },
      _count: {
        select: {
          incidents: { where: { status: { notIn: ['RESOLVED', 'CLOSED'] } } },
        },
      },
    },
  });

  const payload = zones.map((z) => {
    const latest = z.crowdReadings[0] ?? null;
    const lastAt = latest?.recordedAt ?? z.lastReadingAt;
    const stale = isZoneStale(lastAt, now);
    const pct = latest ? Math.round(computeOccupancyPct(latest.count, z.capacity) * 10) / 10 : 0;
    return {
      id: z.id,
      eventId: z.eventId,
      name: z.name,
      type: z.type,
      capacity: z.capacity,
      lat: z.lat,
      lng: z.lng,
      currentBand: stale ? 'STALE' : z.currentBand,
      latestCount: latest?.count ?? 0,
      occupancyPct: pct,
      lastReadingAt: lastAt?.toISOString() ?? null,
      openIncidentsCount: z._count.incidents,
    };
  });

  return res.status(200).json({ zones: payload });
});

router.post('/events/:id/zones', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const eventId = req.params.id;
  const primaryRole = getPrimaryEventRole(user, eventId);
  if (primaryRole !== 'EVENT_DIRECTOR' && primaryRole !== 'COMMAND_OPERATOR') {
    return sendApiError(res, 403, 'FORBIDDEN', 'Only Event Directors and Command Operators can create zones.');
  }

  const parsed = createZoneSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendApiError(res, 400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid zone payload.');
  }

  const zone = await prisma.zone.create({
    data: {
      eventId,
      name: parsed.data.name,
      type: parsed.data.type,
      capacity: parsed.data.capacity,
      lat: parsed.data.lat ?? null,
      lng: parsed.data.lng ?? null,
      currentBand: 'STALE',
    },
  });

  await writeAudit({
    eventId,
    actorId: user.id,
    action: 'zone.created',
    entity: 'Zone',
    entityId: zone.id,
    before: null,
    after: zone,
  });

  return res.status(201).json({ zone });
});

router.patch('/zones/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const zone = await prisma.zone.findUnique({ where: { id: req.params.id } });
  if (!zone || zone.deletedAt) {
    return sendApiError(res, 404, 'NOT_FOUND', 'Zone not found.');
  }

  if (!canPerformAction(user, 'EDIT_EVENT_PLAN', { eventId: zone.eventId, zoneId: zone.id })) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Insufficient permissions to edit this zone.');
  }

  const parsed = updateZoneSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendApiError(res, 400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid zone update.');
  }

  const updated = await prisma.zone.update({
    where: { id: zone.id },
    data: parsed.data,
  });

  await writeAudit({
    eventId: zone.eventId,
    actorId: user.id,
    action: 'zone.updated',
    entity: 'Zone',
    entityId: zone.id,
    before: zone,
    after: updated,
  });

  return res.status(200).json({ zone: updated });
});

router.delete('/zones/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const zone = await prisma.zone.findUnique({ where: { id: req.params.id } });
  if (!zone || zone.deletedAt) {
    return sendApiError(res, 404, 'NOT_FOUND', 'Zone not found.');
  }

  const primaryRole = getPrimaryEventRole(user, zone.eventId);
  if (primaryRole !== 'EVENT_DIRECTOR' && primaryRole !== 'COMMAND_OPERATOR') {
    return sendApiError(res, 403, 'FORBIDDEN', 'Only Event Directors and Command Operators can delete zones.');
  }

  const [openIncidents, readingsCount] = await Promise.all([
    prisma.incident.count({
      where: { zoneId: zone.id, status: { notIn: ['RESOLVED', 'CLOSED'] } },
    }),
    prisma.crowdReading.count({ where: { zoneId: zone.id } }),
  ]);

  if (openIncidents > 0 || readingsCount > 0) {
    return sendApiError(
      res,
      409,
      'ZONE_IN_USE',
      'Cannot delete a zone that has open incidents or recorded crowd readings.'
    );
  }

  const updated = await prisma.zone.update({
    where: { id: zone.id },
    data: { deletedAt: new Date() },
  });

  await writeAudit({
    eventId: zone.eventId,
    actorId: user.id,
    action: 'zone.deleted',
    entity: 'Zone',
    entityId: zone.id,
    before: zone,
    after: updated,
  });

  return res.status(200).json({ ok: true, id: zone.id });
});

// Staff
router.get('/events/:id/staff', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const eventId = req.params.id;
  if (!user.assignments.some((a) => a.eventId === eventId)) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Not assigned to this event.');
  }

  const viewerRole = getPrimaryEventRole(user, eventId);
  const rows = await prisma.staffAssignment.findMany({
    where: { eventId },
    include: {
      user: { select: { id: true, name: true, phone: true } },
      zone: { select: { id: true, name: true } },
    },
    orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
  });

  const staff = rows.map((row) => ({
    id: row.id,
    eventId: row.eventId,
    userId: row.userId,
    name: row.user.name,
    phone: maskPhoneForRole(row.user.phone, viewerRole),
    role: row.role as Role,
    zoneId: row.zoneId,
    zoneName: row.zone?.name ?? null,
    onDuty: row.onDuty,
  }));

  return res.status(200).json({ staff });
});

router.post('/events/:id/staff', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const eventId = req.params.id;

  const parsed = createStaffSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendApiError(res, 400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid staff payload.');
  }

  const data = parsed.data;
  if (!canPerformAction(user, 'EDIT_EVENT_PLAN', { eventId, zoneId: data.zoneId ?? null })) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Insufficient permissions to assign staff.');
  }

  let targetUserId = data.userId;
  if (!targetUserId) {
    if (!data.name || !data.phone) {
      return sendApiError(res, 400, 'VALIDATION_ERROR', 'Provide either userId or name and phone.');
    }
    const existing = await prisma.user.findUnique({ where: { phone: data.phone } });
    if (existing) {
      targetUserId = existing.id;
    } else {
      const pinHash = await hashPin(data.pin ?? '1234');
      const createdUser = await prisma.user.create({
        data: {
          name: data.name,
          phone: data.phone,
          pinHash,
        },
      });
      targetUserId = createdUser.id;
    }
  }

  const assignment = await prisma.staffAssignment.create({
    data: {
      eventId,
      userId: targetUserId,
      role: data.role,
      zoneId: data.zoneId ?? null,
      onDuty: data.onDuty ?? true,
    },
    include: {
      user: { select: { id: true, name: true, phone: true } },
      zone: { select: { id: true, name: true } },
    },
  });

  await writeAudit({
    eventId,
    actorId: user.id,
    action: 'staff.assigned',
    entity: 'StaffAssignment',
    entityId: assignment.id,
    before: null,
    after: {
      id: assignment.id,
      userId: assignment.userId,
      role: assignment.role,
      zoneId: assignment.zoneId,
      onDuty: assignment.onDuty,
    },
  });

  const viewerRole = getPrimaryEventRole(user, eventId);
  return res.status(201).json({
    staff: {
      id: assignment.id,
      eventId: assignment.eventId,
      userId: assignment.userId,
      name: assignment.user.name,
      phone: maskPhoneForRole(assignment.user.phone, viewerRole),
      role: assignment.role,
      zoneId: assignment.zoneId,
      zoneName: assignment.zone?.name ?? null,
      onDuty: assignment.onDuty,
    },
  });
});

router.patch('/staff/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const existing = await prisma.staffAssignment.findUnique({
    where: { id: req.params.id },
    include: { user: { select: { id: true, name: true, phone: true } } },
  });
  if (!existing) {
    return sendApiError(res, 404, 'NOT_FOUND', 'Staff assignment not found.');
  }

  if (
    !canPerformAction(user, 'EDIT_EVENT_PLAN', {
      eventId: existing.eventId,
      zoneId: existing.zoneId,
    })
  ) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Insufficient permissions to update staff duty status.');
  }

  const parsed = patchStaffSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendApiError(res, 400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid update.');
  }

  const updated = await prisma.staffAssignment.update({
    where: { id: existing.id },
    data: parsed.data,
    include: {
      user: { select: { id: true, name: true, phone: true } },
      zone: { select: { id: true, name: true } },
    },
  });

  await writeAudit({
    eventId: existing.eventId,
    actorId: user.id,
    action: 'staff.updated',
    entity: 'StaffAssignment',
    entityId: existing.id,
    before: { onDuty: existing.onDuty, role: existing.role, zoneId: existing.zoneId },
    after: { onDuty: updated.onDuty, role: updated.role, zoneId: updated.zoneId },
  });

  const viewerRole = getPrimaryEventRole(user, existing.eventId);
  return res.status(200).json({
    staff: {
      id: updated.id,
      eventId: updated.eventId,
      userId: updated.userId,
      name: updated.user.name,
      phone: maskPhoneForRole(updated.user.phone, viewerRole),
      role: updated.role,
      zoneId: updated.zoneId,
      zoneName: updated.zone?.name ?? null,
      onDuty: updated.onDuty,
    },
  });
});

// Assignable users list for Command / Plan Board dropdowns
router.get('/users/assignable', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const eventId =
    (typeof req.query.eventId === 'string' && req.query.eventId) ||
    user.assignments[0]?.eventId;

  if (!eventId || !user.assignments.some((a) => a.eventId === eventId)) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Not assigned to this event.');
  }

  const assignments = await prisma.staffAssignment.findMany({
    where: { eventId },
    include: {
      user: { select: { id: true, name: true, phone: true } },
      zone: { select: { id: true, name: true } },
    },
    orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
  });

  const seen = new Set<string>();
  const users = [];
  for (const a of assignments) {
    if (seen.has(a.userId)) continue;
    seen.add(a.userId);
    users.push({
      id: a.user.id,
      name: a.user.name,
      email: a.user.phone,
      role: toLowerRole(a.role),
      zoneId: a.zoneId,
      zoneName: a.zone?.name ?? null,
    });
  }

  return res.status(200).json({ users });
});

function formatTaskSummary(
  t: {
    id: string;
    eventId: string;
    zoneId: string | null;
    zone?: { name: string } | null;
    phase: string;
    title: string;
    description: string;
    dueAt: Date | null;
    status: string;
    assigneeId: string | null;
    assignee?: { name: string } | null;
    completedAt: Date | null;
    completedBy: string | null;
    completer?: { name: string } | null;
    updatedAt: Date;
  },
  meta?: Partial<TaskExtraMeta>
) {
  const resolvedAssigneeName = t.assignee?.name ?? meta?.assigneeName ?? null;
  const resolvedRole = meta?.assignedRole ? meta.assignedRole.toLowerCase() : null;
  const overdue = Boolean(
    t.dueAt &&
      t.dueAt.getTime() < Date.now() &&
      t.status !== 'DONE' &&
      t.status !== 'PENDING_VERIFICATION'
  );
  const updatedIso = t.updatedAt.toISOString();
  const hasProof = Boolean(meta?.hasProof);
  const proofSubmittedAt = meta?.proofSubmittedAt ?? null;
  const proofUrl = hasProof
    ? `/api/tasks/${t.id}/proof-image${proofSubmittedAt ? `?v=${encodeURIComponent(proofSubmittedAt)}` : ''}`
    : null;
  const verificationStatus = meta?.verificationStatus ?? 'none';

  return {
    id: t.id,
    eventId: t.eventId,
    zoneId: t.zoneId,
    zone_id: t.zoneId,
    zoneName: t.zone?.name ?? null,
    phase: t.phase,
    title: t.title,
    description: t.description,
    dueAt: t.dueAt?.toISOString() ?? null,
    status: t.status,
    assigneeId: t.assigneeId,
    assignee_id: t.assigneeId,
    assigneeName: resolvedAssigneeName,
    assignee_name: resolvedAssigneeName,
    assignedRole: resolvedRole,
    assigned_role: resolvedRole,
    verificationStatus,
    verification_status: verificationStatus,
    proofSubmittedAt,
    proof_submitted_at: proofSubmittedAt,
    proofSubmittedById: meta?.proofSubmittedById ?? null,
    proof_submitted_by_id: meta?.proofSubmittedById ?? null,
    proofSubmittedByName: meta?.proofSubmittedByName ?? null,
    proof_submitted_by_name: meta?.proofSubmittedByName ?? null,
    proofNote: meta?.proofNote ?? null,
    proof_note: meta?.proofNote ?? null,
    verifiedById: meta?.verifiedById ?? null,
    verified_by_id: meta?.verifiedById ?? null,
    verifiedByName: meta?.verifiedByName ?? null,
    verified_by_name: meta?.verifiedByName ?? null,
    verifiedAt: meta?.verifiedAt ?? null,
    verified_at: meta?.verifiedAt ?? null,
    rejectionReason: meta?.rejectionReason ?? null,
    rejection_reason: meta?.rejectionReason ?? null,
    hasProof,
    has_proof: hasProof,
    proofUrl,
    proof_url: proofUrl,
    completedAt: t.completedAt?.toISOString() ?? null,
    completedBy: t.completedBy,
    completedByName: t.completer?.name ?? null,
    updatedAt: updatedIso,
    updated_at: updatedIso,
    overdue,
  };
}

async function resolveAssigneeDetails(
  eventId: string,
  rawAssigneeId: string | null | undefined,
  rawAssignedRole: string | null | undefined,
  rawAssigneeName: string | null | undefined
): Promise<{
  assigneeId: string | null;
  assigneeName: string | null;
  assignedRole: string | null;
}> {
  const cleanId = rawAssigneeId && rawAssigneeId.trim().length > 0 ? rawAssigneeId.trim() : null;
  if (cleanId) {
    const [targetUser, staffAssignment] = await Promise.all([
      prisma.user.findUnique({ where: { id: cleanId }, select: { id: true, name: true } }),
      prisma.staffAssignment.findFirst({
        where: { eventId, userId: cleanId },
        select: { role: true },
      }),
    ]);
    return {
      assigneeId: targetUser ? targetUser.id : cleanId,
      assigneeName: targetUser?.name ?? rawAssigneeName ?? null,
      assignedRole: staffAssignment
        ? toLowerRole(staffAssignment.role)
        : rawAssignedRole
        ? toLowerRole(rawAssignedRole)
        : null,
    };
  }

  const cleanRole =
    rawAssignedRole && rawAssignedRole.trim().length > 0
      ? toLowerRole(rawAssignedRole)
      : null;

  return {
    assigneeId: null,
    assigneeName: null,
    assignedRole: cleanRole,
  };
}

// Tasks
async function listTasksHandler(req: AuthenticatedRequest, res: Response) {
  const user = req.authUser!;
  const eventId =
    (typeof req.params.id === 'string' && req.params.id) ||
    (typeof req.query.eventId === 'string' && req.query.eventId) ||
    user.assignments[0]?.eventId;

  if (!eventId || !user.assignments.some((a) => a.eventId === eventId)) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Not assigned to this event.');
  }

  await ensureTaskAssigneeColumns();

  const where: Record<string, unknown> = { eventId };
  if (typeof req.query.phase === 'string' && req.query.phase) {
    where.phase = req.query.phase;
  }
  if (typeof req.query.zoneId === 'string' && req.query.zoneId) {
    where.zoneId = req.query.zoneId;
  }
  if (typeof req.query.status === 'string' && req.query.status) {
    where.status = req.query.status;
  }

  const rows = await prisma.task.findMany({
    where,
    include: {
      zone: { select: { id: true, name: true } },
      assignee: { select: { id: true, name: true } },
      completer: { select: { id: true, name: true } },
    },
    orderBy: [{ dueAt: 'asc' }, { createdAt: 'asc' }],
  });

  const metaMap = await readTaskAssigneeMeta(rows.map((r) => r.id));
  const tasks = rows.map((t) => formatTaskSummary(t, metaMap.get(t.id)));

  return res.status(200).json({ tasks });
}

router.get('/events/:id/tasks', requireAuth, listTasksHandler);
router.get('/tasks', requireAuth, listTasksHandler);

async function createTaskHandler(req: AuthenticatedRequest, res: Response) {
  const user = req.authUser!;
  const parsed = createTaskSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendApiError(
      res,
      400,
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message || 'Invalid task payload.'
    );
  }

  const data = parsed.data;
  const eventId =
    (typeof req.params.id === 'string' && req.params.id) ||
    data.eventId ||
    data.event_id ||
    user.assignments[0]?.eventId;

  const zoneId = data.zoneId !== undefined ? data.zoneId : data.zone_id ?? null;
  if (!eventId || !canPerformAction(user, 'EDIT_EVENT_PLAN', { eventId, zoneId })) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Insufficient permissions to create tasks.');
  }

  await ensureTaskAssigneeColumns();

  const rawAssigneeId =
    data.assigneeId !== undefined
      ? data.assigneeId
      : data.assignee_id !== undefined
      ? data.assignee_id
      : data.assignedTo;
  const rawAssignedRole =
    data.assignedRole !== undefined ? data.assignedRole : data.assigned_role;
  const rawAssigneeName =
    data.assigneeName !== undefined ? data.assigneeName : data.assignee_name;

  const resolved = await resolveAssigneeDetails(
    eventId,
    rawAssigneeId,
    rawAssignedRole,
    rawAssigneeName
  );
  const dueAtVal = data.dueAt !== undefined ? data.dueAt : data.due_at;

  const created = await prisma.$transaction(async (tx) => {
    const task = await tx.task.create({
      data: {
        eventId,
        zoneId,
        phase: data.phase,
        title: data.title,
        description: data.description ?? '',
        dueAt: dueAtVal ? new Date(dueAtVal) : null,
        status: 'TODO',
        assigneeId: resolved.assigneeId,
      },
      include: {
        zone: { select: { id: true, name: true } },
        assignee: { select: { id: true, name: true } },
      },
    });
    await persistTaskAssigneeMeta(
      task.id,
      resolved.assigneeId,
      resolved.assigneeName,
      resolved.assignedRole,
      tx
    );
    return task;
  });

  await writeAudit({
    eventId,
    actorId: user.id,
    action: 'task.created',
    entity: 'Task',
    entityId: created.id,
    before: null,
    after: {
      ...created,
      assigneeName: resolved.assigneeName,
      assignedRole: resolved.assignedRole,
    },
  });

  const summary = formatTaskSummary(created, {
    assigneeName: resolved.assigneeName,
    assignedRole: resolved.assignedRole,
  });

  realtimeBus.publish(eventId, 'task.updated', summary, {
    zoneId: created.zoneId,
    assigneeId: created.assigneeId,
  });
  realtimeBus.publish(eventId, 'task_created', summary, {
    zoneId: created.zoneId,
    assigneeId: created.assigneeId,
  });

  return res.status(201).json({ task: summary });
}

router.post('/events/:id/tasks', requireAuth, createTaskHandler);
router.post('/tasks', requireAuth, createTaskHandler);

async function updateOrAssignTaskHandler(req: AuthenticatedRequest, res: Response) {
  const user = req.authUser!;
  const existing = await prisma.task.findUnique({ where: { id: req.params.id } });
  if (!existing) {
    return sendApiError(res, 404, 'NOT_FOUND', 'Task not found.');
  }

  await ensureTaskAssigneeColumns();
  const existingMetaMap = await readTaskAssigneeMeta([existing.id]);
  const existingMeta = existingMetaMap.get(existing.id) ?? {
    assigneeName: null,
    assignedRole: null,
  };

  const parsed = patchTaskSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendApiError(
      res,
      400,
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message || 'Invalid task update.'
    );
  }

  const data = parsed.data;
  const hasAssigneeField =
    data.assigneeId !== undefined ||
    data.assignee_id !== undefined ||
    data.assignedTo !== undefined ||
    data.assignedRole !== undefined ||
    data.assigned_role !== undefined ||
    data.assigneeName !== undefined ||
    data.assignee_name !== undefined;

  const isOnlyStatusUpdate =
    data.status !== undefined &&
    data.title === undefined &&
    data.description === undefined &&
    data.phase === undefined &&
    data.zoneId === undefined &&
    data.zone_id === undefined &&
    data.dueAt === undefined &&
    data.due_at === undefined &&
    !hasAssigneeField;

  const canEdit = canPerformAction(user, 'EDIT_EVENT_PLAN', {
    eventId: existing.eventId,
    zoneId: existing.zoneId,
  });
  const canComplete = canPerformAction(user, 'COMPLETE_TASK', {
    eventId: existing.eventId,
    zoneId: existing.zoneId,
    assigneeId: existing.assigneeId,
    assignedRole: existingMeta.assignedRole,
  });

  if (isOnlyStatusUpdate ? !canComplete : !canEdit) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Insufficient permissions to modify this task.');
  }

  let normalizedIncomingStatus: (typeof TaskStatuses)[number] | undefined;
  if (data.status !== undefined) {
    const rawS = data.status.trim().toUpperCase();
    const mappedS = rawS === 'COMPLETED' ? 'DONE' : rawS;
    if (!(TaskStatuses as readonly string[]).includes(mappedS)) {
      return sendApiError(res, 400, 'VALIDATION_ERROR', 'Invalid task status.');
    }
    normalizedIncomingStatus = mappedS as (typeof TaskStatuses)[number];
  }

  // Server-side Photo Proof & Zone Lead Verification Gate for Volunteers & Security
  const callerRole = getPrimaryEventRole(user, existing.eventId);
  if (
    normalizedIncomingStatus === 'DONE' &&
    (callerRole === 'VOLUNTEER' || callerRole === 'SECURITY')
  ) {
    return sendApiError(
      res,
      403,
      'PROOF_REQUIRED',
      'Proof image upload and Zone Lead verification required before marking task as done.'
    );
  }

  const now = new Date();
  const updateData: Record<string, unknown> = {};
  if (data.title !== undefined) updateData.title = data.title;
  if (data.description !== undefined) updateData.description = data.description;
  if (data.phase !== undefined) updateData.phase = data.phase;

  const nextZoneId = data.zoneId !== undefined ? data.zoneId : data.zone_id;
  if (nextZoneId !== undefined) updateData.zoneId = nextZoneId;

  const nextDueAt = data.dueAt !== undefined ? data.dueAt : data.due_at;
  if (nextDueAt !== undefined) {
    updateData.dueAt = nextDueAt ? new Date(nextDueAt) : null;
  }

  let nextAssigneeMeta = {
    assigneeId: existing.assigneeId,
    assigneeName: existingMeta.assigneeName,
    assignedRole: existingMeta.assignedRole,
  };

  let wasReassigned = false;
  if (hasAssigneeField) {
    const rawAssigneeId =
      data.assigneeId !== undefined
        ? data.assigneeId
        : data.assignee_id !== undefined
        ? data.assignee_id
        : data.assignedTo;
    const rawAssignedRole =
      data.assignedRole !== undefined ? data.assignedRole : data.assigned_role;
    const rawAssigneeName =
      data.assigneeName !== undefined ? data.assigneeName : data.assignee_name;

    nextAssigneeMeta = await resolveAssigneeDetails(
      existing.eventId,
      rawAssigneeId,
      rawAssignedRole,
      rawAssigneeName
    );
    updateData.assigneeId = nextAssigneeMeta.assigneeId;
    wasReassigned =
      nextAssigneeMeta.assigneeId !== existing.assigneeId ||
      nextAssigneeMeta.assignedRole !== existingMeta.assignedRole;
  }

  let effectiveStatus = normalizedIncomingStatus;
  if (!effectiveStatus && wasReassigned && existing.status === 'DONE') {
    effectiveStatus = 'TODO';
  }
  if (effectiveStatus !== undefined) {
    updateData.status = effectiveStatus;
    if (effectiveStatus === 'DONE' && existing.status !== 'DONE') {
      updateData.completedAt = now;
      updateData.completedBy = user.id;
    } else if (effectiveStatus !== 'DONE' && existing.status === 'DONE') {
      updateData.completedAt = null;
      updateData.completedBy = null;
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.task.update({
      where: { id: existing.id },
      data: updateData,
      include: {
        zone: { select: { id: true, name: true } },
        assignee: { select: { id: true, name: true } },
        completer: { select: { id: true, name: true } },
      },
    });
    if (hasAssigneeField) {
      await persistTaskAssigneeMeta(
        row.id,
        nextAssigneeMeta.assigneeId,
        nextAssigneeMeta.assigneeName,
        nextAssigneeMeta.assignedRole,
        tx
      );
    }
    return row;
  });

  await writeAudit({
    eventId: existing.eventId,
    actorId: user.id,
    action: updated.status === 'DONE' ? 'task.completed' : wasReassigned ? 'task.reassigned' : 'task.updated',
    entity: 'Task',
    entityId: updated.id,
    before: {
      status: existing.status,
      title: existing.title,
      assigneeId: existing.assigneeId,
      assignedRole: existingMeta.assignedRole,
    },
    after: {
      status: updated.status,
      title: updated.title,
      assigneeId: updated.assigneeId,
      assigneeName: nextAssigneeMeta.assigneeName,
      assignedRole: nextAssigneeMeta.assignedRole,
      completedAt: updated.completedAt,
      completedBy: updated.completedBy,
    },
  });

  const metaAfter = (await readTaskAssigneeMeta([updated.id])).get(updated.id);
  const summary = formatTaskSummary(updated, metaAfter);

  realtimeBus.publish(existing.eventId, 'task.updated', summary, {
    zoneId: updated.zoneId,
    assigneeId: updated.assigneeId,
  });
  realtimeBus.publish(existing.eventId, 'task_updated', summary, {
    zoneId: updated.zoneId,
    assigneeId: updated.assigneeId,
  });

  return res.status(200).json({ task: summary });
}

// GET /api/tasks/my-work (must precede /tasks/:id)
router.get('/tasks/my-work', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const eventId =
    (typeof req.query.eventId === 'string' && req.query.eventId) ||
    user.assignments[0]?.eventId;

  if (!eventId || !user.assignments.some((a) => a.eventId === eventId)) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Not assigned to this event.');
  }

  await ensureTaskAssigneeColumns();
  const rows = await prisma.task.findMany({
    where: { eventId },
    include: {
      zone: { select: { id: true, name: true } },
      assignee: { select: { id: true, name: true } },
      completer: { select: { id: true, name: true } },
    },
    orderBy: [{ dueAt: 'asc' }, { createdAt: 'asc' }],
  });

  const metaMap = await readTaskAssigneeMeta(rows.map((r) => r.id));
  const primaryRole = getPrimaryEventRole(user, eventId);
  const lowerRole = primaryRole ? toLowerRole(primaryRole) : '';
  const userNameLower = user.name.trim().toLowerCase();
  const terminal = new Set(['DONE', 'COMPLETED', 'RESOLVED', 'CANCELLED']);

  const tasks = rows
    .map((t) => formatTaskSummary(t, metaMap.get(t.id)))
    .filter((t) => {
      if (terminal.has(String(t.status).toUpperCase())) return false;
      if (t.assigneeId && String(t.assigneeId) === String(user.id)) return true;
      if (!t.assigneeId && t.assigneeName && t.assigneeName.trim().toLowerCase() === userNameLower) {
        return true;
      }
      if (!t.assigneeId && t.assignedRole && lowerRole && t.assignedRole === lowerRole) {
        return true;
      }
      return false;
    });

  return res.status(200).json({ tasks });
});

// GET /api/tasks/pending-verification (Zone Lead, Command, Admin only)
router.get('/tasks/pending-verification', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const eventId =
    (typeof req.query.eventId === 'string' && req.query.eventId) ||
    user.assignments[0]?.eventId;

  if (!eventId || !user.assignments.some((a) => a.eventId === eventId)) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Not assigned to this event.');
  }

  const primaryRole = getPrimaryEventRole(user, eventId);
  if (
    primaryRole !== 'ZONE_LEAD' &&
    primaryRole !== 'COMMAND_OPERATOR' &&
    primaryRole !== 'EVENT_DIRECTOR'
  ) {
    return sendApiError(
      res,
      403,
      'FORBIDDEN',
      'Only Zone Leads, Command Operators, and Event Directors can review verification proofs.'
    );
  }

  await ensureTaskAssigneeColumns();
  const rows = await prisma.task.findMany({
    where: { eventId, status: 'PENDING_VERIFICATION' },
    include: {
      zone: { select: { id: true, name: true } },
      assignee: { select: { id: true, name: true } },
      completer: { select: { id: true, name: true } },
    },
    orderBy: { updatedAt: 'desc' },
  });

  const metaMap = await readTaskAssigneeMeta(rows.map((r) => r.id));
  const ownZoneIds = new Set(getZoneLeadZoneIds(user, eventId));

  const tasks = rows.map((t) => formatTaskSummary(t, metaMap.get(t.id)));
  if (primaryRole === 'ZONE_LEAD' && ownZoneIds.size > 0) {
    tasks.sort((a, b) => {
      const aOwn = a.zoneId && ownZoneIds.has(a.zoneId) ? 0 : 1;
      const bOwn = b.zoneId && ownZoneIds.has(b.zoneId) ? 0 : 1;
      return aOwn - bOwn;
    });
  }

  return res.status(200).json({ tasks });
});

const submitProofSchema = z.object({
  imageData: z.string().trim().min(10).optional(),
  image_data: z.string().trim().min(10).optional(),
  dataUrl: z.string().trim().min(10).optional(),
  mimeType: z.string().trim().max(64).optional(),
  mime_type: z.string().trim().max(64).optional(),
  note: z.string().trim().max(400).nullable().optional(),
});

// POST /api/tasks/:id/submit-proof
router.post('/tasks/:id/submit-proof', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const existing = await prisma.task.findUnique({ where: { id: req.params.id } });
  if (!existing) {
    return sendApiError(res, 404, 'NOT_FOUND', 'Task not found.');
  }

  await ensureTaskAssigneeColumns();
  const existingMeta = (await readTaskAssigneeMeta([existing.id])).get(existing.id);

  if (
    !canPerformAction(user, 'COMPLETE_TASK', {
      eventId: existing.eventId,
      zoneId: existing.zoneId,
      assigneeId: existing.assigneeId,
      assignedRole: existingMeta?.assignedRole ?? null,
    })
  ) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Not authorised to submit proof for this task.');
  }

  const parsed = submitProofSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return sendApiError(res, 400, 'VALIDATION_ERROR', 'Compressed proof image is required.');
  }

  const rawImage = parsed.data.imageData ?? parsed.data.image_data ?? parsed.data.dataUrl ?? '';
  let mimeType = parsed.data.mimeType ?? parsed.data.mime_type ?? 'image/jpeg';
  let base64Body = rawImage;

  const dataUrlMatch = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/s.exec(rawImage);
  if (dataUrlMatch) {
    mimeType = dataUrlMatch[1];
    base64Body = dataUrlMatch[2];
  }

  const cleanBase64 = base64Body.replace(/\s+/g, '');
  if (!cleanBase64) {
    return sendApiError(res, 400, 'VALIDATION_ERROR', 'Proof image cannot be empty.');
  }
  const byteLen = Buffer.from(cleanBase64, 'base64').byteLength;
  if (byteLen === 0 || byteLen > 500 * 1024) {
    return sendApiError(
      res,
      400,
      'VALIDATION_ERROR',
      'Proof image must be between 1 byte and 500 KB after compression.'
    );
  }

  const now = new Date();
  const note = parsed.data.note?.trim() || null;

  await prisma.$transaction(async (tx) => {
    await insertTaskProofAndMarkPending(
      {
        taskId: existing.id,
        mimeType,
        imageData: cleanBase64,
        submittedById: user.id,
        submittedByName: user.name,
        note,
        now,
      },
      tx
    );
  });

  const refreshed = await prisma.task.findUnique({
    where: { id: existing.id },
    include: {
      zone: { select: { id: true, name: true } },
      assignee: { select: { id: true, name: true } },
      completer: { select: { id: true, name: true } },
    },
  });
  const metaAfter = (await readTaskAssigneeMeta([existing.id])).get(existing.id);
  const summary = formatTaskSummary(refreshed!, metaAfter);

  await writeAudit({
    eventId: existing.eventId,
    actorId: user.id,
    action: 'task.proof_submitted',
    entity: 'Task',
    entityId: existing.id,
    before: { status: existing.status },
    after: {
      status: summary.status,
      verificationStatus: summary.verificationStatus,
      proofNote: note,
    },
  });

  realtimeBus.publish(existing.eventId, 'task.updated', summary, {
    zoneId: existing.zoneId,
    assigneeId: existing.assigneeId,
  });
  realtimeBus.publish(existing.eventId, 'task_updated', summary, {
    zoneId: existing.zoneId,
    assigneeId: existing.assigneeId,
  });
  realtimeBus.publish(existing.eventId, 'task_proof_submitted', summary, {
    zoneId: existing.zoneId,
    assigneeId: existing.assigneeId,
  });

  return res.status(200).json({ task: summary });
});

// GET /api/tasks/:id/proof-image
router.get('/tasks/:id/proof-image', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const task = await prisma.task.findUnique({
    where: { id: req.params.id },
    select: { id: true, eventId: true },
  });
  if (!task) {
    return sendApiError(res, 404, 'NOT_FOUND', 'Task not found.');
  }
  if (!user.assignments.some((a) => a.eventId === task.eventId)) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Not assigned to this event.');
  }

  const proof = await getLatestTaskProof(task.id);
  if (!proof) {
    return sendApiError(res, 404, 'NOT_FOUND', 'No proof image uploaded for this task.');
  }

  const buffer = Buffer.from(proof.imageData, 'base64');
  res.setHeader('Content-Type', proof.mimeType || 'image/jpeg');
  res.setHeader('Cache-Control', 'private, max-age=300');
  return res.status(200).send(buffer);
});

const verifyTaskSchema = z.object({
  decision: z.enum(['approve', 'reject']),
  reason: z.string().trim().max(400).optional(),
});

// PATCH /api/tasks/:id/verify (Zone Lead, Command, Admin only)
router.patch('/tasks/:id/verify', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const existing = await prisma.task.findUnique({ where: { id: req.params.id } });
  if (!existing) {
    return sendApiError(res, 404, 'NOT_FOUND', 'Task not found.');
  }

  const primaryRole = getPrimaryEventRole(user, existing.eventId);
  if (
    primaryRole !== 'ZONE_LEAD' &&
    primaryRole !== 'COMMAND_OPERATOR' &&
    primaryRole !== 'EVENT_DIRECTOR'
  ) {
    return sendApiError(
      res,
      403,
      'FORBIDDEN',
      'Only Zone Leads, Command Operators, and Event Directors can verify tasks.'
    );
  }

  const parsed = verifyTaskSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return sendApiError(res, 400, 'VALIDATION_ERROR', 'decision must be approve or reject.');
  }

  const { decision, reason } = parsed.data;
  if (decision === 'reject' && (!reason || reason.trim().length < 2)) {
    return sendApiError(res, 400, 'VALIDATION_ERROR', 'A rejection reason is required.');
  }

  if (decision === 'approve') {
    const proof = await getLatestTaskProof(existing.id);
    if (!proof) {
      return sendApiError(res, 400, 'VALIDATION_ERROR', 'Cannot approve task without an uploaded proof image.');
    }
  }

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await applyTaskVerificationDecision(
      {
        taskId: existing.id,
        decision,
        verifierId: user.id,
        verifierName: user.name,
        reason: reason?.trim() || null,
        now,
      },
      tx
    );
  });

  const updated = await prisma.task.findUnique({
    where: { id: existing.id },
    include: {
      zone: { select: { id: true, name: true } },
      assignee: { select: { id: true, name: true } },
      completer: { select: { id: true, name: true } },
    },
  });
  const metaAfter = (await readTaskAssigneeMeta([existing.id])).get(existing.id);
  const summary = formatTaskSummary(updated!, metaAfter);

  await writeAudit({
    eventId: existing.eventId,
    actorId: user.id,
    action: decision === 'approve' ? 'task.verified' : 'task.rejected',
    entity: 'Task',
    entityId: existing.id,
    before: { status: existing.status },
    after: {
      decision,
      status: summary.status,
      verificationStatus: summary.verificationStatus,
      rejectionReason: summary.rejectionReason,
    },
  });

  realtimeBus.publish(existing.eventId, 'task.updated', summary, {
    zoneId: existing.zoneId,
    assigneeId: existing.assigneeId,
  });
  realtimeBus.publish(existing.eventId, 'task_updated', summary, {
    zoneId: existing.zoneId,
    assigneeId: existing.assigneeId,
  });
  realtimeBus.publish(
    existing.eventId,
    decision === 'approve' ? 'task_verified' : 'task_rejected',
    summary,
    {
      zoneId: existing.zoneId,
      assigneeId: existing.assigneeId,
    }
  );

  return res.status(200).json({ task: summary });
});

router.patch('/tasks/:id', requireAuth, updateOrAssignTaskHandler);
router.post('/tasks/:id/assign', requireAuth, updateOrAssignTaskHandler);

export default router;
