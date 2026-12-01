const { getDb } = require('../config/db');
const { AppError } = require('../utils/AppError');
const { getLocalDateStr, addDays, getTimeBucket } = require('../utils/dateTime');
const logsRepo = require('../repositories/logs.repo');
const { reconcileMissedDoses } = require('./schedules.service');

const RANGE_DAYS = {
  '7d': 7,
  '30d': 30,
  '90d': 90
};

function parseRange(range = '30d') {
  if (!Object.prototype.hasOwnProperty.call(RANGE_DAYS, range)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Range must be one of: 7d, 30d, 90d.');
  }
  return RANGE_DAYS[range];
}

function getAnalyticsData(range = '30d', db = getDb()) {
  const days = parseRange(range);
  const today = getLocalDateStr();
  const fromDate = addDays(today, -(days - 1));

  reconcileMissedDoses({ lookbackDays: Math.min(days, 14) }, db);

  const logs = logsRepo.findInRange(fromDate, today, db);
  const resolvedLogs = logs.filter((l) => ['taken', 'skipped', 'missed'].includes(l.status));

  const takenCount = resolvedLogs.filter((l) => l.status === 'taken').length;
  const skippedCount = resolvedLogs.filter((l) => l.status === 'skipped').length;
  const missedCount = resolvedLogs.filter((l) => l.status === 'missed').length;
  const totalResolved = resolvedLogs.length;

  const adherenceRate = totalResolved > 0 ? Math.round((takenCount / totalResolved) * 100) : 0;

  // Daily trend across full requested range
  const byDate = new Map();
  for (let i = 0; i < days; i += 1) {
    const d = addDays(fromDate, i);
    byDate.set(d, { date: d, taken: 0, skipped: 0, missed: 0, total: 0, adherence_pct: null });
  }

  for (const log of resolvedLogs) {
    const bucket = byDate.get(log.scheduled_date);
    if (!bucket) continue;
    bucket.total += 1;
    if (log.status === 'taken') bucket.taken += 1;
    else if (log.status === 'skipped') bucket.skipped += 1;
    else if (log.status === 'missed') bucket.missed += 1;
  }

  const trend = [];
  for (const item of byDate.values()) {
    item.adherence_pct = item.total > 0 ? Math.round((item.taken / item.total) * 100) : null;
    trend.push(item);
  }

  // Current streak (consecutive resolved days from today/yesterday backwards with 100% taken)
  let streakDays = 0;
  for (let i = trend.length - 1; i >= 0; i -= 1) {
    const day = trend[i];
    if (day.date === today && day.total === 0) continue;
    if (day.total > 0 && day.taken === day.total) {
      streakDays += 1;
    } else if (day.total > 0) {
      break;
    }
  }

  // Breakdown by medicine (preserving archived medicines via snapshot names)
  const medStatsMap = new Map();
  for (const log of resolvedLogs) {
    const key = log.medicine_id ? `id:${log.medicine_id}` : `name:${log.medicine_name_snapshot}`;
    const label =
      log.current_medicine_status === 'archived'
        ? `${log.medicine_name_snapshot} (Archived)`
        : log.medicine_name_snapshot;

    if (!medStatsMap.has(key)) {
      medStatsMap.set(key, {
        medicine_id: log.medicine_id,
        name: label,
        color_tag: log.color_tag || '#64748B',
        taken: 0,
        skipped: 0,
        missed: 0,
        total: 0,
        adherence_pct: 0
      });
    }
    const entry = medStatsMap.get(key);
    entry.total += 1;
    if (log.status === 'taken') entry.taken += 1;
    else if (log.status === 'skipped') entry.skipped += 1;
    else if (log.status === 'missed') entry.missed += 1;
  }

  const byMedicine = [...medStatsMap.values()]
    .map((m) => ({
      ...m,
      adherence_pct: m.total > 0 ? Math.round((m.taken / m.total) * 100) : 0
    }))
    .sort((a, b) => b.total - a.total || b.adherence_pct - a.adherence_pct);

  // Breakdown by time of day
  const buckets = {
    morning: { slot: 'morning', label: 'Morning', taken: 0, skipped: 0, missed: 0, total: 0, adherence_pct: 0 },
    afternoon: { slot: 'afternoon', label: 'Afternoon', taken: 0, skipped: 0, missed: 0, total: 0, adherence_pct: 0 },
    evening: { slot: 'evening', label: 'Evening', taken: 0, skipped: 0, missed: 0, total: 0, adherence_pct: 0 },
    night: { slot: 'night', label: 'Night', taken: 0, skipped: 0, missed: 0, total: 0, adherence_pct: 0 }
  };

  for (const log of resolvedLogs) {
    const bucketKey = getTimeBucket(log.scheduled_time);
    const b = buckets[bucketKey];
    b.total += 1;
    if (log.status === 'taken') b.taken += 1;
    else if (log.status === 'skipped') b.skipped += 1;
    else if (log.status === 'missed') b.missed += 1;
  }

  const byTimeOfDay = Object.values(buckets).map((b) => ({
    ...b,
    adherence_pct: b.total > 0 ? Math.round((b.taken / b.total) * 100) : 0
  }));

  const populatedSlots = byTimeOfDay.filter((b) => b.total > 0);
  const bestTimeSlot =
    populatedSlots.length > 0
      ? [...populatedSlots].sort((a, b) => b.adherence_pct - a.adherence_pct)[0]
      : null;

  return {
    range,
    from_date: fromDate,
    to_date: today,
    overview: {
      adherence_pct: adherenceRate,
      taken: takenCount,
      skipped: skippedCount,
      missed: missedCount,
      total_doses: totalResolved,
      streak_days: streakDays,
      best_time_slot: bestTimeSlot
    },
    trend,
    by_medicine: byMedicine,
    by_time_of_day: byTimeOfDay
  };
}

module.exports = { getAnalyticsData };
