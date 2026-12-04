export const EventTypes = [
  'CONVOCATION',
  'SPORTS_MEET',
  'CULTURAL_FESTIVAL',
  'GOVT_SUMMIT',
  'OTHER',
] as const;
export type EventType = (typeof EventTypes)[number];

export const EventStatuses = ['PLANNING', 'LIVE', 'CLOSED'] as const;
export type EventStatus = (typeof EventStatuses)[number];

export const ZoneTypes = [
  'GATE',
  'STAGE',
  'FOOD',
  'PARKING',
  'MEDICAL',
  'VIP',
  'GENERAL',
] as const;
export type ZoneType = (typeof ZoneTypes)[number];

export const Roles = [
  'EVENT_DIRECTOR',
  'COMMAND_OPERATOR',
  'ZONE_LEAD',
  'SECURITY',
  'MEDICAL',
  'VENDOR_COORD',
  'VOLUNTEER',
  'AUDITOR',
] as const;
export type Role = (typeof Roles)[number];

export const RunOfShowPhases = ['SETUP', 'OPERATIONS', 'TEARDOWN'] as const;
export type RunOfShowPhase = (typeof RunOfShowPhases)[number];

export const TaskStatuses = [
  'TODO',
  'IN_PROGRESS',
  'PENDING_VERIFICATION',
  'DONE',
  'BLOCKED',
] as const;
export type TaskStatus = (typeof TaskStatuses)[number];

export const IncidentTypes = [
  'MEDICAL',
  'CROWD_SURGE',
  'STAMPEDE_RISK',
  'FIGHT_OR_SECURITY',
  'FIRE_OR_SMOKE',
  'LOST_PERSON',
  'VENDOR_ISSUE',
  'INFRASTRUCTURE',
  'OTHER',
] as const;
export type IncidentType = (typeof IncidentTypes)[number];

export const Severities = ['SEV1', 'SEV2', 'SEV3'] as const;
export type Severity = (typeof Severities)[number];

export const IncidentStatuses = [
  'OPEN',
  'ACKNOWLEDGED',
  'IN_PROGRESS',
  'RESOLVED',
  'CLOSED',
] as const;
export type IncidentStatus = (typeof IncidentStatuses)[number];

export const IncidentEventKinds = [
  'CREATED',
  'ROUTED',
  'ACKED',
  'ASSIGNED',
  'STATUS_CHANGED',
  'COMMENT',
  'ESCALATED',
  'RESOLVED',
  'NOTIFIED',
] as const;
export type IncidentEventKind = (typeof IncidentEventKinds)[number];

export const AlertKinds = [
  'CAPACITY_WARN',
  'CAPACITY_CRITICAL',
  'INCIDENT_SEV1',
  'INCIDENT_SLA_BREACH',
  'INCIDENT_ESCALATED',
  'TASK_OVERDUE',
  'DELIVERY_DELAY',
  'ROUTING_FALLBACK',
  'SUSPECT_COUNT',
  'RAPID_BUILDUP',
] as const;
export type AlertKind = (typeof AlertKinds)[number];

export const AlertSeverities = ['INFO', 'WARN', 'CRITICAL'] as const;
export type AlertSeverity = (typeof AlertSeverities)[number];

export const CrowdSources = ['MANUAL', 'SIMULATED', 'SENSOR'] as const;
export type CrowdSource = (typeof CrowdSources)[number];

export const OccupancyBands = ['NORMAL', 'WARN', 'CRITICAL', 'STALE'] as const;
export type OccupancyBand = (typeof OccupancyBands)[number];

export const NotificationChannels = ['IN_APP', 'WHATSAPP_LINK'] as const;
export type NotificationChannel = (typeof NotificationChannels)[number];

export const QrsServiceTypes = [
  'police',
  'ambulance',
  'fire',
  'security_backup',
  'medical_help',
] as const;
export type QrsServiceType = (typeof QrsServiceTypes)[number];

export const QrsStatuses = [
  'active',
  'acknowledged',
  'escalated',
  'cancelled',
  'resolved',
] as const;
export type QrsStatus = (typeof QrsStatuses)[number];

export const RealtimeEventTypes = [
  'incident.created',
  'incident.updated',
  'incident_created',
  'incident_updated',
  'alert.created',
  'alert.acked',
  'crowd.updated',
  'task.updated',
  'task_created',
  'task_updated',
  'task_proof_submitted',
  'task_verified',
  'task_rejected',
  'broadcast.created',
  'qrs.created',
  'qrs.updated',
  'quick_alert_created',
  'quick_alert_updated',
  'quick_alert_escalated',
] as const;
export type RealtimeEventType = (typeof RealtimeEventTypes)[number];

const ROLE_ALIAS_MAP: Record<string, Role> = {
  event_director: 'EVENT_DIRECTOR',
  admin: 'EVENT_DIRECTOR',
  director: 'EVENT_DIRECTOR',
  command_operator: 'COMMAND_OPERATOR',
  command: 'COMMAND_OPERATOR',
  operator: 'COMMAND_OPERATOR',
  zone_lead: 'ZONE_LEAD',
  'zone lead': 'ZONE_LEAD',
  'zone-lead': 'ZONE_LEAD',
  lead: 'ZONE_LEAD',
  security: 'SECURITY',
  medical: 'MEDICAL',
  vendor_coord: 'VENDOR_COORD',
  volunteer: 'VOLUNTEER',
  auditor: 'AUDITOR',
};

export function normalizeRole(raw?: string | null): Role | null {
  if (!raw) return null;
  const key = raw.trim().toLowerCase();
  return ROLE_ALIAS_MAP[key] ?? null;
}

export function toLowerRole(raw?: string | null): string {
  const normalized = normalizeRole(raw);
  if (!normalized) return (raw ?? '').trim().toLowerCase();
  if (normalized === 'EVENT_DIRECTOR') return 'admin';
  if (normalized === 'COMMAND_OPERATOR') return 'command';
  return normalized.toLowerCase();
}
