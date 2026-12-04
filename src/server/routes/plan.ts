import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/db';
import {
  AuthenticatedRequest,
  canPerformAction,
  getEventAssignments,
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
  ZoneTypes,
} from '../../lib/enums';
import { canTransitionEventStatus } from '../../lib/rules/transitions';
import { computeOccupancyPct, isZoneStale } from '../../lib/rules/occupancy';
import { maskPhoneForRole } from '../../lib/format';

// Task proof photo uploads
const proofUploadDir = path.resolve(process.cwd(), 'public', 'uploads', 'tasks');
fs.mkdirSync(proofUploadDir, { recursive: true });
const proofStorage = multer.diskStorage({
  destination: proofUploadDir,
  filename: (_req, _file, cb) => {
    cb(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}`);
  },
});
const uploadProof = multer({
  storage: proofStorage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
  fileFilter: (_req, file, cb) => {
    const allowed = [
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/gif',
      'image/heic',
      'image/heif',
      'image/avif',
    ];
    cb(null, allowed.includes(file.mimetype));
  },
});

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
  zoneId: z.string().trim().min(1).nullable().optional(),
  phase: z.enum(RunOfShowPhases),
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(1000).optional(),
  dueAt: z.string().datetime().nullable().optional(),
  assigneeId: z.string().trim().min(1).nullable().optional(),
});

const patchTaskSchema = z.object({
  title: z.string().trim().min(2).max(200).optional(),
  description: z.string().trim().max(1000).optional(),
  phase: z.enum(RunOfShowPhases).optional(),
  status: z.enum(TaskStatuses).optional(),
  zoneId: z.string().trim().min(1).nullable().optional(),
  dueAt: z.string().datetime().nullable().optional(),
  assigneeId: z.string().trim().min(1).nullable().optional(),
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

// Tasks
router.get('/events/:id/tasks', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const eventId = req.params.id;
  if (!user.assignments.some((a) => a.eventId === eventId)) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Not assigned to this event.');
  }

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

  const now = new Date();
  const rows = await prisma.task.findMany({
    where,
    include: {
      zone: { select: { id: true, name: true } },
      assignee: { select: { id: true, name: true } },
      completer: { select: { id: true, name: true } },
    },
    orderBy: [{ dueAt: 'asc' }, { createdAt: 'asc' }],
  });

  const tasks = rows.map((t) => ({
    id: t.id,
    eventId: t.eventId,
    zoneId: t.zoneId,
    zoneName: t.zone?.name ?? null,
    phase: t.phase,
    title: t.title,
    description: t.description,
    dueAt: t.dueAt?.toISOString() ?? null,
    status: t.status,
    assigneeId: t.assigneeId,
    assigneeName: t.assignee?.name ?? null,
    completedAt: t.completedAt?.toISOString() ?? null,
    completedBy: t.completedBy,
    completedByName: t.completer?.name ?? null,
    proofUrl: t.proofUrl ?? null,
    proofVerifiedAt: t.proofVerifiedAt?.toISOString() ?? null,
    overdue: Boolean(t.dueAt && t.dueAt.getTime() < now.getTime() && t.status !== 'DONE'),
  }));

  return res.status(200).json({ tasks });
});

router.post('/events/:id/tasks', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const eventId = req.params.id;
  const parsed = createTaskSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendApiError(res, 400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid task payload.');
  }

  const data = parsed.data;
  if (!canPerformAction(user, 'EDIT_EVENT_PLAN', { eventId, zoneId: data.zoneId ?? null })) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Insufficient permissions to create tasks.');
  }

  const created = await prisma.task.create({
    data: {
      eventId,
      zoneId: data.zoneId ?? null,
      phase: data.phase,
      title: data.title,
      description: data.description ?? '',
      dueAt: data.dueAt ? new Date(data.dueAt) : null,
      status: 'TODO',
      assigneeId: data.assigneeId ?? null,
    },
    include: {
      zone: { select: { id: true, name: true } },
      assignee: { select: { id: true, name: true } },
    },
  });

  await writeAudit({
    eventId,
    actorId: user.id,
    action: 'task.created',
    entity: 'Task',
    entityId: created.id,
    before: null,
    after: created,
  });

  const summary = {
    id: created.id,
    eventId: created.eventId,
    zoneId: created.zoneId,
    zoneName: created.zone?.name ?? null,
    phase: created.phase,
    title: created.title,
    description: created.description,
    dueAt: created.dueAt?.toISOString() ?? null,
    status: created.status,
    assigneeId: created.assigneeId,
    assigneeName: created.assignee?.name ?? null,
    completedAt: null,
    completedBy: null,
    overdue: Boolean(created.dueAt && created.dueAt.getTime() < Date.now()),
  };

  realtimeBus.publish(eventId, 'task.updated', summary, {
    zoneId: created.zoneId,
    assigneeId: created.assigneeId,
  });

  return res.status(201).json({ task: summary });
});

router.patch('/tasks/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const existing = await prisma.task.findUnique({ where: { id: req.params.id } });
  if (!existing) {
    return sendApiError(res, 404, 'NOT_FOUND', 'Task not found.');
  }

  const parsed = patchTaskSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendApiError(res, 400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid task update.');
  }

  const data = parsed.data;
  const isOnlyStatusUpdate =
    data.status !== undefined &&
    data.title === undefined &&
    data.description === undefined &&
    data.phase === undefined &&
    data.zoneId === undefined &&
    data.dueAt === undefined &&
    data.assigneeId === undefined;

  const canEdit = canPerformAction(user, 'EDIT_EVENT_PLAN', {
    eventId: existing.eventId,
    zoneId: existing.zoneId,
  });
  const canComplete = canPerformAction(user, 'COMPLETE_TASK', {
    eventId: existing.eventId,
    zoneId: existing.zoneId,
    assigneeId: existing.assigneeId,
  });

  if (isOnlyStatusUpdate ? !canComplete : !canEdit) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Insufficient permissions to modify this task.');
  }

  const now = new Date();
  const updateData: Record<string, unknown> = { ...data };
  if (data.dueAt !== undefined) {
    updateData.dueAt = data.dueAt ? new Date(data.dueAt) : null;
  }
  if (data.status === 'DONE' && existing.status !== 'DONE') {
    updateData.completedAt = now;
    updateData.completedBy = user.id;
  } else if (data.status && data.status !== 'DONE' && existing.status === 'DONE') {
    updateData.completedAt = null;
    updateData.completedBy = null;
  }

  const updated = await prisma.task.update({
    where: { id: existing.id },
    data: updateData,
    include: {
      zone: { select: { id: true, name: true } },
      assignee: { select: { id: true, name: true } },
      completer: { select: { id: true, name: true } },
    },
  });

  await writeAudit({
    eventId: existing.eventId,
    actorId: user.id,
    action: updated.status === 'DONE' ? 'task.completed' : 'task.updated',
    entity: 'Task',
    entityId: updated.id,
    before: { status: existing.status, title: existing.title, assigneeId: existing.assigneeId },
    after: {
      status: updated.status,
      title: updated.title,
      assigneeId: updated.assigneeId,
      completedAt: updated.completedAt,
      completedBy: updated.completedBy,
    },
  });

  const summary = {
    id: updated.id,
    eventId: updated.eventId,
    zoneId: updated.zoneId,
    zoneName: updated.zone?.name ?? null,
    phase: updated.phase,
    title: updated.title,
    description: updated.description,
    dueAt: updated.dueAt?.toISOString() ?? null,
    status: updated.status,
    assigneeId: updated.assigneeId,
    assigneeName: updated.assignee?.name ?? null,
    completedAt: updated.completedAt?.toISOString() ?? null,
    completedBy: updated.completedBy,
    completedByName: updated.completer?.name ?? null,
    overdue: Boolean(updated.dueAt && updated.dueAt.getTime() < now.getTime() && updated.status !== 'DONE'),
  };

  realtimeBus.publish(existing.eventId, 'task.updated', summary, {
    zoneId: updated.zoneId,
    assigneeId: updated.assigneeId,
  });

  return res.status(200).json({ task: summary });
});

// Upload photo proof for a task (assignee submits proof when marking done)
router.post(
  '/tasks/:id/proof',
  requireAuth,
  uploadProof.single('proof'),
  async (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const task = await prisma.task.findUnique({ where: { id: req.params.id } });
    if (!task) {
      return sendApiError(res, 404, 'NOT_FOUND', 'Task not found.');
    }
    if (!user.assignments.some((a) => a.eventId === task.eventId)) {
      return sendApiError(res, 403, 'FORBIDDEN', 'Not assigned to this event.');
    }
    if (task.assigneeId && task.assigneeId !== user.id) {
      return sendApiError(
        res,
        403,
        'FORBIDDEN',
        'Only the assigned user can submit proof for this task.'
      );
    }
    if (!req.file) {
      return sendApiError(res, 400, 'VALIDATION_ERROR', 'No proof file provided.');
    }

    const proofUrl = `/uploads/tasks/${req.file.filename}`;
    const updated = await prisma.task.update({
      where: { id: task.id },
      data: { proofUrl },
      include: {
        assignee: { select: { id: true, name: true } },
        completer: { select: { id: true, name: true } },
      },
    });

    await writeAudit({
      eventId: task.eventId,
      actorId: user.id,
      action: 'task.proof_submitted',
      entity: 'Task',
      entityId: task.id,
      before: { proofUrl: null },
      after: { proofUrl },
    });

    const baseUrl = process.env.PUBLIC_BASE_URL ?? '';
    const fullProofUrl = baseUrl ? `${baseUrl}${proofUrl}` : proofUrl;

    realtimeBus.publish(task.eventId, 'task.updated', {
      id: updated.id,
      status: updated.status,
      proofUrl: fullProofUrl,
    });

    return res.status(200).json({
      task: {
        id: updated.id,
        proofUrl: fullProofUrl,
        status: updated.status,
      },
    });
  }
);

// Verify or reject a task proof (senior: director, operator, or zone lead)
router.post('/tasks/:id/verify', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const task = await prisma.task.findUnique({ where: { id: req.params.id } });
  if (!task) {
    return sendApiError(res, 404, 'NOT_FOUND', 'Task not found.');
  }
  if (!user.assignments.some((a) => a.eventId === task.eventId)) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Not assigned to this event.');
  }

  const schema = z.object({
    action: z.enum(['verify', 'reject']),
    note: z.string().trim().max(500).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return sendApiError(res, 400, 'VALIDATION_ERROR', 'Invalid verification payload.');
  }
  const { action, note } = parsed.data;

  const assignments = getEventAssignments(user, task.eventId);
  const roles = new Set(assignments.map((a) => a.role));
  const isDirectorOrOperator =
    roles.has('EVENT_DIRECTOR') || roles.has('COMMAND_OPERATOR');
  const isZoneLeadZone =
    roles.has('ZONE_LEAD') &&
    task.zoneId &&
    getZoneLeadZoneIds(user, task.eventId).includes(task.zoneId);

  if (!isDirectorOrOperator && !isZoneLeadZone) {
    return sendApiError(
      res,
      403,
      'FORBIDDEN',
      'Only seniors can verify or reject task proofs.'
    );
  }

  const now = new Date();
  if (action === 'verify') {
    if (task.status !== 'PENDING_VERIFICATION') {
      return sendApiError(
        res,
        409,
        'INVALID_STATE',
        'Task is not pending verification.'
      );
    }
    const updated = await prisma.task.update({
      where: { id: task.id },
      data: {
        status: 'DONE',
        completedAt: now,
        completedBy: user.id,
        proofVerifiedAt: now,
        proofVerifiedBy: user.id,
      },
      include: {
        assignee: { select: { id: true, name: true } },
        completer: { select: { id: true, name: true } },
      },
    });

    await writeAudit({
      eventId: task.eventId,
      actorId: user.id,
      action: 'task.proof_verified',
      entity: 'Task',
      entityId: task.id,
      before: { status: task.status },
      after: { status: 'DONE', proofVerifiedBy: user.id, note },
    });

    realtimeBus.publish(task.eventId, 'task.updated', {
      id: updated.id,
      status: updated.status,
      proofVerifiedAt: updated.proofVerifiedAt?.toISOString() ?? null,
    });

    return res.status(200).json({
      task: {
        id: updated.id,
        status: updated.status,
        proofVerifiedAt: updated.proofVerifiedAt?.toISOString() ?? null,
        proofVerifiedBy: updated.proofVerifiedBy,
      },
    });
  } else {
    // reject
    if (task.status !== 'PENDING_VERIFICATION') {
      return sendApiError(
        res,
        409,
        'INVALID_STATE',
        'Task is not pending verification.'
      );
    }
    const updated = await prisma.task.update({
      where: { id: task.id },
      data: {
        status: 'TODO',
        completedAt: null,
        completedBy: null,
        proofVerifiedAt: null,
        proofVerifiedBy: null,
      },
      include: {
        assignee: { select: { id: true, name: true } },
        completer: { select: { id: true, name: true } },
      },
    });

    await writeAudit({
      eventId: task.eventId,
      actorId: user.id,
      action: 'task.proof_rejected',
      entity: 'Task',
      entityId: task.id,
      before: { status: task.status },
      after: { status: 'TODO', note },
    });

    realtimeBus.publish(task.eventId, 'task.updated', {
      id: updated.id,
      status: updated.status,
    });

    return res.status(200).json({
      task: {
        id: updated.id,
        status: updated.status,
      },
      message: note ?? 'Task returned to assignee for rework.',
    });
  }
});

export default router;
