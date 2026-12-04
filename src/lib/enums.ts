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

export const TaskStatuses = ['TODO', 'IN_PROGRESS', 'DONE', 'BLOCKED', 'PENDING_VERIFICATION'] as const;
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

export const RealtimeEventTypes = [
  'incident.created',
  'incident.updated',
  'alert.created',
  'alert.acked',
  'crowd.updated',
  'task.updated',
  'broadcast.created',
] as const;
export type RealtimeEventType = (typeof RealtimeEventTypes)[number];
