import { Router } from 'express';
import {
  createFeedConsumption,
  listFeedConsumption,
  updateFeedConsumption,
} from '../controllers/feedConsumption.controller.js';
import { requireAuth, requireOwner } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);

router.get('/', listFeedConsumption);
router.post('/', createFeedConsumption);
router.patch('/:id', requireOwner, updateFeedConsumption);

export default router;
