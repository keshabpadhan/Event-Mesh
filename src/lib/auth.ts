import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import type { Request, Response, NextFunction } from 'express';
import { prisma } from './db';
import { normalizeRole, Role } from './enums';

export const SESSION_COOKIE_NAME = 'ieoir_session';
const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

// Ephemeral fallback secret per process when SESSION_SECRET env var is unset
const RUNTIME_SESSION_SECRET =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

export interface SessionPayload {
  userId: string;
  exp: number;
}

export interface AuthenticatedAssignment {
  id: string;
  eventId: string;
  role: Role;
  zoneId: string | null;
  onDuty: boolean;
}

export interface AuthenticatedUser {
  id: string;
  name: string;
  phone: string;
  assignments: AuthenticatedAssignment[];
}

export interface AuthenticatedRequest extends Request {
  authUser?: AuthenticatedUser;
}

export async function hashPin(pin: string): Promise<string> {
  return bcrypt.hash(pin, 10);
}

export async function verifyPin(pin: string, pinHash: string): Promise<boolean> {
  return bcrypt.compare(pin, pinHash);
}

export function signSessionToken(userId: string): string {
  const payload: SessionPayload = {
    userId,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', RUNTIME_SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  if (!token || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = crypto
    .createHmac('sha256', RUNTIME_SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expected);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as SessionPayload;
    if (!parsed.userId || typeof parsed.exp !== 'number') return null;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function isHttpsRequest(req: Request): boolean {
  const forwardedProto = req.headers['x-forwarded-proto'];
  if (typeof forwardedProto === 'string') {
    return forwardedProto.split(',')[0].trim() === 'https';
  }
  return req.secure;
}

export function setSessionCookie(req: Request, res: Response, token: string): void {
  const https = isHttpsRequest(req);
  const directives = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  ];
  if (https) {
    directives.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    directives.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', directives.join('; '));
}

export function clearSessionCookie(req: Request, res: Response): void {
  const https = isHttpsRequest(req);
  const directives = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
  ];
  if (https) {
    directives.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    directives.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', directives.join('; '));
}

export function extractTokenFromRequest(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer && bearer !== 'null' && bearer !== 'undefined') return bearer;
  }
  const cookieToken = req.cookies?.[SESSION_COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.length > 0) {
    return cookieToken;
  }
  const queryToken = req.query?.token;
  if (typeof queryToken === 'string' && queryToken.trim().length > 0) {
    return queryToken.trim();
  }
  return null;
}

export function sendApiError(
  res: Response,
  status: number,
  code: string,
  message: string
) {
  return res.status(status).json({
    error: { code, message },
  });
}

export async function loadAuthUser(req: Request): Promise<AuthenticatedUser | null> {
  const token = extractTokenFromRequest(req);
  if (!token) return null;
  const payload = verifySessionToken(token);
  if (!payload) return null;

  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    include: {
      assignments: true,
    },
  });
  if (!user) return null;

  return {
    id: user.id,
    name: user.name,
    phone: user.phone,
    assignments: user.assignments.map((a) => ({
      id: a.id,
      eventId: a.eventId,
      role: normalizeRole(a.role) ?? (a.role as Role),
      zoneId: a.zoneId,
      onDuty: a.onDuty,
    })),
  };
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    // Verify same-origin on cookie-authenticated state-changing requests when Origin is sent
    const method = req.method.toUpperCase();
    const isMutation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method);
    const usesCookie = Boolean(req.cookies?.[SESSION_COOKIE_NAME]) && !req.headers.authorization;
    if (isMutation && usesCookie && req.headers.origin) {
      const originHost = new URL(req.headers.origin).host;
      const expectedHost = (
        (req.headers['x-forwarded-host'] as string | undefined) ||
        req.headers.host ||
        ''
      )
        .split(',')[0]
        .trim();
      if (expectedHost && originHost !== expectedHost) {
        return sendApiError(res, 403, 'ORIGIN_MISMATCH', 'Cross-origin mutation blocked.');
      }
    }

    const user = await loadAuthUser(req);
    if (!user) {
      return sendApiError(res, 401, 'UNAUTHENTICATED', 'Authentication required.');
    }
    req.authUser = user;
    next();
  } catch {
    return sendApiError(res, 401, 'UNAUTHENTICATED', 'Invalid session.');
  }
}

