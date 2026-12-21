'use strict';

const { loadConfig, DEFAULTS } = require('../config');
const { openDatabase, applyMigrations } = require('./database');

function resolveDbPath(argv, env) {
  const flagIndex = argv.indexOf('--db');
  if (flagIndex !== -1 && argv[flagIndex + 1]) {
    return argv[flagIndex + 1];
  }
  return env.DB_PATH || DEFAULTS.dbPath;
}

function main() {
  const dbPath = resolveDbPath(process.argv.slice(2), process.env);
  const db = openDatabase(dbPath);
  try {
    const files = applyMigrations(db);
    const table = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'card_application'")
      .get();
    console.log(`Applied migrations (${files.length}): ${files.join(', ')}`);
    console.log(`Database ready at ${dbPath}; card_application table: ${table ? 'present' : 'missing'}`);
  } finally {
    db.close();
  }
}

if (require.main === module) {
  main();
}

module.exports = { resolveDbPath, main, loadConfig };
