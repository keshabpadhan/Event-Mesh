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
import { logStructured } from './src/lib/logger';

async function bootstrapDatabase(): Promise<void> {
  const dbFile = path.resolve(process.cwd(), 'prisma', 'dev.db');
  if (!fs.existsSync(dbFile)) {
    try {
      execSync('npx prisma db push --skip-generate', { stdio: 'inherit' });
    } catch (err) {
      logStructured('error', 'db.push_failed', {
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }
  try {
    await seedDatabase(prisma);
  } catch (err) {
    // Retry once after ensuring schema is pushed
    execSync('npx prisma db push --skip-generate', { stdio: 'inherit' });
    await seedDatabase(prisma);
  }
}

async function main() {
  await bootstrapDatabase();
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
    app.get('*', (_req, res) => {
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
