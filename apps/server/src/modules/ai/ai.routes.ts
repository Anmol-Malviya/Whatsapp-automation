import { Router } from 'express';
import { UserRole } from '@adhritverse/types';
import { authenticate, authorize } from '../../middleware/auth';
import { sendError, sendSuccess } from '../../utils/apiResponse';
import { hybridRetrieve } from '../rag/rag.service';
import { AISettingsModel } from './ai.model';
import { generateStructuredResponse, getOrCreateAISettings } from './groq.service';

const router = Router();
router.use(authenticate);

router.get('/settings', async (_req, res) => {
  const settings = await getOrCreateAISettings();
  sendSuccess(res, settings);
});

router.patch('/settings', authorize(UserRole.ADMIN, UserRole.MANAGER), async (req, res) => {
  const settings = await getOrCreateAISettings();
  Object.assign(settings, req.body);
  await settings.save();
  sendSuccess(res, settings);
});

router.post('/test', async (req, res) => {
  const { message, useRag = true, model, systemPrompt } = req.body;
  if (!message || typeof message !== 'string') {
    sendError(res, 'VALIDATION_ERROR', 'message is required', 400);
    return;
  }

  let ragContext = '';
  let retrievedChunks: unknown[] = [];
  if (useRag) {
    const rag = await hybridRetrieve(message);
    ragContext = rag.contextText;
    retrievedChunks = rag.chunks;
  }

  const aiResult = await generateStructuredResponse({
    userMessage: message,
    recentMessages: [],
    ragContext,
    modelOverride: model,
    systemPromptOverride: systemPrompt,
  });

  sendSuccess(res, {
    ...aiResult,
    retrievedChunks,
  });
});

router.post('/automation/pause', authorize(UserRole.ADMIN, UserRole.MANAGER), async (_req, res) => {
  const settings = await AISettingsModel.findOneAndUpdate(
    { tenantId: 'adhritverse-default' },
    { $set: { globalAutomationEnabled: false } },
    { new: true, upsert: true }
  );
  sendSuccess(res, settings);
});

router.post('/automation/resume', authorize(UserRole.ADMIN, UserRole.MANAGER), async (_req, res) => {
  const settings = await AISettingsModel.findOneAndUpdate(
    { tenantId: 'adhritverse-default' },
    { $set: { globalAutomationEnabled: true } },
    { new: true, upsert: true }
  );
  sendSuccess(res, settings);
});

export const aiRouter = router;
