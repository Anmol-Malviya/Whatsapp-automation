import { Router } from 'express';
import { conversationModeSchema, manualReplySchema } from '@adhritverse/shared';
import { MessageDirection, MessageSenderType, MessageState } from '@adhritverse/types';
import { authenticate } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { sendError, sendSuccess } from '../../utils/apiResponse';
import { whatsappService } from '../whatsapp/whatsapp.service';
import { ConversationModel, MessageModel } from './conversation.model';

const router = Router();
router.use(authenticate);

router.get('/', async (req, res) => {
  const { search, unreadOnly, mode } = req.query;
  const filter: Record<string, unknown> = {};
  if (unreadOnly === 'true') filter.unreadCount = { $gt: 0 };
  if (mode) filter.automationMode = mode;
  if (search) {
    filter.$or = [
      { customerName: { $regex: String(search), $options: 'i' } },
      { customerPhone: { $regex: String(search), $options: 'i' } },
    ];
  }
  const conversations = await ConversationModel.find(filter).sort({ lastMessageAt: -1 });
  sendSuccess(res, conversations);
});

router.get('/:id', async (req, res) => {
  const conv = await ConversationModel.findById(req.params.id);
  if (!conv) {
    sendError(res, 'NOT_FOUND', 'Conversation not found', 404);
    return;
  }
  conv.unreadCount = 0;
  await conv.save();
  sendSuccess(res, conv);
});

router.get('/:id/messages', async (req, res) => {
  const messages = await MessageModel.find({ conversationId: req.params.id })
    .sort({ createdAt: 1 })
    .limit(200);
  sendSuccess(res, messages);
});

router.post('/:id/reply', validateBody(manualReplySchema), async (req, res) => {
  const conv = await ConversationModel.findById(req.params.id);
  if (!conv) {
    sendError(res, 'NOT_FOUND', 'Conversation not found', 404);
    return;
  }

  const sentId = await whatsappService.sendTextMessage(conv.customerJid, req.body.content);
  const msg = await MessageModel.create({
    conversationId: conv._id,
    waMessageId: sentId,
    direction: MessageDirection.OUTBOUND,
    senderType: MessageSenderType.HUMAN,
    messageType: 'text',
    content: req.body.content,
    state: MessageState.SENT,
  });

  conv.version += 1;
  conv.lastMessagePreview = req.body.content.slice(0, 120);
  conv.lastMessageAt = new Date();
  await conv.save();

  sendSuccess(res, msg, 201);
});

router.patch('/:id/mode', validateBody(conversationModeSchema), async (req, res) => {
  const conv = await ConversationModel.findByIdAndUpdate(
    req.params.id,
    { $set: { automationMode: req.body.mode }, $inc: { version: 1 } },
    { new: true }
  );
  if (!conv) {
    sendError(res, 'NOT_FOUND', 'Conversation not found', 404);
    return;
  }
  sendSuccess(res, conv);
});

router.patch('/:id/status', async (req, res) => {
  const conv = await ConversationModel.findByIdAndUpdate(
    req.params.id,
    { $set: { status: req.body.status } },
    { new: true }
  );
  if (!conv) {
    sendError(res, 'NOT_FOUND', 'Conversation not found', 404);
    return;
  }
  sendSuccess(res, conv);
});

router.post('/:id/assign', async (req, res) => {
  const conv = await ConversationModel.findByIdAndUpdate(
    req.params.id,
    { $set: { assignedTo: req.body.assignedTo } },
    { new: true }
  );
  if (!conv) {
    sendError(res, 'NOT_FOUND', 'Conversation not found', 404);
    return;
  }
  sendSuccess(res, conv);
});

export const conversationRouter = router;
