const { getDb, runInTransaction } = require('../config/db');
const { AppError } = require('../utils/AppError');
const { getLocalDateStr, daysBetween } = require('../utils/dateTime');
const { roundQty } = require('../utils/numbers');
const medicinesRepo = require('../repositories/medicines.repo');
const schedulesRepo = require('../repositories/schedules.repo');
const logsRepo = require('../repositories/logs.repo');
const stockTxRepo = require('../repositories/stockTransactions.repo');
const settingsRepo = require('../repositories/settings.repo');

function enrichMedicine(med, warningDays = 30, today = getLocalDateStr()) {
  if (!med) return null;
  const stockQty = roundQty(med.stock_quantity);
  const threshold = roundQty(med.low_stock_threshold);
  const isOutOfStock = stockQty <= 0;
  const isLowStock = stockQty <= threshold;

  let expiryStatus = 'none';
  let daysUntilExpiry = null;

  if (med.expiry_date) {
    daysUntilExpiry = daysBetween(today, med.expiry_date);
    if (daysUntilExpiry < 0) {
      expiryStatus = 'expired';
    } else if (daysUntilExpiry <= warningDays) {
      expiryStatus = 'expiring_soon';
    } else {
      expiryStatus = 'ok';
    }
  }

  return {
    ...med,
    stock_quantity: stockQty,
    low_stock_threshold: threshold,
    is_out_of_stock: isOutOfStock,
    is_low_stock: isLowStock,
    expiry_status: expiryStatus,
    days_until_expiry: daysUntilExpiry
  };
}

function getWarningDays(db) {
  const raw = Number(settingsRepo.get('expiry_warning_days', '30', db));
  return Number.isFinite(raw) && raw >= 0 ? raw : 30;
}

function listMedicines(filters = {}, db = getDb()) {
  const warningDays = getWarningDays(db);
  const today = getLocalDateStr();
  const rows = medicinesRepo.findAll(filters, db);
  return {
    items: rows.map((m) => enrichMedicine(m, warningDays, today)),
    categories: medicinesRepo.listCategories(db)
  };
}

function getMedicineById(id, db = getDb()) {
  const med = medicinesRepo.findById(id, db);
  if (!med) {
    throw new AppError(404, 'NOT_FOUND', `Medicine with ID ${id} was not found.`);
  }
  const warningDays = getWarningDays(db);
  const schedules = schedulesRepo.findAll({ medicineId: id }, db);
  const transactions = stockTxRepo.findByMedicineId(id, 40, db);
  const historyCount = logsRepo.countByMedicineId(id, db);

  return {
    ...enrichMedicine(med, warningDays),
    schedules,
    stock_transactions: transactions,
    history_count: historyCount
  };
}

function createMedicine(payload, db = getDb()) {
  return runInTransaction((txDb) => {
    const med = medicinesRepo.create(payload, txDb);
    if (med.stock_quantity > 0) {
      stockTxRepo.create(
        {
          medicine_id: med.id,
          transaction_type: 'initial',
          quantity_change: med.stock_quantity,
          quantity_after: med.stock_quantity,
          note: 'Initial stock on medicine creation'
        },
        txDb
      );
    }

    const createdSchedules = [];
    if (Array.isArray(payload.schedules) && payload.schedules.length > 0) {
      for (const sched of payload.schedules) {
        createdSchedules.push(
          schedulesRepo.create({ ...sched, medicine_id: med.id }, txDb)
        );
      }
    }

    const warningDays = getWarningDays(txDb);
    return {
      ...enrichMedicine(med, warningDays),
      schedules: createdSchedules
    };
  }, db);
}

function updateMedicine(id, payload, db = getDb()) {
  return runInTransaction((txDb) => {
    const existing = medicinesRepo.findById(id, txDb);
    if (!existing) {
      throw new AppError(404, 'NOT_FOUND', `Medicine with ID ${id} was not found.`);
    }

    const updated = medicinesRepo.update(id, payload, txDb);

    if (
      payload.stock_quantity !== undefined &&
      roundQty(payload.stock_quantity) !== roundQty(existing.stock_quantity)
    ) {
      const diff = roundQty(updated.stock_quantity - existing.stock_quantity);
      stockTxRepo.create(
        {
          medicine_id: id,
          transaction_type: 'adjustment',
          quantity_change: diff,
          quantity_after: updated.stock_quantity,
          note: 'Stock adjusted via medicine edit'
        },
        txDb
      );
    }

    if (payload.status === 'archived') {
      schedulesRepo.deactivateByMedicineId(id, txDb);
    }

    return enrichMedicine(updated, getWarningDays(txDb));
  }, db);
}

