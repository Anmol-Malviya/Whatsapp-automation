import { Router } from 'express';
import { LeadStatus, MessageSenderType, MessageState, QuotationStatus } from '@adhritverse/types';
import { authenticate } from '../../middleware/auth';
import { sendSuccess } from '../../utils/apiResponse';
import { AIUsageLogModel } from '../ai/ai.model';
import { ConversationModel, MessageModel } from '../conversations/conversation.model';
import { LeadModel } from '../crm/crm.model';
import { QuotationModel } from '../services/service.model';

const router = Router();
router.use(authenticate);

router.get('/overview', async (_req, res) => {
  const [
    totalConversations,
    totalMessages,
    aiResponses,
    humanResponses,
    failedMessages,
    totalLeads,
    qualifiedLeads,
    convertedLeads,
    pendingQuotations,
  ] = await Promise.all([
    ConversationModel.countDocuments(),
    MessageModel.countDocuments(),
    MessageModel.countDocuments({ senderType: MessageSenderType.AI }),
    MessageModel.countDocuments({ senderType: MessageSenderType.HUMAN }),
    MessageModel.countDocuments({ state: MessageState.FAILED }),
    LeadModel.countDocuments(),
    LeadModel.countDocuments({ status: LeadStatus.QUALIFIED }),
    LeadModel.countDocuments({ status: LeadStatus.CONVERTED }),
    QuotationModel.countDocuments({
      status: { $in: [QuotationStatus.DRAFT, QuotationStatus.PENDING_REVIEW] },
    }),
  ]);

  sendSuccess(res, {
    totalConversations,
    totalMessages,
    aiResponses,
    humanResponses,
    failedMessages,
    totalLeads,
    qualifiedLeads,
    convertedLeads,
    pendingQuotations,
  });
});

router.get('/ai-usage', async (_req, res) => {
  const logs = await AIUsageLogModel.find().sort({ createdAt: -1 }).limit(100);
  const totals = logs.reduce(
    (acc, l) => {
      acc.inputTokens += l.inputTokens;
      acc.outputTokens += l.outputTokens;
      acc.totalLatency += l.latencyMs;
      if (!l.success) acc.errors += 1;
      return acc;
    },
    { inputTokens: 0, outputTokens: 0, totalLatency: 0, errors: 0 }
  );

  sendSuccess(res, {
    ...totals,
    avgLatencyMs: logs.length ? Math.round(totals.totalLatency / logs.length) : 0,
    recentLogs: logs.slice(0, 20),
  });
});

export const analyticsRouter = router;
