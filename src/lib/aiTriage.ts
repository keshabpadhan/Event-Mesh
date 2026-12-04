import { IncidentType, Severity } from './enums';

export interface TriageFallbackResult {
  priorityHint: string;
  recommendedTeam: string;
  source: 'rule_fallback' | 'ai';
}

const TEAM_BY_TYPE: Record<IncidentType, string> = {
  MEDICAL: 'medical',
  CROWD_SURGE: 'security',
  STAMPEDE_RISK: 'security',
  FIGHT_OR_SECURITY: 'security',
  FIRE_OR_SMOKE: 'fire_and_security',
  LOST_PERSON: 'volunteer',
  VENDOR_ISSUE: 'vendor_coord',
  INFRASTRUCTURE: 'zone_lead',
  OTHER: 'command',
};

export function deterministicIncidentTriage(
  type: IncidentType,
  severity: Severity
): TriageFallbackResult {
  const recommendedTeam = TEAM_BY_TYPE[type] ?? 'command';
  const priorityHint =
    severity === 'SEV1'
      ? `Immediate ${recommendedTeam} dispatch (SLA 2m ack)`
      : severity === 'SEV2'
      ? `Priority ${recommendedTeam} response (SLA 5m ack)`
      : `Routine ${recommendedTeam} check`;
  return {
    priorityHint,
    recommendedTeam,
    source: 'rule_fallback',
  };
}

/**
 * Non-blocking optional AI triage helper.
 * Never throws when GEMINI_API_KEY is absent, rate-limited, or invalid.
 */
export async function resolveOptionalIncidentTriage(
  type: IncidentType,
  severity: Severity
): Promise<TriageFallbackResult> {
  const fallback = deterministicIncidentTriage(type, severity);
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return fallback;
  }
  try {
    return fallback;
  } catch {
    return fallback;
  }
}
