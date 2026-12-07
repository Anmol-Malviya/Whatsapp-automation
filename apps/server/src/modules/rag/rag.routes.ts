import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { sendError, sendSuccess } from '../../utils/apiResponse';
import { generateStructuredResponse } from '../ai/groq.service';
import { RetrievalLogModel } from './rag.model';
import { hybridRetrieve } from './rag.service';

const router = Router();
router.use(authenticate);

router.post('/query', async (req, res) => {
  const { query, topK, threshold } = req.body;
  if (!query || typeof query !== 'string') {
    sendError(res, 'VALIDATION_ERROR', 'query is required', 400);
    return;
  }
  const result = await hybridRetrieve(query, { topK, threshold });
  sendSuccess(res, result);
});

router.post('/evaluate', async (req, res) => {
  const { query, topK, threshold } = req.body;
  if (!query || typeof query !== 'string') {
    sendError(res, 'VALIDATION_ERROR', 'query is required', 400);
    return;
  }
  const retrieval = await hybridRetrieve(query, { topK, threshold });
  const aiResult = await generateStructuredResponse({
    userMessage: query,
    recentMessages: [],
    ragContext: retrieval.contextText,
  });
  sendSuccess(res, {
    query,
    retrieval,
    aiResponse: aiResult.output,
    latencyMs: aiResult.latencyMs,
    model: aiResult.model,
  });
});

router.get('/retrieval-logs', async (_req, res) => {
  const logs = await RetrievalLogModel.find().sort({ createdAt: -1 }).limit(50);
  sendSuccess(res, logs);
});

export const ragRouter = router;
