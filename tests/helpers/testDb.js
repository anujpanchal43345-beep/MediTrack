const { createDatabase, setDb, closeDb } = require('../../src/config/db');
const { initializeDatabase } = require('../../src/db/init');
const { createApp } = require('../../src/app');

function setupTestEnv() {
  process.env.NODE_ENV = 'test';
  const db = createDatabase(':memory:');
  setDb(db);
  initializeDatabase(db);
  const app = createApp();

  return {
    db,
    app,
    teardown: () => {
      closeDb();
    }
  };
}

module.exports = { setupTestEnv };
