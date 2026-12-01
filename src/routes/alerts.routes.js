const express = require('express');
const alertsController = require('../controllers/alerts.controller');

const router = express.Router();
router.get('/', alertsController.list);

module.exports = router;
