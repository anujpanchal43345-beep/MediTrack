const path = require('node:path');

function loadEnv() {
  const port = Number(process.env.PORT || 3000);
  const dbPath = path.resolve(process.cwd(), process.env.DB_PATH || './data/meditrack.db');
  const seedDemoData = (process.env.SEED_DEMO_DATA || 'true').toLowerCase() === 'true';
  const nodeEnv = process.env.NODE_ENV || 'development';

  return {
    port: Number.isFinite(port) && port > 0 ? port : 3000,
    dbPath,
    seedDemoData,
    nodeEnv
  };
}

module.exports = { loadEnv };
