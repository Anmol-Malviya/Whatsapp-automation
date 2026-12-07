import crypto from 'crypto';
import { WAMessage } from '@whiskeysockets/baileys';
import { Server as SocketIOServer } from 'socket.io';
import {
  AutomationMode,
  MessageDirection,
  MessageSenderType,
  MessageState,
} from '@adhritverse/types';
import { logger } from '../../config/logger';
import { generateStructuredResponse, getOrCreateAISettings } from '../ai/groq.service';
import { validateAIResponse } from '../ai/responseValidator';
import { classifyBusinessScope } from '../ai/scopeGuard.service';
import { tryHandleAppointmentConversation } from '../appointments/bookingConversation.service';
import { CustomerMemoryModel } from '../ai/ai.model';
import { LeadModel } from '../crm/crm.model';
import { hybridRetrieve } from '../rag/rag.service';
import { formatApprovedPricingContext } from '../services/pricing.service';
import { whatsappService } from '../whatsapp/whatsapp.service';
import { ConversationModel, MessageModel, ProcessedMessageModel } from './conversation.model';

let ioInstance: SocketIOServer | null = null;

export function setOrchestratorSocketIO(io: SocketIOServer): void {
  ioInstance = io;
}

function extractTextFromWAMessage(msg: WAMessage): { text: string; type: string } {
  const m = msg.message;
  if (!m) return { text: '', type: 'unsupported' };
  if (m.conversation) return { text: m.conversation, type: 'text' };
  if (m.extendedTextMessage?.text) return { text: m.extendedTextMessage.text, type: 'text' };
  if (m.imageMessage?.caption) return { text: m.imageMessage.caption, type: 'image' };
  if (m.documentMessage) return { text: '[Document received]', type: 'document' };
  if (m.audioMessage) return { text: '[Audio message received]', type: 'audio' };
  return { text: '[Unsupported message type]', type: 'unsupported' };
}

const activeConversationLocks = new Set<string>();

