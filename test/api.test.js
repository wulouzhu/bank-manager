'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { withApi, request, validCreatePayload } = require('./helpers');

const RAW_ID = '110101199003071234';
const MASKED_ID = '110***********1234';

test('POST /api/card-applications creates a PENDING application with masked idNumber', async () => {
  await withApi(async ({ db, baseUrl, logger }) => {
    const res = await request(baseUrl, 'POST', '/api/card-applications', validCreatePayload({ applicantName: '  张三  ' }));
    assert.equal(res.status, 201);
    assert.equal(typeof res.body.id, 'number');
    assert.equal(res.body.applicantName, '张三');
    assert.equal(res.body.idNumber, MASKED_ID);
    assert.equal(res.body.mobile, '13800138000');
    assert.equal(res.body.cardType, 'DEBIT');
    assert.equal(res.body.status, 'PENDING');
    assert.equal(res.body.rejectReason, null);
    assert.equal(new Date(res.body.createdAt).toISOString(), res.body.createdAt);
    assert.equal(res.body.updatedAt, res.body.createdAt);
    assert.ok(!res.text.includes(RAW_ID), 'response must not contain full idNumber');

    const stored = db.prepare('SELECT * FROM card_application WHERE id = ?').get(res.body.id);
    assert.equal(stored.id_number, RAW_ID);
    assert.equal(stored.applicant_name, '张三');
    assert.ok(!logger.lines.join('\n').includes(RAW_ID), 'logs must not contain full idNumber');
  });
});

test('POST /api/card-applications normalizes lowercase x in idNumber', async () => {
  await withApi(async ({ db, baseUrl }) => {
    const res = await request(baseUrl, 'POST', '/api/card-applications', validCreatePayload({ idNumber: '11010119900307123x' }));
    assert.equal(res.status, 201);
    assert.equal(res.body.idNumber, '110***********123X');
    assert.ok(!res.text.includes('11010119900307123X'));
    const stored = db.prepare('SELECT id_number FROM card_application WHERE id = ?').get(res.body.id);
    assert.equal(stored.id_number, '11010119900307123X');
  });
});

