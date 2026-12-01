const express = require('express');
const medicinesController = require('../controllers/medicines.controller');

const router = express.Router();

router.get('/', medicinesController.list);
router.get('/:id', medicinesController.getById);
router.post('/', medicinesController.create);
router.put('/:id', medicinesController.update);
router.patch('/:id/status', medicinesController.updateStatus);
router.delete('/:id', medicinesController.remove);
router.post('/:id/restock', medicinesController.restock);
router.post('/:id/adjust-stock', medicinesController.adjustStock);
router.get('/:id/stock-transactions', medicinesController.stockTransactions);

module.exports = router;
