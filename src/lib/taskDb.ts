import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { initSqlitePragmas, prisma } from './db';
import { toLowerRole } from './enums';

export type TaskDbExecutor = Prisma.TransactionClient | typeof prisma;

export interface TaskExtraMeta {
  assigneeName: string | null;
  assignedRole: string | null;
  verificationStatus: 'none' | 'pending' | 'approved' | 'rejected';
  proofSubmittedAt: string | null;
  proofSubmittedById: string | null;
  proofSubmittedByName: string | null;
  proofNote: string | null;
  verifiedById: string | null;
  verifiedByName: string | null;
  verifiedAt: string | null;
  rejectionReason: string | null;
  hasProof: boolean;
}

export interface TaskProofRow {
  id: string;
  taskId: string;
  mimeType: string;
  imageData: string;
  submittedById: string;
  submittedByName: string;
  createdAt: string;
}

let taskSchemaEnsured = false;

export async function ensureTaskAssigneeColumns(): Promise<void> {
  if (taskSchemaEnsured) return;
  await initSqlitePragmas();

  const cols = await prisma.$queryRawUnsafe<Array<{ name: string }>>(`PRAGMA table_info("Task")`);
  const names = new Set(cols.map((c) => c.name));

  const alters: Array<[string, string]> = [
    ['assignee_name', `ALTER TABLE "Task" ADD COLUMN "assignee_name" TEXT`],
    ['assigned_role', `ALTER TABLE "Task" ADD COLUMN "assigned_role" TEXT`],
    ['verification_status', `ALTER TABLE "Task" ADD COLUMN "verification_status" TEXT NOT NULL DEFAULT 'none'`],
    ['proof_submitted_at', `ALTER TABLE "Task" ADD COLUMN "proof_submitted_at" DATETIME`],
    ['proof_submitted_by_id', `ALTER TABLE "Task" ADD COLUMN "proof_submitted_by_id" TEXT`],
    ['proof_submitted_by_name', `ALTER TABLE "Task" ADD COLUMN "proof_submitted_by_name" TEXT`],
    ['proof_note', `ALTER TABLE "Task" ADD COLUMN "proof_note" TEXT`],
    ['verified_by_id', `ALTER TABLE "Task" ADD COLUMN "verified_by_id" TEXT`],
    ['verified_by_name', `ALTER TABLE "Task" ADD COLUMN "verified_by_name" TEXT`],
    ['verified_at', `ALTER TABLE "Task" ADD COLUMN "verified_at" DATETIME`],
    ['rejection_reason', `ALTER TABLE "Task" ADD COLUMN "rejection_reason" TEXT`],
  ];

  for (const [col, sql] of alters) {
    if (!names.has(col)) {
      await prisma.$executeRawUnsafe(sql);
    }
  }

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "task_proofs" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "task_id" TEXT NOT NULL,
      "mime_type" TEXT NOT NULL,
      "image_data" TEXT NOT NULL,
      "submitted_by_id" TEXT NOT NULL,
      "submitted_by_name" TEXT NOT NULL,
      "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "task_proofs_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "Task" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    )
  `);
  await prisma.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS "task_proofs_task_id_created_at_idx" ON "task_proofs"("task_id", "created_at")`
  );

  taskSchemaEnsured = true;
}

function toIso(val: string | Date | null | undefined): string | null {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString();
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? String(val) : d.toISOString();
}

export async function readTaskAssigneeMeta(
  taskIds: string[],
  db: TaskDbExecutor = prisma
): Promise<Map<string, TaskExtraMeta>> {
  await ensureTaskAssigneeColumns();
  const map = new Map<string, TaskExtraMeta>();
  if (taskIds.length === 0) return map;

  const placeholders = taskIds.map(() => '?').join(', ');
  const rows = await db.$queryRawUnsafe<
    Array<{
      id: string;
      assignee_name: string | null;
      assigned_role: string | null;
      verification_status: string | null;
      proof_submitted_at: string | Date | null;
      proof_submitted_by_id: string | null;
      proof_submitted_by_name: string | null;
      proof_note: string | null;
      verified_by_id: string | null;
      verified_by_name: string | null;
      verified_at: string | Date | null;
      rejection_reason: string | null;
      proof_count: number | bigint;
    }>
  >(
    `SELECT t."id", t."assignee_name", t."assigned_role", t."verification_status",
            t."proof_submitted_at", t."proof_submitted_by_id", t."proof_submitted_by_name",
            t."proof_note", t."verified_by_id", t."verified_by_name", t."verified_at",
            t."rejection_reason",
            (SELECT COUNT(*) FROM "task_proofs" p WHERE p."task_id" = t."id") AS "proof_count"
     FROM "Task" t
     WHERE t."id" IN (${placeholders})`,
    ...taskIds
  );

  for (const r of rows) {
    const vStatus = (r.verification_status ?? 'none') as TaskExtraMeta['verificationStatus'];
    map.set(r.id, {
      assigneeName: r.assignee_name ?? null,
      assignedRole: r.assigned_role ? r.assigned_role.toLowerCase() : null,
      verificationStatus: vStatus,
      proofSubmittedAt: toIso(r.proof_submitted_at),
      proofSubmittedById: r.proof_submitted_by_id ?? null,
      proofSubmittedByName: r.proof_submitted_by_name ?? null,
      proofNote: r.proof_note ?? null,
      verifiedById: r.verified_by_id ?? null,
      verifiedByName: r.verified_by_name ?? null,
      verifiedAt: toIso(r.verified_at),
      rejectionReason: r.rejection_reason ?? null,
      hasProof: Number(r.proof_count ?? 0) > 0,
    });
  }
  return map;
}

