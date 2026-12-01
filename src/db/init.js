const fs = require('node:fs');
const path = require('node:path');
const { getDb, closeDb } = require('../config/db');

const DEFAULT_SETTINGS = [
  ['user_name', 'My Health Profile'],
  ['expiry_warning_days', '30'],
  ['missed_grace_minutes', '120'],
  ['default_snooze_minutes', '10'],
  ['browser_notifications_enabled', 'true'],
  ['sound_enabled', 'true'],
  ['theme', 'light']
];

function initializeDatabase(db = getDb()) {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  db.exec(schemaSql);

  const now = new Date().toISOString();
  const insertSetting = db.prepare(
    'INSERT OR IGNORE INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)'
  );
  for (const [key, value] of DEFAULT_SETTINGS) {
    insertSetting.run(key, value, now);
  }
}

if (require.main === module) {
  try {
    initializeDatabase();
    console.log('SQLite schema initialized successfully.');
  } finally {
    closeDb();
  }
}

module.exports = { initializeDatabase, DEFAULT_SETTINGS };
