const { getDb, runInTransaction } = require('../config/db');
const { AppError } = require('../utils/AppError');
const { getLocalDateStr, getLocalTimeStr, isValidDateStr } = require('../utils/dateTime');
const { roundQty } = require('../utils/numbers');
const { toCsv } = require('../utils/csvExport');
const medicinesRepo = require('../repositories/medicines.repo');
const schedulesRepo = require('../repositories/schedules.repo');
const logsRepo = require('../repositories/logs.repo');
const stockTxRepo = require('../repositories/stockTransactions.repo');

function takeScheduledDose(
  { schedule_id, scheduled_date, quantity_deducted, notes, allow_partial_clamp = false },
  db = getDb()
) {
  const dateStr = scheduled_date || getLocalDateStr();
  if (!isValidDateStr(dateStr)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Scheduled date must be a valid YYYY-MM-DD date.');
  }

  return runInTransaction((txDb) => {
    const sched = schedulesRepo.findById(schedule_id, txDb);
    if (!sched) {
      throw new AppError(404, 'NOT_FOUND', `Schedule with ID ${schedule_id} was not found.`);
    }

    const med = medicinesRepo.findById(sched.medicine_id, txDb);
    if (!med) {
      throw new AppError(404, 'NOT_FOUND', 'Associated medicine not found.');
    }

    const existingLog = logsRepo.findByScheduleAndDate(schedule_id, dateStr, txDb);
    if (existingLog && existingLog.status === 'taken') {
      throw new AppError(409, 'ALREADY_TAKEN', `This dose for ${dateStr} has already been marked as taken.`);
    }

    const requestedQty = roundQty(
      quantity_deducted !== undefined && quantity_deducted !== null
        ? quantity_deducted
        : sched.dose_per_intake
    );
    if (!Number.isFinite(requestedQty) || requestedQty <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Dose quantity must be greater than 0.');
    }

    const currentStock = roundQty(med.stock_quantity);
    let actualDeducted = requestedQty;

    if (currentStock < requestedQty) {
      if (!allow_partial_clamp) {
        throw new AppError(
          409,
          'INSUFFICIENT_STOCK',
          `Insufficient stock for ${med.name}: need ${requestedQty} ${med.stock_unit}, only ${currentStock} ${med.stock_unit} available.`,
          {
            medicine_id: med.id,
            available: currentStock,
            required: requestedQty,
            stock_unit: med.stock_unit
          }
        );
      }
      actualDeducted = currentStock;
    }

    const newStock = roundQty(Math.max(0, currentStock - actualDeducted));
    const takenAt = new Date().toISOString();

    let log;
    if (existingLog) {
      log = logsRepo.update(
        existingLog.id,
        {
          status: 'taken',
          taken_at: takenAt,
          snoozed_until: null,
          quantity_deducted: actualDeducted,
          notes: notes ?? existingLog.notes
        },
        txDb
      );
    } else {
      log = logsRepo.create(
        {
          medicine_id: med.id,
          schedule_id: sched.id,
          medicine_name_snapshot: med.name,
          dosage_snapshot: `${med.dosage_amount} ${med.dosage_unit}`,
          stock_unit_snapshot: med.stock_unit,
          scheduled_date: dateStr,
          scheduled_time: sched.scheduled_time,
          status: 'taken',
          taken_at: takenAt,
          quantity_deducted: actualDeducted,
          notes: notes ?? null
        },
        txDb
      );
    }

    const updatedMed = medicinesRepo.updateStock(med.id, newStock, txDb);
    let stockTx = null;
    if (actualDeducted > 0) {
      stockTx = stockTxRepo.create(
        {
          medicine_id: med.id,
          dose_log_id: log.id,
          transaction_type: 'dose_taken',
          quantity_change: -actualDeducted,
          quantity_after: newStock,
          note: `Scheduled intake (${sched.scheduled_time})`
        },
        txDb
      );
    }

    return {
      log,
      medicine: updatedMed,
      stock_transaction: stockTx
    };
  }, db);
}

