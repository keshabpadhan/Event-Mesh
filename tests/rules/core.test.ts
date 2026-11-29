import { describe, expect, it } from 'vitest';
import { computeSlaDueTimes } from '../../src/lib/rules/sla';
import {
  requiresEmergencyVerifyTask,
  selectIncidentAssignee,
} from '../../src/lib/rules/routing';
import { evaluateEscalation } from '../../src/lib/rules/escalation';
import { decideAlertDeduplication } from '../../src/lib/rules/alerts';
import {
  canTransitionEventStatus,
  validateIncidentTransition,
} from '../../src/lib/rules/transitions';

describe('SLA Due Times (PRD 6.2)', () => {
  const base = new Date('2025-11-29T10:00:00.000Z');

  it('computes exact ack and resolve deadlines for SEV1, SEV2, SEV3', () => {
    const s1 = computeSlaDueTimes('SEV1', base);
    expect(s1.ackDueAt.getTime() - base.getTime()).toBe(2 * 60 * 1000);
    expect(s1.resolveDueAt.getTime() - base.getTime()).toBe(30 * 60 * 1000);

    const s2 = computeSlaDueTimes('SEV2', base);
    expect(s2.ackDueAt.getTime() - base.getTime()).toBe(5 * 60 * 1000);
    expect(s2.resolveDueAt.getTime() - base.getTime()).toBe(60 * 60 * 1000);

    const s3 = computeSlaDueTimes('SEV3', base);
    expect(s3.ackDueAt.getTime() - base.getTime()).toBe(15 * 60 * 1000);
    expect(s3.resolveDueAt.getTime() - base.getTime()).toBe(240 * 60 * 1000);
  });
});

describe('Incident Routing (PRD 6.3)', () => {
  it('routes to on-duty primary role first', () => {
    const result = selectIncidentAssignee('CROWD_SURGE', 'z1', [
      { userId: 'u_sec', role: 'SECURITY', zoneId: 'z1', onDuty: true },
      { userId: 'u_zl', role: 'ZONE_LEAD', zoneId: 'z1', onDuty: true },
    ]);
    expect(result.assignedTeam).toBe('SECURITY');
    expect(result.assigneeId).toBe('u_sec');
    expect(result.fallbackTriggered).toBe(false);
  });

  it('falls back to secondary team when primary is unavailable or off-duty', () => {
    const result = selectIncidentAssignee('CROWD_SURGE', 'z1', [
      { userId: 'u_sec', role: 'SECURITY', zoneId: 'z1', onDuty: false },
      { userId: 'u_zl', role: 'ZONE_LEAD', zoneId: 'z1', onDuty: true },
    ]);
    expect(result.assignedTeam).toBe('ZONE_LEAD');
    expect(result.assigneeId).toBe('u_zl');
    expect(result.fallbackTriggered).toBe(false);
  });

  it('falls back to COMMAND_OPERATOR and flags ROUTING_FALLBACK when no responder exists', () => {
    const result = selectIncidentAssignee('MEDICAL', 'z1', [
      { userId: 'u_op', role: 'COMMAND_OPERATOR', zoneId: null, onDuty: true },
    ]);
    expect(result.assignedTeam).toBe('COMMAND_OPERATOR');
    expect(result.assigneeId).toBe('u_op');
    expect(result.fallbackTriggered).toBe(true);
  });

  it('flags FIRE_OR_SMOKE and STAMPEDE_RISK for manual emergency verify task', () => {
    expect(requiresEmergencyVerifyTask('FIRE_OR_SMOKE')).toBe(true);
    expect(requiresEmergencyVerifyTask('STAMPEDE_RISK')).toBe(true);
    expect(requiresEmergencyVerifyTask('MEDICAL')).toBe(false);
  });
});

