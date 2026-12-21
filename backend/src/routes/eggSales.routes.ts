import { Router } from 'express';
import {
  createEggSale,
  getEggSalesSummary,
  listEggSales,
  updateEggSale,
} from '../controllers/eggSales.controller.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);

router.get('/summary', getEggSalesSummary);
router.get('/', listEggSales);
router.post('/', createEggSale);
router.patch('/:id', updateEggSale);

export default router;
