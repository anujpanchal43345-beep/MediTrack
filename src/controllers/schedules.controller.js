const schedulesService = require('../services/schedules.service');
const { parsePositiveId, validateSchedulePayload } = require('../middleware/validate');
const { getLocalDateStr, isValidDateStr } = require('../utils/dateTime');
const { AppError } = require('../utils/AppError');

function list(req, res, next) {
  try {
    const medicineId = req.query.medicineId ? parsePositiveId(req.query.medicineId, 'medicineId') : null;
    const activeOnly = req.query.active === 'true';
    const data = schedulesService.listSchedules({ medicineId, activeOnly });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

function daily(req, res, next) {
  try {
    const dateStr = req.query.date || getLocalDateStr();
    if (!isValidDateStr(dateStr)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Date query parameter must be YYYY-MM-DD.');
    }
    const data = schedulesService.getDailySchedule(dateStr);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

function dueReminders(req, res, next) {
  try {
    const data = schedulesService.getDueReminders();
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

function create(req, res, next) {
  try {
    const medicineId = parsePositiveId(req.body?.medicine_id, 'medicine_id');
    const cleanData = validateSchedulePayload(req.body || {}, { isUpdate: false });
    const created = schedulesService.createSchedule(medicineId, cleanData);
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
}

function update(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id, 'schedule ID');
    const cleanData = validateSchedulePayload(req.body || {}, { isUpdate: true });
    const updated = schedulesService.updateSchedule(id, cleanData);
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

function remove(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id, 'schedule ID');
    const data = schedulesService.deleteSchedule(id);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  list,
  daily,
  dueReminders,
  create,
  update,
  remove
};
