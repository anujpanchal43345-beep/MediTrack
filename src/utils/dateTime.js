function pad2(num) {
  return String(num).padStart(2, '0');
}

function getLocalDateStr(date = new Date()) {
  const y = date.getFullYear();
  const m = pad2(date.getMonth() + 1);
  const d = pad2(date.getDate());
  return `${y}-${m}-${d}`;
}

function getLocalTimeStr(date = new Date()) {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

function parseDateParts(dateStr) {
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return null;
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return null;
  }
  return { y, m, d, utcMs: dt.getTime(), dayOfWeek: dt.getUTCDay() };
}

function isValidDateStr(dateStr) {
  return parseDateParts(dateStr) !== null;
}

function isValidTimeStr(timeStr) {
  if (typeof timeStr !== 'string' || !/^\d{2}:\d{2}$/.test(timeStr)) {
    return false;
  }
  const [h, m] = timeStr.split(':').map(Number);
  return h >= 0 && h <= 23 && m >= 0 && m <= 59;
}

function addDays(dateStr, deltaDays) {
  const parts = parseDateParts(dateStr);
  if (!parts) return null;
  const dt = new Date(parts.utcMs + deltaDays * 86400000);
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

function daysBetween(startDateStr, endDateStr) {
  const a = parseDateParts(startDateStr);
  const b = parseDateParts(endDateStr);
  if (!a || !b) return null;
  return Math.round((b.utcMs - a.utcMs) / 86400000);
}

function timeToMinutes(timeStr) {
  const [h, m] = timeStr.split(':').map(Number);
  return h * 60 + m;
}

function addMinutesToLocalDateTime(dateStr, timeStr, minutesToAdd) {
  const parts = parseDateParts(dateStr);
  if (!parts || !isValidTimeStr(timeStr)) return null;
  const [h, m] = timeStr.split(':').map(Number);
  const dt = new Date(parts.y, parts.m - 1, parts.d, h, m, 0, 0);
  dt.setMinutes(dt.getMinutes() + minutesToAdd);
  return dt.toISOString();
}

function isScheduleActiveOnDate(schedule, targetDateStr) {
  if (!schedule || !schedule.is_active) return false;
  if (targetDateStr < schedule.start_date) return false;
  if (schedule.end_date && targetDateStr > schedule.end_date) return false;

  if (schedule.frequency_type === 'daily') {
    return true;
  }

  if (schedule.frequency_type === 'specific_days') {
    let days = [];
    try {
      days = Array.isArray(schedule.days_of_week)
        ? schedule.days_of_week
        : JSON.parse(schedule.days_of_week || '[]');
    } catch {
      days = [];
    }
    const parts = parseDateParts(targetDateStr);
    return Boolean(parts && days.includes(parts.dayOfWeek));
  }

  if (schedule.frequency_type === 'interval_days') {
    const interval = Number(schedule.interval_days || 1);
    const diff = daysBetween(schedule.start_date, targetDateStr);
    return diff !== null && diff >= 0 && diff % interval === 0;
  }

  return false;
}

function getTimeBucket(timeStr) {
  const mins = timeToMinutes(timeStr);
  if (mins >= 300 && mins < 720) return 'morning';     // 05:00 - 11:59
  if (mins >= 720 && mins < 1020) return 'afternoon';  // 12:00 - 16:59
  if (mins >= 1020 && mins < 1260) return 'evening';   // 17:00 - 20:59
  return 'night';                                      // 21:00 - 04:59
}

module.exports = {
  getLocalDateStr,
  getLocalTimeStr,
  parseDateParts,
  isValidDateStr,
  isValidTimeStr,
  addDays,
  daysBetween,
  timeToMinutes,
  addMinutesToLocalDateTime,
  isScheduleActiveOnDate,
  getTimeBucket
};
