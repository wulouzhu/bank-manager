'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { validateCreateInput, validateRejectInput, normalizeIdNumber } = require('../src/domain/validation');
const { ValidationError } = require('../src/errors');
const { validCreatePayload } = require('./helpers');

test('validateCreateInput accepts valid input and trims applicantName', () => {
  const result = validateCreateInput(validCreatePayload({ applicantName: '  李四  ' }));
  assert.deepEqual(result, {
    applicantName: '李四',
    idNumber: '110101199003071234',
    mobile: '13800138000',
    cardType: 'DEBIT',
  });
});

test('validateCreateInput uppercases trailing x in idNumber', () => {
  const result = validateCreateInput(validCreatePayload({ idNumber: ' 11010119900307123x ' }));
  assert.equal(result.idNumber, '11010119900307123X');
});

test('normalizeIdNumber trims and uppercases', () => {
  assert.equal(normalizeIdNumber(' 11010119900307123x '), '11010119900307123X');
});

test('validateCreateInput rejects missing and invalid fields', () => {
  const cases = [
    [{ applicantName: '' }, 'applicantName'],
    [{ applicantName: '  李  ' }, 'applicantName'],
    [{ applicantName: '李'.repeat(51) }, 'applicantName'],
    [{ idNumber: '' }, 'idNumber'],
    [{ idNumber: '11010119900307123' }, 'idNumber'],
    [{ idNumber: '1101011990030712345' }, 'idNumber'],
    [{ idNumber: '11010119900307123A' }, 'idNumber'],
    [{ mobile: '' }, 'mobile'],
    [{ mobile: '12800138000' }, 'mobile'],
    [{ mobile: '1380013800' }, 'mobile'],
    [{ mobile: '138001380000' }, 'mobile'],
    [{ mobile: '1380013800a' }, 'mobile'],
    [{ cardType: 'GOLD' }, 'cardType'],
    [{ cardType: 'debit' }, 'cardType'],
  ];

  for (const [override, expectedField] of cases) {
    assert.throws(
      () => validateCreateInput(validCreatePayload(override)),
      (err) => {
        assert.ok(err instanceof ValidationError);
        assert.equal(err.statusCode, 400);
        assert.ok(err.details.some((d) => d.field === expectedField), `expected ${expectedField} in ${JSON.stringify(err.details)}`);
        return true;
      },
      `expected ${expectedField} validation failure for ${JSON.stringify(override)}`,
    );
  }
});

test('validateCreateInput accepts applicantName of length 2 and 50, rejects non-object body', () => {
  assert.equal(validateCreateInput(validCreatePayload({ applicantName: '李四' })).applicantName, '李四');
  assert.equal(validateCreateInput(validCreatePayload({ applicantName: '李'.repeat(50) })).applicantName.length, 50);
  assert.throws(() => validateCreateInput(null), ValidationError);
  assert.throws(() => validateCreateInput([]), ValidationError);
  assert.throws(() => validateCreateInput('text'), ValidationError);
});

test('validation errors never echo idNumber or mobile values', () => {
  const badId = '11010119900307123';
  try {
    validateCreateInput(validCreatePayload({ idNumber: badId, mobile: '12345' }));
    assert.fail('expected validation error');
  } catch (err) {
    const serialized = JSON.stringify({ message: err.message, details: err.details });
    assert.ok(!serialized.includes(badId));
    assert.ok(!serialized.includes('12345'));
  }
});

test('validateRejectInput trims rejectReason and enforces 1-200 characters', () => {
  assert.deepEqual(validateRejectInput({ rejectReason: '  证件信息不完整  ' }), { rejectReason: '证件信息不完整' });
  assert.equal(validateRejectInput({ rejectReason: 'a'.repeat(200) }).rejectReason.length, 200);

  for (const body of [{}, { rejectReason: null }, { rejectReason: '' }, { rejectReason: '   ' }, { rejectReason: 'a'.repeat(201) }, null, []]) {
    assert.throws(() => validateRejectInput(body), ValidationError, `expected failure for ${JSON.stringify(body)}`);
  }
});
