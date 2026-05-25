import express, { Request, Response } from 'express';
import cors from 'cors';
import { errorMiddleware } from './http/errorMiddleware';
import { auditMiddleware } from './http/audit';
import { authRouter } from './routes/auth';
import { usersRouter } from './routes/users';
import { clientsRouter } from './routes/clients';
import { engagementsRouter } from './routes/engagements';
import { timeEntriesRouter } from './routes/timeEntries';
import { reportsRouter } from './routes/reports';
import { auditRouter } from './routes/audit';
import { dashboardRouter } from './routes/dashboard';

export function buildApp() {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: '1mb' }));

  app.get('/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok' });
  });

  app.use('/api/v1', auditMiddleware);
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/users', usersRouter);
  app.use('/api/v1/clients', clientsRouter);
  app.use('/api/v1/engagements', engagementsRouter);
  app.use('/api/v1/time-entries', timeEntriesRouter);
  app.use('/api/v1/reports', reportsRouter);
  app.use('/api/v1/audit', auditRouter);
  app.use('/api/v1/dashboard', dashboardRouter);

  app.use((_req, res) => {
    res.status(404).json({ error: { code: 'not_found', message: 'Route not found' } });
  });

  app.use(errorMiddleware);
  return app;
}
