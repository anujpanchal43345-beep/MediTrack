const { AppError } = require('../utils/AppError');

function errorHandler(err, req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        details: err.details || undefined
      }
    });
  }

  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_JSON',
        message: 'Malformed JSON request body.'
      }
    });
  }

  if (err && typeof err.message === 'string' && err.message.includes('SQLITE_CONSTRAINT')) {
    return res.status(409).json({
      success: false,
      error: {
        code: 'DATABASE_CONSTRAINT',
        message: 'Operation violates a database integrity constraint.'
      }
    });
  }

  if (process.env.NODE_ENV !== 'test') {
    console.error('[UnhandledError]', err);
  }

  return res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected server error occurred.'
    }
  });
}

module.exports = { errorHandler };