export function getEventAssignments(
  user: AuthenticatedUser,
  eventId: string
): AuthenticatedAssignment[] {
  return user.assignments.filter((a) => a.eventId === eventId);
}

export function getPrimaryEventRole(
  user: AuthenticatedUser,
  eventId: string
): Role | null {
  const priority: Role[] = [
    'EVENT_DIRECTOR',
    'COMMAND_OPERATOR',
    'ZONE_LEAD',
    'SECURITY',
    'MEDICAL',
    'VENDOR_COORD',
    'VOLUNTEER',
    'AUDITOR',
  ];
  const eventRoles = getEventAssignments(user, eventId).map((a) => a.role);
  for (const r of priority) {
    if (eventRoles.includes(r)) return r;
  }
  return null;
}

export function hasGlobalRole(user: AuthenticatedUser, roles: Role[]): boolean {
  return user.assignments.some((a) => roles.includes(a.role));
}

export function getZoneLeadZoneIds(
  user: AuthenticatedUser,
  eventId: string
): string[] {
  return getEventAssignments(user, eventId)
    .filter((a) => a.role === 'ZONE_LEAD' && a.zoneId)
    .map((a) => a.zoneId!);
}

export type PermissionAction =
  | 'CREATE_EVENT'
  | 'EDIT_EVENT_PLAN'
  | 'CREATE_INCIDENT'
  | 'ACK_OR_ASSIGN_INCIDENT'
  | 'CHANGE_INCIDENT_STATUS'
  | 'ESCALATE_INCIDENT'
  | 'SUBMIT_CROWD_READING'
  | 'COMPLETE_TASK'
  | 'SEND_BROADCAST'
  | 'ACK_ALERT'
  | 'VIEW_AUDIT_REPORTS'
  | 'TRIGGER_QRS'
  | 'MANAGE_QRS'
  | 'EDIT_EMERGENCY_SETTINGS';

export interface PermissionContext {
  eventId?: string;
  zoneId?: string | null;
  assigneeId?: string | null;
  assignedRole?: string | null;
  reporterId?: string | null;
  serviceType?: string;
}

