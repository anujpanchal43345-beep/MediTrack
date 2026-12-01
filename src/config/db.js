const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { loadEnv } = require('./env');

let activeDb = null;

function configurePragmas(db, isMemory) {
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');
  if (!isMemory) {
    db.exec('PRAGMA journal_mode = WAL;');
  }
}

function createDatabase(dbPath) {
  const isMemory = dbPath === ':memory:';
  if (!isMemory) {
    const dir = path.dirname(dbPath);
    fs.mkdirSync(dir, { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  configurePragmas(db, isMemory);
  return db;
}

function getDb() {
  if (!activeDb) {
    const { dbPath } = loadEnv();
    activeDb = createDatabase(dbPath);
  }
  return activeDb;
}

function setDb(dbInstance) {
  activeDb = dbInstance;
}

function closeDb() {
  if (activeDb) {
    activeDb.close();
    activeDb = null;
  }
}

function runInTransaction(fn, db = getDb()) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn(db);
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Ignore rollback failure if transaction already aborted
    }
    throw err;
  }
}

module.exports = {
  createDatabase,
  getDb,
  setDb,
  closeDb,
  runInTransaction
};
