import { Router } from 'express';
import { getDatabaseHealth } from '../../config/database';
import { env } from '../../config/env';
import { isRedisReady } from '../../config/redis';
import { authenticate } from '../../middleware/auth';
import { sendSuccess } from '../../utils/apiResponse';
import { ensureQdrantCollection } from '../rag/rag.service';
import { whatsappService } from '../whatsapp/whatsapp.service';

const router = Router();

router.get('/health', async (_req, res) => {
  const db = getDatabaseHealth();
  const qdrantOk = await ensureQdrantCollection();
  const wa = whatsappService.getState();

  sendSuccess(res, {
    status: db.readyState === 1 ? 'healthy' : 'degraded',
    uptimeSeconds: Math.floor(process.uptime()),
    services: {
      mongodb: db.status,
      redis: isRedisReady() ? 'connected' : 'disconnected',
      qdrant: qdrantOk ? 'connected' : 'unavailable',
      whatsapp: wa.state,
      groqConfigured: Boolean(env.GROQ_API_KEY),
    },
  });
});

router.get('/logs', authenticate, async (_req, res) => {
  sendSuccess(res, {
    message: 'Structured Pino logs are emitted to stdout in JSON/pretty format.',
  });
});

export const systemRouter = router;
