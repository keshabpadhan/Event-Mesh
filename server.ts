import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { createServer as createViteServer } from 'vite';
import { createApiApp } from './src/server/app';
import { prisma } from './src/lib/db';
import { seedDatabase } from './prisma/seed';
import { startScheduler } from './src/lib/scheduler';
import { ensureQrsSchema } from './src/lib/qrsDb';
import { initSqlitePragmas } from './src/lib/db';
import { logStructured } from './src/lib/logger';

async function bootstrapDatabase(): Promise<void> {
  const dbFile = path.resolve(process.cwd(), 'prisma', 'dev.db');
  if (!process.env.DATABASE_URL) {
    process.env.DATABASE_URL = `file:${dbFile}`;
  }
  const dbEnv = { ...process.env, DATABASE_URL: process.env.DATABASE_URL };

  if (!fs.existsSync(dbFile)) {
    try {
      execSync('npx prisma db push --skip-generate', { stdio: 'inherit', env: dbEnv });
    } catch (err) {
      logStructured('error', 'db.push_failed', {
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }
  try {
    await prisma.waitlistEntry.count();
    await prisma.sandboxPulse.count();
    await seedDatabase(prisma);
  } catch {
    execSync('npx prisma db push --skip-generate', { stdio: 'inherit', env: dbEnv });
    await seedDatabase(prisma);
  }
}

async function main() {
  await bootstrapDatabase();
  await initSqlitePragmas();
  await ensureQrsSchema();
  startScheduler();

  const app = createApiApp();
  const isProd = process.env.NODE_ENV === 'production';
  const port = Number(process.env.PORT ?? 3000);

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: express.Request, res: express.Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    logStructured('info', 'server.started', {
      port,
      mode: isProd ? 'production' : 'development',
    });
  });
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
