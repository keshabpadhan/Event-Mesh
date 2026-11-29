import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/db';
import {
  AuthenticatedRequest,
  canPerformAction,
  requireAuth,
  sendApiError,
} from '../../lib/auth';
import { writeAudit } from '../../lib/audit';
import { realtimeBus } from '../../lib/realtime/bus';
import { createOrIncrementAlert } from '../../lib/scheduler';
import { CrowdSources, OccupancyBand } from '../../lib/enums';
import {
  computeOccupancyBand,
  computeOccupancyPct,
  detectRapidBuildup,
  evaluateCrowdAlerts,
  isSuspectReading,
  isZoneStale,
  RAPID_BUILDUP_WINDOW_MS,
} from '../../lib/rules/occupancy';

const router = Router();

const readingSchema = z.object({
  count: z.number().int().min(0),
  source: z.enum(CrowdSources).optional(),
  recordedAt: z.string().datetime().optional(),
});

router.post('/zones/:id/readings', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const zone = await prisma.zone.findUnique({ where: { id: req.params.id } });
  if (!zone || zone.deletedAt) {
    return sendApiError(res, 404, 'NOT_FOUND', 'Zone not found.');
  }

  if (
    !canPerformAction(user, 'SUBMIT_CROWD_READING', {
      eventId: zone.eventId,
      zoneId: zone.id,
    })
  ) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Not authorised to submit crowd readings for this zone.');
  }

  const parsed = readingSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendApiError(
      res,
      400,
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message || 'Count must be an integer >= 0.'
    );
  }

  const now = parsed.data.recordedAt ? new Date(parsed.data.recordedAt) : new Date();
  const count = parsed.data.count;
  const source = parsed.data.source ?? 'MANUAL';

  // Fetch recent readings within the last 5 minutes for rapid build-up detection
  const recentReadings = await prisma.crowdReading.findMany({
    where: {
      zoneId: zone.id,
      recordedAt: { gte: new Date(now.getTime() - RAPID_BUILDUP_WINDOW_MS) },
    },
    orderBy: { recordedAt: 'asc' },
  });

  // Step 1: Rules
  const occupancyPct = computeOccupancyPct(count, zone.capacity);
  const suspect = isSuspectReading(count, zone.capacity);
  const rapidBuildup = detectRapidBuildup(
    occupancyPct,
    recentReadings.map((r) => ({ count: r.count, recordedAt: r.recordedAt })),
    zone.capacity,
    now
  );
  const previousBand = (zone.currentBand as OccupancyBand) || 'STALE';
  const nextBand = computeOccupancyBand({
    occupancyPct,
    previousBand,
    rapidBuildup,
    isStale: false,
  });

  const alertCandidates = evaluateCrowdAlerts({
    zoneName: zone.name,
    count,
    capacity: zone.capacity,
    occupancyPct,
    previousBand,
    nextBand,
    rapidBuildup,
    suspect,
  });

  // Step 2: Persist
  const reading = await prisma.crowdReading.create({
    data: {
      zoneId: zone.id,
      count,
      source,
      suspect,
      recordedAt: now,
      recordedBy: user.id,
    },
  });

  await prisma.zone.update({
    where: { id: zone.id },
    data: {
      currentBand: nextBand,
      lastReadingAt: now,
    },
  });

  // Step 3: Audit
  await writeAudit({
    eventId: zone.eventId,
    actorId: user.id,
    action: 'crowd.reading_recorded',
    entity: 'CrowdReading',
    entityId: reading.id,
    before: { currentBand: previousBand },
    after: {
      zoneId: zone.id,
      count,
      source,
      suspect,
      occupancyPct: Math.round(occupancyPct * 10) / 10,
      band: nextBand,
      rapidBuildup,
    },
  });

  // Alerts (deduplicated)
  const triggeredAlerts = [];
  for (const cand of alertCandidates) {
    const resAlert = await createOrIncrementAlert({
      eventId: zone.eventId,
      zoneId: zone.id,
      kind: cand.kind,
      severity: cand.severity,
      message: cand.message,
      actorId: user.id,
    });
    triggeredAlerts.push(resAlert.alert);
  }

  // Step 4: Publish
  const roundedPct = Math.round(occupancyPct * 10) / 10;
  realtimeBus.publish(zone.eventId, 'crowd.updated', {
    zoneId: zone.id,
    count,
    pct: roundedPct,
    band: nextBand,
    suspect,
    lastReadingAt: now.toISOString(),
  });

  return res.status(201).json({
    reading: {
      id: reading.id,
      zoneId: reading.zoneId,
      count: reading.count,
      source: reading.source,
      suspect: reading.suspect,
      recordedAt: reading.recordedAt.toISOString(),
      occupancyPct: roundedPct,
      band: nextBand,
      rapidBuildup,
    },
    alerts: triggeredAlerts,
  });
});

router.get('/events/:id/crowd/current', requireAuth, async (req: AuthenticatedRequest, res) => {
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
    },
  });

  const current = zones.map((z) => {
    const latest = z.crowdReadings[0] ?? null;
    const lastAt = latest?.recordedAt ?? z.lastReadingAt;
    const stale = isZoneStale(lastAt, now);
    const pct = latest
      ? Math.round(computeOccupancyPct(latest.count, z.capacity) * 10) / 10
      : 0;

    return {
      zoneId: z.id,
      zoneName: z.name,
      zoneType: z.type,
      capacity: z.capacity,
      lat: z.lat,
      lng: z.lng,
      count: latest?.count ?? 0,
      occupancyPct: pct,
      band: stale ? 'STALE' : (z.currentBand as OccupancyBand),
      suspect: latest?.suspect ?? false,
      lastReadingAt: lastAt?.toISOString() ?? null,
    };
  });

  return res.status(200).json({ zones: current });
});

router.get('/events/:id/crowd/history', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const eventId = req.params.id;
  if (!user.assignments.some((a) => a.eventId === eventId)) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Not assigned to this event.');
  }

  const zoneId = typeof req.query.zoneId === 'string' ? req.query.zoneId : undefined;
  const minutesRaw = Number(req.query.minutes ?? 60);
  const minutes = Number.isFinite(minutesRaw) && minutesRaw > 0 ? Math.min(1440, minutesRaw) : 60;
  const since = new Date(Date.now() - minutes * 60 * 1000);

  const zones = await prisma.zone.findMany({
    where: { eventId, deletedAt: null, ...(zoneId ? { id: zoneId } : {}) },
    select: { id: true, name: true, capacity: true },
  });
  const zoneMap = new Map(zones.map((z) => [z.id, z]));
  const zoneIds = zones.map((z) => z.id);

  const readings = await prisma.crowdReading.findMany({
    where: {
      zoneId: { in: zoneIds },
      recordedAt: { gte: since },
    },
    orderBy: { recordedAt: 'asc' },
  });

  const history = readings.map((r) => {
    const z = zoneMap.get(r.zoneId);
    const pct = z ? Math.round(computeOccupancyPct(r.count, z.capacity) * 10) / 10 : 0;
    return {
      id: r.id,
      zoneId: r.zoneId,
      zoneName: z?.name ?? '',
      count: r.count,
      capacity: z?.capacity ?? 0,
      occupancyPct: pct,
      source: r.source,
      suspect: r.suspect,
      recordedAt: r.recordedAt.toISOString(),
    };
  });

  return res.status(200).json({ history });
});

export default router;
