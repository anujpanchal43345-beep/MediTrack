const analyticsService = require('../services/analytics.service');

function getAll(req, res, next) {
  try {
    const range = req.query.range || '30d';
    const data = analyticsService.getAnalyticsData(range);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

function overview(req, res, next) {
  try {
    const data = analyticsService.getAnalyticsData(req.query.range || '30d');
    res.json({ success: true, data: data.overview });
  } catch (err) {
    next(err);
  }
}

function trend(req, res, next) {
  try {
    const data = analyticsService.getAnalyticsData(req.query.range || '30d');
    res.json({ success: true, data: data.trend });
  } catch (err) {
    next(err);
  }
}

function byMedicine(req, res, next) {
  try {
    const data = analyticsService.getAnalyticsData(req.query.range || '30d');
    res.json({ success: true, data: data.by_medicine });
  } catch (err) {
    next(err);
  }
}

function byTimeOfDay(req, res, next) {
  try {
    const data = analyticsService.getAnalyticsData(req.query.range || '30d');
    res.json({ success: true, data: data.by_time_of_day });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getAll,
  overview,
  trend,
  byMedicine,
  byTimeOfDay
};