describe('Escalation Ladder (PRD 6.4)', () => {
  const reportedAt = new Date('2025-11-29T10:00:00.000Z');
  const { ackDueAt, resolveDueAt } = computeSlaDueTimes('SEV1', reportedAt);

  it('escalates L0 -> L1 -> L2 -> L3 on unacknowledged SEV1 breaches', () => {
    // At +2m01s -> L1 ZONE_LEAD
    const l1 = evaluateEscalation(
      {
        severity: 'SEV1',
        status: 'OPEN',
        escalationLevel: 0,
        escalated: false,
        reportedAt,
        ackDueAt,
        ackedAt: null,
        resolveDueAt,
        resolvedAt: null,
        lastEscalatedAt: null,
        lastNotifiedAt: null,
        notifyCount: 0,
      },
      new Date(ackDueAt.getTime() + 1000)
    );
    expect(l1.shouldEscalate).toBe(true);
    expect(l1.nextLevel).toBe(1);
    expect(l1.targetRole).toBe('ZONE_LEAD');

    // At +4m01s -> L2 COMMAND_OPERATOR
    const l2 = evaluateEscalation(
      {
        severity: 'SEV1',
        status: 'OPEN',
        escalationLevel: 1,
        escalated: true,
        reportedAt,
        ackDueAt,
        ackedAt: null,
        resolveDueAt,
        resolvedAt: null,
        lastEscalatedAt: new Date(ackDueAt.getTime() + 1000),
        lastNotifiedAt: new Date(ackDueAt.getTime() + 1000),
        notifyCount: 1,
      },
      new Date(ackDueAt.getTime() + 2 * 60 * 1000 + 1000)
    );
    expect(l2.shouldEscalate).toBe(true);
    expect(l2.nextLevel).toBe(2);
    expect(l2.targetRole).toBe('COMMAND_OPERATOR');

    // At +6m01s -> L3 EVENT_DIRECTOR
    const l3 = evaluateEscalation(
      {
        severity: 'SEV1',
        status: 'OPEN',
        escalationLevel: 2,
        escalated: true,
        reportedAt,
        ackDueAt,
        ackedAt: null,
        resolveDueAt,
        resolvedAt: null,
        lastEscalatedAt: new Date(ackDueAt.getTime() + 2 * 60 * 1000 + 1000),
        lastNotifiedAt: new Date(ackDueAt.getTime() + 2 * 60 * 1000 + 1000),
        notifyCount: 1,
      },
      new Date(ackDueAt.getTime() + 4 * 60 * 1000 + 1000)
    );
    expect(l3.shouldEscalate).toBe(true);
    expect(l3.nextLevel).toBe(3);
    expect(l3.targetRole).toBe('EVENT_DIRECTOR');
  });

  it('escalates any incident unresolved past 2x resolve SLA directly to L3', () => {
    const decision = evaluateEscalation(
      {
        severity: 'SEV1',
        status: 'IN_PROGRESS',
        escalationLevel: 0,
        escalated: false,
        reportedAt,
        ackDueAt,
        ackedAt: new Date(reportedAt.getTime() + 30_000),
        resolveDueAt,
        resolvedAt: null,
        lastEscalatedAt: null,
        lastNotifiedAt: null,
        notifyCount: 0,
      },
      new Date(reportedAt.getTime() + 61 * 60 * 1000)
    );
    expect(decision.shouldEscalate).toBe(true);
    expect(decision.nextLevel).toBe(3);
    expect(decision.targetRole).toBe('EVENT_DIRECTOR');
  });
});

describe('Alert Deduplication & Status Transitions', () => {
  it('increments repeatCount for matching unacked alerts and creates when acked', () => {
    const incDecision = decideAlertDeduplication(
      [
        {
          id: 'a1',
          kind: 'CAPACITY_CRITICAL',
          zoneId: 'z1',
          incidentId: null,
          ackedAt: null,
          repeatCount: 1,
        },
      ],
      { kind: 'CAPACITY_CRITICAL', zoneId: 'z1' }
    );
    expect(incDecision).toEqual({
      action: 'INCREMENT',
      existingAlertId: 'a1',
      nextRepeatCount: 2,
    });

    const createDecision = decideAlertDeduplication(
      [
        {
          id: 'a1',
          kind: 'CAPACITY_CRITICAL',
          zoneId: 'z1',
          incidentId: null,
          ackedAt: new Date(),
          repeatCount: 1,
        },
      ],
      { kind: 'CAPACITY_CRITICAL', zoneId: 'z1' }
    );
    expect(createDecision).toEqual({ action: 'CREATE' });
  });

  it('validates event and incident transitions accurately', () => {
    expect(canTransitionEventStatus('PLANNING', 'LIVE')).toBe(true);
    expect(canTransitionEventStatus('LIVE', 'CLOSED')).toBe(true);
    expect(canTransitionEventStatus('CLOSED', 'LIVE')).toBe(false);
    expect(canTransitionEventStatus('PLANNING', 'CLOSED')).toBe(false);

    expect(validateIncidentTransition('OPEN', 'CLOSED').valid).toBe(false);
    expect(validateIncidentTransition('ACKNOWLEDGED', 'RESOLVED', 'short').valid).toBe(false);
    expect(
      validateIncidentTransition(
        'ACKNOWLEDGED',
        'RESOLVED',
        'Patient stabilized and shifted to Medical Tent.'
      ).valid
    ).toBe(true);
    expect(validateIncidentTransition('RESOLVED', 'CLOSED').valid).toBe(true);
  });
});
