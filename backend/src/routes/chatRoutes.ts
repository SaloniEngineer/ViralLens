import { Router } from 'express';
import {
  createSession,
  createSessionSchema,
  deleteSession,
  getSession,
  listSessions,
  postMessage,
  sendMessageSchema,
} from '../controllers/chatController.js';
import { requireAuth } from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimiter.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();
const chatLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 40,
  keyPrefix: 'chat',
});

router.use(requireAuth);

router.get('/sessions', listSessions);
router.post('/sessions', validateBody(createSessionSchema), createSession);
router.get('/sessions/:id', getSession);
router.delete('/sessions/:id', deleteSession);
router.post('/sessions/:id/messages', chatLimiter, validateBody(sendMessageSchema), postMessage);

export default router;
