import { Router } from 'express';
import {
  createEggSale,
  deleteEggSale,
  getEggSalesSummary,
  listEggSales,
  updateEggSale,
} from '../controllers/eggSales.controller.js';
import { requireAuth, requireOwner } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);

router.get('/summary', getEggSalesSummary);
router.get('/', requireOwner, listEggSales);
router.post('/', createEggSale);
router.patch('/:id', requireOwner, updateEggSale);
router.delete('/:id', requireOwner, deleteEggSale);

export default router;
