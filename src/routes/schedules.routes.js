const express = require('express');
const schedulesController = require('../controllers/schedules.controller');

const router = express.Router();

router.get('/', schedulesController.list);
router.get('/daily', schedulesController.daily);
router.get('/due-reminders', schedulesController.dueReminders);
router.post('/', schedulesController.create);
router.put('/:id', schedulesController.update);
router.delete('/:id', schedulesController.remove);

module.exports = router;
