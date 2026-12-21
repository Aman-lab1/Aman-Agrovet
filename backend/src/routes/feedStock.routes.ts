import { Router } from 'express';
import {
  createFeedStock,
  getFeedStockSummary,
  listFeedStock,
  updateFeedStock,
} from '../controllers/feedStock.controller.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);

router.get('/summary', getFeedStockSummary);
router.get('/', listFeedStock);
router.post('/', createFeedStock);
router.patch('/:id', updateFeedStock);

export default router;
