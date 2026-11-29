import { AlertKind, AlertSeverity, OccupancyBand } from '../enums';

export const STALE_THRESHOLD_MS = 10 * 60 * 1000;
export const RAPID_BUILDUP_WINDOW_MS = 5 * 60 * 1000;
export const RAPID_BUILDUP_DELTA_PCT = 15;
export const SUSPECT_CAPACITY_MULTIPLIER = 1.5;

export function computeOccupancyPct(count: number, capacity: number): number {
  if (capacity <= 0) return 0;
  return (count / capacity) * 100;
}

export function isSuspectReading(count: number, capacity: number): boolean {
  return capacity > 0 && count > capacity * SUSPECT_CAPACITY_MULTIPLIER;
}

export function isZoneStale(
  lastReadingAt: Date | null | undefined,
  now: Date = new Date()
): boolean {
  if (!lastReadingAt) return true;
  return now.getTime() - lastReadingAt.getTime() >= STALE_THRESHOLD_MS;
}

export interface ReadingSample {
  count: number;
  recordedAt: Date;
}

export function detectRapidBuildup(
  currentPct: number,
  recentReadings: ReadingSample[],
  capacity: number,
  now: Date = new Date()
): boolean {
  if (capacity <= 0 || recentReadings.length === 0) return false;
  const windowStart = now.getTime() - RAPID_BUILDUP_WINDOW_MS;
  const withinWindow = recentReadings
    .filter(
      (r) => r.recordedAt.getTime() >= windowStart && r.recordedAt.getTime() <= now.getTime()
    )
    .sort((a, b) => a.recordedAt.getTime() - b.recordedAt.getTime());
  if (withinWindow.length === 0) return false;

  // Must be actively rising compared to the immediately preceding reading
  const latestPct = computeOccupancyPct(
    withinWindow[withinWindow.length - 1].count,
    capacity
  );
  if (currentPct <= latestPct) {
    return false;
  }

  let minPct = Infinity;
  for (const reading of withinWindow) {
    const pct = computeOccupancyPct(reading.count, capacity);
    if (pct < minPct) {
      minPct = pct;
    }
  }
  return currentPct - minPct >= RAPID_BUILDUP_DELTA_PCT;
}

export interface BandEvaluationInput {
  occupancyPct: number;
  previousBand: OccupancyBand;
  rapidBuildup?: boolean;
  isStale?: boolean;
}

export function computeOccupancyBand(input: BandEvaluationInput): OccupancyBand {
  if (input.isStale) {
    return 'STALE';
  }
  if (input.rapidBuildup || input.occupancyPct >= 95) {
    return 'CRITICAL';
  }
  if (input.previousBand === 'CRITICAL') {
    // Hysteresis: stays CRITICAL until strictly below 75%
    if (input.occupancyPct >= 75) {
      return 'CRITICAL';
    }
    return 'NORMAL';
  }
  if (input.occupancyPct >= 80) {
    return 'WARN';
  }
  if (input.previousBand === 'WARN') {
    // Hysteresis: stays WARN until strictly below 70%
    if (input.occupancyPct >= 70) {
      return 'WARN';
    }
    return 'NORMAL';
  }
  return 'NORMAL';
}

export interface CrowdAlertCandidate {
  kind: AlertKind;
  severity: AlertSeverity;
  message: string;
}

export interface CrowdAlertTransitionInput {
  zoneName: string;
  count: number;
  capacity: number;
  occupancyPct: number;
  previousBand: OccupancyBand;
  nextBand: OccupancyBand;
  rapidBuildup: boolean;
  suspect: boolean;
}

export function evaluateCrowdAlerts(
  input: CrowdAlertTransitionInput
): CrowdAlertCandidate[] {
  const alerts: CrowdAlertCandidate[] = [];
  const pctLabel = `${Math.round(input.occupancyPct)}%`;

  if (input.suspect) {
    alerts.push({
      kind: 'SUSPECT_COUNT',
      severity: 'WARN',
      message: `Suspect crowd count at ${input.zoneName} (${input.count}/${input.capacity}, ${pctLabel}) — please verify on ground.`,
    });
  }

  if (input.rapidBuildup) {
    alerts.push({
      kind: 'CAPACITY_CRITICAL',
      severity: 'CRITICAL',
      message: `Rapid build-up at ${input.zoneName}: occupancy jumped to ${pctLabel} (${input.count}/${input.capacity}).`,
    });
  } else if (input.nextBand === 'CRITICAL' && input.previousBand !== 'CRITICAL') {
    alerts.push({
      kind: 'CAPACITY_CRITICAL',
      severity: 'CRITICAL',
      message: `${input.zoneName} reached CRITICAL occupancy at ${pctLabel} (${input.count}/${input.capacity}).`,
    });
  } else if (
    input.nextBand === 'WARN' &&
    input.previousBand !== 'WARN' &&
    input.previousBand !== 'CRITICAL'
  ) {
    alerts.push({
      kind: 'CAPACITY_WARN',
      severity: 'WARN',
      message: `${input.zoneName} reached WARN occupancy at ${pctLabel} (${input.count}/${input.capacity}).`,
    });
  }

  return alerts;
}
