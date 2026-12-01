const medicinesService = require('../services/medicines.service');
const {
  parsePositiveId,
  validateMedicinePayload,
  MEDICINE_STATUSES,
  cleanString
} = require('../middleware/validate');
const { AppError } = require('../utils/AppError');
const { isValidDateStr } = require('../utils/dateTime');

function list(req, res, next) {
  try {
    const { status, search, category, form } = req.query;
    const data = medicinesService.listMedicines({ status, search, category, form });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

function getById(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id, 'medicine ID');
    const data = medicinesService.getMedicineById(id);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

function create(req, res, next) {
  try {
    const cleanData = validateMedicinePayload(req.body || {}, { isUpdate: false });
    const created = medicinesService.createMedicine(cleanData);
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
}

function update(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id, 'medicine ID');
    const cleanData = validateMedicinePayload(req.body || {}, { isUpdate: true });
    const updated = medicinesService.updateMedicine(id, cleanData);
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

function updateStatus(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id, 'medicine ID');
    const status = req.body?.status;
    if (!MEDICINE_STATUSES.includes(status)) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        `Status must be one of: ${MEDICINE_STATUSES.join(', ')}.`
      );
    }
    const updated = medicinesService.updateMedicineStatus(id, status);
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

function remove(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id, 'medicine ID');
    const result = medicinesService.deleteMedicine(id);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

function restock(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id, 'medicine ID');
    const { quantity, expiry_date, batch_number, note } = req.body || {};
    if (expiry_date !== undefined && expiry_date !== null && expiry_date !== '' && !isValidDateStr(expiry_date)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Expiry date must be a valid YYYY-MM-DD date.');
    }
    const result = medicinesService.restockMedicine(id, {
      quantity,
      expiry_date: expiry_date === '' ? null : expiry_date,
      batch_number: cleanString(batch_number, 60),
      note: cleanString(note, 200)
    });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

function adjustStock(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id, 'medicine ID');
    const { new_quantity, transaction_type, note } = req.body || {};
    const result = medicinesService.adjustStock(id, {
      new_quantity,
      transaction_type,
      note: cleanString(note, 200)
    });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

function stockTransactions(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id, 'medicine ID');
    const items = medicinesService.getStockTransactions(id);
    res.json({ success: true, data: items });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  list,
  getById,
  create,
  update,
  updateStatus,
  remove,
  restock,
  adjustStock,
  stockTransactions
};
