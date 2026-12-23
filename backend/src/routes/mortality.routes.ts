import { Router } from 'express';
import {
  createMortality,
  listMortality,
  updateMortality,
} from '../controllers/mortality.controller.js';
import { requireAuth, requireOwner } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);

router.get('/', listMortality);
router.post('/', createMortality);
router.patch('/:id', requireOwner, updateMortality);

export default router;
