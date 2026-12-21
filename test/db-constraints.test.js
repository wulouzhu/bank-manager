'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { openDatabase, applyMigrations, applyRollback } = require('../src/db/database');

function insertRaw(db, overrides = {}) {
  const row = {
    applicant_name: '张三',
    id_number: '110101199003071234',
    mobile: '13800138000',
    card_type: 'DEBIT',
    status: 'PENDING',
    reject_reason: null,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
  return db
    .prepare(
      `INSERT INTO card_application
        (applicant_name, id_number, mobile, card_type, status, reject_reason, created_at, updated_at)
       VALUES (@applicant_name, @id_number, @mobile, @card_type, @status, @reject_reason, @created_at, @updated_at)`,
    )
    .run(row);
}

function freshDb() {
  const db = openDatabase(':memory:');
  applyMigrations(db);
  return db;
}

test('migration creates the expected table, columns, constraints and partial unique index', () => {
  const db = freshDb();
  const columns = db.prepare('PRAGMA table_info(card_application)').all().map((c) => c.name);
  assert.deepEqual(columns, [
    'id',
    'applicant_name',
    'id_number',
    'mobile',
    'card_type',
    'status',
    'reject_reason',
    'created_at',
    'updated_at',
  ]);

  const index = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'index' AND name = 'uk_card_application_active'")
    .get();
  assert.ok(index, 'expected uk_card_application_active index');
  assert.match(index.sql, /CREATE UNIQUE INDEX/);
  assert.match(index.sql, /WHERE status IN \('PENDING', 'APPROVED'\)/);
  db.close();
});

test('migrations are idempotent and preserve existing data', () => {
  const db = freshDb();
  insertRaw(db);
  assert.doesNotThrow(() => applyMigrations(db));
  assert.doesNotThrow(() => applyMigrations(db));
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM card_application').get().count, 1);
  db.close();
});

test('rollback drops the table and migrations can be re-applied', () => {
  const db = freshDb();
  insertRaw(db);
  applyRollback(db);
  assert.equal(
    db.prepare("SELECT COUNT(*) AS count FROM sqlite_master WHERE type = 'table' AND name = 'card_application'").get().count,
    0,
  );
  assert.doesNotThrow(() => applyRollback(db));
  applyMigrations(db);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM card_application').get().count, 0);
  db.close();
});

test('database rejects a second active application for the same id_number and card_type', () => {
  const db = freshDb();
  insertRaw(db, { status: 'PENDING' });
  assert.throws(() => insertRaw(db, { status: 'PENDING' }), (err) => err.code === 'SQLITE_CONSTRAINT_UNIQUE');
  assert.throws(() => insertRaw(db, { status: 'APPROVED' }), (err) => err.code === 'SQLITE_CONSTRAINT_UNIQUE');
  db.close();
});

test('database rejects duplicate APPROVED application', () => {
  const db = freshDb();
  insertRaw(db, { status: 'APPROVED' });
  assert.throws(() => insertRaw(db, { status: 'PENDING' }), (err) => err.code === 'SQLITE_CONSTRAINT_UNIQUE');
  db.close();
});

test('database allows multiple REJECTED rows and a new active row after REJECTED', () => {
  const db = freshDb();
  insertRaw(db, { status: 'REJECTED', reject_reason: 'first rejection' });
  insertRaw(db, { status: 'REJECTED', reject_reason: 'second rejection' });
  assert.doesNotThrow(() => insertRaw(db, { status: 'PENDING' }));
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM card_application').get().count, 3);

  assert.doesNotThrow(() => insertRaw(db, { card_type: 'CREDIT', status: 'PENDING' }));
  db.close();
});

test('database CHECK constraints reject invalid card_type, status and reject_reason combinations', () => {
  const invalidRows = [
    [{ card_type: 'GOLD' }, 'card_type'],
    [{ status: 'CANCELLED' }, 'status'],
    [{ status: 'REJECTED', reject_reason: null }, 'reject_reason null'],
    [{ status: 'REJECTED', reject_reason: '   ' }, 'reject_reason blank'],
    [{ status: 'REJECTED', reject_reason: 'x'.repeat(201) }, 'reject_reason too long'],
    [{ status: 'PENDING', reject_reason: 'not allowed' }, 'pending with reason'],
    [{ status: 'APPROVED', reject_reason: 'not allowed' }, 'approved with reason'],
    [{ applicant_name: '李' }, 'applicant_name too short'],
    [{ id_number: '12345' }, 'id_number length'],
    [{ mobile: '12345' }, 'mobile length'],
  ];

  for (const [override, label] of invalidRows) {
    const db = freshDb();
    assert.throws(
      () => insertRaw(db, override),
      (err) => err.code === 'SQLITE_CONSTRAINT_CHECK',
      `expected CHECK failure for ${label}`,
    );
    db.close();
  }
});
