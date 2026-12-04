import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { initSqlitePragmas, prisma } from './db';
import { QrsServiceType, QrsStatus } from './enums';

export type PrismaExecutor = Prisma.TransactionClient | typeof prisma;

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
  incident_id: string | null;
  serviceType: QrsServiceType;
  service_type: QrsServiceType;
  severity: 'SEV1' | 'SEV2';
  reporterId: string;
  reporter_id: string;
  reporterName: string;
  reporter_name: string;
  reporterRole: string;
  reporter_role: string;
  zone: string;
  lat: number | null;
  lng: number | null;
  contextTags: string[];
  context_tags: string[];
  photoUrl: string | null;
  photo_url: string | null;
  status: QrsStatus;
  acknowledgedByName: string | null;
  acknowledged_by_name: string | null;
  acknowledgedByRole: string | null;
  acknowledged_by_role: string | null;
  acknowledgedAt: string | null;
  acknowledged_at: string | null;
  idempotencyKey: string | null;
  clientCreatedAt: string | null;
  client_created_at: string | null;
  delayedOfflineSync: boolean;
  createdAt: string;
  created_at: string;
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

interface RawQuickAlertRow {
  id: string;
  event_id: string;
  incident_id: string | null;
  service_type: string;
  reporter_id: string;
  reporter_name: string;
  reporter_role: string;
  zone: string;
  lat: number | null;
  lng: number | null;
  context_tags: string;
  photo_url: string | null;
  status: string;
  acknowledged_by_name: string | null;
  acknowledged_by_role: string | null;
  acknowledged_at: string | Date | null;
  idempotency_key: string | null;
  client_created_at: string | Date | null;
  created_at: string | Date;
}

interface RawSettingsRow {
  id: string;
  event_id: string;
  venue_name: string;
  venue_address: string;
  zones_json: string;
  unified_number: string;
  police_number: string;
  ambulance_number: string;
  fire_number: string;
  updated_at: string | Date;
}

const DEFAULT_GATE_BY_TYPE: Record<string, string> = {
  GATE: 'Main Perimeter Vehicle Bay',
  STAGE: 'North Emergency Service Lane',
  FOOD: 'East Catering Service Gate',
  MEDICAL: 'Ambulance Ingress Corridor B',
  PARKING: 'South Parking Arterial Gate',
  VIP: 'VIP Protocol Rear Access Gate',
  GENERAL: 'Gate A Emergency Corridor',
  PROCESSION: 'Grand Road Response Bypass',
};

function toIsoString(val: string | Date | null | undefined): string | null {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString();
  const parsed = new Date(val);
  return Number.isNaN(parsed.getTime()) ? String(val) : parsed.toISOString();
}

