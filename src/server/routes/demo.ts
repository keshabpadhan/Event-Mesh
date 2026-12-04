import crypto from 'crypto';
import type { Response } from 'express';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/db';
import { sendApiError } from '../../lib/auth';

const router = Router();

const PULSE_WINDOW_MS = 60 * 1000;
const PULSE_MAX_PER_WINDOW = 25;
let pulseTimestamps: number[] = [];

export function resetDemoRateLimits(): void {
  pulseTimestamps = [];
}

function checkPulseRateLimit(nowMs: number = Date.now()): boolean {
  const cutoff = nowMs - PULSE_WINDOW_MS;
  pulseTimestamps = pulseTimestamps.filter((ts) => ts > cutoff);
  if (pulseTimestamps.length >= PULSE_MAX_PER_WINDOW) {
    return false;
  }
  pulseTimestamps.push(nowMs);
  return true;
}

const demoSubscribers = new Map<string, Response>();

function broadcastDemoEvent(eventName: string, payload: Record<string, unknown>): void {
  const serialized = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const [id, res] of demoSubscribers.entries()) {
    try {
      res.write(serialized);
    } catch {
      demoSubscribers.delete(id);
    }
  }
}

const simulatePulseSchema = z.object({
  zoneLabel: z.string().trim().min(2).max(64).default('Main Stage North'),
  severity: z.enum(['INFO', 'WARN', 'CRITICAL']).default('WARN'),
  deltaCount: z.number().int().min(-250).max(500).default(85),
});

const waitlistSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Please provide a valid work email').max(120),
  organization: z.string().trim().min(2, 'Organization is required').max(100),
  eventScale: z.enum(['UP_TO_5K', '5K_TO_25K', '25K_TO_100K', '100K_PLUS']).default('5K_TO_25K'),
  useCase: z.string().trim().max(320).optional().default(''),
});

/**
 * GET /api/demo/overview
 * Public sanitized telemetry overview hydrated directly from SQLite.
 */
router.get('/overview', async (_req, res) => {
  const [eventsCount, zonesCount, openIncidentsCount, recentPulses, waitlistCount, zones] =
    await Promise.all([
      prisma.event.count(),
      prisma.zone.count({ where: { deletedAt: null } }),
      prisma.incident.count({ where: { status: { in: ['OPEN', 'ACKNOWLEDGED', 'IN_PROGRESS'] } } }),
      prisma.sandboxPulse.findMany({
        orderBy: { createdAt: 'desc' },
        take: 8,
      }),
      prisma.waitlistEntry.count(),
      prisma.zone.findMany({
        where: { deletedAt: null },
        take: 6,
        orderBy: { capacity: 'desc' },
        select: {
          id: true,
          name: true,
          type: true,
          capacity: true,
          currentBand: true,
        },
      }),
    ]);

  return res.status(200).json({
    summary: {
      eventsCount,
      zonesCount,
      openIncidentsCount,
      waitlistCount,
      sseSubscribers: demoSubscribers.size,
      slaTargets: {
        SEV1_ACK_MIN: 2,
        SEV1_RESOLVE_MIN: 15,
        SEV2_ACK_MIN: 5,
        SEV2_RESOLVE_MIN: 30,
      },
    },
    zones,
    recentPulses: recentPulses.map((p) => ({
      id: p.id,
      zoneLabel: p.zoneLabel,
      severity: p.severity,
      deltaCount: p.deltaCount,
      occupancy: p.occupancy,
      message: p.message,
      createdAt: p.createdAt.toISOString(),
    })),
  });
});

/**
 * GET /api/demo/stream
 * Public SSE stream emitting sandbox pulse events & node telemetry heartbeats.
 */
router.get('/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const subId = crypto.randomUUID();
  demoSubscribers.set(subId, res);

  res.write(
    `event: demo.connected\ndata: ${JSON.stringify({
      subId,
      at: new Date().toISOString(),
      activeNodes: demoSubscribers.size,
    })}\n\n`
  );

  const heartbeat = setInterval(() => {
    try {
      res.write(`: ping ${Date.now()}\n\n`);
    } catch {
      clearInterval(heartbeat);
      demoSubscribers.delete(subId);
    }
  }, 20_000);

  req.on('close', () => {
    clearInterval(heartbeat);
    demoSubscribers.delete(subId);
  });
});

/**
 * POST /api/demo/simulate-pulse
 * Persists a synthetic sandbox telemetry pulse to SQLite and fans it out over /api/demo/stream.
 */
router.post('/simulate-pulse', async (req, res) => {
  if (!checkPulseRateLimit()) {
    return sendApiError(res, 429, 'RATE_LIMITED', 'Sandbox pulse limit reached. Wait a moment.');
  }

  const parsed = simulatePulseSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return sendApiError(
      res,
      400,
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message || 'Invalid pulse parameters.'
    );
  }

  const { zoneLabel, severity, deltaCount } = parsed.data;
  const baseOcc = severity === 'CRITICAL' ? 92 : severity === 'WARN' ? 79 : 54;
  const jitter = Math.floor(Math.random() * 7);
  const occupancy = Math.min(100, Math.max(12, baseOcc + jitter));

  const message =
    severity === 'CRITICAL'
      ? `Threshold breach (>90%) detected at ${zoneLabel} (+${deltaCount} inflow)`
      : severity === 'WARN'
        ? `Elevated density surge at ${zoneLabel} (+${deltaCount} inflow)`
        : `Flow stabilized across ${zoneLabel} (${occupancy}% nominal)`;

  const pulse = await prisma.sandboxPulse.create({
    data: {
      zoneLabel,
      severity,
      deltaCount,
      occupancy,
      message,
    },
  });

  const payload = {
    id: pulse.id,
    zoneLabel: pulse.zoneLabel,
    severity: pulse.severity,
    deltaCount: pulse.deltaCount,
    occupancy: pulse.occupancy,
    message: pulse.message,
    createdAt: pulse.createdAt.toISOString(),
  };

  broadcastDemoEvent('demo.pulse', payload);

  return res.status(201).json({ pulse: payload });
});

/**
 * POST /api/demo/waitlist
 * Persists deployment / early-access requests in SQLite via Prisma.
 */
router.post('/waitlist', async (req, res) => {
  const parsed = waitlistSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return sendApiError(
      res,
      400,
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message || 'Please check your submission fields.'
    );
  }

  const { name, email, organization, eventScale, useCase } = parsed.data;
  const normalizedEmail = email.toLowerCase();

  const existing = await prisma.waitlistEntry.findFirst({
    where: { email: normalizedEmail },
    orderBy: { createdAt: 'desc' },
  });

  const entry = existing
    ? await prisma.waitlistEntry.update({
        where: { id: existing.id },
        data: { name, organization, eventScale, useCase },
      })
    : await prisma.waitlistEntry.create({
        data: {
          name,
          email: normalizedEmail,
          organization,
          eventScale,
          useCase,
        },
      });

  const totalCount = await prisma.waitlistEntry.count();

  return res.status(existing ? 200 : 201).json({
    entry: {
      id: entry.id,
      name: entry.name,
      email: entry.email,
      organization: entry.organization,
      eventScale: entry.eventScale,
      createdAt: entry.createdAt.toISOString(),
    },
    totalWaitlist: totalCount,
  });
});

export default router;
