import { AlertKind } from '../enums';

export interface ActiveAlertRecord {
  id: string;
  kind: AlertKind;
  zoneId: string | null;
  incidentId: string | null;
  ackedAt: Date | null;
  repeatCount: number;
}

export interface AlertDedupCandidate {
  kind: AlertKind;
  zoneId?: string | null;
  incidentId?: string | null;
}

export type AlertDedupDecision =
  | { action: 'CREATE' }
  | { action: 'INCREMENT'; existingAlertId: string; nextRepeatCount: number };

export function decideAlertDeduplication(
  existingAlerts: ActiveAlertRecord[],
  candidate: AlertDedupCandidate
): AlertDedupDecision {
  const targetZoneId = candidate.zoneId ?? null;
  const targetIncidentId = candidate.incidentId ?? null;

  const match = existingAlerts.find((alert) => {
    if (alert.ackedAt !== null) return false;
    if (alert.kind !== candidate.kind) return false;
    if (targetIncidentId !== null) {
      return alert.incidentId === targetIncidentId;
    }
    if (targetZoneId !== null) {
      return alert.zoneId === targetZoneId && alert.incidentId === null;
    }
    return alert.zoneId === null && alert.incidentId === null;
  });

  if (match) {
    return {
      action: 'INCREMENT',
      existingAlertId: match.id,
      nextRepeatCount: match.repeatCount + 1,
    };
  }

  return { action: 'CREATE' };
}