function safeParseArray<T>(raw: string | null | undefined): T[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function mapQuickAlert(row: RawQuickAlertRow): QuickAlertDto {
  const serviceType = row.service_type as QrsServiceType;
  const severity: 'SEV1' | 'SEV2' =
    serviceType === 'police' || serviceType === 'ambulance' || serviceType === 'fire'
      ? 'SEV1'
      : 'SEV2';
  const tags = safeParseArray<string>(row.context_tags);
  const ackAt = toIsoString(row.acknowledged_at);
  const createdAt = toIsoString(row.created_at) ?? new Date().toISOString();
  const clientCreatedAt = toIsoString(row.client_created_at);
  const delayedOfflineSync = Boolean(
    clientCreatedAt &&
      new Date(createdAt).getTime() - new Date(clientCreatedAt).getTime() > 90_000
  );

  return {
    id: row.id,
    eventId: row.event_id,
    incidentId: row.incident_id ?? null,
    incident_id: row.incident_id ?? null,
    serviceType,
    service_type: serviceType,
    severity,
    reporterId: row.reporter_id,
    reporter_id: row.reporter_id,
    reporterName: row.reporter_name,
    reporter_name: row.reporter_name,
    reporterRole: row.reporter_role.toLowerCase(),
    reporter_role: row.reporter_role.toLowerCase(),
    zone: row.zone,
    lat: typeof row.lat === 'number' ? row.lat : null,
    lng: typeof row.lng === 'number' ? row.lng : null,
    contextTags: tags,
    context_tags: tags,
    photoUrl: row.photo_url ?? null,
    photo_url: row.photo_url ?? null,
    status: row.status as QrsStatus,
    acknowledgedByName: row.acknowledged_by_name ?? null,
    acknowledged_by_name: row.acknowledged_by_name ?? null,
    acknowledgedByRole: row.acknowledged_by_role?.toLowerCase() ?? null,
    acknowledged_by_role: row.acknowledged_by_role?.toLowerCase() ?? null,
    acknowledgedAt: ackAt,
    acknowledged_at: ackAt,
    idempotencyKey: row.idempotency_key ?? null,
    clientCreatedAt,
    client_created_at: clientCreatedAt,
    delayedOfflineSync,
    createdAt,
    created_at: createdAt,
  };
}

function mapSettings(row: RawSettingsRow): VenueEmergencySettingsDto {
  return {
    id: row.id,
    eventId: row.event_id,
    venueName: row.venue_name,
    venueAddress: row.venue_address,
    zones: safeParseArray<ZoneEntryGateConfig>(row.zones_json),
    unifiedNumber: row.unified_number || '112',
    policeNumber: row.police_number || '100',
    ambulanceNumber: row.ambulance_number || '108',
    fireNumber: row.fire_number || '101',
    updatedAt: toIsoString(row.updated_at) ?? new Date().toISOString(),
  };
}

const ALERT_SELECT = `
  "id", "event_id", "incident_id", "service_type", "reporter_id",
  "reporter_name", "reporter_role", "zone", "lat", "lng",
  "context_tags", "photo_url", "status", "acknowledged_by_name",
  "acknowledged_by_role", "acknowledged_at", "idempotency_key",
  "client_created_at", "created_at"
`;

export async function ensureQrsSchema(): Promise<void> {
  await initSqlitePragmas();

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "quick_alerts" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "event_id" TEXT NOT NULL,
      "incident_id" TEXT,
      "service_type" TEXT NOT NULL,
      "reporter_id" TEXT NOT NULL,
      "reporter_name" TEXT NOT NULL,
      "reporter_role" TEXT NOT NULL,
      "zone" TEXT NOT NULL,
      "lat" REAL,
      "lng" REAL,
      "context_tags" TEXT NOT NULL DEFAULT '[]',
      "photo_url" TEXT,
      "status" TEXT NOT NULL DEFAULT 'active',
      "acknowledged_by_name" TEXT,
      "acknowledged_by_role" TEXT,
      "acknowledged_at" DATETIME,
      "idempotency_key" TEXT,
      "client_created_at" DATETIME,
      "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "quick_alerts_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "Event" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
      CONSTRAINT "quick_alerts_incident_id_fkey" FOREIGN KEY ("incident_id") REFERENCES "Incident" ("id") ON DELETE SET NULL ON UPDATE CASCADE
    )
  `);

  const tableCols = await prisma.$queryRawUnsafe<Array<{ name: string }>>(
    `PRAGMA table_info("quick_alerts")`
  );
  const existingCols = new Set(tableCols.map((c) => c.name));
  if (!existingCols.has('idempotency_key')) {
    await prisma.$executeRawUnsafe(`ALTER TABLE "quick_alerts" ADD COLUMN "idempotency_key" TEXT`);
  }
  if (!existingCols.has('client_created_at')) {
    await prisma.$executeRawUnsafe(`ALTER TABLE "quick_alerts" ADD COLUMN "client_created_at" DATETIME`);
  }

  await prisma.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS "quick_alerts_event_id_status_created_at_idx" ON "quick_alerts"("event_id", "status", "created_at")`
  );
  await prisma.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS "quick_alerts_event_id_idempotency_key_idx" ON "quick_alerts"("event_id", "idempotency_key")`
  );
  await prisma.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS "quick_alerts_incident_id_idx" ON "quick_alerts"("incident_id")`
  );

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "venue_emergency_settings" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "event_id" TEXT NOT NULL,
      "venue_name" TEXT NOT NULL,
      "venue_address" TEXT NOT NULL,
      "zones_json" TEXT NOT NULL DEFAULT '[]',
      "unified_number" TEXT NOT NULL DEFAULT '112',
      "police_number" TEXT NOT NULL DEFAULT '100',
      "ambulance_number" TEXT NOT NULL DEFAULT '108',
      "fire_number" TEXT NOT NULL DEFAULT '101',
      "updated_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "venue_emergency_settings_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "Event" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    )
  `);
  await prisma.$executeRawUnsafe(
    `CREATE UNIQUE INDEX IF NOT EXISTS "venue_emergency_settings_event_id_key" ON "venue_emergency_settings"("event_id")`
  );
}

export async function findQuickAlertByIdempotency(
  eventId: string,
  idempotencyKey: string,
  db: PrismaExecutor = prisma
): Promise<QuickAlertDto | null> {
  await ensureQrsSchema();
  const rows = await db.$queryRawUnsafe<RawQuickAlertRow[]>(
    `SELECT ${ALERT_SELECT} FROM "quick_alerts" WHERE "event_id" = ? AND "idempotency_key" = ? LIMIT 1`,
    eventId,
    idempotencyKey
  );
  return rows[0] ? mapQuickAlert(rows[0]) : null;
}

export async function getOrCreateVenueEmergencySettings(
  eventId: string
): Promise<VenueEmergencySettingsDto | null> {
  await ensureQrsSchema();
  const rows = await prisma.$queryRaw<RawSettingsRow[]>`
    SELECT "id", "event_id", "venue_name", "venue_address", "zones_json",
           "unified_number", "police_number", "ambulance_number", "fire_number", "updated_at"
    FROM "venue_emergency_settings"
    WHERE "event_id" = ${eventId}
    LIMIT 1
  `;
  if (rows.length > 0) {
    return mapSettings(rows[0]);
  }

  const event = await prisma.event.findUnique({
    where: { id: eventId },
    include: {
      zones: {
        where: { deletedAt: null },
        orderBy: { name: 'asc' },
      },
    },
  });
  if (!event) return null;

  const defaultZones: ZoneEntryGateConfig[] = event.zones.map((z, idx) => ({
    zoneId: z.id,
    zoneName: z.name,
    entryGate: DEFAULT_GATE_BY_TYPE[z.type] ?? `Emergency Gate ${idx + 1}`,
  }));

  const id = `ves_${crypto.randomUUID().slice(0, 16)}`;
  const nowIso = new Date().toISOString();
  const zonesJson = JSON.stringify(defaultZones);

  await prisma.$executeRaw`
    INSERT OR IGNORE INTO "venue_emergency_settings" (
      "id", "event_id", "venue_name", "venue_address", "zones_json",
      "unified_number", "police_number", "ambulance_number", "fire_number", "updated_at"
    ) VALUES (
      ${id}, ${event.id}, ${event.name}, ${event.venue}, ${zonesJson},
      ${'112'}, ${'100'}, ${'108'}, ${'101'}, ${nowIso}
    )
  `;

  const created = await prisma.$queryRaw<RawSettingsRow[]>`
    SELECT "id", "event_id", "venue_name", "venue_address", "zones_json",
           "unified_number", "police_number", "ambulance_number", "fire_number", "updated_at"
    FROM "venue_emergency_settings"
    WHERE "event_id" = ${eventId}
    LIMIT 1
  `;
  return created[0] ? mapSettings(created[0]) : null;
}

export async function upsertVenueEmergencySettings(
  eventId: string,
  input: {
    venueName: string;
    venueAddress: string;
    zones: ZoneEntryGateConfig[];
    unifiedNumber: string;
    policeNumber: string;
    ambulanceNumber: string;
    fireNumber: string;
  }
): Promise<VenueEmergencySettingsDto> {
  await ensureQrsSchema();
  const id = `ves_${crypto.randomUUID().slice(0, 16)}`;
  const zonesJson = JSON.stringify(input.zones);
  const nowIso = new Date().toISOString();

  await prisma.$executeRaw`
    INSERT INTO "venue_emergency_settings" (
      "id", "event_id", "venue_name", "venue_address", "zones_json",
      "unified_number", "police_number", "ambulance_number", "fire_number", "updated_at"
    ) VALUES (
      ${id}, ${eventId}, ${input.venueName}, ${input.venueAddress}, ${zonesJson},
      ${input.unifiedNumber}, ${input.policeNumber}, ${input.ambulanceNumber}, ${input.fireNumber}, ${nowIso}
    )
    ON CONFLICT("event_id") DO UPDATE SET
      "venue_name" = excluded."venue_name",
      "venue_address" = excluded."venue_address",
      "zones_json" = excluded."zones_json",
      "unified_number" = excluded."unified_number",
      "police_number" = excluded."police_number",
      "ambulance_number" = excluded."ambulance_number",
      "fire_number" = excluded."fire_number",
      "updated_at" = excluded."updated_at"
  `;

  const rows = await prisma.$queryRaw<RawSettingsRow[]>`
    SELECT "id", "event_id", "venue_name", "venue_address", "zones_json",
           "unified_number", "police_number", "ambulance_number", "fire_number", "updated_at"
    FROM "venue_emergency_settings"
    WHERE "event_id" = ${eventId}
    LIMIT 1
  `;
  return mapSettings(rows[0]);
}

export async function insertQuickAlert(
  data: {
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
    idempotencyKey?: string | null;
    clientCreatedAt?: Date | null;
    createdAt: Date;
  },
  db: PrismaExecutor = prisma
): Promise<QuickAlertDto> {
  const tagsJson = JSON.stringify(data.contextTags);
  const createdIso = data.createdAt.toISOString();
  const clientCreatedIso = data.clientCreatedAt ? data.clientCreatedAt.toISOString() : null;

  await db.$executeRaw`
    INSERT INTO "quick_alerts" (
      "id", "event_id", "incident_id", "service_type", "reporter_id",
      "reporter_name", "reporter_role", "zone", "lat", "lng",
      "context_tags", "photo_url", "status", "idempotency_key", "client_created_at", "created_at"
    ) VALUES (
      ${data.id}, ${data.eventId}, ${data.incidentId}, ${data.serviceType}, ${data.reporterId},
      ${data.reporterName}, ${data.reporterRole.toLowerCase()}, ${data.zone}, ${data.lat}, ${data.lng},
      ${tagsJson}, ${data.photoUrl}, ${data.status}, ${data.idempotencyKey ?? null}, ${clientCreatedIso}, ${createdIso}
    )
  `;

  const created = await getQuickAlertById(data.id, db);
  return created!;
}

export async function getQuickAlertById(
  id: string,
  db: PrismaExecutor = prisma
): Promise<QuickAlertDto | null> {
  const rows = await db.$queryRawUnsafe<RawQuickAlertRow[]>(
    `SELECT ${ALERT_SELECT} FROM "quick_alerts" WHERE "id" = ? LIMIT 1`,
    id
  );
  return rows[0] ? mapQuickAlert(rows[0]) : null;
}

export async function listQuickAlerts(eventId: string): Promise<QuickAlertDto[]> {
  await ensureQrsSchema();
  const rows = await prisma.$queryRawUnsafe<RawQuickAlertRow[]>(
    `SELECT ${ALERT_SELECT}
     FROM "quick_alerts"
     WHERE "event_id" = ?
     ORDER BY
       CASE "status"
         WHEN 'active' THEN 0
         WHEN 'escalated' THEN 1
         WHEN 'acknowledged' THEN 2
         WHEN 'resolved' THEN 3
         ELSE 4
       END ASC,
       "created_at" DESC
     LIMIT 200`,
    eventId
  );
  return rows.map(mapQuickAlert);
}

export async function updateQuickAlertStatus(
  id: string,
  status: QrsStatus,
  ackInfo?: {
    byName: string;
    byRole: string;
    at: Date;
  },
  db: PrismaExecutor = prisma
): Promise<QuickAlertDto | null> {
  if (ackInfo) {
    const ackIso = ackInfo.at.toISOString();
    const normalizedRole = ackInfo.byRole.toLowerCase();
    await db.$executeRaw`
      UPDATE "quick_alerts"
      SET "status" = ${status},
          "acknowledged_by_name" = COALESCE("acknowledged_by_name", ${ackInfo.byName}),
          "acknowledged_by_role" = COALESCE("acknowledged_by_role", ${normalizedRole}),
          "acknowledged_at" = COALESCE("acknowledged_at", ${ackIso})
      WHERE "id" = ${id}
    `;
  } else {
    await db.$executeRaw`
      UPDATE "quick_alerts"
      SET "status" = ${status}
      WHERE "id" = ${id}
    `;
  }
  return getQuickAlertById(id, db);
}

export async function computeQrsReportSummary(eventId: string): Promise<QrsReportSummary> {
  const alerts = await listQuickAlerts(eventId);
  const serviceOrder: QrsServiceType[] = [
    'police',
    'ambulance',
    'fire',
    'security_backup',
    'medical_help',
  ];

  const byService = serviceOrder.map((serviceType) => {
    const items = alerts.filter((a) => a.serviceType === serviceType);
    return {
      serviceType,
      total: items.length,
      escalated: items.filter((a) => a.status === 'escalated').length,
      resolved: items.filter((a) => a.status === 'resolved').length,
    };
  });

  const ackLatencies = alerts
    .filter((a) => a.acknowledgedAt)
    .map((a) => {
      const createdMs = new Date(a.createdAt).getTime();
      const ackMs = new Date(a.acknowledgedAt!).getTime();
      return Math.max(0, Math.round((ackMs - createdMs) / 1000));
    });

  const avgAckSeconds =
    ackLatencies.length > 0
      ? Math.round(ackLatencies.reduce((sum, s) => sum + s, 0) / ackLatencies.length)
      : null;

  return {
    total: alerts.length,
    activeCount: alerts.filter((a) => a.status === 'active').length,
    acknowledgedCount: alerts.filter((a) => a.status === 'acknowledged').length,
    escalatedCount: alerts.filter((a) => a.status === 'escalated').length,
    resolvedCount: alerts.filter((a) => a.status === 'resolved').length,
    cancelledCount: alerts.filter((a) => a.status === 'cancelled').length,
    avgAckSeconds,
    byService,
    alerts,
  };
}
