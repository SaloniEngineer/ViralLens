import { Router } from 'express';
import { isDatabaseConnected } from '../config/db.js';
import { env } from '../config/env.js';
import { getAiProvider } from '../services/aiService.js';

const router = Router();

router.get('/', (_req, res) => {
  const dbReady = isDatabaseConnected();
  const aiConfigured = getAiProvider().isConfigured();

  res.status(dbReady ? 200 : 503).json({
    status: dbReady ? 'ok' : 'degraded',
    database: dbReady ? 'connected' : 'disconnected',
    vectorSearchMode: env.VECTOR_SEARCH_MODE,
    aiConfigured,
    chatModel: env.GEMINI_CHAT_MODEL,
    embeddingModel: env.GEMINI_EMBEDDING_MODEL,
  });
});

export default router;
