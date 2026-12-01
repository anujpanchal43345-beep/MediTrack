const express = require('express');
const settingsController = require('../controllers/settings.controller');

const router = express.Router();

router.get('/', settingsController.get);
router.put('/', settingsController.update);
router.get('/backup', settingsController.backup);
router.post('/reset-demo', settingsController.resetDemo);

module.exports = router;
