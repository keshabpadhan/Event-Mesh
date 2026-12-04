import { PrismaClient } from '@prisma/client';
import path from 'path';

const defaultDbPath = path.resolve(process.cwd(), 'prisma', 'dev.db');
if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = `file:${defaultDbPath}`;
}

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

export const prisma: PrismaClient =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

let pragmasReady = false;

export async function initSqlitePragmas(): Promise<void> {
  if (pragmasReady) return;
  try {
    await prisma.$queryRawUnsafe('PRAGMA journal_mode = WAL;');
    await prisma.$queryRawUnsafe('PRAGMA busy_timeout = 5000;');
    await prisma.$queryRawUnsafe('PRAGMA foreign_keys = ON;');
    pragmasReady = true;
  } catch {
    // Ignore when database engine is non-SQLite or during cold initialization
  }
}
