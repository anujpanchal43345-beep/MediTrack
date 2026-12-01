const { getDb } = require('../config/db');
const { getLocalDateStr } = require('../utils/dateTime');
const medicinesRepo = require('../repositories/medicines.repo');
const { getDailySchedule, reconcileMissedDoses } = require('./schedules.service');
const { getAlerts } = require('./alerts.service');
const { getAnalyticsData } = require('./analytics.service');

function getDashboardSummary(db = getDb()) {
  const today = getLocalDateStr();
  const reconcileResult = reconcileMissedDoses({ lookbackDays: 7 }, db);
  const daily = getDailySchedule(today, db);
  const alerts = getAlerts(db);
  const analytics7d = getAnalyticsData('7d', db);
  const activeMedicines = medicinesRepo.findAll({ status: 'active' }, db);

  const resolvedToday = daily.counts.taken + daily.counts.skipped + daily.counts.missed;
  const todayAdherencePct =
    resolvedToday > 0 ? Math.round((daily.counts.taken / resolvedToday) * 100) : null;

  return {
    date: today,
    kpis: {
      active_medicines: activeMedicines.length,
      due_today_pending: daily.counts.pending,
      total_today: daily.counts.total,
      taken_today: daily.counts.taken,
      today_adherence_pct: todayAdherencePct,
      adherence_7d_pct: analytics7d.overview.adherence_pct,
      streak_days: analytics7d.overview.streak_days,
      low_stock_count: alerts.summary.low_stock_count,
      expiry_alert_count: alerts.summary.expired_count + alerts.summary.expiring_soon_count
    },
    reconciled_missed_count: reconcileResult.newlyMarkedMissed,
    today_schedule: daily.slots,
    alerts,
    adherence_7d_trend: analytics7d.trend
  };
}

module.exports = { getDashboardSummary };
