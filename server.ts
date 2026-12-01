import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';
import { createServer as createViteServer } from 'vite';

const serverDir = path.dirname(fileURLToPath(import.meta.url));
const isInSrcDir = serverDir.endsWith('src') || serverDir.endsWith('src\\');

const createApiAppMod = await import(
  path.join(serverDir, isInSrcDir ? 'server/app.ts' : 'src/server/app.ts')
);
const createApiApp: () => express.Application = createApiAppMod.createApiApp;

const { prisma } = await import(
  path.join(serverDir, isInSrcDir ? 'lib/db.ts' : 'src/lib/db.ts')
);
const { seedDatabase } = await import(
  path.join(serverDir, isInSrcDir ? '../prisma/seed.ts' : 'prisma/seed.ts')
);
const { startScheduler } = await import(
  path.join(serverDir, isInSrcDir ? 'lib/scheduler.ts' : 'src/lib/scheduler.ts')
);
const { logStructured } = await import(
  path.join(serverDir, isInSrcDir ? 'lib/logger.ts' : 'src/lib/logger.ts')
);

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
