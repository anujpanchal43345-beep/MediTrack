const { getDb } = require('../config/db');

function findAll({ status, search, category, form } = {}, db = getDb()) {
  const conditions = [];
  const params = [];

  if (status && status !== 'all') {
    conditions.push('status = ?');
    params.push(status);
  }
  if (category && category !== 'all') {
    conditions.push('category = ?');
    params.push(category);
  }
  if (form && form !== 'all') {
    conditions.push('form = ?');
    params.push(form);
  }
  if (search) {
    conditions.push('(LOWER(name) LIKE ? OR LOWER(COALESCE(generic_name, \'\')) LIKE ? OR LOWER(COALESCE(category, \'\')) LIKE ?)');
    const q = `%${search.toLowerCase()}%`;
    params.push(q, q, q);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const sql = `
    SELECT m.*,
      (SELECT COUNT(*) FROM schedules s WHERE s.medicine_id = m.id AND s.is_active = 1) AS active_schedule_count
    FROM medicines m
    ${whereClause}
    ORDER BY
      CASE m.status WHEN 'active' THEN 0 WHEN 'paused' THEN 1 ELSE 2 END,
      LOWER(m.name) ASC
  `;
  return db.prepare(sql).all(...params);
}

function findById(id, db = getDb()) {
  return db.prepare('SELECT * FROM medicines WHERE id = ?').get(id) || null;
}

function create(data, db = getDb()) {
  const now = new Date().toISOString();
  const stmt = db.prepare(`
    INSERT INTO medicines (
      name, generic_name, dosage_amount, dosage_unit, form, category,
      instructions, stock_quantity, stock_unit, low_stock_threshold,
      expiry_date, batch_number, status, color_tag, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const info = stmt.run(
    data.name,
    data.generic_name ?? null,
    data.dosage_amount,
    data.dosage_unit,
    data.form,
    data.category ?? null,
    data.instructions ?? null,
    data.stock_quantity ?? 0,
    data.stock_unit,
    data.low_stock_threshold ?? 5,
    data.expiry_date ?? null,
    data.batch_number ?? null,
    data.status ?? 'active',
    data.color_tag ?? '#10B981',
    now,
    now
  );
  return findById(Number(info.lastInsertRowid), db);
}

const ALLOWED_UPDATE_FIELDS = [
  'name',
  'generic_name',
  'dosage_amount',
  'dosage_unit',
  'form',
  'category',
  'instructions',
  'stock_quantity',
  'stock_unit',
  'low_stock_threshold',
  'expiry_date',
  'batch_number',
  'status',
  'color_tag'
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

  db.prepare(`UPDATE medicines SET ${updates.join(', ')} WHERE id = ?`).run(...params);
  return findById(id, db);
}

function updateStock(id, newStockQuantity, db = getDb()) {
  const now = new Date().toISOString();
  db.prepare('UPDATE medicines SET stock_quantity = ?, updated_at = ? WHERE id = ?').run(
    newStockQuantity,
    now,
    id
  );
  return findById(id, db);
}

function remove(id, db = getDb()) {
  const info = db.prepare('DELETE FROM medicines WHERE id = ?').run(id);
  return info.changes > 0;
}

function countAll(db = getDb()) {
  const row = db.prepare('SELECT COUNT(*) AS total FROM medicines').get();
  return row ? row.total : 0;
}

function listCategories(db = getDb()) {
  return db
    .prepare("SELECT DISTINCT category FROM medicines WHERE category IS NOT NULL AND category != '' ORDER BY LOWER(category) ASC")
    .all()
    .map((r) => r.category);
}

module.exports = {
  findAll,
  findById,
  create,
  update,
  updateStock,
  remove,
  countAll,
  listCategories
};
