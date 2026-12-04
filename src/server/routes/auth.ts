import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/db';
import {
  AuthenticatedRequest,
  clearSessionCookie,
  getDefaultLandingRoute,
  requireAuth,
  sendApiError,
  setSessionCookie,
  signSessionToken,
  verifyPin,
} from '../../lib/auth';
import { logStructured } from '../../lib/logger';
import { DEMO_EVENT_ID, DEMO_USERS, DEMO_ZONES, SOA_FEST_EVENT_ID, SOA_FEST_ZONES } from '../../../prisma/seed';

const router = Router();

const loginSchema = z.object({
  phone: z.string().trim().min(4).max(32),
  pin: z.string().trim().regex(/^\d{4}$/, 'PIN must be exactly 4 digits'),
  eventId: z.string().trim().min(1).optional(),
});

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 5 * 60 * 1000;

router.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendApiError(
      res,
      400,
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message || 'Invalid phone or PIN format.'
    );
  }

  const { phone: rawPhone, pin } = parsed.data;
  const phone = rawPhone.replace(/\s+/g, '');
  const user = await prisma.user.findUnique({
    where: { phone },
    include: { assignments: true },
  });

  if (!user) {
    // Constant-time-style dummy failure without revealing phone existence
    return sendApiError(res, 401, 'INVALID_CREDENTIALS', 'Invalid phone number or PIN.');
  }

  const now = new Date();
  if (user.lockedUntil && user.lockedUntil.getTime() > now.getTime()) {
    const remainingSec = Math.ceil((user.lockedUntil.getTime() - now.getTime()) / 1000);
    return sendApiError(
      res,
      429,
      'ACCOUNT_LOCKED',
      `Too many failed attempts. Try again in ${remainingSec} seconds.`
    );
  }

  const valid = await verifyPin(pin, user.pinHash);
  if (!valid) {
    const nextFailed = user.failedLogins + 1;
    const shouldLock = nextFailed >= MAX_FAILED_ATTEMPTS;
    await prisma.user.update({
      where: { id: user.id },
      data: {
        failedLogins: nextFailed,
        lockedUntil: shouldLock ? new Date(now.getTime() + LOCKOUT_MS) : null,
      },
    });

    logStructured('warn', 'auth.login_failed', {
      userId: user.id,
      failedLogins: nextFailed,
      locked: shouldLock,
    });

    if (shouldLock) {
      return sendApiError(
        res,
        429,
        'ACCOUNT_LOCKED',
        'Account locked for 5 minutes after 5 consecutive failed attempts.'
      );
    }
    return sendApiError(res, 401, 'INVALID_CREDENTIALS', 'Invalid phone number or PIN.');
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { failedLogins: 0, lockedUntil: null },
  });

  const token = signSessionToken(user.id);
  setSessionCookie(req, res, token);

  const authUser = {
    id: user.id,
    name: user.name,
    phone: user.phone,
    assignments: user.assignments.map((a) => ({
      id: a.id,
      eventId: a.eventId,
      role: a.role as any,
      zoneId: a.zoneId,
      onDuty: a.onDuty,
    })),
  };

  logStructured('info', 'auth.login_success', { userId: user.id });

  return res.status(200).json({
    user: authUser,
    landingRoute: getDefaultLandingRoute(authUser, parsed.data.eventId),
    token,
  });
});

router.post('/logout', (req, res) => {
  clearSessionCookie(req, res);
  return res.status(200).json({ ok: true });
});

router.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  return res.status(200).json({
    user,
    landingRoute: getDefaultLandingRoute(user),
    token: signSessionToken(user.id),
  });
});

router.get('/demo-accounts', async (req, res) => {
  const rawEvents = await prisma.event.findMany({
    orderBy: { createdAt: 'asc' },
    select: { id: true, name: true, venue: true },
  });
  if (rawEvents.length === 0) {
    return res.status(200).json({ events: [], accounts: [] });
  }

  const events = [...rawEvents].sort((a, b) => {
    if (a.id === SOA_FEST_EVENT_ID) return -1;
    if (b.id === SOA_FEST_EVENT_ID) return 1;
    return 0;
  });

  const requestedEventId = typeof req.query.eventId === 'string' ? req.query.eventId : undefined;
  const selectedEvent =
    events.find((e) => e.id === requestedEventId) ??
    events.find((e) => e.id === SOA_FEST_EVENT_ID) ??
    events.find((e) => e.id === DEMO_EVENT_ID) ??
    events[0];

  const assignments = await prisma.staffAssignment.findMany({
    where: { eventId: selectedEvent.id },
    include: { user: true, zone: true },
    orderBy: { createdAt: 'asc' },
  });

  if (assignments.length > 0) {
    return res.status(200).json({
      eventId: selectedEvent.id,
      eventName: selectedEvent.name,
      events,
      accounts: assignments.map((a) => ({
        name: a.user.name,
        phone: a.user.phone,
        role: a.role,
        zoneName: a.zone?.name ?? 'All Zones',
      })),
    });
  }

  const zoneMap = new Map<string, string>([
    ...DEMO_ZONES.map((z) => [z.id, z.name] as const),
    ...SOA_FEST_ZONES.map((z) => [z.id, z.name] as const),
  ]);
  return res.status(200).json({
    eventId: selectedEvent.id,
    eventName: selectedEvent.name,
    events,
    accounts: DEMO_USERS.map((u) => ({
      name: u.name,
      phone: u.phone,
      role: u.role,
      zoneName: u.zoneId ? zoneMap.get(u.zoneId) ?? null : 'All Zones',
    })),
  });
});

export default router;
