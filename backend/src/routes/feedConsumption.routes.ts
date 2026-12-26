import { Router } from 'express';
import {
  createFeedConsumption,
  deleteFeedConsumption,
  listFeedConsumption,
  updateFeedConsumption,
} from '../controllers/feedConsumption.controller.js';
import { requireAuth, requireOwner } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);

router.get('/', requireOwner, listFeedConsumption);
router.post('/', createFeedConsumption);
router.patch('/:id', requireOwner, updateFeedConsumption);
router.delete('/:id', requireOwner, deleteFeedConsumption);

export default router;
