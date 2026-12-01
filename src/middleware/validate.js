const { AppError } = require('../utils/AppError');
const { isValidDateStr, isValidTimeStr } = require('../utils/dateTime');
const { roundQty } = require('../utils/numbers');

const MEDICINE_FORMS = ['tablet', 'capsule', 'syrup', 'drops', 'inhaler', 'injection', 'ointment', 'other'];
const DOSAGE_UNITS = ['mg', 'mcg', 'g', 'ml', 'IU', '%', 'drops', 'units'];
const STOCK_UNITS = ['tablets', 'capsules', 'ml', 'drops', 'puffs', 'vials', 'sachets', 'units'];
const MEDICINE_STATUSES = ['active', 'paused', 'archived'];
const FREQUENCY_TYPES = ['daily', 'specific_days', 'interval_days'];
const LOG_STATUSES = ['pending', 'taken', 'skipped', 'missed', 'snoozed'];

function parsePositiveId(rawId, label = 'id') {
  const num = Number(rawId);
  if (!Number.isInteger(num) || num <= 0) {
    throw new AppError(400, 'VALIDATION_ERROR', `Invalid ${label}. Must be a positive integer.`);
  }
  return num;
}

function cleanString(val, maxLen = 200) {
  if (val === undefined || val === null) return null;
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLen);
}

function assertErrors(errors) {
  if (errors.length > 0) {
    throw new AppError(400, 'VALIDATION_ERROR', errors[0].message, errors);
  }
}

function validateSchedulePayload(payload, { isUpdate = false } = {}) {
  const errors = [];
  const data = {};

  if (!isUpdate || payload.dose_per_intake !== undefined) {
    const qty = roundQty(payload.dose_per_intake ?? 1);
    if (!Number.isFinite(qty) || qty <= 0 || qty > 10000) {
      errors.push({ field: 'dose_per_intake', message: 'Dose per intake must be a positive number.' });
    } else {
      data.dose_per_intake = qty;
    }
  }

  if (!isUpdate || payload.scheduled_time !== undefined) {
    if (!isValidTimeStr(payload.scheduled_time)) {
      errors.push({ field: 'scheduled_time', message: 'Scheduled time must use HH:MM 24-hour format.' });
    } else {
      data.scheduled_time = payload.scheduled_time;
    }
  }

  const freq = payload.frequency_type ?? (isUpdate ? undefined : 'daily');
  if (freq !== undefined) {
    if (!FREQUENCY_TYPES.includes(freq)) {
      errors.push({ field: 'frequency_type', message: `Frequency type must be one of: ${FREQUENCY_TYPES.join(', ')}.` });
    } else {
      data.frequency_type = freq;
    }
  }

  if (freq === 'specific_days' || payload.days_of_week !== undefined) {
    if (freq === 'specific_days') {
      const days = Array.isArray(payload.days_of_week) ? payload.days_of_week : [];
      const uniqueValid = [...new Set(days.map(Number))].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
      if (uniqueValid.length === 0) {
        errors.push({ field: 'days_of_week', message: 'Select at least one day of the week (0-6).' });
      } else {
        data.days_of_week = JSON.stringify(uniqueValid.sort((a, b) => a - b));
      }
    } else if (freq && freq !== 'specific_days') {
      data.days_of_week = null;
    }
  }

  if (freq === 'interval_days' || payload.interval_days !== undefined) {
    if (freq === 'interval_days') {
      const interval = Number(payload.interval_days);
      if (!Number.isInteger(interval) || interval < 1 || interval > 365) {
        errors.push({ field: 'interval_days', message: 'Interval days must be an integer between 1 and 365.' });
      } else {
        data.interval_days = interval;
      }
    } else if (freq && freq !== 'interval_days') {
      data.interval_days = null;
    }
  }

  if (!isUpdate || payload.start_date !== undefined) {
    if (!isValidDateStr(payload.start_date)) {
      errors.push({ field: 'start_date', message: 'Start date must be a valid YYYY-MM-DD date.' });
    } else {
      data.start_date = payload.start_date;
    }
  }

  if (payload.end_date !== undefined) {
    if (payload.end_date === null || payload.end_date === '') {
      data.end_date = null;
    } else if (!isValidDateStr(payload.end_date)) {
      errors.push({ field: 'end_date', message: 'End date must be a valid YYYY-MM-DD date.' });
    } else {
      data.end_date = payload.end_date;
    }
  }

  if (data.start_date && data.end_date && data.end_date < data.start_date) {
    errors.push({ field: 'end_date', message: 'End date cannot be earlier than start date.' });
  }

  if (payload.reminder_enabled !== undefined) {
    data.reminder_enabled = payload.reminder_enabled ? 1 : 0;
  } else if (!isUpdate) {
    data.reminder_enabled = 1;
  }

  if (payload.snooze_minutes !== undefined) {
    const snooze = Number(payload.snooze_minutes);
    if (!Number.isInteger(snooze) || snooze < 1 || snooze > 120) {
      errors.push({ field: 'snooze_minutes', message: 'Snooze minutes must be an integer between 1 and 120.' });
    } else {
      data.snooze_minutes = snooze;
    }
  } else if (!isUpdate) {
    data.snooze_minutes = 10;
  }

  if (payload.is_active !== undefined) {
    data.is_active = payload.is_active ? 1 : 0;
  } else if (!isUpdate) {
    data.is_active = 1;
  }

  assertErrors(errors);
  return data;
}