function updateMedicineStatus(id, status, db = getDb()) {
  return runInTransaction((txDb) => {
    const existing = medicinesRepo.findById(id, txDb);
    if (!existing) {
      throw new AppError(404, 'NOT_FOUND', `Medicine with ID ${id} was not found.`);
    }

    const updated = medicinesRepo.update(id, { status }, txDb);
    if (status === 'archived') {
      schedulesRepo.deactivateByMedicineId(id, txDb);
    }

    return enrichMedicine(updated, getWarningDays(txDb));
  }, db);
}

function deleteMedicine(id, db = getDb()) {
  const existing = medicinesRepo.findById(id, db);
  if (!existing) {
    throw new AppError(404, 'NOT_FOUND', `Medicine with ID ${id} was not found.`);
  }

  const historyCount = logsRepo.countByMedicineId(id, db);
  if (historyCount > 0) {
    throw new AppError(
      409,
      'MEDICINE_HAS_HISTORY',
      `Cannot permanently delete "${existing.name}" because it has ${historyCount} intake history record(s). Archive it instead to preserve history.`
    );
  }

  medicinesRepo.remove(id, db);
  return { deleted: true, id };
}

function restockMedicine(id, { quantity, expiry_date, batch_number, note }, db = getDb()) {
  return runInTransaction((txDb) => {
    const existing = medicinesRepo.findById(id, txDb);
    if (!existing) {
      throw new AppError(404, 'NOT_FOUND', `Medicine with ID ${id} was not found.`);
    }

    const added = roundQty(quantity);
    if (!Number.isFinite(added) || added <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Restock quantity must be greater than 0.');
    }

    const newStock = roundQty(existing.stock_quantity + added);
    const updateFields = { stock_quantity: newStock };
    if (expiry_date !== undefined) updateFields.expiry_date = expiry_date || null;
    if (batch_number !== undefined) updateFields.batch_number = batch_number || null;

    const updated = medicinesRepo.update(id, updateFields, txDb);
    const tx = stockTxRepo.create(
      {
        medicine_id: id,
        transaction_type: 'refill',
        quantity_change: added,
        quantity_after: newStock,
        note: note || `Refilled +${added} ${existing.stock_unit}`
      },
      txDb
    );

    return {
      medicine: enrichMedicine(updated, getWarningDays(txDb)),
      transaction: tx
    };
  }, db);
}

function adjustStock(id, { new_quantity, transaction_type = 'adjustment', note }, db = getDb()) {
  return runInTransaction((txDb) => {
    const existing = medicinesRepo.findById(id, txDb);
    if (!existing) {
      throw new AppError(404, 'NOT_FOUND', `Medicine with ID ${id} was not found.`);
    }

    const targetQty = roundQty(new_quantity);
    if (!Number.isFinite(targetQty) || targetQty < 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'New stock quantity cannot be negative.');
    }

    if (!['adjustment', 'expired_discard'].includes(transaction_type)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid stock transaction type.');
    }

    const diff = roundQty(targetQty - existing.stock_quantity);
    const updated = medicinesRepo.updateStock(id, targetQty, txDb);
    const tx = stockTxRepo.create(
      {
        medicine_id: id,
        transaction_type,
        quantity_change: diff,
        quantity_after: targetQty,
        note: note || (transaction_type === 'expired_discard' ? 'Discarded expired stock' : 'Manual stock adjustment')
      },
      txDb
    );

    return {
      medicine: enrichMedicine(updated, getWarningDays(txDb)),
      transaction: tx
    };
  }, db);
}

function getStockTransactions(id, db = getDb()) {
  const existing = medicinesRepo.findById(id, db);
  if (!existing) {
    throw new AppError(404, 'NOT_FOUND', `Medicine with ID ${id} was not found.`);
  }
  return stockTxRepo.findByMedicineId(id, 100, db);
}

module.exports = {
  enrichMedicine,
  listMedicines,
  getMedicineById,
  createMedicine,
  updateMedicine,
  updateMedicineStatus,
  deleteMedicine,
  restockMedicine,
  adjustStock,
  getStockTransactions
};
