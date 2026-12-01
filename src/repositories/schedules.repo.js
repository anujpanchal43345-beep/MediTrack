const { getDb } = require('../config/db');

function findAll({ medicineId, activeOnly } = {}, db = getDb()) {
  const conditions = [];
  const params = [];

  if (medicineId !== undefined && medicineId !== null) {
    conditions.push('s.medicine_id = ?');
    params.push(medicineId);
  }
  if (activeOnly) {
    conditions.push("s.is_active = 1 AND m.status = 'active'");
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const sql = `
    SELECT s.*,
      m.name AS medicine_name,
      m.generic_name,
      m.dosage_amount,
      m.dosage_unit,
      m.form,
      m.instructions,
      m.stock_quantity,
      m.stock_unit,
      m.low_stock_threshold,
      m.expiry_date,
      m.status AS medicine_status,
      m.color_tag
    FROM schedules s
    INNER JOIN medicines m ON m.id = s.medicine_id
    ${whereClause}
    ORDER BY s.scheduled_time ASC, LOWER(m.name) ASC
  `;
  return db.prepare(sql).all(...params);
}

function findById(id, db = getDb()) {
  return (
    db
      .prepare(`
        SELECT s.*,
          m.name AS medicine_name,
          m.dosage_amount,
          m.dosage_unit,
          m.form,
          m.instructions,
          m.stock_quantity,
          m.stock_unit,
          m.status AS medicine_status,
          m.color_tag
        FROM schedules s
        INNER JOIN medicines m ON m.id = s.medicine_id
        WHERE s.id = ?
      `)
      .get(id) || null
  );
}

function create(data, db = getDb()) {
  const now = new Date().toISOString();
  const info = db
    .prepare(`
      INSERT INTO schedules (
        medicine_id, dose_per_intake, scheduled_time, frequency_type,
        days_of_week, interval_days, start_date, end_date,
        reminder_enabled, snooze_minutes, is_active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      data.medicine_id,
      data.dose_per_intake ?? 1,
      data.scheduled_time,
      data.frequency_type ?? 'daily',
      data.days_of_week ?? null,
      data.interval_days ?? null,
      data.start_date,
      data.end_date ?? null,
      data.reminder_enabled ?? 1,
      data.snooze_minutes ?? 10,
      data.is_active ?? 1,
      now,
      now
    );
  return findById(Number(info.lastInsertRowid), db);
}

const ALLOWED_UPDATE_FIELDS = [
  'dose_per_intake',
  'scheduled_time',
  'frequency_type',
  'days_of_week',
  'interval_days',
  'start_date',
  'end_date',
  'reminder_enabled',
  'snooze_minutes',
  'is_active'
];

function update(id, fields, db = getDb()) {
  const updates = [];
  const params = [];

  for (const key of ALLOWED_UPDATE_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(fields, key)) {
      updates.push(`${key} = ?`);
      params.push(fields[key]);
    }
  }

  if (updates.length === 0) {
    return findById(id, db);
  }

  updates.push('updated_at = ?');
  params.push(new Date().toISOString());
  params.push(id);

  db.prepare(`UPDATE schedules SET ${updates.join(', ')} WHERE id = ?`).run(...params);
  return findById(id, db);
}

function deactivateByMedicineId(medicineId, db = getDb()) {
  const now = new Date().toISOString();
  db.prepare('UPDATE schedules SET is_active = 0, updated_at = ? WHERE medicine_id = ?').run(now, medicineId);
}

function remove(id, db = getDb()) {
  const info = db.prepare('DELETE FROM schedules WHERE id = ?').run(id);
  return info.changes > 0;
}

module.exports = {
  findAll,
  findById,
  create,
  update,
  deactivateByMedicineId,
  remove
};
