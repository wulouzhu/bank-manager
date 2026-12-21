'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const REPO_ROOT = path.join(__dirname, '..');

function runCli(script, dbPath) {
  return execFileSync(process.execPath, [path.join(REPO_ROOT, 'src', 'db', script), '--db', dbPath], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
  });
}

test('db:migrate CLI is repeatable and db:rollback CLI is repeatable', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bank-manager-cli-'));
  const dbPath = path.join(tmpDir, 'test.sqlite');
  try {
    const first = runCli('migrate.js', dbPath);
    assert.match(first, /card_application table: present/);

    const second = runCli('migrate.js', dbPath);
    assert.match(second, /card_application table: present/);

    const rolledBack = runCli('rollback.js', dbPath);
    assert.match(rolledBack, /card_application table: dropped/);

    const rolledBackAgain = runCli('rollback.js', dbPath);
    assert.match(rolledBackAgain, /card_application table: dropped/);

    const migratedAgain = runCli('migrate.js', dbPath);
    assert.match(migratedAgain, /card_application table: present/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
