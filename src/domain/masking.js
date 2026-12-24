'use strict';

function maskIdNumber(idNumber) {
  if (typeof idNumber !== 'string' || idNumber.length <= 7) {
    return '****';
  }
  const starCount = idNumber.length - 7;
  return `${idNumber.slice(0, 3)}${'*'.repeat(starCount)}${idNumber.slice(-4)}`;
}

function maskMobile(mobile) {
  if (typeof mobile !== 'string' || mobile.length <= 7) {
    return '****';
  }
  const starCount = mobile.length - 7;
  return `${mobile.slice(0, 3)}${'*'.repeat(starCount)}${mobile.slice(-4)}`;
}

module.exports = { maskIdNumber, maskMobile };
