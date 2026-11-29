import { PrismaClient } from '@prisma/client';
import { prisma as defaultPrisma } from './db';
import { writeAudit } from './audit';
import { realtimeBus } from './realtime/bus';
import { logStructured } from './logger';
import { evaluateEscalation } from './rules/escalation';
import { decideAlertDeduplication } from './rules/alerts';
import { isZoneStale, computeOccupancyPct } from './rules/occupancy';
import { inAppChannel } from './notify/inApp';
import { AlertKind, IncidentStatus, Role, Severity } from './enums';

export async function createOrIncrementAlert(
  params: {
    eventId: string;
    zoneId?: string | null;
    incidentId?: string | null;
    kind: AlertKind;
    severity: 'INFO' | 'WARN' | 'CRITICAL';
    message: string;
    actorId?: string | null;
  },
  db: PrismaClient = defaultPrisma
) {
  const existingUnacked = await db.alert.findMany({
    where: {
      eventId: params.eventId,
      ackedAt: null,
      kind: params.kind,
    },
  });

  const decision = decideAlertDeduplication(
    existingUnacked.map((a) => ({
      id: a.id,
      kind: a.kind as AlertKind,
      zoneId: a.zoneId,
      incidentId: a.incidentId,
      ackedAt: a.ackedAt,
      repeatCount: a.repeatCount,
    })),
    {
      kind: params.kind,
      zoneId: params.zoneId ?? null,
      incidentId: params.incidentId ?? null,
    }
  );

  if (decision.action === 'INCREMENT') {
    const updated = await db.alert.update({
      where: { id: decision.existingAlertId },
      data: {
        repeatCount: decision.nextRepeatCount,
        message: params.message,
      },
      include: { zone: { select: { id: true, name: true } } },
    });
    logStructured('info', 'alert.deduplicated', {
      eventId: params.eventId,
      alertId: updated.id,
      kind: updated.kind,
      repeatCount: updated.repeatCount,
    });
    return { alert: updated, created: false };
  }

  const created = await db.alert.create({
    data: {
      eventId: params.eventId,
      zoneId: params.zoneId ?? null,
      incidentId: params.incidentId ?? null,
      kind: params.kind,
      severity: params.severity,
      message: params.message,
      repeatCount: 1,
    },
    include: { zone: { select: { id: true, name: true } } },
  });

  await writeAudit(
    {
      eventId: params.eventId,
      actorId: params.actorId ?? null,
      action: 'alert.created',
      entity: 'Alert',
      entityId: created.id,
      before: null,
      after: created,
    },
    db
  );

  logStructured('warn', 'alert.created', {
    eventId: params.eventId,
    alertId: created.id,
    kind: created.kind,
    severity: created.severity,
    zoneId: created.zoneId,
    incidentId: created.incidentId,
  });

  realtimeBus.publish(
    params.eventId,
    'alert.created',
    {
      id: created.id,
      eventId: created.eventId,
      zoneId: created.zoneId,
      zoneName: created.zone?.name ?? null,
      incidentId: created.incidentId,
      kind: created.kind,
      severity: created.severity,
      message: created.message,
      repeatCount: created.repeatCount,
      createdAt: created.createdAt.toISOString(),
    },
    { zoneId: created.zoneId }
  );

  return { alert: created, created: true };
}