function skipScheduledDose({ schedule_id, scheduled_date, notes }, db = getDb()) {
  const dateStr = scheduled_date || getLocalDateStr();
  if (!isValidDateStr(dateStr)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Scheduled date must be a valid YYYY-MM-DD date.');
  }

  return runInTransaction((txDb) => {
    const sched = schedulesRepo.findById(schedule_id, txDb);
    if (!sched) {
      throw new AppError(404, 'NOT_FOUND', `Schedule with ID ${schedule_id} was not found.`);
    }

    const med = medicinesRepo.findById(sched.medicine_id, txDb);
    const existingLog = logsRepo.findByScheduleAndDate(schedule_id, dateStr, txDb);
    if (existingLog && existingLog.status === 'taken') {
      throw new AppError(409, 'ALREADY_TAKEN', 'Cannot skip a dose that was already marked as taken.');
    }

    let log;
    if (existingLog) {
      log = logsRepo.update(
        existingLog.id,
        {
          status: 'skipped',
          taken_at: null,
          snoozed_until: null,
          quantity_deducted: 0,
          notes: notes ?? existingLog.notes
        },
        txDb
      );
    } else {
      log = logsRepo.create(
        {
          medicine_id: med.id,
          schedule_id: sched.id,
          medicine_name_snapshot: med.name,
          dosage_snapshot: `${med.dosage_amount} ${med.dosage_unit}`,
          stock_unit_snapshot: med.stock_unit,
          scheduled_date: dateStr,
          scheduled_time: sched.scheduled_time,
          status: 'skipped',
          quantity_deducted: 0,
          notes: notes ?? null
        },
        txDb
      );
    }
    return { log };
  }, db);
}

function snoozeScheduledDose({ schedule_id, scheduled_date, snooze_minutes }, db = getDb()) {
  const dateStr = scheduled_date || getLocalDateStr();
  if (!isValidDateStr(dateStr)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Scheduled date must be a valid YYYY-MM-DD date.');
  }

  return runInTransaction((txDb) => {
    const sched = schedulesRepo.findById(schedule_id, txDb);
    if (!sched) {
      throw new AppError(404, 'NOT_FOUND', `Schedule with ID ${schedule_id} was not found.`);
    }
    const med = medicinesRepo.findById(sched.medicine_id, txDb);
    const existingLog = logsRepo.findByScheduleAndDate(schedule_id, dateStr, txDb);
    if (existingLog && existingLog.status === 'taken') {
      throw new AppError(409, 'ALREADY_TAKEN', 'Cannot snooze a dose that was already marked as taken.');
    }

    const minutes = Number(snooze_minutes ?? sched.snooze_minutes ?? 10);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 120) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Snooze minutes must be an integer between 1 and 120.');
    }

    const snoozedUntil = new Date(Date.now() + minutes * 60000).toISOString();

    let log;
    if (existingLog) {
      log = logsRepo.update(
        existingLog.id,
        {
          status: 'snoozed',
          snoozed_until: snoozedUntil
        },
        txDb
      );
    } else {
      log = logsRepo.create(
        {
          medicine_id: med.id,
          schedule_id: sched.id,
          medicine_name_snapshot: med.name,
          dosage_snapshot: `${med.dosage_amount} ${med.dosage_unit}`,
          stock_unit_snapshot: med.stock_unit,
          scheduled_date: dateStr,
          scheduled_time: sched.scheduled_time,
          status: 'snoozed',
          snoozed_until: snoozedUntil,
          quantity_deducted: 0
        },
        txDb
      );
    }
    return { log };
  }, db);
}

