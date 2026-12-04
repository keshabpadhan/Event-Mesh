import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import authRouter from './routes/auth';
import planRouter from './routes/plan';
import crowdRouter from './routes/crowd';
import incidentsRouter from './routes/incidents';
import opsRouter from './routes/ops';
import { sendApiError } from '../lib/auth';
import fs from 'fs';
import path from 'path';

// Ensure task-proof upload directory exists
const uploadsDir = path.resolve(process.cwd(), 'public', 'uploads', 'tasks');
fs.mkdirSync(uploadsDir, { recursive: true });

export function createApiApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(
    cors({
      origin: process.env.CORS_ORIGIN || 'http://localhost:5173',
      credentials: true,
    })
  );

  // Serve task proof photos
  app.use('/uploads/tasks', express.static(uploadsDir));

  app.get('/api/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'kinetix-ieoir',
      time: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authRouter);
  app.use('/api', planRouter);
  app.use('/api', crowdRouter);
  app.use('/api', incidentsRouter);
  app.use('/api', opsRouter);

  // Return JSON 404 for unknown API routes
  app.use('/api', (_req, res) => {
    return sendApiError(res, 404, 'NOT_FOUND', 'API endpoint not found.');
  });

  // Global error handler
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const message = err instanceof Error ? err.message : 'Internal server error';
    return sendApiError(res, 500, 'INTERNAL_ERROR', message);
  });

  return app;
}
