const express = require('express');
const analyticsController = require('../controllers/analytics.controller');

const router = express.Router();

router.get('/', analyticsController.getAll);
router.get('/overview', analyticsController.overview);
router.get('/trend', analyticsController.trend);
router.get('/by-medicine', analyticsController.byMedicine);
router.get('/by-time-of-day', analyticsController.byTimeOfDay);

module.exports = router;
