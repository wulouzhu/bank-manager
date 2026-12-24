'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { maskIdNumber, maskMobile } = require('../src/domain/masking');

test('maskIdNumber keeps first 3 and last 4 characters and hides the middle', () => {
  const masked = maskIdNumber('110101199003071234');
  assert.equal(masked, '110***********1234');
  assert.equal(masked.length, 18);
  assert.ok(!masked.includes('110101199003071234'));
});

test('maskIdNumber keeps trailing X visible', () => {
  assert.equal(maskIdNumber('11010119900307123X'), '110***********123X');
});

test('maskIdNumber falls back for invalid short input', () => {
  assert.equal(maskIdNumber('abc'), '****');
  assert.equal(maskIdNumber(undefined), '****');
});

test('maskMobile hides the middle digits', () => {
  assert.equal(maskMobile('13800138000'), '138****8000');
});
