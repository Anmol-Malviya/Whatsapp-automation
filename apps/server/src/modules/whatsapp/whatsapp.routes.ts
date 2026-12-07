import { Router } from 'express';
import { UserRole } from '@adhritverse/types';
import { authenticate, authorize } from '../../middleware/auth';
import { sendSuccess } from '../../utils/apiResponse';
import { WhatsAppConnectionLogModel, WhatsAppSessionModel } from './whatsapp.model';
import { whatsappService } from './whatsapp.service';

const router = Router();

router.use(authenticate);

router.get('/status', async (_req, res) => {
  const session = await WhatsAppSessionModel.findOne({ sessionId: 'adhritverse-primary' });
  const live = whatsappService.getState();
  sendSuccess(res, {
    ...live,
    phoneNumber: session?.phoneNumber,
    displayName: session?.displayName,
    lastConnectedAt: session?.lastConnectedAt,
    lastMessageReceivedAt: session?.lastMessageReceivedAt,
    lastError: session?.lastError,
  });
});

router.post('/connect', authorize(UserRole.ADMIN, UserRole.MANAGER), async (_req, res) => {
  void whatsappService.connect();
  sendSuccess(res, { message: 'WhatsApp connection initialized' });
});

router.post('/reconnect', authorize(UserRole.ADMIN, UserRole.MANAGER), async (_req, res) => {
  await whatsappService.disconnect();
  void whatsappService.connect();
  sendSuccess(res, { message: 'WhatsApp reconnection initiated' });
});

router.post('/disconnect', authorize(UserRole.ADMIN, UserRole.MANAGER), async (_req, res) => {
  await whatsappService.disconnect();
  sendSuccess(res, { message: 'WhatsApp disconnected' });
});

router.get('/logs', async (_req, res) => {
  const logs = await WhatsAppConnectionLogModel.find()
    .sort({ createdAt: -1 })
    .limit(50);
  sendSuccess(res, logs);
});

export const whatsappRouter = router;
