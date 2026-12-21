import { Router } from 'express';
import attendanceRoutes from './attendance.routes.js';
import auditLogsRoutes from './auditLogs.routes.js';
import authRoutes from './auth.routes.js';
import batchesRoutes from './batches.routes.js';
import dashboardRoutes from './dashboard.routes.js';
import eggProductionRoutes from './eggProduction.routes.js';
import employeesRoutes from './employees.routes.js';
import feedConsumptionRoutes from './feedConsumption.routes.js';
import feedStockRoutes from './feedStock.routes.js';
import healthRoutes from './health.routes.js';
import housesRoutes from './houses.routes.js';
import mortalityRoutes from './mortality.routes.js';
import usersRoutes from './users.routes.js';

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/houses', housesRoutes);
router.use('/batches', batchesRoutes);
router.use('/employees', employeesRoutes);
router.use('/users', usersRoutes);
router.use('/audit-logs', auditLogsRoutes);
router.use('/attendance', attendanceRoutes);
router.use('/egg-production', eggProductionRoutes);
router.use('/feed-consumption', feedConsumptionRoutes);
router.use('/feed-stock', feedStockRoutes);
router.use('/mortality', mortalityRoutes);
router.use('/dashboard', dashboardRoutes);

export default router;
