import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import swaggerUi from 'swagger-ui-express';
import { v4 as uuidv4 } from 'uuid';
import { corsOrigins } from './config/env';
import { prisma } from './config/prisma';
import { openApiSpec } from './config/swagger';
import { apiRateLimiter } from './middleware/rateLimiter';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import authRoutes from './modules/auth/auth.routes';
import orgRoutes from './modules/org/org.routes';
import inventoryRoutes from './modules/inventory/inventory.routes';
import incidentsRoutes from './modules/incidents/incidents.routes';
import maintenanceRoutes from './modules/maintenance/maintenance.routes';
import requestsRoutes from './modules/requests/requests.routes';
import procurementRoutes from './modules/procurement/procurement.routes';
import grnRoutes from './modules/goodsReceipts/grn.routes';
import financeRoutes from './modules/finance/finance.routes';
import dashboardsRoutes from './modules/dashboards/dashboards.routes';
import reportsRoutes from './modules/reports/reports.routes';
import notificationsRoutes from './modules/notifications/notifications.routes';
import attachmentsRoutes from './modules/attachments/attachments.routes';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || corsOrigins.includes(origin)) callback(null, true);
        else callback(new Error('Not allowed by CORS policy'));
      },
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());

  app.use((req, res, next) => {
    const id = req.header('X-Request-Id') || uuidv4();
    req.requestId = id;
    res.setHeader('X-Request-Id', id);
    next();
  });

  app.use('/api/v1', apiRateLimiter);

  app.get('/api/v1/health', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({ status: 'ok', database: 'connected', timestamp: new Date().toISOString() });
    } catch {
      res.status(503).json({ status: 'degraded', database: 'disconnected', timestamp: new Date().toISOString() });
    }
  });

  app.get('/api/v1/docs.json', (_req, res) => res.json(openApiSpec));
  app.use('/api/v1/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));

  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1', orgRoutes);
  app.use('/api/v1', inventoryRoutes);
  app.use('/api/v1/incidents', incidentsRoutes);
  app.use('/api/v1/maintenance', maintenanceRoutes);
  app.use('/api/v1/requests', requestsRoutes);
  app.use('/api/v1', procurementRoutes);
  app.use('/api/v1/goods-receipts', grnRoutes);
  app.use('/api/v1', financeRoutes);
  app.use('/api/v1/dashboards', dashboardsRoutes);
  app.use('/api/v1/reports', reportsRoutes);
  app.use('/api/v1/notifications', notificationsRoutes);
  app.use('/api/v1/attachments', attachmentsRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
