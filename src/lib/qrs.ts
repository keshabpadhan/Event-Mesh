import { QrsServiceType, QrsStatus } from './enums';

export interface ZoneEntryGateConfig {
  zoneId?: string;
  zoneName: string;
  entryGate: string;
  notes?: string;
}

export interface VenueEmergencySettingsDto {
  id: string;
  eventId: string;
  venueName: string;
  venueAddress: string;
  zones: ZoneEntryGateConfig[];
  unifiedNumber: string;
  policeNumber: string;
  ambulanceNumber: string;
  fireNumber: string;
  updatedAt: string;
}

export interface QuickAlertDto {
  id: string;
  eventId: string;
  incidentId: string | null;
  serviceType: QrsServiceType;
  reporterId: string;
  reporterName: string;
  reporterRole: string;
  zone: string;
  lat: number | null;
  lng: number | null;
  contextTags: string[];
  photoUrl: string | null;
  status: QrsStatus;
  acknowledgedByName: string | null;
  acknowledgedByRole: string | null;
  acknowledgedAt: string | null;
  clientCreatedAt?: string | null;
  delayedOfflineSync?: boolean;
  createdAt: string;
}

export interface QrsReportSummary {
  total: number;
  activeCount: number;
  acknowledgedCount: number;
  escalatedCount: number;
  resolvedCount: number;
  cancelledCount: number;
  avgAckSeconds: number | null;
  byService: Array<{
    serviceType: QrsServiceType;
    total: number;
    escalated: number;
    resolved: number;
  }>;
  alerts: QuickAlertDto[];
}

export const QRS_SERVICE_META: Record<
  QrsServiceType,
  {
    label: string;
    shortLabel: string;
    externalNumberKey?: 'policeNumber' | 'ambulanceNumber' | 'fireNumber';
    defaultDial: string;
    tone: 'critical' | 'high' | 'medium';
    tags: string[];
  }
> = {
  police: {
    label: 'Police Dispatch',
    shortLabel: 'Police',
    externalNumberKey: 'policeNumber',
    defaultDial: '100',
    tone: 'critical',
    tags: ['Altercation / Fight', 'Crowd Surge', 'Unattended Bag', 'VIP Breach', 'Gate Blocked'],
  },
  ambulance: {
    label: 'Ambulance (EMS)',
    shortLabel: 'Ambulance',
    externalNumberKey: 'ambulanceNumber',
    defaultDial: '108',
    tone: 'critical',
    tags: ['Unconscious', 'Cardiac / Chest Pain', 'Trauma / Bleed', 'Heatstroke', 'Crowded Access'],
  },
  fire: {
    label: 'Fire Brigade',
    shortLabel: 'Fire',
    externalNumberKey: 'fireNumber',
    defaultDial: '101',
    tone: 'critical',
    tags: ['Open Flame', 'Electrical Spark', 'LPG / Kitchen Smoke', 'Stage Rigging', 'Exit Blocked'],
  },
  security_backup: {
    label: 'Security Backup',
    shortLabel: 'Sec Backup',
    defaultDial: '112',
    tone: 'high',
    tags: ['Barricade Pressure', 'Queue Overflow', 'Perimeter Breach', 'Lost Child'],
  },
  medical_help: {
    label: 'Medical Help',
    shortLabel: 'Med Help',
    defaultDial: '108',
    tone: 'high',
    tags: ['Fainting / Dehydration', 'Minor Injury', 'Wheelchair Assist', 'Heat Exhaustion'],
  },
};

export const QRS_STATUS_META: Record<
  QrsStatus,
  { label: string; badgeLevel: 'CRITICAL' | 'BREACH' | 'WARN' | 'NORMAL' | 'STALE' }
> = {
  active: { label: 'Active SOS', badgeLevel: 'CRITICAL' },
  escalated: { label: 'External Dispatched', badgeLevel: 'BREACH' },
  acknowledged: { label: 'Acknowledged', badgeLevel: 'WARN' },
  resolved: { label: 'Resolved', badgeLevel: 'NORMAL' },
  cancelled: { label: 'Cancelled', badgeLevel: 'STALE' },
};

export function findEntryGateForZone(
  settings: VenueEmergencySettingsDto | null,
  zoneName?: string | null
): string | null {
  if (!settings || !zoneName) return null;
  const match = settings.zones.find(
    (z) => z.zoneName.toLowerCase() === zoneName.toLowerCase()
  );
  return match?.entryGate ?? null;
}

export function getEmergencyDialNumber(
  serviceType: QrsServiceType,
  settings: VenueEmergencySettingsDto | null
): string {
  const meta = QRS_SERVICE_META[serviceType];
  if (settings && meta.externalNumberKey) {
    return settings[meta.externalNumberKey] || meta.defaultDial;
  }
  return settings?.unifiedNumber || meta.defaultDial;
}

export function formatTelHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, '')}`;
}
