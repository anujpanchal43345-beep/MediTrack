const { getDb } = require('../config/db');
const { getLocalDateStr } = require('../utils/dateTime');
const medicinesRepo = require('../repositories/medicines.repo');
const settingsRepo = require('../repositories/settings.repo');
const { enrichMedicine } = require('./medicines.service');
const { getDailySchedule } = require('./schedules.service');

function getAlerts(db = getDb()) {
  const warningDaysRaw = Number(settingsRepo.get('expiry_warning_days', '30', db));
  const warningDays = Number.isFinite(warningDaysRaw) && warningDaysRaw >= 0 ? warningDaysRaw : 30;
  const today = getLocalDateStr();

  const nonArchived = medicinesRepo
    .findAll({ status: 'all' }, db)
    .filter((m) => m.status !== 'archived')
    .map((m) => enrichMedicine(m, warningDays, today));

  const expired = nonArchived.filter((m) => m.expiry_status === 'expired');
  const expiring_soon = nonArchived
    .filter((m) => m.expiry_status === 'expiring_soon')
    .sort((a, b) => a.days_until_expiry - b.days_until_expiry);
  const low_stock = nonArchived
    .filter((m) => m.is_low_stock)
    .sort((a, b) => a.stock_quantity - b.stock_quantity);

  const daily = getDailySchedule(today, db);
  const due_or_overdue = daily.slots.filter(
    (s) => s.display_status === 'due_now' || s.status === 'missed' || s.status === 'snoozed'
  );

  return {
    summary: {
      total_alerts: expired.length + expiring_soon.length + low_stock.length,
      expired_count: expired.length,
      expiring_soon_count: expiring_soon.length,
      low_stock_count: low_stock.length,
      due_or_overdue_count: due_or_overdue.length
    },
    expired,
    expiring_soon,
    low_stock,
    due_or_overdue
  };
}

module.exports = { getAlerts };