export async function runEscalationTick(
  now: Date = new Date(),
  db: PrismaClient = defaultPrisma
): Promise<{ escalatedCount: number; renotifiedCount: number }> {
  const activeIncidents = await db.incident.findMany({
    where: {
      status: { notIn: ['RESOLVED', 'CLOSED'] },
    },
    include: {
      zone: { select: { id: true, name: true } },
    },
  });

  let escalatedCount = 0;
  let renotifiedCount = 0;

  for (const inc of activeIncidents) {
    const decision = evaluateEscalation(
      {
        severity: inc.severity as Severity,
        status: inc.status as IncidentStatus,
        escalationLevel: inc.escalationLevel,
        escalated: inc.escalated,
        reportedAt: inc.reportedAt,
        ackDueAt: inc.ackDueAt,
        ackedAt: inc.ackedAt,
        resolveDueAt: inc.resolveDueAt,
        resolvedAt: inc.resolvedAt,
        lastEscalatedAt: inc.lastEscalatedAt,
        lastNotifiedAt: inc.lastNotifiedAt,
        notifyCount: inc.notifyCount,
      },
      now
    );

    if (!decision.shouldEscalate && !decision.shouldRenotify) {
      continue;
    }

    const staff = await db.staffAssignment.findMany({
      where: { eventId: inc.eventId, onDuty: true },
      include: { user: { select: { id: true, name: true, phone: true } } },
    });

    const targetRole: Role = decision.targetRole ?? 'COMMAND_OPERATOR';
    const targetStaff =
      targetRole === 'ZONE_LEAD'
        ? staff.find((s) => s.role === 'ZONE_LEAD' && s.zoneId === inc.zoneId) ??
          staff.find((s) => s.role === 'COMMAND_OPERATOR')
        : staff.find((s) => s.role === targetRole);

    if (decision.shouldEscalate) {
      const beforeSnap = {
        escalationLevel: inc.escalationLevel,
        escalated: inc.escalated,
        assigneeId: inc.assigneeId,
        assignedTeam: inc.assignedTeam,
      };

      const updated = await db.incident.update({
        where: { id: inc.id },
        data: {
          escalated: true,
          escalationLevel: decision.nextLevel,
          assignedTeam: targetRole,
          assigneeId: targetStaff?.userId ?? inc.assigneeId,
          lastEscalatedAt: now,
          lastNotifiedAt: now,
          notifyCount: 1,
        },
        include: {
          zone: { select: { id: true, name: true } },
          assignee: { select: { id: true, name: true } },
        },
      });

      await db.incidentEvent.create({
        data: {
          incidentId: inc.id,
          actorId: null,
          kind: 'ESCALATED',
          payload: JSON.stringify({
            fromLevel: inc.escalationLevel,
            toLevel: decision.nextLevel,
            targetRole,
            targetUserId: targetStaff?.userId ?? null,
            targetUserName: targetStaff?.user.name ?? null,
            reason: decision.reason,
          }),
          at: now,
        },
      });

      await writeAudit(
        {
          eventId: inc.eventId,
          actorId: null,
          action: 'incident.escalated',
          entity: 'Incident',
          entityId: inc.id,
          before: beforeSnap,
          after: {
            escalationLevel: updated.escalationLevel,
            escalated: updated.escalated,
            assigneeId: updated.assigneeId,
            assignedTeam: updated.assignedTeam,
            reason: decision.reason,
          },
        },
        db
      );

      const { alert } = await createOrIncrementAlert(
        {
          eventId: inc.eventId,
          zoneId: inc.zoneId,
          incidentId: inc.id,
          kind: 'INCIDENT_ESCALATED',
          severity: inc.severity === 'SEV1' ? 'CRITICAL' : 'WARN',
          message: `Incident "${inc.title}" (${inc.severity}) escalated to L${decision.nextLevel} (${targetRole}): ${decision.reason}`,
        },
        db
      );

      if (targetStaff) {
        const dispatch = inAppChannel.buildDispatch(
          {
            userId: targetStaff.user.id,
            name: targetStaff.user.name,
            phone: targetStaff.user.phone,
          },
          alert.message
        );
        await db.notificationDispatch.create({
          data: {
            alertId: alert.id,
            userId: dispatch.userId,
            channel: dispatch.channel,
            payload: JSON.stringify(dispatch.payload),
            sentAt: now,
          },
        });
      }

      logStructured('warn', 'incident.escalated', {
        eventId: inc.eventId,
        incidentId: inc.id,
        severity: inc.severity,
        escalationLevel: decision.nextLevel,
        targetRole,
      });

      realtimeBus.publish(
        inc.eventId,
        'incident.updated',
        {
          id: updated.id,
          title: updated.title,
          type: updated.type,
          severity: updated.severity,
          status: updated.status,
          escalated: updated.escalated,
          escalationLevel: updated.escalationLevel,
          zoneId: updated.zoneId,
          zoneName: updated.zone.name,
          assignedTeam: updated.assignedTeam,
          assigneeId: updated.assigneeId,
          assigneeName: updated.assignee?.name ?? null,
          reportedAt: updated.reportedAt.toISOString(),
          ackDueAt: updated.ackDueAt.toISOString(),
          ackedAt: updated.ackedAt?.toISOString() ?? null,
          resolveDueAt: updated.resolveDueAt.toISOString(),
          resolvedAt: updated.resolvedAt?.toISOString() ?? null,
        },
        { zoneId: updated.zoneId, assigneeId: updated.assigneeId }
      );

      escalatedCount++;
    } else if (decision.shouldRenotify) {
      const nextCount = inc.notifyCount + 1;
      await db.incident.update({
        where: { id: inc.id },
        data: {
          lastNotifiedAt: now,
          notifyCount: nextCount,
        },
      });

      await db.incidentEvent.create({
        data: {
          incidentId: inc.id,
          actorId: null,
          kind: 'NOTIFIED',
          payload: JSON.stringify({
            level: inc.escalationLevel,
            targetRole,
            notifyCount: nextCount,
            message: `Escalation reminder #${nextCount} sent to ${targetRole}`,
          }),
          at: now,
        },
      });

      if (targetStaff) {
        await db.notificationDispatch.create({
          data: {
            userId: targetStaff.user.id,
            channel: 'IN_APP',
            payload: JSON.stringify({
              incidentId: inc.id,
              message: `Reminder #${nextCount}: Incident "${inc.title}" remains escalated at L${inc.escalationLevel}`,
            }),
            sentAt: now,
          },
        });
      }

      renotifiedCount++;
    }
  }

  return { escalatedCount, renotifiedCount };
}