export async function handleIncomingWhatsAppMessage(msg: WAMessage): Promise<void> {
  const traceId = crypto.randomUUID();
  const waMessageId = msg.key.id;
  const remoteJid = msg.key.remoteJid;
  if (!waMessageId || !remoteJid) return;

  logger.info({ traceId, waMessageId, stage: 'WHATSAPP_EVENT_RECEIVED' }, 'Message trace');

  if (activeConversationLocks.has(remoteJid)) {
    logger.warn({ traceId, remoteJid }, 'Conversation locked; skipping concurrent processing');
    return;
  }
  activeConversationLocks.add(remoteJid);

  try {
    // Idempotency check
    try {
      await ProcessedMessageModel.create({ waMessageId });
    } catch {
      logger.debug({ traceId, waMessageId, stage: 'DUPLICATE_CHECK_COMPLETED' }, 'Duplicate WhatsApp message ignored');
      return;
    }

  const { text, type } = extractTextFromWAMessage(msg);
  if (!text) return;

  const phone = remoteJid.split('@')[0];
  const pushName = msg.pushName || undefined;

  let conversation = await ConversationModel.findOne({ customerJid: remoteJid });
  if (!conversation) {
    conversation = await ConversationModel.create({
      customerJid: remoteJid,
      customerPhone: phone,
      customerName: pushName,
      automationMode: AutomationMode.AUTO,
      unreadCount: 1,
      lastMessagePreview: text.slice(0, 120),
      lastMessageAt: new Date(),
    });
  } else {
    conversation.version += 1;
    conversation.unreadCount += 1;
    conversation.lastMessagePreview = text.slice(0, 120);
    conversation.lastMessageAt = new Date();
    if (pushName && !conversation.customerName) conversation.customerName = pushName;
    await conversation.save();
  }

  const inboundMsg = await MessageModel.create({
    conversationId: conversation._id,
    waMessageId,
    direction: MessageDirection.INBOUND,
    senderType: MessageSenderType.CUSTOMER,
    messageType: type,
    content: text,
    state: MessageState.RECEIVED,
  });

  ioInstance?.emit('message:new', {
    conversationId: conversation._id.toString(),
    message: inboundMsg,
  });

  const aiSettings = await getOrCreateAISettings();
  if (!aiSettings.globalAutomationEnabled || conversation.automationMode === AutomationMode.HUMAN) {
    return;
  }

  const expectedVersion = conversation.version;

  // Load recent context + memory + RAG
  const recentDocs = await MessageModel.find({ conversationId: conversation._id })
    .sort({ createdAt: -1 })
    .limit(aiSettings.contextWindowSize);

  const recentMessages = recentDocs
    .reverse()
    .slice(0, -1)
    .map((m) => ({
      role: (m.senderType === MessageSenderType.CUSTOMER ? 'user' : 'assistant') as
        | 'user'
        | 'assistant',
      content: m.content,
    }));

  if (type === 'unsupported') {
    const unsupportedReply =
      'Sorry, I can currently only process text messages. Please send your query in text so I can help you.';
    const sentId = await whatsappService.sendTextMessage(conversation.customerJid, unsupportedReply);
    const outMsg = await MessageModel.create({
      conversationId: conversation._id,
      waMessageId: sentId,
      direction: MessageDirection.OUTBOUND,
      senderType: MessageSenderType.AI,
      messageType: 'text',
      content: unsupportedReply,
      state: MessageState.SENT,
      aiMetadata: { intent: 'unsupported_media', model: 'policy-engine' },
    });
    ioInstance?.emit('message:new', { conversationId: conversation._id.toString(), message: outMsg });
    return;
  }

  const bookingReply = await tryHandleAppointmentConversation({
    conversationId: conversation._id.toString(),
    customerPhone: conversation.customerPhone,
    customerName: conversation.customerName,
    message: text,
  });

  if (bookingReply) {
    const sentId = await whatsappService.sendTextMessage(conversation.customerJid, bookingReply);
    const outMsg = await MessageModel.create({
      conversationId: conversation._id,
      waMessageId: sentId,
      direction: MessageDirection.OUTBOUND,
      senderType: MessageSenderType.AI,
      messageType: 'text',
      content: bookingReply,
      state: MessageState.SENT,
      aiMetadata: { intent: 'appointment_booking', model: 'booking-engine' },
    });
    conversation.lastMessagePreview = bookingReply.slice(0, 120);
    conversation.lastMessageAt = new Date();
    await conversation.save();
    ioInstance?.emit('message:new', { conversationId: conversation._id.toString(), message: outMsg });
    return;
  }

  const scope = classifyBusinessScope(text, recentMessages);
  logger.info({ traceId, outcome: scope.outcome, reason: scope.reason, stage: 'SCOPE_CHECKED' }, 'Scope guard');

  if (scope.outcome === 'OUT_OF_SCOPE' && scope.redirectMessage) {
    const sentId = await whatsappService.sendTextMessage(conversation.customerJid, scope.redirectMessage);
    const outMsg = await MessageModel.create({
      conversationId: conversation._id,
      waMessageId: sentId,
      direction: MessageDirection.OUTBOUND,
      senderType: MessageSenderType.AI,
      messageType: 'text',
      content: scope.redirectMessage,
      state: MessageState.SENT,
      aiMetadata: { intent: 'out_of_scope', model: 'scope-guard' },
    });
    ioInstance?.emit('message:new', { conversationId: conversation._id.toString(), message: outMsg });
    return;
  }

  if (scope.outcome === 'UNCERTAIN' && scope.clarificationMessage) {
    const sentId = await whatsappService.sendTextMessage(conversation.customerJid, scope.clarificationMessage);
    const outMsg = await MessageModel.create({
      conversationId: conversation._id,
      waMessageId: sentId,
      direction: MessageDirection.OUTBOUND,
      senderType: MessageSenderType.AI,
      messageType: 'text',
      content: scope.clarificationMessage,
      state: MessageState.SENT,
      aiMetadata: { intent: 'uncertain', model: 'scope-guard' },
    });
    ioInstance?.emit('message:new', { conversationId: conversation._id.toString(), message: outMsg });
    return;
  }

  const memory = await CustomerMemoryModel.findOne({
    conversationId: conversation._id.toString(),
  });

  let ragContext = '';
  let sources: string[] = [];
  if (aiSettings.ragEnabled && type === 'text') {
    const rag = await hybridRetrieve(text, {
      topK: aiSettings.ragTopK,
      threshold: aiSettings.ragSimilarityThreshold,
      conversationId: conversation._id.toString(),
    });
    ragContext = rag.contextText;
    sources = rag.chunks.map((c) => c.sourceName);
  }

  const pricingContext = await formatApprovedPricingContext();
  ragContext = [ragContext, `APPROVED SERVICE PRICING:\n${pricingContext}`]
    .filter(Boolean)
    .join('\n\n');

  const aiResult = await generateStructuredResponse({
    conversationId: conversation._id.toString(),
    userMessage: text,
    recentMessages,
    memorySummary: memory?.summary,
    ragContext,
  });

  const validation = validateAIResponse(aiResult.output.response, aiSettings.maxMessageLength);
  if (!validation.valid) {
    logger.warn({ traceId, reason: validation.reason }, 'AI response rejected by validator');
    return;
  }
  aiResult.output.response = validation.sanitizedResponse;

  // Race-condition check before sending
  const freshConv = await ConversationModel.findById(conversation._id);
  if (
    !freshConv ||
    freshConv.status === 'CLOSED' ||
    freshConv.automationMode === AutomationMode.HUMAN ||
    freshConv.version !== expectedVersion
  ) {
    logger.info(
      { conversationId: conversation._id.toString() },
      'Stale or human-taken-over AI reply discarded'
    );
    return;
  }

  // Update stage & escalation
  freshConv.customerStage = aiResult.output.customer_stage;
  if (aiResult.output.escalation_required) {
    freshConv.automationMode = AutomationMode.HUMAN;
  }
  await freshConv.save();

  // Upsert lead if entities or service interest detected
  if (Object.keys(aiResult.output.lead_update || {}).length > 0) {
    await LeadModel.findOneAndUpdate(
      { whatsappNumber: freshConv.customerPhone },
      {
        $set: {
          customerName: freshConv.customerName,
          conversationId: freshConv._id.toString(),
          ...aiResult.output.lead_update,
        },
      },
      { upsert: true }
    );
  }

  if (freshConv.automationMode === AutomationMode.REVIEW) {
    const draftMsg = await MessageModel.create({
      conversationId: freshConv._id,
      direction: MessageDirection.OUTBOUND,
      senderType: MessageSenderType.AI,
      messageType: 'text',
      content: aiResult.output.response,
      state: MessageState.GENERATED,
      pendingApproval: true,
      aiMetadata: {
        intent: aiResult.output.intent,
        model: aiResult.model,
        latencyMs: aiResult.latencyMs,
        retrievedSources: sources,
      },
    });
    ioInstance?.emit('message:new', {
      conversationId: freshConv._id.toString(),
      message: draftMsg,
    });
    return;
  }

  // AUTO mode: send via WhatsApp
  try {
    const sentId = await whatsappService.sendTextMessage(
      freshConv.customerJid,
      aiResult.output.response
    );
    const outMsg = await MessageModel.create({
      conversationId: freshConv._id,
      waMessageId: sentId,
      direction: MessageDirection.OUTBOUND,
      senderType: MessageSenderType.AI,
      messageType: 'text',
      content: aiResult.output.response,
      state: MessageState.SENT,
      aiMetadata: {
        intent: aiResult.output.intent,
        model: aiResult.model,
        latencyMs: aiResult.latencyMs,
        retrievedSources: sources,
      },
    });
    freshConv.lastMessagePreview = aiResult.output.response.slice(0, 120);
    freshConv.lastMessageAt = new Date();
    await freshConv.save();

    ioInstance?.emit('message:new', {
      conversationId: freshConv._id.toString(),
      message: outMsg,
    });
    logger.info({ traceId, conversationId: freshConv._id.toString(), stage: 'WHATSAPP_SEND_COMPLETED' }, 'Message trace');
  } catch (err: any) {
    await MessageModel.create({
      conversationId: freshConv._id,
      direction: MessageDirection.OUTBOUND,
      senderType: MessageSenderType.AI,
      messageType: 'text',
      content: aiResult.output.response,
      state: MessageState.FAILED,
      error: err.message,
    });
  }
  } finally {
    activeConversationLocks.delete(remoteJid);
  }
}
