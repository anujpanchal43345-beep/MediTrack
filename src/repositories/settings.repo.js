const { getDb } = require('../config/db');

function getAll(db = getDb()) {
  const rows = db.prepare('SELECT key, value, updated_at FROM app_settings ORDER BY key ASC').all();
  const map = {};
  for (const row of rows) {
    map[row.key] = row.value;
  }
  return map;
}

function get(key, fallback = null, db = getDb()) {
  const row = db.prepare('SELECT value FROM app_settings WHERE key = ?').get(key);
  return row ? row.value : fallback;
}

function setMany(entries, db = getDb()) {
  const now = new Date().toISOString();
  const stmt = db.prepare(`
    INSERT INTO app_settings (key, value, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `);
  for (const [key, value] of Object.entries(entries)) {
    stmt.run(key, String(value), now);
  }
  return getAll(db);
}

module.exports = {
  getAll,
  get,
  setMany
};
