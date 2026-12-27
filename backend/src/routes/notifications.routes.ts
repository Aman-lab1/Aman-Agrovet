import { Router } from 'express';
import { listNotifications } from '../controllers/notifications.controller.js';
import { requireAuth, requireOwner } from '../middleware/auth.js';

const router = Router();

router.get('/', requireAuth, requireOwner, listNotifications);

export default router;
