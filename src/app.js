const path = require('node:path');
const express = require('express');
const apiRouter = require('./routes');
const { securityHeaders } = require('./middleware/securityHeaders');
const { requestLogger } = require('./middleware/requestLogger');
const { errorHandler } = require('./middleware/errorHandler');
const { AppError } = require('./utils/AppError');

function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(securityHeaders);
  app.use(express.json({ limit: '100kb' }));
  app.use(requestLogger);

  app.use('/api/v1', apiRouter);

  app.use('/api', (req, res, next) => {
    next(new AppError(404, 'ROUTE_NOT_FOUND', `API endpoint ${req.method} ${req.originalUrl} not found.`));
  });

  const publicDir = path.resolve(__dirname, '..', 'public');
  app.get('/favicon.ico', (req, res) => {
    res.type('image/svg+xml');
    res.sendFile(path.join(publicDir, 'favicon.svg'));
  });
  app.use(express.static(publicDir, { extensions: ['html'] }));

  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
