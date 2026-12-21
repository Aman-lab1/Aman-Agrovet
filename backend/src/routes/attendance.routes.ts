import { Router } from 'express';
import {
  createAttendance,
  getAttendanceRoster,
  listAttendanceRecords,
  updateAttendance,
} from '../controllers/attendance.controller.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);

router.get('/roster', getAttendanceRoster);
router.get('/', listAttendanceRecords);
router.post('/', createAttendance);
router.patch('/:id', updateAttendance);

export default router;
