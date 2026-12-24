'use strict';

const { openDatabase, applyRollback } = require('./database');
const { resolveDbPath } = require('./migrate');

function main() {
  const dbPath = resolveDbPath(process.argv.slice(2), process.env);
  const db = openDatabase(dbPath);
  try {
    applyRollback(db);
    const table = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'card_application'")
      .get();
    console.log(`Rollback executed on ${dbPath}; card_application table: ${table ? 'present' : 'dropped'}`);
  } finally {
    db.close();
  }
}

if (require.main === module) {
  main();
}

module.exports = { main };
