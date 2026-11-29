import { IncidentType, Role } from '../enums';

export interface RoutingRule {
  primary: Role;
  secondary: Role;
}

export const ROUTING_TABLE: Record<IncidentType, RoutingRule> = {
  MEDICAL: { primary: 'MEDICAL', secondary: 'ZONE_LEAD' },
  CROWD_SURGE: { primary: 'SECURITY', secondary: 'ZONE_LEAD' },
  STAMPEDE_RISK: { primary: 'SECURITY', secondary: 'ZONE_LEAD' },
  FIGHT_OR_SECURITY: { primary: 'SECURITY', secondary: 'ZONE_LEAD' },
  FIRE_OR_SMOKE: { primary: 'SECURITY', secondary: 'ZONE_LEAD' },
  LOST_PERSON: { primary: 'VOLUNTEER', secondary: 'SECURITY' },
  VENDOR_ISSUE: { primary: 'VENDOR_COORD', secondary: 'ZONE_LEAD' },
  INFRASTRUCTURE: { primary: 'ZONE_LEAD', secondary: 'VOLUNTEER' },
  OTHER: { primary: 'ZONE_LEAD', secondary: 'COMMAND_OPERATOR' },
};

export interface StaffCandidate {
  userId: string;
  role: Role;
  zoneId: string | null;
  onDuty: boolean;
}

export interface RoutingResult {
  assignedTeam: Role;
  assigneeId: string | null;
  fallbackTriggered: boolean;
  reason: string;
}

export function selectIncidentAssignee(
  type: IncidentType,
  zoneId: string,
  staff: StaffCandidate[]
): RoutingResult {
  const rule = ROUTING_TABLE[type];
  const onDutyStaff = staff.filter((s) => s.onDuty);

  // 1. Primary team in the affected zone (or venue-wide primary with zoneId === null)
  const primaryInZone = onDutyStaff.find(
    (s) => s.role === rule.primary && s.zoneId === zoneId
  );
  if (primaryInZone) {
    return {
      assignedTeam: rule.primary,
      assigneeId: primaryInZone.userId,
      fallbackTriggered: false,
      reason: `Matched on-duty primary role ${rule.primary} in zone`,
    };
  }

  const primaryVenueWide = onDutyStaff.find(
    (s) => s.role === rule.primary && s.zoneId === null
  );
  if (primaryVenueWide) {
    return {
      assignedTeam: rule.primary,
      assigneeId: primaryVenueWide.userId,
      fallbackTriggered: false,
      reason: `Matched on-duty venue-wide primary role ${rule.primary}`,
    };
  }

  // 2. Secondary team in the affected zone (or venue-wide secondary)
  const secondaryInZone = onDutyStaff.find(
    (s) => s.role === rule.secondary && s.zoneId === zoneId
  );
  if (secondaryInZone) {
    return {
      assignedTeam: rule.secondary,
      assigneeId: secondaryInZone.userId,
      fallbackTriggered: false,
      reason: `Matched on-duty secondary role ${rule.secondary} in zone`,
    };
  }

  const secondaryVenueWide = onDutyStaff.find(
    (s) => s.role === rule.secondary && s.zoneId === null
  );
  if (secondaryVenueWide) {
    return {
      assignedTeam: rule.secondary,
      assigneeId: secondaryVenueWide.userId,
      fallbackTriggered: false,
      reason: `Matched on-duty venue-wide secondary role ${rule.secondary}`,
    };
  }

  // 3. Zone's ZONE_LEAD
  const zoneLead = onDutyStaff.find(
    (s) => s.role === 'ZONE_LEAD' && s.zoneId === zoneId
  );
  if (zoneLead) {
    return {
      assignedTeam: 'ZONE_LEAD',
      assigneeId: zoneLead.userId,
      fallbackTriggered: false,
      reason: 'Fallback to on-duty ZONE_LEAD for affected zone',
    };
  }

  // 4. Fallback to COMMAND_OPERATOR + raise ROUTING_FALLBACK alert
  const operator = onDutyStaff.find((s) => s.role === 'COMMAND_OPERATOR');
  return {
    assignedTeam: 'COMMAND_OPERATOR',
    assigneeId: operator ? operator.userId : null,
    fallbackTriggered: true,
    reason: operator
      ? 'No matching zone responder; routed to COMMAND_OPERATOR with fallback alert'
      : 'No on-duty responder or operator available; fallback alert raised',
  };
}

export function requiresEmergencyVerifyTask(type: IncidentType): boolean {
  return type === 'FIRE_OR_SMOKE' || type === 'STAMPEDE_RISK';
}

export const EMERGENCY_VERIFY_TASK_TITLE = 'Verify external emergency services contact.';
