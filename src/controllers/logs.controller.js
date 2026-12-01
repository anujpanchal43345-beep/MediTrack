const logsService = require('../services/logs.service');
const { parsePositiveId, cleanString, LOG_STATUSES } = require('../middleware/validate');
const { isValidDateStr, getLocalDateStr } = require('../utils/dateTime');
const { AppError } = require('../utils/AppError');

function parseHistoryQuery(query) {
  const { from, to, medicineId, status, page, limit } = query || {};
  if (from && !isValidDateStr(from)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid "from" date. Use YYYY-MM-DD.');
  }
  if (to && !isValidDateStr(to)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid "to" date. Use YYYY-MM-DD.');
  }
  if (status && status !== 'all' && !LOG_STATUSES.includes(status)) {
    throw new AppError(400, 'VALIDATION_ERROR', `Invalid status filter.`);
  }
  let parsedMedId = 'all';
  if (medicineId && medicineId !== 'all') {
    parsedMedId = parsePositiveId(medicineId, 'medicineId');
  }
  return { from, to, medicineId: parsedMedId, status, page, limit };
}

function list(req, res, next) {
  try {
    const filters = parseHistoryQuery(req.query);
    const result = logsService.getHistory(filters);
    res.json({
      success: true,
      data: {
        items: result.items,
        summary: result.summary
      },
      meta: result.meta
    });
  } catch (err) {
    next(err);
  }
}

function exportCsv(req, res, next) {
  try {
    const filters = parseHistoryQuery(req.query);
    const csv = logsService.exportHistoryCsv(filters);
    const filename = `meditrack-history-${getLocalDateStr()}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  } catch (err) {
    next(err);
  }
}

function take(req, res, next) {
  try {
    const scheduleId = parsePositiveId(req.body?.schedule_id, 'schedule_id');
    const result = logsService.takeScheduledDose({
      schedule_id: scheduleId,
      scheduled_date: req.body?.scheduled_date,
      quantity_deducted: req.body?.quantity_deducted,
      notes: cleanString(req.body?.notes, 250),
      allow_partial_clamp: Boolean(req.body?.allow_partial_clamp)
    });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

function skip(req, res, next) {
  try {
    const scheduleId = parsePositiveId(req.body?.schedule_id, 'schedule_id');
    const result = logsService.skipScheduledDose({
      schedule_id: scheduleId,
      scheduled_date: req.body?.scheduled_date,
      notes: cleanString(req.body?.notes, 250)
    });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

function snooze(req, res, next) {
  try {
    const scheduleId = parsePositiveId(req.body?.schedule_id, 'schedule_id');
    const result = logsService.snoozeScheduledDose({
      schedule_id: scheduleId,
      scheduled_date: req.body?.scheduled_date,
      snooze_minutes: req.body?.snooze_minutes
    });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

function adhoc(req, res, next) {
  try {
    const medicineId = parsePositiveId(req.body?.medicine_id, 'medicine_id');
    const result = logsService.logAdhocDose({
      medicine_id: medicineId,
      quantity: req.body?.quantity,
      notes: cleanString(req.body?.notes, 250),
      allow_partial_clamp: Boolean(req.body?.allow_partial_clamp)
    });
    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  list,
  exportCsv,
  take,
  skip,
  snooze,
  adhoc
};
