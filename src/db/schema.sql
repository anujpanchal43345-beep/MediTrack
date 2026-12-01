PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS medicines (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  generic_name TEXT,
  dosage_amount REAL NOT NULL CHECK (dosage_amount > 0),
  dosage_unit TEXT NOT NULL,
  form TEXT NOT NULL CHECK (form IN ('tablet', 'capsule', 'syrup', 'drops', 'inhaler', 'injection', 'ointment', 'other')),
  category TEXT,
  instructions TEXT,
  stock_quantity REAL NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
  stock_unit TEXT NOT NULL CHECK (stock_unit IN ('tablets', 'capsules', 'ml', 'drops', 'puffs', 'vials', 'sachets', 'units')),
  low_stock_threshold REAL NOT NULL DEFAULT 5 CHECK (low_stock_threshold >= 0),
  expiry_date TEXT,
  batch_number TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'archived')),
  color_tag TEXT NOT NULL DEFAULT '#10B981',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS schedules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  medicine_id INTEGER NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
  dose_per_intake REAL NOT NULL DEFAULT 1 CHECK (dose_per_intake > 0),
  scheduled_time TEXT NOT NULL,
  frequency_type TEXT NOT NULL CHECK (frequency_type IN ('daily', 'specific_days', 'interval_days')),
  days_of_week TEXT,
  interval_days INTEGER CHECK (interval_days IS NULL OR interval_days >= 1),
  start_date TEXT NOT NULL,
  end_date TEXT,
  reminder_enabled INTEGER NOT NULL DEFAULT 1 CHECK (reminder_enabled IN (0, 1)),
  snooze_minutes INTEGER NOT NULL DEFAULT 10 CHECK (snooze_minutes BETWEEN 1 AND 120),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS dose_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  medicine_id INTEGER REFERENCES medicines(id) ON DELETE SET NULL,
  schedule_id INTEGER REFERENCES schedules(id) ON DELETE SET NULL,
  medicine_name_snapshot TEXT NOT NULL,
  dosage_snapshot TEXT NOT NULL,
  stock_unit_snapshot TEXT NOT NULL,
  scheduled_date TEXT NOT NULL,
  scheduled_time TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'taken', 'skipped', 'missed', 'snoozed')),
  taken_at TEXT,
  snoozed_until TEXT,
  quantity_deducted REAL NOT NULL DEFAULT 0 CHECK (quantity_deducted >= 0),
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS stock_transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  medicine_id INTEGER NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
  dose_log_id INTEGER REFERENCES dose_logs(id) ON DELETE SET NULL,
  transaction_type TEXT NOT NULL CHECK (transaction_type IN ('initial', 'dose_taken', 'refill', 'adjustment', 'expired_discard')),
  quantity_change REAL NOT NULL,
  quantity_after REAL NOT NULL CHECK (quantity_after >= 0),
  note TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_dose_logs_unique_slot
  ON dose_logs(schedule_id, scheduled_date)
  WHERE schedule_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_dose_logs_date_status
  ON dose_logs(scheduled_date, status);

CREATE INDEX IF NOT EXISTS idx_dose_logs_medicine_date
  ON dose_logs(medicine_id, scheduled_date);

CREATE INDEX IF NOT EXISTS idx_schedules_medicine_active
  ON schedules(medicine_id, is_active);

CREATE INDEX IF NOT EXISTS idx_medicines_status_expiry
  ON medicines(status, expiry_date);

CREATE INDEX IF NOT EXISTS idx_stock_tx_medicine_created
  ON stock_transactions(medicine_id, created_at);
