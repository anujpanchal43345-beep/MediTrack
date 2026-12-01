const express = require('express');
const logsController = require('../controllers/logs.controller');

const router = express.Router();

router.get('/', logsController.list);
router.get('/export', logsController.exportCsv);
router.post('/take', logsController.take);
router.post('/skip', logsController.skip);
router.post('/snooze', logsController.snooze);
router.post('/adhoc', logsController.adhoc);

module.exports = router;
