import { Router } from 'express';
import auditLogsRoutes from './auditLogs.routes.js';
import authRoutes from './auth.routes.js';
import batchesRoutes from './batches.routes.js';
import dailyProductionRoutes from './dailyProduction.routes.js';
import dashboardRoutes from './dashboard.routes.js';
import eggProductionRoutes from './eggProduction.routes.js';
import eggSalesRoutes from './eggSales.routes.js';
import feedConsumptionRoutes from './feedConsumption.routes.js';
import feedStockRoutes from './feedStock.routes.js';
import healthRoutes from './health.routes.js';
import housesRoutes from './houses.routes.js';
import mortalityRoutes from './mortality.routes.js';
import notificationsRoutes from './notifications.routes.js';
import usersRoutes from './users.routes.js';

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/houses', housesRoutes);
router.use('/batches', batchesRoutes);
router.use('/users', usersRoutes);
router.use('/audit-logs', auditLogsRoutes);
router.use('/daily-production', dailyProductionRoutes);
router.use('/egg-production', eggProductionRoutes);
router.use('/egg-sales', eggSalesRoutes);
router.use('/feed-consumption', feedConsumptionRoutes);
router.use('/feed-stock', feedStockRoutes);
router.use('/mortality', mortalityRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/notifications', notificationsRoutes);

export default router;