export async function persistTaskAssigneeMeta(
  taskId: string,
  assigneeId: string | null,
  assigneeName: string | null,
  assignedRole: string | null,
  db: TaskDbExecutor = prisma
): Promise<void> {
  await ensureTaskAssigneeColumns();
  const normalizedRole = assignedRole ? toLowerRole(assignedRole) : null;
  const nowIso = new Date().toISOString();
  await db.$executeRaw`
    UPDATE "Task"
    SET "assigneeId" = ${assigneeId},
        "assignee_name" = ${assigneeName},
        "assigned_role" = ${normalizedRole},
        "updatedAt" = ${nowIso}
    WHERE "id" = ${taskId}
  `;
}

export async function insertTaskProofAndMarkPending(
  input: {
    taskId: string;
    mimeType: string;
    imageData: string;
    submittedById: string;
    submittedByName: string;
    note: string | null;
    now: Date;
  },
  db: TaskDbExecutor = prisma
): Promise<{ proofId: string }> {
  await ensureTaskAssigneeColumns();
  const proofId = `prf_${crypto.randomUUID().slice(0, 16)}`;
  const nowIso = input.now.toISOString();

  await db.$executeRaw`
    INSERT INTO "task_proofs" (
      "id", "task_id", "mime_type", "image_data",
      "submitted_by_id", "submitted_by_name", "created_at"
    ) VALUES (
      ${proofId}, ${input.taskId}, ${input.mimeType}, ${input.imageData},
      ${input.submittedById}, ${input.submittedByName}, ${nowIso}
    )
  `;

  await db.$executeRaw`
    UPDATE "Task"
    SET "status" = 'PENDING_VERIFICATION',
        "verification_status" = 'pending',
        "proof_submitted_at" = ${nowIso},
        "proof_submitted_by_id" = ${input.submittedById},
        "proof_submitted_by_name" = ${input.submittedByName},
        "proof_note" = ${input.note},
        "rejection_reason" = NULL,
        "updatedAt" = ${nowIso}
    WHERE "id" = ${input.taskId}
  `;

  return { proofId };
}

export async function getLatestTaskProof(
  taskId: string,
  db: TaskDbExecutor = prisma
): Promise<TaskProofRow | null> {
  await ensureTaskAssigneeColumns();
  const rows = await db.$queryRawUnsafe<
    Array<{
      id: string;
      task_id: string;
      mime_type: string;
      image_data: string;
      submitted_by_id: string;
      submitted_by_name: string;
      created_at: string | Date;
    }>
  >(
    `SELECT "id", "task_id", "mime_type", "image_data", "submitted_by_id", "submitted_by_name", "created_at"
     FROM "task_proofs"
     WHERE "task_id" = ?
     ORDER BY "created_at" DESC
     LIMIT 1`,
    taskId
  );
  if (!rows[0]) return null;
  const r = rows[0];
  return {
    id: r.id,
    taskId: r.task_id,
    mimeType: r.mime_type,
    imageData: r.image_data,
    submittedById: r.submitted_by_id,
    submittedByName: r.submitted_by_name,
    createdAt: toIso(r.created_at) ?? new Date().toISOString(),
  };
}

export async function applyTaskVerificationDecision(
  input: {
    taskId: string;
    decision: 'approve' | 'reject';
    verifierId: string;
    verifierName: string;
    reason?: string | null;
    now: Date;
  },
  db: TaskDbExecutor = prisma
): Promise<void> {
  await ensureTaskAssigneeColumns();
  const nowIso = input.now.toISOString();

  if (input.decision === 'approve') {
    await db.$executeRaw`
      UPDATE "Task"
      SET "status" = 'DONE',
          "verification_status" = 'approved',
          "verified_by_id" = ${input.verifierId},
          "verified_by_name" = ${input.verifierName},
          "verified_at" = ${nowIso},
          "rejection_reason" = NULL,
          "completedAt" = ${nowIso},
          "completedBy" = ${input.verifierId},
          "updatedAt" = ${nowIso}
      WHERE "id" = ${input.taskId}
    `;
  } else {
    await db.$executeRaw`
      UPDATE "Task"
      SET "status" = 'IN_PROGRESS',
          "verification_status" = 'rejected',
          "verified_by_id" = ${input.verifierId},
          "verified_by_name" = ${input.verifierName},
          "verified_at" = ${nowIso},
          "rejection_reason" = ${input.reason ?? 'Proof rejected by Zone Lead'},
          "completedAt" = NULL,
          "completedBy" = NULL,
          "updatedAt" = ${nowIso}
      WHERE "id" = ${input.taskId}
    `;
  }
}
