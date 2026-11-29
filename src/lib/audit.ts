import { PrismaClient } from '@prisma/client';
import { prisma as defaultPrisma } from './db';

/**
 * Append-only AuditLog repository wrapper (PRD F10 AC10.2).
 * Exposes ONLY create (writeAudit) and paginated read (queryAuditLogs).
 * No UPDATE or DELETE methods exist on AuditLog anywhere in the codebase.
 */

export interface WriteAuditInput {
  eventId: string;
  actorId?: string | null;
  action: string;
  entity: string;
  entityId: string;
  before?: unknown | null;
  after: unknown;
}

export async function writeAudit(
  input: WriteAuditInput,
  db: PrismaClient = defaultPrisma
) {
  return db.auditLog.create({
    data: {
      eventId: input.eventId,
      actorId: input.actorId ?? null,
      action: input.action,
      entity: input.entity,
      entityId: input.entityId,
      before:
        input.before !== undefined && input.before !== null
          ? JSON.stringify(input.before)
          : null,
      after: JSON.stringify(input.after),
    },
  });
}

export interface QueryAuditParams {
  eventId: string;
  entity?: string;
  from?: Date;
  to?: Date;
  page?: number;
  pageSize?: number;
}

export async function queryAuditLogs(
  params: QueryAuditParams,
  db: PrismaClient = defaultPrisma
) {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 50));
  const where: Record<string, unknown> = {
    eventId: params.eventId,
  };

  if (params.entity) {
    where.entity = params.entity;
  }

  if (params.from || params.to) {
    const atFilter: Record<string, Date> = {};
    if (params.from) atFilter.gte = params.from;
    if (params.to) atFilter.lte = params.to;
    where.at = atFilter;
  }

  const [total, rows] = await Promise.all([
    db.auditLog.count({ where }),
    db.auditLog.findMany({
      where,
      orderBy: { at: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        actor: {
          select: { id: true, name: true },
        },
      },
    }),
  ]);

  const items = rows.map((row) => ({
    id: row.id,
    eventId: row.eventId,
    actorId: row.actorId,
    actorName: row.actor?.name ?? 'System',
    action: row.action,
    entity: row.entity,
    entityId: row.entityId,
    before: row.before ? safeJsonParse(row.before) : null,
    after: safeJsonParse(row.after),
    at: row.at.toISOString(),
  }));

  return {
    items,
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

function safeJsonParse(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}
