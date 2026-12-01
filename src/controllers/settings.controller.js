const settingsService = require('../services/settings.service');
const { getLocalDateStr } = require('../utils/dateTime');

function get(req, res, next) {
  try {
    const data = settingsService.getSettings();
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

function update(req, res, next) {
  try {
    const data = settingsService.updateSettings(req.body || {});
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

function backup(req, res, next) {
  try {
    const snapshot = settingsService.getBackupSnapshot();
    const filename = `meditrack-backup-${getLocalDateStr()}.json`;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(JSON.stringify(snapshot, null, 2));
  } catch (err) {
    next(err);
  }
}

function resetDemo(req, res, next) {
  try {
    const result = settingsService.resetDemo();
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  get,
  update,
  backup,
  resetDemo
};
