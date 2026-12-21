'use strict';

const fs = require('node:fs');
const path = require('node:path');
const Database = require('better-sqlite3');

const MIGRATIONS_DIR = path.join(__dirname, '..', '..', 'db', 'migrations');
const ROLLBACK_DIR = path.join(__dirname, '..', '..', 'db', 'rollback');

function openDatabase(dbPath) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
  }
  const db = new Database(dbPath);
  if (dbPath !== ':memory:') {
    db.pragma('journal_mode = WAL');
  }
  db.pragma('busy_timeout = 5000');
  return db;
}

function applySqlDirectory(db, dir) {
  if (!fs.existsSync(dir)) {
    return [];
  }
  const files = fs
    .readdirSync(dir)
    .filter((file) => file.endsWith('.sql'))
    .sort();
  for (const file of files) {
    db.exec(fs.readFileSync(path.join(dir, file), 'utf8'));
  }
  return files;
}

function applyMigrations(db) {
  return applySqlDirectory(db, MIGRATIONS_DIR);
}

function applyRollback(db) {
  return applySqlDirectory(db, ROLLBACK_DIR);
}

module.exports = { MIGRATIONS_DIR, ROLLBACK_DIR, openDatabase, applyMigrations, applyRollback };
