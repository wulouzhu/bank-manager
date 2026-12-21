'use strict';

const { loadConfig } = require('./config');
const { openDatabase, applyMigrations } = require('./db/database');
const { createApp } = require('./app');

function main() {
  const config = loadConfig();
  const db = openDatabase(config.dbPath);
  applyMigrations(db);
  const app = createApp({ db });
  const server = app.listen(config.port, config.host, () => {
    const address = server.address();
    console.log(`bank-manager listening on http://${config.host}:${address.port} (db: ${config.dbPath})`);
  });

  const shutdown = () => {
    server.close(() => {
      db.close();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

if (require.main === module) {
  main();
}

module.exports = { main };
