const { getDb } = require('../config/db');

function create(data, db = getDb()) {
  const now = new Date().toISOString();
  const info = db
    .prepare(`
      INSERT INTO stock_transactions (
        medicine_id, dose_log_id, transaction_type,
        quantity_change, quantity_after, note, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      data.medicine_id,
      data.dose_log_id ?? null,
      data.transaction_type,
      data.quantity_change,
      data.quantity_after,
      data.note ?? null,
      data.created_at ?? now
    );
  return db.prepare('SELECT * FROM stock_transactions WHERE id = ?').get(Number(info.lastInsertRowid));
}

function findByMedicineId(medicineId, limit = 50, db = getDb()) {
  return db
    .prepare(`
      SELECT st.*, m.name AS medicine_name, m.stock_unit
      FROM stock_transactions st
      INNER JOIN medicines m ON m.id = st.medicine_id
      WHERE st.medicine_id = ?
      ORDER BY st.created_at DESC, st.id DESC
      LIMIT ?
    `)
    .all(medicineId, limit);
}

function findRecent(limit = 30, db = getDb()) {
  return db
    .prepare(`
      SELECT st.*, m.name AS medicine_name, m.stock_unit
      FROM stock_transactions st
      INNER JOIN medicines m ON m.id = st.medicine_id
      ORDER BY st.created_at DESC, st.id DESC
      LIMIT ?
    `)
    .all(limit);
}

module.exports = {
  create,
  findByMedicineId,
  findRecent
};
