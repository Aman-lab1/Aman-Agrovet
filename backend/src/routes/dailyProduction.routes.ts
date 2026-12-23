import { Router } from 'express';
import { createDailyProduction } from '../controllers/dailyProduction.controller.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);
router.post('/', createDailyProduction);

export default router;
