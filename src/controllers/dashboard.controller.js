const dashboardService = require('../services/dashboard.service');

function getSummary(req, res, next) {
  try {
    const data = dashboardService.getDashboardSummary();
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

module.exports = { getSummary };
