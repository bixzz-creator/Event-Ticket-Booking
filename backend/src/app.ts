import cors from 'cors';
import express, { Request, Response } from 'express';
import authRoutes from './routes/authRoutes';

export function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json());

  app.get('/api/health', (_req: Request, res: Response) => {
    res.status(200).json({ status: 'ok' });
  });

  app.use('/api/auth', authRoutes);

  return app;
}

export const app = createApp();
