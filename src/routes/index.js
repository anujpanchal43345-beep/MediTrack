const express = require('express');
const { getDb } = require('../config/db');
const dashboardRoutes = require('./dashboard.routes');
const medicinesRoutes = require('./medicines.routes');
const schedulesRoutes = require('./schedules.routes');
const logsRoutes = require('./logs.routes');
const alertsRoutes = require('./alerts.routes');
const analyticsRoutes = require('./analytics.routes');
const settingsRoutes = require('./settings.routes');

const router = express.Router();

router.get('/health', (req, res, next) => {
  try {
    const row = getDb().prepare('SELECT 1 AS ok').get();
    res.json({
      success: true,
      data: {
        status: 'ok',
        database: row?.ok === 1 ? 'connected' : 'unknown',
        timestamp: new Date().toISOString()
      }
    });
  } catch (err) {
    next(err);
  }
});

router.use('/dashboard', dashboardRoutes);
router.use('/medicines', medicinesRoutes);
router.use('/schedules', schedulesRoutes);
router.use('/logs', logsRoutes);
router.use('/alerts', alertsRoutes);
router.use('/analytics', analyticsRoutes);
router.use('/settings', settingsRoutes);

module.exports = router;
