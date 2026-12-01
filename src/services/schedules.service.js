const { getDb, runInTransaction } = require('../config/db');
const { AppError } = require('../utils/AppError');
const {
  getLocalDateStr,
  getLocalTimeStr,
  addDays,
  timeToMinutes,
  isScheduleActiveOnDate,
  getTimeBucket
} = require('../utils/dateTime');
const { roundQty } = require('../utils/numbers');
const medicinesRepo = require('../repositories/medicines.repo');
const schedulesRepo = require('../repositories/schedules.repo');
const logsRepo = require('../repositories/logs.repo');
const settingsRepo = require('../repositories/settings.repo');

function getGraceMinutes(db) {
  const raw = Number(settingsRepo.get('missed_grace_minutes', '120', db));
  return Number.isFinite(raw) && raw >= 5 ? raw : 120;
}

function listSchedules(filters = {}, db = getDb()) {
  return schedulesRepo.findAll(filters, db);
}

function createSchedule(medicineId, payload, db = getDb()) {
  const med = medicinesRepo.findById(medicineId, db);
  if (!med) {
    throw new AppError(404, 'NOT_FOUND', `Medicine with ID ${medicineId} was not found.`);
  }
  if (med.status === 'archived') {
    throw new AppError(400, 'VALIDATION_ERROR', 'Cannot add a schedule to an archived medicine. Reactivate it first.');
  }
  return schedulesRepo.create({ ...payload, medicine_id: medicineId }, db);
}

function updateSchedule(id, payload, db = getDb()) {
  const existing = schedulesRepo.findById(id, db);
  if (!existing) {
    throw new AppError(404, 'NOT_FOUND', `Schedule with ID ${id} was not found.`);
  }
  return schedulesRepo.update(id, payload, db);
}

function deleteSchedule(id, db = getDb()) {
  const existing = schedulesRepo.findById(id, db);
  if (!existing) {
    throw new AppError(404, 'NOT_FOUND', `Schedule with ID ${id} was not found.`);
  }
  schedulesRepo.remove(id, db);
  return { deleted: true, id };
}

function isSlotOverdue(slotDate, scheduledTime, nowDate, nowTime, graceMinutes) {
  if (slotDate < nowDate) return true;
  if (slotDate > nowDate) return false;
  const slotMins = timeToMinutes(scheduledTime);
  const nowMins = timeToMinutes(nowTime);
  return nowMins - slotMins > graceMinutes;
}

function reconcileMissedDoses({ dates = null, lookbackDays = 7 } = {}, db = getDb()) {
  const now = new Date();
  const today = getLocalDateStr(now);
  const nowTime = getLocalTimeStr(now);
  const graceMinutes = getGraceMinutes(db);
  const nowIso = now.toISOString();

  const targetDates =
    Array.isArray(dates) && dates.length > 0
      ? dates
      : Array.from({ length: lookbackDays + 1 }, (_, i) => addDays(today, -lookbackDays + i));

  const activeSchedules = schedulesRepo.findAll({ activeOnly: true }, db);

  return runInTransaction((txDb) => {
    let newlyMarkedMissed = 0;

    for (const dateStr of targetDates) {
      if (dateStr > today) continue;
      const existingLogs = logsRepo.findByDate(dateStr, txDb);
      const logBySchedule = new Map();
      for (const log of existingLogs) {
        if (log.schedule_id !== null) {
          logBySchedule.set(log.schedule_id, log);
        }
      }

      for (const sched of activeSchedules) {
        if (!isScheduleActiveOnDate(sched, dateStr)) continue;
        const existingLog = logBySchedule.get(sched.id);

        if (existingLog) {
          if (existingLog.status === 'pending' || existingLog.status === 'snoozed') {
            const snoozedExpired =
              existingLog.status === 'snoozed' && existingLog.snoozed_until
                ? existingLog.snoozed_until <= nowIso && isSlotOverdue(dateStr, sched.scheduled_time, today, nowTime, graceMinutes)
                : isSlotOverdue(dateStr, sched.scheduled_time, today, nowTime, graceMinutes);

            if (snoozedExpired) {
              logsRepo.update(
                existingLog.id,
                {
                  status: 'missed',
                  snoozed_until: null,
                  notes: existingLog.notes || 'Auto-marked missed after grace window'
                },
                txDb
              );
              newlyMarkedMissed += 1;
            }
          }
          continue;
        }

        if (isSlotOverdue(dateStr, sched.scheduled_time, today, nowTime, graceMinutes)) {
          logsRepo.create(
            {
              medicine_id: sched.medicine_id,
              schedule_id: sched.id,
              medicine_name_snapshot: sched.medicine_name,
              dosage_snapshot: `${sched.dosage_amount} ${sched.dosage_unit}`,
              stock_unit_snapshot: sched.stock_unit,
              scheduled_date: dateStr,
              scheduled_time: sched.scheduled_time,
              status: 'missed',
              quantity_deducted: 0,
              notes: 'Auto-marked missed after grace window'
            },
            txDb
          );
          newlyMarkedMissed += 1;
        }
      }
    }

    return { newlyMarkedMissed };
  }, db);
}

