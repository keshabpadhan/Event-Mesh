import { Severity } from '../enums';

export interface SlaConfig {
  ackMinutes: number;
  resolveMinutes: number;
}

export const SLA_TABLE: Record<Severity, SlaConfig> = {
  SEV1: { ackMinutes: 2, resolveMinutes: 30 },
  SEV2: { ackMinutes: 5, resolveMinutes: 60 },
  SEV3: { ackMinutes: 15, resolveMinutes: 240 },
};

export function computeSlaDueTimes(
  severity: Severity,
  reportedAt: Date
): { ackDueAt: Date; resolveDueAt: Date } {
  const cfg = SLA_TABLE[severity];
  const ackDueAt = new Date(reportedAt.getTime() + cfg.ackMinutes * 60 * 1000);
  const resolveDueAt = new Date(reportedAt.getTime() + cfg.resolveMinutes * 60 * 1000);
  return { ackDueAt, resolveDueAt };
}

export function isAckSlaBreached(
  ackedAt: Date | null,
  ackDueAt: Date,
  now: Date = new Date()
): boolean {
  if (ackedAt) {
    return ackedAt.getTime() > ackDueAt.getTime();
  }
  return now.getTime() > ackDueAt.getTime();
}

export function isResolveSlaBreached(
  resolvedAt: Date | null,
  resolveDueAt: Date,
  now: Date = new Date()
): boolean {
  if (resolvedAt) {
    return resolvedAt.getTime() > resolveDueAt.getTime();
  }
  return now.getTime() > resolveDueAt.getTime();
}
