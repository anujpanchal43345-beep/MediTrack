const { loadEnv } = require('./src/config/env');
const { getDb, closeDb } = require('./src/config/db');
const { initializeDatabase } = require('./src/db/init');
const { seedDemoData } = require('./src/db/seed');
const { startMissedDoseJob, stopMissedDoseJob } = require('./src/services/missedDoseJob');
const { createApp } = require('./src/app');

function bootstrap() {
  const env = loadEnv();
  const db = getDb();
  initializeDatabase(db);

  if (env.seedDemoData) {
    seedDemoData({ reset: false }, db);
  }

  startMissedDoseJob();
  const app = createApp();

  const server = app.listen(env.port, () => {
    console.log(`MediTrack running at http://localhost:${env.port}`);
  });

  const shutdown = () => {
    stopMissedDoseJob();
    server.close(() => {
      closeDb();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  return server;
}

if (require.main === module) {
  bootstrap();
}

module.exports = { bootstrap };
