import http from 'http';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import jwt from 'jsonwebtoken';
import { Server as SocketIOServer } from 'socket.io';
import { connectDatabase } from './config/database';
import { env } from './config/env';
import { logger } from './config/logger';
import { closeRedis, getRedisClient } from './config/redis';
import { aiRouter } from './modules/ai/ai.routes';
import { appointmentRouter } from './modules/appointments/appointment.routes';
import { setAppointmentSocketIO } from './modules/appointments/appointment.service';
import { analyticsRouter } from './modules/analytics/analytics.routes';
import { authRouter } from './modules/auth/auth.routes';
import { ensureDefaultAdmin } from './modules/auth/auth.service';
import { UserModel } from './modules/auth/user.model';
import { conversationRouter } from './modules/conversations/conversation.routes';
import {
  handleIncomingWhatsAppMessage,
  setOrchestratorSocketIO,
} from './modules/conversations/orchestrator.service';
import { crmRouter } from './modules/crm/crm.routes';
import { knowledgeRouter } from './modules/rag/knowledge.routes';
import { seedVerifiedCompanyKnowledge } from './modules/rag/companyKnowledge.seed';
import { ragRouter } from './modules/rag/rag.routes';
import { quotationRouter } from './modules/services/quotation.routes';
import { serviceRouter } from './modules/services/service.routes';
import { systemRouter } from './modules/system/system.routes';
import { whatsappRouter } from './modules/whatsapp/whatsapp.routes';
import { whatsappService } from './modules/whatsapp/whatsapp.service';

async function bootstrap() {
  await connectDatabase();
  await ensureDefaultAdmin();
  await seedVerifiedCompanyKnowledge();
  getRedisClient();

  const app = express();
  const server = http.createServer(app);

  const io = new SocketIOServer(server, {
    cors: {
      origin: env.FRONTEND_URL,
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token as string | undefined;
    if (!token) {
      next(new Error('Unauthorized'));
      return;
    }
    try {
      const decoded = jwt.verify(token, env.JWT_SECRET) as { userId?: string; tenantId?: string };
      if (!decoded.userId || !decoded.tenantId) {
        next(new Error('Invalid token claims'));
        return;
      }
      const user = await UserModel.findById(decoded.userId).select('isActive role tenantId email');
      if (!user || !user.isActive || user.tenantId !== decoded.tenantId) {
        next(new Error('Forbidden'));
        return;
      }
      socket.data.user = {
        userId: user._id.toString(),
        email: user.email,
        role: user.role,
        tenantId: user.tenantId,
      };
      next();
    } catch {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    const tenantId = socket.data.user?.tenantId;
    if (tenantId) {
      void socket.join(`tenant:${tenantId}`);
    }
  });

  whatsappService.setSocketIO(io);
  whatsappService.setIncomingMessageHandler(handleIncomingWhatsAppMessage);
  setOrchestratorSocketIO(io);
  setAppointmentSocketIO(io);

  app.use(helmet());
  app.use(cors({ origin: env.FRONTEND_URL, credentials: true }));
  app.use(express.json({ limit: '5mb' }));
  app.use(
    rateLimit({
      windowMs: 60 * 1000,
      max: 200,
      standardHeaders: true,
      legacyHeaders: false,
    })
  );

  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/whatsapp', whatsappRouter);
  app.use('/api/v1/conversations', conversationRouter);
  app.use('/api/v1/knowledge', knowledgeRouter);
  app.use('/api/v1/rag', ragRouter);
  app.use('/api/v1/ai', aiRouter);
  app.use('/api/v1/services', serviceRouter);
  app.use('/api/v1/leads', crmRouter);
  app.use('/api/v1/quotations', quotationRouter);
  app.use('/api/v1/analytics', analyticsRouter);
  app.use('/api/v1/appointments', appointmentRouter);
  app.use('/api/v1/system', systemRouter);

  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    logger.error({ err }, 'Unhandled server error');
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Internal server error' },
    });
  });

  server.listen(env.PORT, () => {
    logger.info(`Adhritverse AI Server listening on port ${env.PORT}`);
  });

  const shutdown = async () => {
    logger.info('Shutting down gracefully...');
    server.close();
    await closeRedis();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  logger.fatal({ err }, 'Failed to start server');
  process.exit(1);
});
