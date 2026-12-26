import { Router } from 'express';
import {
  createMortality,
  deleteMortality,
  listMortality,
  updateMortality,
} from '../controllers/mortality.controller.js';
import { requireAuth, requireOwner } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);

router.get('/', requireOwner, listMortality);
router.post('/', createMortality);
router.patch('/:id', requireOwner, updateMortality);
router.delete('/:id', requireOwner, deleteMortality);

export default router;
