import { Router } from 'express';
import { createQuotationSchema } from '@adhritverse/shared';
import { QuotationStatus, UserRole } from '@adhritverse/types';
import { authenticate, authorize } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { sendError, sendSuccess } from '../../utils/apiResponse';
import { ConversationModel } from '../conversations/conversation.model';
import { whatsappService } from '../whatsapp/whatsapp.service';
import { QuotationModel } from './service.model';

const router = Router();
router.use(authenticate);

router.get('/', async (_req, res) => {
  const quotations = await QuotationModel.find().sort({ createdAt: -1 });
  sendSuccess(res, quotations);
});

router.post('/', validateBody(createQuotationSchema), async (req, res) => {
  const quotation = await QuotationModel.create(req.body);
  sendSuccess(res, quotation, 201);
});

router.patch('/:id', async (req, res) => {
  const quotation = await QuotationModel.findByIdAndUpdate(
    req.params.id,
    { $set: req.body },
    { new: true }
  );
  if (!quotation) {
    sendError(res, 'NOT_FOUND', 'Quotation not found', 404);
    return;
  }
  sendSuccess(res, quotation);
});

router.post('/:id/approve', authorize(UserRole.ADMIN, UserRole.MANAGER), async (req, res) => {
  const quotation = await QuotationModel.findByIdAndUpdate(
    req.params.id,
    {
      $set: {
        status: QuotationStatus.APPROVED,
        approvedBy: req.user!.email,
        approvedAt: new Date(),
      },
    },
    { new: true }
  );
  if (!quotation) {
    sendError(res, 'NOT_FOUND', 'Quotation not found', 404);
    return;
  }
  sendSuccess(res, quotation);
});

router.post('/:id/send', authorize(UserRole.ADMIN, UserRole.MANAGER), async (req, res) => {
  const quotation = await QuotationModel.findById(req.params.id);
  if (!quotation) {
    sendError(res, 'NOT_FOUND', 'Quotation not found', 404);
    return;
  }
  if (quotation.status !== QuotationStatus.APPROVED) {
    sendError(res, 'NOT_APPROVED', 'Only approved quotations can be sent', 400);
    return;
  }
  if (quotation.conversationId) {
    const conv = await ConversationModel.findById(quotation.conversationId);
    if (conv) {
      const msg = `*Quotation: ${quotation.title}*\n\n${quotation.scopeSummary}\n\nEstimated Investment: ${quotation.currency} ${quotation.estimatedAmount ?? 'TBD'}`;
      await whatsappService.sendTextMessage(conv.customerJid, msg);
    }
  }
  quotation.status = QuotationStatus.SENT;
  quotation.sentAt = new Date();
  await quotation.save();
  sendSuccess(res, quotation);
});

export const quotationRouter = router;
