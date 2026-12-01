function requestLogger(req, res, next) {
  if (process.env.NODE_ENV === 'test') {
    return next();
  }
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    console.log(`${req.method} ${req.originalUrl} ${res.statusCode} ${duration}ms`);
  });
  return next();
}

module.exports = { requestLogger };