function logAdhocDose({ medicine_id, quantity, notes, allow_partial_clamp = false }, db = getDb()) {
  return runInTransaction((txDb) => {
    const med = medicinesRepo.findById(medicine_id, txDb);
    if (!med) {
      throw new AppError(404, 'NOT_FOUND', `Medicine with ID ${medicine_id} was not found.`);
    }
    if (med.status === 'archived') {
      throw new AppError(400, 'VALIDATION_ERROR', 'Cannot log an intake for an archived medicine.');
    }

    const requestedQty = roundQty(quantity);
    if (!Number.isFinite(requestedQty) || requestedQty <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Dose quantity must be greater than 0.');
    }

    const currentStock = roundQty(med.stock_quantity);
    let actualDeducted = requestedQty;
    if (currentStock < requestedQty) {
      if (!allow_partial_clamp) {
        throw new AppError(
          409,
          'INSUFFICIENT_STOCK',
          `Insufficient stock for ${med.name}: need ${requestedQty} ${med.stock_unit}, only ${currentStock} ${med.stock_unit} available.`,
          {
            medicine_id: med.id,
            available: currentStock,
            required: requestedQty,
            stock_unit: med.stock_unit
          }
        );
      }
      actualDeducted = currentStock;
    }

    const newStock = roundQty(Math.max(0, currentStock - actualDeducted));
    const now = new Date();
    const log = logsRepo.create(
      {
        medicine_id: med.id,
        schedule_id: null,
        medicine_name_snapshot: med.name,
        dosage_snapshot: `${med.dosage_amount} ${med.dosage_unit}`,
        stock_unit_snapshot: med.stock_unit,
        scheduled_date: getLocalDateStr(now),
        scheduled_time: getLocalTimeStr(now),
        status: 'taken',
        taken_at: now.toISOString(),
        quantity_deducted: actualDeducted,
        notes: notes || 'Ad-hoc (PRN) intake'
      },
      txDb
    );

    const updatedMed = medicinesRepo.updateStock(med.id, newStock, txDb);
    let stockTx = null;
    if (actualDeducted > 0) {
      stockTx = stockTxRepo.create(
        {
          medicine_id: med.id,
          dose_log_id: log.id,
          transaction_type: 'dose_taken',
          quantity_change: -actualDeducted,
          quantity_after: newStock,
          note: 'Ad-hoc (PRN) intake'
        },
        txDb
      );
    }

    return { log, medicine: updatedMed, stock_transaction: stockTx };
  }, db);
}

function getHistory(filters = {}, db = getDb()) {
  const page = Math.max(1, Number(filters.page || 1));
  const limit = Math.min(100, Math.max(1, Number(filters.limit || 20)));
  const result = logsRepo.findHistory({ ...filters, page, limit }, db);
  return {
    items: result.items,
    summary: result.summary,
    meta: {
      page,
      limit,
      total: result.total,
      totalPages: Math.max(1, Math.ceil(result.total / limit))
    }
  };
}

function exportHistoryCsv(filters = {}, db = getDb()) {
  const rows = logsRepo.findAllForExport(filters, db);
  const formatted = rows.map((r) => ({
    id: r.id,
    scheduled_date: r.scheduled_date,
    scheduled_time: r.scheduled_time,
    medicine_name:
      r.current_medicine_status === 'archived'
        ? `${r.medicine_name_snapshot} [Archived]`
        : r.medicine_name_snapshot,
    dosage: r.dosage_snapshot,
    status: r.status,
    quantity_deducted: `${r.quantity_deducted} ${r.stock_unit_snapshot}`,
    taken_at: r.taken_at || '',
    notes: r.notes || ''
  }));

  return toCsv(
    [
      { key: 'id', label: 'Log ID' },
      { key: 'scheduled_date', label: 'Date' },
      { key: 'scheduled_time', label: 'Scheduled Time' },
      { key: 'medicine_name', label: 'Medicine' },
      { key: 'dosage', label: 'Dosage' },
      { key: 'status', label: 'Status' },
      { key: 'quantity_deducted', label: 'Stock Deducted' },
      { key: 'taken_at', label: 'Taken Timestamp' },
      { key: 'notes', label: 'Notes' }
    ],
    formatted
  );
}

module.exports = {
  takeScheduledDose,
  skipScheduledDose,
  snoozeScheduledDose,
  logAdhocDose,
  getHistory,
  exportHistoryCsv
};
