import { Router } from 'express';
import { getMe, login } from '../controllers/auth.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { loginRateLimiter } from '../middleware/rateLimit.js';

const router = Router();

router.post('/login', loginRateLimiter, login);
router.get('/me', requireAuth, getMe);

export default router;
