const { getDb } = require('../config/db');
const { AppError } = require('../utils/AppError');
const settingsRepo = require('../repositories/settings.repo');
const medicinesRepo = require('../repositories/medicines.repo');
const schedulesRepo = require('../repositories/schedules.repo');
const logsRepo = require('../repositories/logs.repo');
const stockTxRepo = require('../repositories/stockTransactions.repo');
const { seedDemoData } = require('../db/seed');

const ALLOWED_KEYS = {
  user_name: (v) => typeof v === 'string' && v.trim().length >= 1 && v.trim().length <= 80,
  expiry_warning_days: (v) => Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= 365,
  missed_grace_minutes: (v) => Number.isInteger(Number(v)) && Number(v) >= 5 && Number(v) <= 720,
  default_snooze_minutes: (v) => Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= 120,
  browser_notifications_enabled: (v) => v === true || v === false || v === 'true' || v === 'false',
  sound_enabled: (v) => v === true || v === false || v === 'true' || v === 'false',
  theme: (v) => v === 'light' || v === 'dark'
};

function getSettings(db = getDb()) {
  const raw = settingsRepo.getAll(db);
  return {
    user_name: raw.user_name || 'My Health Profile',
    expiry_warning_days: Number(raw.expiry_warning_days || 30),
    missed_grace_minutes: Number(raw.missed_grace_minutes || 120),
    default_snooze_minutes: Number(raw.default_snooze_minutes || 10),
    browser_notifications_enabled: raw.browser_notifications_enabled !== 'false',
    sound_enabled: raw.sound_enabled !== 'false',
    theme: raw.theme === 'dark' ? 'dark' : 'light'
  };
}

function updateSettings(payload, db = getDb()) {
  const errors = [];
  const clean = {};

  for (const [key, value] of Object.entries(payload || {})) {
    if (!Object.prototype.hasOwnProperty.call(ALLOWED_KEYS, key)) {
      errors.push({ field: key, message: `Unknown setting key "${key}".` });
      continue;
    }
    if (!ALLOWED_KEYS[key](value)) {
      errors.push({ field: key, message: `Invalid value for "${key}".` });
      continue;
    }
    clean[key] = typeof value === 'string' ? value.trim() : String(value);
  }

  if (errors.length > 0) {
    throw new AppError(400, 'VALIDATION_ERROR', errors[0].message, errors);
  }

  settingsRepo.setMany(clean, db);
  return getSettings(db);
}

function getBackupSnapshot(db = getDb()) {
  return {
    exported_at: new Date().toISOString(),
    app: 'MediTrack',
    version: '1.0.0',
    settings: getSettings(db),
    medicines: medicinesRepo.findAll({ status: 'all' }, db),
    schedules: schedulesRepo.findAll({}, db),
    dose_logs: logsRepo.findAllForExport({}, db),
    stock_transactions: stockTxRepo.findRecent(500, db)
  };
}

function resetDemo(db = getDb()) {
  return seedDemoData({ reset: true }, db);
}

module.exports = {
  getSettings,
  updateSettings,
  getBackupSnapshot,
  resetDemo
};
