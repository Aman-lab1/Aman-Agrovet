import { Router } from 'express';
import {
  createMortality,
  listMortality,
  updateMortality,
} from '../controllers/mortality.controller.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);

router.get('/', listMortality);
router.post('/', createMortality);
router.patch('/:id', updateMortality);

export default router;
