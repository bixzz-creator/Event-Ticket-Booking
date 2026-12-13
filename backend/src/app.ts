import cors from 'cors';
import express, { Request, Response } from 'express';
import authRoutes from './routes/authRoutes';
import bookingRoutes from './routes/bookingRoutes';
import checkoutRoutes from './routes/checkoutRoutes';
import discoveryRoutes from './routes/discoveryRoutes';
import eventRoutes from './routes/eventRoutes';
import meRoutes from './routes/meRoutes';
import notificationRoutes from './routes/notificationRoutes';
import adminAnalyticsRoutes from './routes/adminAnalyticsRoutes';
import reviewRoutes, { adminReviewRouter } from './routes/reviewRoutes';
import supportRoutes, { adminSupportRouter } from './routes/supportRoutes';
import ticketRoutes from './routes/ticketRoutes';

function createCorsMiddleware() {
  const raw = process.env.CORS_ORIGIN?.trim();
  if (!raw) {
    // Local development and automated tests: permissive CORS.
    // Production must set CORS_ORIGIN to the Netlify site origin(s).
    return cors();
  }

  const allowedOrigins = raw
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
  });
}

export function createApp() {
  const app = express();

  app.use(createCorsMiddleware());
  app.use(express.json());

  app.get('/api/health', (_req: Request, res: Response) => {
    res.status(200).json({ status: 'ok' });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/discovery', discoveryRoutes);
  app.use('/api/events', eventRoutes);
  app.use('/api/bookings', bookingRoutes);
  app.use('/api/checkout', checkoutRoutes);
  app.use('/api/tickets', ticketRoutes);
  app.use('/api/admin/tickets', ticketRoutes);
  app.use('/api/reviews', reviewRoutes);
  app.use('/api/admin', adminAnalyticsRoutes);
  app.use('/api/admin/reviews', adminReviewRouter);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/support', supportRoutes);
  app.use('/api/admin/support', adminSupportRouter);
  app.use('/api/me', meRoutes);

  return app;
}

export const app = createApp();