test('POST /api/card-applications returns 400 with field details for invalid input', async () => {
  await withApi(async ({ baseUrl }) => {
    const badId = '11010119900307123';
    const res = await request(baseUrl, 'POST', '/api/card-applications', {
      applicantName: ' ',
      idNumber: badId,
      mobile: '12345',
      cardType: 'GOLD',
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
    const fields = res.body.error.details.map((d) => d.field).sort();
    assert.deepEqual(fields, ['applicantName', 'cardType', 'idNumber', 'mobile']);
    assert.ok(!res.text.includes(badId), 'validation error must not echo idNumber');
  });
});

test('POST /api/card-applications returns 400 when body is missing or malformed JSON', async () => {
  await withApi(async ({ baseUrl }) => {
    const missing = await request(baseUrl, 'POST', '/api/card-applications');
    assert.equal(missing.status, 400);
    assert.equal(missing.body.error.code, 'VALIDATION_ERROR');

    const malformed = await request(baseUrl, 'POST', '/api/card-applications', '{"applicantName":');
    assert.equal(malformed.status, 400);
    assert.equal(malformed.body.error.code, 'INVALID_JSON');
  });
});

test('POST /api/card-applications returns 409 for duplicate active application, allows different cardType', async () => {
  await withApi(async ({ baseUrl }) => {
    const first = await request(baseUrl, 'POST', '/api/card-applications', validCreatePayload());
    assert.equal(first.status, 201);

    const duplicate = await request(baseUrl, 'POST', '/api/card-applications', validCreatePayload());
    assert.equal(duplicate.status, 409);
    assert.equal(duplicate.body.error.code, 'DUPLICATE_APPLICATION');

    const otherCardType = await request(baseUrl, 'POST', '/api/card-applications', validCreatePayload({ cardType: 'CREDIT' }));
    assert.equal(otherCardType.status, 201);
  });
});

test('POST /api/card-applications allows re-application after REJECTED but not after APPROVED', async () => {
  await withApi(async ({ baseUrl }) => {
    const idInput = validCreatePayload({ idNumber: '110101199003071235' });
    const first = await request(baseUrl, 'POST', '/api/card-applications', idInput);
    assert.equal(first.status, 201);

    const rejected = await request(baseUrl, 'POST', `/api/card-applications/${first.body.id}/reject`, { rejectReason: '资料不全' });
    assert.equal(rejected.status, 200);

    const reapplied = await request(baseUrl, 'POST', '/api/card-applications', idInput);
    assert.equal(reapplied.status, 201);

    const approved = await request(baseUrl, 'POST', `/api/card-applications/${reapplied.body.id}/approve`);
    assert.equal(approved.status, 200);

    const afterApproved = await request(baseUrl, 'POST', '/api/card-applications', idInput);
    assert.equal(afterApproved.status, 409);
    assert.equal(afterApproved.body.error.code, 'DUPLICATE_APPLICATION');
  });
});

test('GET /api/card-applications/{id} returns masked detail or 404', async () => {
  await withApi(async ({ baseUrl }) => {
    const created = await request(baseUrl, 'POST', '/api/card-applications', validCreatePayload());
    const found = await request(baseUrl, 'GET', `/api/card-applications/${created.body.id}`);
    assert.equal(found.status, 200);
    assert.deepEqual(found.body, created.body);
    assert.ok(!found.text.includes(RAW_ID));

    const missing = await request(baseUrl, 'GET', '/api/card-applications/999999');
    assert.equal(missing.status, 404);
    assert.equal(missing.body.error.code, 'NOT_FOUND');

    const invalidId = await request(baseUrl, 'GET', '/api/card-applications/abc');
    assert.equal(invalidId.status, 404);
  });
});

test('POST /api/card-applications/{id}/approve approves PENDING and rejects repeated transitions with 409', async () => {
  await withApi(async ({ db, baseUrl }) => {
    const created = await request(baseUrl, 'POST', '/api/card-applications', validCreatePayload());
    const id = created.body.id;

    const approved = await request(baseUrl, 'POST', `/api/card-applications/${id}/approve`);
    assert.equal(approved.status, 200);
    assert.equal(approved.body.status, 'APPROVED');
    assert.equal(approved.body.rejectReason, null);
    assert.equal(approved.body.idNumber, MASKED_ID);
    assert.ok(approved.body.updatedAt >= created.body.updatedAt);
    assert.ok(!approved.text.includes(RAW_ID));

    const stored = db.prepare('SELECT status, reject_reason FROM card_application WHERE id = ?').get(id);
    assert.deepEqual(stored, { status: 'APPROVED', reject_reason: null });

    const again = await request(baseUrl, 'POST', `/api/card-applications/${id}/approve`);
    assert.equal(again.status, 409);
    assert.equal(again.body.error.code, 'INVALID_STATE');

    const rejectApproved = await request(baseUrl, 'POST', `/api/card-applications/${id}/reject`, { rejectReason: '尝试拒绝' });
    assert.equal(rejectApproved.status, 409);
    assert.equal(rejectApproved.body.error.code, 'INVALID_STATE');

    const missing = await request(baseUrl, 'POST', '/api/card-applications/999999/approve');
    assert.equal(missing.status, 404);
  });
});

test('POST /api/card-applications/{id}/reject validates reason, trims it and blocks further transitions', async () => {
  await withApi(async ({ db, baseUrl }) => {
    const created = await request(baseUrl, 'POST', '/api/card-applications', validCreatePayload());
    const id = created.body.id;

    for (const body of [{}, { rejectReason: '' }, { rejectReason: '   ' }, { rejectReason: 'a'.repeat(201) }]) {
      const bad = await request(baseUrl, 'POST', `/api/card-applications/${id}/reject`, body);
      assert.equal(bad.status, 400, `expected 400 for ${JSON.stringify(body)}`);
      assert.equal(bad.body.error.code, 'VALIDATION_ERROR');
    }

    const rejected = await request(baseUrl, 'POST', `/api/card-applications/${id}/reject`, { rejectReason: '  身份证信息不符  ' });
    assert.equal(rejected.status, 200);
    assert.equal(rejected.body.status, 'REJECTED');
    assert.equal(rejected.body.rejectReason, '身份证信息不符');

    const stored = db.prepare('SELECT status, reject_reason FROM card_application WHERE id = ?').get(id);
    assert.deepEqual(stored, { status: 'REJECTED', reject_reason: '身份证信息不符' });

    const rejectAgain = await request(baseUrl, 'POST', `/api/card-applications/${id}/reject`, { rejectReason: '再次拒绝' });
    assert.equal(rejectAgain.status, 409);
    assert.equal(rejectAgain.body.error.code, 'INVALID_STATE');

    const approveRejected = await request(baseUrl, 'POST', `/api/card-applications/${id}/approve`);
    assert.equal(approveRejected.status, 409);

    const missing = await request(baseUrl, 'POST', '/api/card-applications/999999/reject', { rejectReason: '不存在' });
    assert.equal(missing.status, 404);
  });
});

test('concurrent approve requests allow exactly one transition', async () => {
  await withApi(async ({ db, baseUrl }) => {
    const created = await request(baseUrl, 'POST', '/api/card-applications', validCreatePayload());
    const id = created.body.id;

    const responses = await Promise.all(
      Array.from({ length: 10 }, () => request(baseUrl, 'POST', `/api/card-applications/${id}/approve`)),
    );
    const ok = responses.filter((r) => r.status === 200);
    const conflicts = responses.filter((r) => r.status === 409);
    assert.equal(ok.length, 1);
    assert.equal(conflicts.length, 9);
    assert.ok(conflicts.every((r) => r.body.error.code === 'INVALID_STATE'));

    const stored = db.prepare('SELECT status FROM card_application WHERE id = ?').get(id);
    assert.equal(stored.status, 'APPROVED');
  });
});

test('concurrent create requests for the same idNumber and cardType allow exactly one row', async () => {
  await withApi(async ({ db, baseUrl }) => {
    const payload = validCreatePayload({ idNumber: '110101199003071236' });
    const responses = await Promise.all(
      Array.from({ length: 10 }, () => request(baseUrl, 'POST', '/api/card-applications', payload)),
    );
    const created = responses.filter((r) => r.status === 201);
    const conflicts = responses.filter((r) => r.status === 409);
    assert.equal(created.length, 1);
    assert.equal(conflicts.length, 9);
    assert.ok(conflicts.every((r) => r.body.error.code === 'DUPLICATE_APPLICATION'));

    const count = db.prepare('SELECT COUNT(*) AS count FROM card_application').get().count;
    assert.equal(count, 1);
  });
});

test('unknown routes return 404 JSON and logs never contain full idNumber', async () => {
  await withApi(async ({ baseUrl, logger }) => {
    const unknown = await request(baseUrl, 'GET', '/api/unknown');
    assert.equal(unknown.status, 404);
    assert.equal(unknown.body.error.code, 'NOT_FOUND');

    const created = await request(baseUrl, 'POST', '/api/card-applications', validCreatePayload());
    await request(baseUrl, 'GET', `/api/card-applications/${created.body.id}`);
    await request(baseUrl, 'POST', `/api/card-applications`, validCreatePayload());
    await request(baseUrl, 'POST', `/api/card-applications/${created.body.id}/approve`);

    const logs = logger.lines.join('\n');
    assert.ok(!logs.includes(RAW_ID), 'logs must never contain the full idNumber');
    assert.ok(!logs.includes('13800138000'), 'logs must never contain the full mobile');
  });
});
