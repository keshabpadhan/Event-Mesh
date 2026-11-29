import {
  AlertKind,
  RunOfShowPhase,
  RunOfShowPhases,
  Severities,
  Severity,
  TaskStatus,
} from '../enums';
import { computeOccupancyPct } from './occupancy';

export interface MetricIncidentInput {
  id: string;
  severity: Severity;
  reportedAt: Date;
  ackDueAt: Date;
  ackedAt: Date | null;
  resolveDueAt: Date;
  resolvedAt: Date | null;
  escalated: boolean;
  status: string;
}

export interface MetricZoneInput {
  id: string;
  name: string;
  capacity: number;
}

export interface MetricReadingInput {
  zoneId: string;
  count: number;
  recordedAt: Date;
}

export interface MetricAlertInput {
  kind: AlertKind;
  createdAt: Date;
}

export interface MetricTaskInput {
  phase: RunOfShowPhase;
  status: TaskStatus;
}

export interface SeverityMetrics {
  severity: Severity;
  total: number;
  ackedCount: number;
  resolvedCount: number;
  mttaSeconds: number | null;
  mttrSeconds: number | null;
  slaCompliancePct: number | null;
}

export interface ZonePeakMetric {
  zoneId: string;
  zoneName: string;
  capacity: number;
  peakCount: number;
  peakOccupancyPct: number;
  peakAt: string | null;
}

export interface AlertBucketMetric {
  bucketStart: string;
  counts: Record<string, number>;
  total: number;
}

export interface PhaseTaskMetric {
  phase: RunOfShowPhase;
  total: number;
  done: number;
  completionPct: number;
}

export interface EscalationSummaryMetric {
  totalEscalated: number;
  resolvedAfterEscalation: number;
  resolvedPct: number;
}

export interface ComputedEventMetrics {
  bySeverity: SeverityMetrics[];
  peakOccupancyByZone: ZonePeakMetric[];
  alertCountByKind: Record<string, number>;
  alertsByBucket15m: AlertBucketMetric[];
  taskCompletionByPhase: PhaseTaskMetric[];
  escalations: EscalationSummaryMetric;
}

export function computeEventMetrics(params: {
  incidents: MetricIncidentInput[];
  zones: MetricZoneInput[];
  readings: MetricReadingInput[];
  alerts: MetricAlertInput[];
  tasks: MetricTaskInput[];
}): ComputedEventMetrics {
  const bySeverity: SeverityMetrics[] = Severities.map((severity) => {
    const group = params.incidents.filter((i) => i.severity === severity);
    const acked = group.filter((i) => i.ackedAt !== null);
    const resolved = group.filter((i) => i.resolvedAt !== null);

    const mttaSeconds =
      acked.length > 0
        ? Math.round(
            acked.reduce(
              (sum, i) =>
                sum + (i.ackedAt!.getTime() - i.reportedAt.getTime()) / 1000,
              0
            ) / acked.length
          )
        : null;

    const mttrSeconds =
      resolved.length > 0
        ? Math.round(
            resolved.reduce(
              (sum, i) =>
                sum + (i.resolvedAt!.getTime() - i.reportedAt.getTime()) / 1000,
              0
            ) / resolved.length
          )
        : null;

    const evaluatedForSla = resolved;
    const slaCompliantCount = evaluatedForSla.filter(
      (i) =>
        i.ackedAt !== null &&
        i.ackedAt.getTime() <= i.ackDueAt.getTime() &&
        i.resolvedAt !== null &&
        i.resolvedAt.getTime() <= i.resolveDueAt.getTime()
    ).length;

    const slaCompliancePct =
      evaluatedForSla.length > 0
        ? Math.round((slaCompliantCount / evaluatedForSla.length) * 1000) / 10
        : null;

    return {
      severity,
      total: group.length,
      ackedCount: acked.length,
      resolvedCount: resolved.length,
      mttaSeconds,
      mttrSeconds,
      slaCompliancePct,
    };
  });

  const peakOccupancyByZone: ZonePeakMetric[] = params.zones.map((zone) => {
    const zoneReadings = params.readings.filter((r) => r.zoneId === zone.id);
    if (zoneReadings.length === 0) {
      return {
        zoneId: zone.id,
        zoneName: zone.name,
        capacity: zone.capacity,
        peakCount: 0,
        peakOccupancyPct: 0,
        peakAt: null,
      };
    }

    let peak = zoneReadings[0];
    for (const r of zoneReadings) {
      if (r.count > peak.count) {
        peak = r;
      }
    }

    return {
      zoneId: zone.id,
      zoneName: zone.name,
      capacity: zone.capacity,
      peakCount: peak.count,
      peakOccupancyPct:
        Math.round(computeOccupancyPct(peak.count, zone.capacity) * 10) / 10,
      peakAt: peak.recordedAt.toISOString(),
    };
  });

  const alertCountByKind: Record<string, number> = {};
  const bucketMap = new Map<string, AlertBucketMetric>();
  const FIFTEEN_MIN_MS = 15 * 60 * 1000;

  for (const alert of params.alerts) {
    alertCountByKind[alert.kind] = (alertCountByKind[alert.kind] ?? 0) + 1;
    const bucketMs =
      Math.floor(alert.createdAt.getTime() / FIFTEEN_MIN_MS) * FIFTEEN_MIN_MS;
    const bucketKey = new Date(bucketMs).toISOString();
    let entry = bucketMap.get(bucketKey);
    if (!entry) {
      entry = { bucketStart: bucketKey, counts: {}, total: 0 };
      bucketMap.set(bucketKey, entry);
    }
    entry.counts[alert.kind] = (entry.counts[alert.kind] ?? 0) + 1;
    entry.total += 1;
  }

  const alertsByBucket15m = Array.from(bucketMap.values()).sort((a, b) =>
    a.bucketStart.localeCompare(b.bucketStart)
  );

  const taskCompletionByPhase: PhaseTaskMetric[] = RunOfShowPhases.map(
    (phase) => {
      const group = params.tasks.filter((t) => t.phase === phase);
      const done = group.filter((t) => t.status === 'DONE').length;
      return {
        phase,
        total: group.length,
        done,
        completionPct:
          group.length > 0 ? Math.round((done / group.length) * 1000) / 10 : 0,
      };
    }
  );

  const escalatedIncidents = params.incidents.filter((i) => i.escalated);
  const resolvedAfterEscalation = escalatedIncidents.filter(
    (i) => i.status === 'RESOLVED' || i.status === 'CLOSED'
  ).length;

  const escalations: EscalationSummaryMetric = {
    totalEscalated: escalatedIncidents.length,
    resolvedAfterEscalation,
    resolvedPct:
      escalatedIncidents.length > 0
        ? Math.round(
            (resolvedAfterEscalation / escalatedIncidents.length) * 1000
          ) / 10
        : 0,
  };

  return {
    bySeverity,
    peakOccupancyByZone,
    alertCountByKind,
    alertsByBucket15m,
    taskCompletionByPhase,
    escalations,
  };
}