export async function runMaintenanceTick(
  now: Date = new Date(),
  db: PrismaClient = defaultPrisma
): Promise<{ overdueTasksAlerted: number; staleZonesMarked: number }> {
  // 1. Overdue tasks: create TASK_OVERDUE once per task
  const overdueTasks = await db.task.findMany({
    where: {
      status: { not: 'DONE' },
      dueAt: { lt: now },
      overdueAlertedAt: null,
    },
    include: {
      zone: { select: { id: true, name: true } },
    },
  });

  let overdueTasksAlerted = 0;
  for (const task of overdueTasks) {
    await db.task.update({
      where: { id: task.id },
      data: { overdueAlertedAt: now },
    });

    await createOrIncrementAlert(
      {
        eventId: task.eventId,
        zoneId: task.zoneId,
        kind: 'TASK_OVERDUE',
        severity: 'WARN',
        message: `Task overdue: "${task.title}"${task.zone ? ` (${task.zone.name})` : ''}.`,
      },
      db
    );
    overdueTasksAlerted++;
  }

  // 2. Stale zones: no reading in last 10 minutes
  const zones = await db.zone.findMany({
    where: { deletedAt: null },
    include: {
      crowdReadings: {
        orderBy: { recordedAt: 'desc' },
        take: 1,
      },
    },
  });

  let staleZonesMarked = 0;
  for (const zone of zones) {
    const latest = zone.crowdReadings[0];
    const lastAt = latest?.recordedAt ?? zone.lastReadingAt;
    if (isZoneStale(lastAt, now) && zone.currentBand !== 'STALE') {
      await db.zone.update({
        where: { id: zone.id },
        data: { currentBand: 'STALE' },
      });

      realtimeBus.publish(zone.eventId, 'crowd.updated', {
        zoneId: zone.id,
        count: latest?.count ?? 0,
        pct: latest ? Math.round(computeOccupancyPct(latest.count, zone.capacity) * 10) / 10 : 0,
        band: 'STALE',
        lastReadingAt: lastAt?.toISOString() ?? null,
      });
      staleZonesMarked++;
    }
  }

  return { overdueTasksAlerted, staleZonesMarked };
}

let escalationTimer: ReturnType<typeof setInterval> | null = null;
let maintenanceTimer: ReturnType<typeof setInterval> | null = null;

export function startScheduler(): void {
  if (escalationTimer || maintenanceTimer) return;

  escalationTimer = setInterval(() => {
    void runEscalationTick().catch((err) => {
      logStructured('error', 'scheduler.escalation_error', {
        message: err instanceof Error ? err.message : String(err),
      });
    });
  }, 15_000);

  maintenanceTimer = setInterval(() => {
    void runMaintenanceTick().catch((err) => {
      logStructured('error', 'scheduler.maintenance_error', {
        message: err instanceof Error ? err.message : String(err),
      });
    });
  }, 60_000);

  // Run an initial sweep cleanly after boot
  setTimeout(() => {
    void runEscalationTick().catch(() => undefined);
    void runMaintenanceTick().catch(() => undefined);
  }, 2_000);

  logStructured('info', 'scheduler.started', {
    escalationIntervalSec: 15,
    maintenanceIntervalSec: 60,
  });
}

export function stopScheduler(): void {
  if (escalationTimer) {
    clearInterval(escalationTimer);
    escalationTimer = null;
  }
  if (maintenanceTimer) {
    clearInterval(maintenanceTimer);
    maintenanceTimer = null;
  }
}
