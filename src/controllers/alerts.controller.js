const alertsService = require('../services/alerts.service');

function list(req, res, next) {
  try {
    const data = alertsService.getAlerts();
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

module.exports = { list };
