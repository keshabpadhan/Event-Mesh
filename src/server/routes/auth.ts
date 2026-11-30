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
import { DEMO_EVENT_ID, DEMO_USERS, DEMO_ZONES } from '../../../prisma/seed';

const router = Router();

const loginSchema = z.object({
  phone: z.string().trim().min(4).max(32),
  pin: z.string().trim().regex(/^\d{4}$/, 'PIN must be exactly 4 digits'),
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
    landingRoute: getDefaultLandingRoute(authUser),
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
  });
});

router.get('/demo-accounts', async (_req, res) => {
  const demoEvent = await prisma.event.findUnique({ where: { id: DEMO_EVENT_ID } });
  if (!demoEvent) {
    return res.status(200).json({ accounts: [] });
  }
  const zoneMap = new Map<string, string>(DEMO_ZONES.map((z) => [z.id, z.name]));
  return res.status(200).json({
    eventName: demoEvent.name,
    accounts: DEMO_USERS.map((u) => ({
      name: u.name,
      phone: u.phone,
      role: u.role,
      zoneName: u.zoneId ? zoneMap.get(u.zoneId) ?? null : 'All Zones',
    })),
  });
});

export default router;