function validateMedicinePayload(payload, { isUpdate = false } = {}) {
  const errors = [];
  const data = {};

  if (!isUpdate || payload.name !== undefined) {
    const name = cleanString(payload.name, 120);
    if (!name || name.length < 2) {
      errors.push({ field: 'name', message: 'Medicine name must be at least 2 characters.' });
    } else {
      data.name = name;
    }
  }

  if (payload.generic_name !== undefined) {
    data.generic_name = cleanString(payload.generic_name, 120);
  }

  if (!isUpdate || payload.dosage_amount !== undefined) {
    const amt = roundQty(payload.dosage_amount);
    if (!Number.isFinite(amt) || amt <= 0 || amt > 100000) {
      errors.push({ field: 'dosage_amount', message: 'Dosage amount must be greater than 0.' });
    } else {
      data.dosage_amount = amt;
    }
  }

  if (!isUpdate || payload.dosage_unit !== undefined) {
    const unit = cleanString(payload.dosage_unit, 20);
    if (!unit || !DOSAGE_UNITS.includes(unit)) {
      errors.push({ field: 'dosage_unit', message: `Dosage unit must be one of: ${DOSAGE_UNITS.join(', ')}.` });
    } else {
      data.dosage_unit = unit;
    }
  }

  if (!isUpdate || payload.form !== undefined) {
    const form = cleanString(payload.form, 30);
    if (!form || !MEDICINE_FORMS.includes(form)) {
      errors.push({ field: 'form', message: `Form must be one of: ${MEDICINE_FORMS.join(', ')}.` });
    } else {
      data.form = form;
    }
  }

  if (payload.category !== undefined) {
    data.category = cleanString(payload.category, 60);
  }

  if (payload.instructions !== undefined) {
    data.instructions = cleanString(payload.instructions, 300);
  }

  if (!isUpdate || payload.stock_quantity !== undefined) {
    const stock = roundQty(payload.stock_quantity ?? 0);
    if (!Number.isFinite(stock) || stock < 0 || stock > 1000000) {
      errors.push({ field: 'stock_quantity', message: 'Stock quantity cannot be negative.' });
    } else {
      data.stock_quantity = stock;
    }
  }

  if (!isUpdate || payload.stock_unit !== undefined) {
    const stockUnit = cleanString(payload.stock_unit, 20);
    if (!stockUnit || !STOCK_UNITS.includes(stockUnit)) {
      errors.push({ field: 'stock_unit', message: `Stock unit must be one of: ${STOCK_UNITS.join(', ')}.` });
    } else {
      data.stock_unit = stockUnit;
    }
  }

  if (!isUpdate || payload.low_stock_threshold !== undefined) {
    const threshold = roundQty(payload.low_stock_threshold ?? 5);
    if (!Number.isFinite(threshold) || threshold < 0 || threshold > 100000) {
      errors.push({ field: 'low_stock_threshold', message: 'Low stock threshold cannot be negative.' });
    } else {
      data.low_stock_threshold = threshold;
    }
  }

  if (payload.expiry_date !== undefined) {
    if (payload.expiry_date === null || payload.expiry_date === '') {
      data.expiry_date = null;
    } else if (!isValidDateStr(payload.expiry_date)) {
      errors.push({ field: 'expiry_date', message: 'Expiry date must be a valid YYYY-MM-DD date.' });
    } else {
      data.expiry_date = payload.expiry_date;
    }
  }

  if (payload.batch_number !== undefined) {
    data.batch_number = cleanString(payload.batch_number, 60);
  }

  if (payload.status !== undefined) {
    if (!MEDICINE_STATUSES.includes(payload.status)) {
      errors.push({ field: 'status', message: `Status must be one of: ${MEDICINE_STATUSES.join(', ')}.` });
    } else {
      data.status = payload.status;
    }
  } else if (!isUpdate) {
    data.status = 'active';
  }

  if (payload.color_tag !== undefined) {
    const color = cleanString(payload.color_tag, 20);
    if (color && /^#[0-9A-Fa-f]{6}$/.test(color)) {
      data.color_tag = color;
    } else {
      errors.push({ field: 'color_tag', message: 'Color tag must be a valid 6-digit hex color.' });
    }
  } else if (!isUpdate) {
    data.color_tag = '#10B981';
  }

  assertErrors(errors);

  if (!isUpdate && Array.isArray(payload.schedules)) {
    data.schedules = payload.schedules.map((sched) => validateSchedulePayload(sched, { isUpdate: false }));
  }

  return data;
}

module.exports = {
  MEDICINE_FORMS,
  DOSAGE_UNITS,
  STOCK_UNITS,
  MEDICINE_STATUSES,
  FREQUENCY_TYPES,
  LOG_STATUSES,
  parsePositiveId,
  cleanString,
  assertErrors,
  validateMedicinePayload,
  validateSchedulePayload
};
