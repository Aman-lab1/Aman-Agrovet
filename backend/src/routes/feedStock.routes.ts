import { Router } from 'express';
import {
  createFeedStock,
  getFeedStockSummary,
  listFeedStock,
  updateFeedStock,
} from '../controllers/feedStock.controller.js';
import { requireAuth, requireOwner } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);

router.get('/summary', getFeedStockSummary);
router.get('/', requireOwner, listFeedStock);
router.post('/', createFeedStock);
router.patch('/:id', requireOwner, updateFeedStock);

export default router;
