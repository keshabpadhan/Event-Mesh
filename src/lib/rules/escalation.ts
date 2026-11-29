import { IncidentStatus, Role, Severity } from '../enums';
import { SLA_TABLE } from './sla';

export const ESCALATION_STEP_MS = 2 * 60 * 1000; // 2 minutes
export const RENOTIFY_INTERVAL_MS = 2 * 60 * 1000; // 2 minutes
export const MAX_RENOTIFY_COUNT = 3;

export interface EscalationIncidentInput {
  severity: Severity;
  status: IncidentStatus;
  escalationLevel: number;
  escalated: boolean;
  reportedAt: Date;
  ackDueAt: Date;
  ackedAt: Date | null;
  resolveDueAt: Date;
  resolvedAt: Date | null;
  lastEscalatedAt: Date | null;
  lastNotifiedAt: Date | null;
  notifyCount: number;
}

export interface EscalationDecision {
  shouldEscalate: boolean;
  nextLevel: number;
  targetRole: Role | null;
  reason: string | null;
  shouldRenotify: boolean;
}

export function getTargetRoleForLevel(level: number): Role | null {
  switch (level) {
    case 1:
      return 'ZONE_LEAD';
    case 2:
      return 'COMMAND_OPERATOR';
    case 3:
      return 'EVENT_DIRECTOR';
    default:
      return null;
  }
}

export function evaluateEscalation(
  incident: EscalationIncidentInput,
  now: Date = new Date()
): EscalationDecision {
  // Resolved or closed incidents never escalate or re-notify
  if (
    incident.status === 'RESOLVED' ||
    incident.status === 'CLOSED' ||
    incident.resolvedAt !== null
  ) {
    return {
      shouldEscalate: false,
      nextLevel: incident.escalationLevel,
      targetRole: null,
      reason: null,
      shouldRenotify: false,
    };
  }

  const nowMs = now.getTime();
  const ackDueMs = incident.ackDueAt.getTime();
  const resolveWindowMs = SLA_TABLE[incident.severity].resolveMinutes * 60 * 1000;
  const doubleResolveDueMs = incident.reportedAt.getTime() + 2 * resolveWindowMs;

  // L3 check: any incident unresolved past 2x resolve SLA
  if (incident.escalationLevel < 3 && nowMs > doubleResolveDueMs) {
    return {
      shouldEscalate: true,
      nextLevel: 3,
      targetRole: 'EVENT_DIRECTOR',
      reason: 'Incident unresolved past 2x resolve SLA',
      shouldRenotify: false,
    };
  }

  // Unacknowledged escalation ladder
  if (incident.ackedAt === null) {
    // L0 -> L1: Ack SLA breached
    if (incident.escalationLevel === 0 && nowMs > ackDueMs) {
      return {
        shouldEscalate: true,
        nextLevel: 1,
        targetRole: 'ZONE_LEAD',
        reason: 'Acknowledgement SLA breached',
        shouldRenotify: false,
      };
    }

    // L1 -> L2: Ack SLA breached by a further 2 minutes (or Sev-1 with no L1 ack after step)
    if (incident.escalationLevel === 1) {
      const l2Threshold = incident.lastEscalatedAt
        ? Math.min(
            ackDueMs + ESCALATION_STEP_MS,
            incident.lastEscalatedAt.getTime() + ESCALATION_STEP_MS
          )
        : ackDueMs + ESCALATION_STEP_MS;
      if (nowMs >= l2Threshold) {
        return {
          shouldEscalate: true,
          nextLevel: 2,
          targetRole: 'COMMAND_OPERATOR',
          reason:
            incident.severity === 'SEV1'
              ? 'Sev-1 unacknowledged at L1'
              : 'Ack SLA breached by a further 2 minutes',
          shouldRenotify: false,
        };
      }
    }

    // L2 -> L3: Sev-1 with no ack after L2
    if (incident.escalationLevel === 2 && incident.severity === 'SEV1') {
      const l3Threshold = incident.lastEscalatedAt
        ? incident.lastEscalatedAt.getTime() + ESCALATION_STEP_MS
        : ackDueMs + 2 * ESCALATION_STEP_MS;
      if (nowMs >= l3Threshold) {
        return {
          shouldEscalate: true,
          nextLevel: 3,
          targetRole: 'EVENT_DIRECTOR',
          reason: 'Sev-1 unacknowledged after L2 escalation',
          shouldRenotify: false,
        };
      }
    }
  }

  // Re-notify current target every 2 minutes, up to 3 times while escalated and unacknowledged/unresolved
  if (
    incident.escalated &&
    incident.escalationLevel >= 1 &&
    incident.notifyCount < MAX_RENOTIFY_COUNT
  ) {
    const referenceMs =
      incident.lastNotifiedAt?.getTime() ??
      incident.lastEscalatedAt?.getTime() ??
      incident.reportedAt.getTime();
    if (nowMs - referenceMs >= RENOTIFY_INTERVAL_MS) {
      return {
        shouldEscalate: false,
        nextLevel: incident.escalationLevel,
        targetRole: getTargetRoleForLevel(incident.escalationLevel),
        reason: null,
        shouldRenotify: true,
      };
    }
  }

  return {
    shouldEscalate: false,
    nextLevel: incident.escalationLevel,
    targetRole: getTargetRoleForLevel(incident.escalationLevel),
    reason: null,
    shouldRenotify: false,
  };
}
