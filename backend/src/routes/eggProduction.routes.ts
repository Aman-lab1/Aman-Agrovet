import { Router } from 'express';
import {
  createEggProduction,
  listEggProduction,
  updateEggProduction,
  voidEggProduction,
} from '../controllers/eggProduction.controller.js';
import { requireAuth, requireOwner } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);

router.get('/', requireOwner, listEggProduction);
router.post('/', createEggProduction);
router.patch('/:id', requireOwner, updateEggProduction);
router.patch('/:id/void', requireOwner, voidEggProduction);

export default router;
