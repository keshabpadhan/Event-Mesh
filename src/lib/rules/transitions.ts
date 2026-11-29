import { EventStatus, IncidentStatus } from '../enums';

const ALLOWED_EVENT_TRANSITIONS: Record<EventStatus, EventStatus[]> = {
  PLANNING: ['LIVE'],
  LIVE: ['CLOSED'],
  CLOSED: [],
};

export function canTransitionEventStatus(
  from: EventStatus,
  to: EventStatus
): boolean {
  return ALLOWED_EVENT_TRANSITIONS[from].includes(to);
}

const ALLOWED_INCIDENT_TRANSITIONS: Record<IncidentStatus, IncidentStatus[]> = {
  OPEN: ['ACKNOWLEDGED', 'IN_PROGRESS'],
  ACKNOWLEDGED: ['IN_PROGRESS', 'RESOLVED'],
  IN_PROGRESS: ['RESOLVED'],
  RESOLVED: ['CLOSED'],
  CLOSED: [],
};

export function canTransitionIncidentStatus(
  from: IncidentStatus,
  to: IncidentStatus
): boolean {
  return ALLOWED_INCIDENT_TRANSITIONS[from].includes(to);
}

export function validateIncidentTransition(
  from: IncidentStatus,
  to: IncidentStatus,
  resolutionNote?: string | null
): { valid: boolean; error?: string } {
  if (to === 'CLOSED' && from !== 'RESOLVED') {
    return {
      valid: false,
      error: 'An incident cannot be closed until it is RESOLVED.',
    };
  }

  if (!canTransitionIncidentStatus(from, to)) {
    return {
      valid: false,
      error: `Invalid incident status transition from ${from} to ${to}.`,
    };
  }

  if (to === 'RESOLVED') {
    const trimmed = (resolutionNote ?? '').trim();
    if (trimmed.length < 10) {
      return {
        valid: false,
        error: 'Resolving an incident requires a resolutionNote of at least 10 characters.',
      };
    }
  }

  return { valid: true };
}
