'use strict';

const path = require('node:path');

const DEFAULTS = {
  port: 3000,
  host: '127.0.0.1',
  dbPath: path.join(__dirname, '..', 'data', 'bank-manager.sqlite'),
};

function loadConfig(env = process.env) {
  const rawPort = env.PORT;
  const port = rawPort === undefined || rawPort === '' ? DEFAULTS.port : Number(rawPort);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`Invalid PORT: ${rawPort}`);
  }
  return {
    port,
    host: env.HOST || DEFAULTS.host,
    dbPath: env.DB_PATH || DEFAULTS.dbPath,
  };
}

module.exports = { loadConfig, DEFAULTS };
