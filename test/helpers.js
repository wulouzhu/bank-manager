'use strict';

const { openDatabase, applyMigrations } = require('../src/db/database');
const { createApp } = require('../src/app');

function createTestDb() {
  const db = openDatabase(':memory:');
  applyMigrations(db);
  return db;
}

function createTestLogger() {
  const lines = [];
  return {
    lines,
    info: (message) => lines.push(message),
    warn: (message) => lines.push(message),
    error: (message) => lines.push(message),
  };
}

async function startTestServer(db) {
  const logger = createTestLogger();
  const app = createApp({ db, logger });
  const server = await new Promise((resolve) => {
    const started = app.listen(0, '127.0.0.1', () => resolve(started));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  return {
    baseUrl,
    logger,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

async function request(baseUrl, method, path, body) {
  const options = { method, headers: {} };
  if (body !== undefined) {
    options.headers['content-type'] = 'application/json';
    options.body = typeof body === 'string' ? body : JSON.stringify(body);
  }
  const res = await fetch(`${baseUrl}${path}`, options);
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, body: json, text };
}

function validCreatePayload(overrides = {}) {
  return {
    applicantName: '张三',
    idNumber: '110101199003071234',
    mobile: '13800138000',
    cardType: 'DEBIT',
    ...overrides,
  };
}

async function withApi(fn) {
  const db = createTestDb();
  const server = await startTestServer(db);
  try {
    return await fn({ db, baseUrl: server.baseUrl, logger: server.logger });
  } finally {
    await server.close();
    db.close();
  }
}

module.exports = { createTestDb, startTestServer, request, validCreatePayload, withApi };
