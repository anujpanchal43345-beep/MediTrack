const { getDb } = require('../config/db');

function findById(id, db = getDb()) {
  return db.prepare('SELECT * FROM dose_logs WHERE id = ?').get(id) || null;
}

function findByScheduleAndDate(scheduleId, scheduledDate, db = getDb()) {
  return (
    db
      .prepare('SELECT * FROM dose_logs WHERE schedule_id = ? AND scheduled_date = ?')
      .get(scheduleId, scheduledDate) || null
  );
}

function findByDate(scheduledDate, db = getDb()) {
  return db
    .prepare(`
      SELECT dl.*, m.status AS current_medicine_status, m.color_tag
      FROM dose_logs dl
      LEFT JOIN medicines m ON m.id = dl.medicine_id
      WHERE dl.scheduled_date = ?
      ORDER BY dl.scheduled_time ASC, dl.id ASC
    `)
    .all(scheduledDate);
}

function countByMedicineId(medicineId, db = getDb()) {
  const row = db.prepare('SELECT COUNT(*) AS total FROM dose_logs WHERE medicine_id = ?').get(medicineId);
  return row ? row.total : 0;
}

function buildFilterWhere({ from, to, medicineId, status } = {}) {
  const conditions = [];
  const params = [];

  if (from) {
    conditions.push('dl.scheduled_date >= ?');
    params.push(from);
  }
  if (to) {
    conditions.push('dl.scheduled_date <= ?');
    params.push(to);
  }
  if (medicineId !== undefined && medicineId !== null && medicineId !== 'all') {
    conditions.push('dl.medicine_id = ?');
    params.push(Number(medicineId));
  }
  if (status && status !== 'all') {
    conditions.push('dl.status = ?');
    params.push(status);
  }

  return {
    whereClause: conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '',
    params
  };
}

function findHistory({ from, to, medicineId, status, page = 1, limit = 25 } = {}, db = getDb()) {
  const { whereClause, params } = buildFilterWhere({ from, to, medicineId, status });
  const offset = (page - 1) * limit;

  const totalRow = db
    .prepare(`SELECT COUNT(*) AS total FROM dose_logs dl ${whereClause}`)
    .get(...params);

  const summaryRow = db
    .prepare(`
      SELECT
        SUM(CASE WHEN dl.status = 'taken' THEN 1 ELSE 0 END) AS taken_count,
        SUM(CASE WHEN dl.status = 'skipped' THEN 1 ELSE 0 END) AS skipped_count,
        SUM(CASE WHEN dl.status = 'missed' THEN 1 ELSE 0 END) AS missed_count,
        SUM(CASE WHEN dl.status IN ('pending', 'snoozed') THEN 1 ELSE 0 END) AS pending_count
      FROM dose_logs dl
      ${whereClause}
    `)
    .get(...params);

  const items = db
    .prepare(`
      SELECT dl.*,
        m.status AS current_medicine_status,
        m.color_tag
      FROM dose_logs dl
      LEFT JOIN medicines m ON m.id = dl.medicine_id
      ${whereClause}
      ORDER BY dl.scheduled_date DESC, dl.scheduled_time DESC, dl.id DESC
      LIMIT ? OFFSET ?
    `)
    .all(...params, limit, offset);

  return {
    items,
    total: totalRow ? totalRow.total : 0,
    summary: {
      taken: summaryRow?.taken_count || 0,
      skipped: summaryRow?.skipped_count || 0,
      missed: summaryRow?.missed_count || 0,
      pending: summaryRow?.pending_count || 0
    }
  };
}

function findAllForExport(filters = {}, db = getDb()) {
  const { whereClause, params } = buildFilterWhere(filters);
  return db
    .prepare(`
      SELECT dl.*,
        m.status AS current_medicine_status
      FROM dose_logs dl
      LEFT JOIN medicines m ON m.id = dl.medicine_id
      ${whereClause}
      ORDER BY dl.scheduled_date DESC, dl.scheduled_time DESC, dl.id DESC
    `)
    .all(...params);
}

function findInRange(fromDate, toDate, db = getDb()) {
  return db
    .prepare(`
      SELECT dl.*,
        m.status AS current_medicine_status,
        m.color_tag
      FROM dose_logs dl
      LEFT JOIN medicines m ON m.id = dl.medicine_id
      WHERE dl.scheduled_date >= ? AND dl.scheduled_date <= ?
      ORDER BY dl.scheduled_date ASC, dl.scheduled_time ASC
    `)
    .all(fromDate, toDate);
}

function create(data, db = getDb()) {
  const now = new Date().toISOString();
  const info = db
    .prepare(`
      INSERT INTO dose_logs (
        medicine_id, schedule_id, medicine_name_snapshot, dosage_snapshot,
        stock_unit_snapshot, scheduled_date, scheduled_time, status,
        taken_at, snoozed_until, quantity_deducted, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      data.medicine_id ?? null,
      data.schedule_id ?? null,
      data.medicine_name_snapshot,
      data.dosage_snapshot,
      data.stock_unit_snapshot,
      data.scheduled_date,
      data.scheduled_time,
      data.status,
      data.taken_at ?? null,
      data.snoozed_until ?? null,
      data.quantity_deducted ?? 0,
      data.notes ?? null,
      now,
      now
    );
  return findById(Number(info.lastInsertRowid), db);
}

function update(id, fields, db = getDb()) {
  const allowed = ['status', 'taken_at', 'snoozed_until', 'quantity_deducted', 'notes'];
  const updates = [];
  const params = [];

  for (const key of allowed) {
    if (Object.prototype.hasOwnProperty.call(fields, key)) {
      updates.push(`${key} = ?`);
      params.push(fields[key]);
    }
  }

  if (updates.length === 0) return findById(id, db);
  updates.push('updated_at = ?');
  params.push(new Date().toISOString());
  params.push(id);

  db.prepare(`UPDATE dose_logs SET ${updates.join(', ')} WHERE id = ?`).run(...params);
  return findById(id, db);
}

module.exports = {
  findById,
  findByScheduleAndDate,
  findByDate,
  countByMedicineId,
  findHistory,
  findAllForExport,
  findInRange,
  create,
  update
};