export function canPerformAction(
  user: AuthenticatedUser,
  action: PermissionAction,
  ctx: PermissionContext = {}
): boolean {
  if (action === 'CREATE_EVENT') {
    return hasGlobalRole(user, ['EVENT_DIRECTOR']);
  }

  const eventId = ctx.eventId;
  if (!eventId) return false;
  const assignments = getEventAssignments(user, eventId);
  if (assignments.length === 0) return false;

  const roles = new Set(assignments.map((a) => a.role));
  const ownZoneIds = new Set(
    assignments
      .filter((a) => a.role === 'ZONE_LEAD' && a.zoneId)
      .map((a) => a.zoneId!)
  );

  const isDirectorOrOperator =
    roles.has('EVENT_DIRECTOR') || roles.has('COMMAND_OPERATOR');

  switch (action) {
    case 'EDIT_EVENT_PLAN':
      if (isDirectorOrOperator) return true;
      if (roles.has('ZONE_LEAD') && ctx.zoneId && ownZoneIds.has(ctx.zoneId)) {
        return true;
      }
      return false;

    case 'CREATE_INCIDENT':
      return (
        roles.has('EVENT_DIRECTOR') ||
        roles.has('COMMAND_OPERATOR') ||
        roles.has('ZONE_LEAD') ||
        roles.has('SECURITY') ||
        roles.has('MEDICAL') ||
        roles.has('VENDOR_COORD') ||
        roles.has('VOLUNTEER')
      );

    case 'ACK_OR_ASSIGN_INCIDENT':
      if (isDirectorOrOperator) return true;
      if (roles.has('ZONE_LEAD') && ctx.zoneId && ownZoneIds.has(ctx.zoneId)) {
        return true;
      }
      return false;

    case 'CHANGE_INCIDENT_STATUS':
      if (isDirectorOrOperator) return true;
      if (roles.has('ZONE_LEAD') && ctx.zoneId && ownZoneIds.has(ctx.zoneId)) {
        return true;
      }
      if (
        ctx.assigneeId === user.id &&
        (roles.has('SECURITY') ||
          roles.has('MEDICAL') ||
          roles.has('VENDOR_COORD') ||
          roles.has('VOLUNTEER'))
      ) {
        return true;
      }
      return false;

    case 'ESCALATE_INCIDENT':
      return (
        roles.has('EVENT_DIRECTOR') ||
        roles.has('COMMAND_OPERATOR') ||
        roles.has('ZONE_LEAD')
      );

    case 'SUBMIT_CROWD_READING':
      if (isDirectorOrOperator || roles.has('SECURITY')) return true;
      if (roles.has('ZONE_LEAD') && ctx.zoneId && ownZoneIds.has(ctx.zoneId)) {
        return true;
      }
      return false;

    case 'COMPLETE_TASK':
      if (isDirectorOrOperator) return true;
      if (roles.has('ZONE_LEAD') && ctx.zoneId && ownZoneIds.has(ctx.zoneId)) {
        return true;
      }
      if (
        ctx.assigneeId &&
        String(ctx.assigneeId) === String(user.id) &&
        (roles.has('SECURITY') ||
          roles.has('MEDICAL') ||
          roles.has('VENDOR_COORD') ||
          roles.has('VOLUNTEER'))
      ) {
        return true;
      }
      if (!ctx.assigneeId && ctx.assignedRole) {
        const targetRole = normalizeRole(ctx.assignedRole);
        if (targetRole && roles.has(targetRole)) {
          return true;
        }
      }
      return false;

    case 'SEND_BROADCAST':
      return isDirectorOrOperator;

    case 'ACK_ALERT':
      if (isDirectorOrOperator) return true;
      if (roles.has('ZONE_LEAD') && ctx.zoneId && ownZoneIds.has(ctx.zoneId)) {
        return true;
      }
      return false;

    case 'VIEW_AUDIT_REPORTS':
      return isDirectorOrOperator || roles.has('AUDITOR');

    case 'TRIGGER_QRS':
      return (
        roles.has('EVENT_DIRECTOR') ||
        roles.has('COMMAND_OPERATOR') ||
        roles.has('ZONE_LEAD') ||
        roles.has('SECURITY') ||
        roles.has('MEDICAL') ||
        roles.has('VENDOR_COORD') ||
        roles.has('VOLUNTEER')
      );

    case 'MANAGE_QRS':
      if (isDirectorOrOperator || roles.has('SECURITY') || roles.has('MEDICAL')) return true;
      if (roles.has('ZONE_LEAD') && ctx.zoneId && ownZoneIds.has(ctx.zoneId)) {
        return true;
      }
      return false;

    case 'EDIT_EMERGENCY_SETTINGS':
      return isDirectorOrOperator;

    default:
      return false;
  }
}

export function getDefaultLandingRoute(user: AuthenticatedUser, preferredEventId?: string): string {
  const targetEventId = preferredEventId || 'evt_soa_iter_fest_2025';
  const preferredAssignment = user.assignments.find((a) => a.eventId === targetEventId);
  const targetAssignment = preferredAssignment ?? user.assignments[0];
  if (!targetAssignment) return '/login';
  const eventId = targetAssignment.eventId;
  const role = getPrimaryEventRole(user, eventId);
  if (role === 'EVENT_DIRECTOR' || role === 'COMMAND_OPERATOR') {
    return `/command/${eventId}`;
  }
  if (role === 'AUDITOR') {
    return `/reports/${eventId}`;
  }
  return `/field/${eventId}`;
}