function getDailySchedule(dateStr, db = getDb()) {
  const now = new Date();
  const today = getLocalDateStr(now);
  const nowTime = getLocalTimeStr(now);
  const nowMins = timeToMinutes(nowTime);
  const graceMinutes = getGraceMinutes(db);

  if (dateStr <= today) {
    reconcileMissedDoses({ dates: [dateStr] }, db);
  }

  const activeSchedules = schedulesRepo.findAll({ activeOnly: true }, db);
  const existingLogs = logsRepo.findByDate(dateStr, db);
  const logBySchedule = new Map();
  const extraLogs = [];

  for (const log of existingLogs) {
    if (log.schedule_id !== null) {
      logBySchedule.set(log.schedule_id, log);
    } else {
      extraLogs.push(log);
    }
  }

  const slots = [];

  for (const sched of activeSchedules) {
    if (!isScheduleActiveOnDate(sched, dateStr)) continue;
    const log = logBySchedule.get(sched.id) || null;
    if (log) logBySchedule.delete(sched.id);

    let displayStatus = 'upcoming';
    if (log) {
      displayStatus = log.status;
    } else if (dateStr === today) {
      const slotMins = timeToMinutes(sched.scheduled_time);
      if (nowMins >= slotMins && nowMins - slotMins <= graceMinutes) {
        displayStatus = 'due_now';
      } else if (nowMins < slotMins) {
        displayStatus = 'upcoming';
      }
    } else if (dateStr > today) {
      displayStatus = 'upcoming';
    }

    slots.push({
      schedule_id: sched.id,
      log_id: log ? log.id : null,
      medicine_id: sched.medicine_id,
      medicine_name: sched.medicine_name,
      generic_name: sched.generic_name,
      dosage_amount: sched.dosage_amount,
      dosage_unit: sched.dosage_unit,
      form: sched.form,
      instructions: sched.instructions,
      dose_per_intake: roundQty(sched.dose_per_intake),
      stock_quantity: roundQty(sched.stock_quantity),
      stock_unit: sched.stock_unit,
      low_stock_threshold: roundQty(sched.low_stock_threshold),
      expiry_date: sched.expiry_date,
      color_tag: sched.color_tag,
      scheduled_date: dateStr,
      scheduled_time: sched.scheduled_time,
      time_bucket: getTimeBucket(sched.scheduled_time),
      frequency_type: sched.frequency_type,
      reminder_enabled: Boolean(sched.reminder_enabled),
      snooze_minutes: sched.snooze_minutes,
      status: log ? log.status : 'pending',
      display_status: displayStatus,
      taken_at: log ? log.taken_at : null,
      snoozed_until: log ? log.snoozed_until : null,
      notes: log ? log.notes : null,
      is_adhoc: false
    });
  }

  // Include any historical/orphaned scheduled or ad-hoc logs already recorded on that date
  for (const leftoverLog of [...logBySchedule.values(), ...extraLogs]) {
    slots.push({
      schedule_id: leftoverLog.schedule_id,
      log_id: leftoverLog.id,
      medicine_id: leftoverLog.medicine_id,
      medicine_name: leftoverLog.medicine_name_snapshot,
      generic_name: null,
      dosage_amount: null,
      dosage_unit: null,
      dosage_snapshot: leftoverLog.dosage_snapshot,
      form: null,
      instructions: null,
      dose_per_intake: leftoverLog.quantity_deducted || 1,
      stock_quantity: null,
      stock_unit: leftoverLog.stock_unit_snapshot,
      low_stock_threshold: null,
      expiry_date: null,
      color_tag: leftoverLog.color_tag || '#64748B',
      scheduled_date: leftoverLog.scheduled_date,
      scheduled_time: leftoverLog.scheduled_time,
      time_bucket: getTimeBucket(leftoverLog.scheduled_time),
      frequency_type: leftoverLog.schedule_id ? 'scheduled' : 'adhoc',
      reminder_enabled: false,
      snooze_minutes: 10,
      status: leftoverLog.status,
      display_status: leftoverLog.status,
      taken_at: leftoverLog.taken_at,
      snoozed_until: leftoverLog.snoozed_until,
      notes: leftoverLog.notes,
      is_adhoc: leftoverLog.schedule_id === null,
      is_archived_medicine: leftoverLog.current_medicine_status === 'archived'
    });
  }

  slots.sort((a, b) => a.scheduled_time.localeCompare(b.scheduled_time) || a.medicine_name.localeCompare(b.medicine_name));

  const counts = {
    total: slots.length,
    taken: slots.filter((s) => s.status === 'taken').length,
    skipped: slots.filter((s) => s.status === 'skipped').length,
    missed: slots.filter((s) => s.status === 'missed').length,
    pending: slots.filter((s) => s.status === 'pending' || s.status === 'snoozed').length
  };

  return {
    date: dateStr,
    is_today: dateStr === today,
    counts,
    slots
  };
}

function getDueReminders(db = getDb()) {
  const now = new Date();
  const today = getLocalDateStr(now);
  const nowTime = getLocalTimeStr(now);
  const nowIso = now.toISOString();
  const daily = getDailySchedule(today, db);

  const due = daily.slots.filter((slot) => {
    if (slot.is_adhoc || !slot.reminder_enabled) return false;
    if (slot.status === 'taken' || slot.status === 'skipped' || slot.status === 'missed') {
      return false;
    }
    if (slot.status === 'snoozed') {
      return Boolean(slot.snoozed_until && slot.snoozed_until <= nowIso);
    }
    return slot.scheduled_time <= nowTime;
  });

  return {
    checked_at: nowIso,
    today,
    due
  };
}

module.exports = {
  listSchedules,
  createSchedule,
  updateSchedule,
  deleteSchedule,
  reconcileMissedDoses,
  getDailySchedule,
  getDueReminders
};
