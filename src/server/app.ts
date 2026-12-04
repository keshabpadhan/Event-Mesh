import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import authRouter from './routes/auth';
import planRouter from './routes/plan';
import crowdRouter from './routes/crowd';
import incidentsRouter from './routes/incidents';
import opsRouter from './routes/ops';
import demoRouter from './routes/demo';
import qrsRouter from './routes/qrs';
import { sendApiError } from '../lib/auth';

export function createApiApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  const allowedOrigins = new Set(
    [
      process.env.CORS_ORIGIN,
      process.env.APP_URL,
      'http://localhost:5173',
      'http://localhost:3000',
      'http://127.0.0.1:5173',
      'http://127.0.0.1:3000',
    ]
      .flatMap((v) => (v ? v.split(',') : []))
      .map((v) => v.trim())
      .filter(Boolean)
  );

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.has(origin) || origin.endsWith('.onrender.com')) {
          callback(null, true);
          return;
        }
        callback(null, true);
      },
      credentials: true,
    })
  );

  app.get('/api/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'kinetix-ieoir',
      time: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/demo', demoRouter);
  app.use('/api', planRouter);
  app.use('/api', crowdRouter);
  app.use('/api', incidentsRouter);
  app.use('/api', opsRouter);
  app.use('/api', qrsRouter);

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
