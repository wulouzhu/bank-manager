'use strict';

const { ValidationError } = require('../errors');

const CARD_TYPES = new Set(['DEBIT', 'CREDIT']);
const ID_NUMBER_PATTERN = /^\d{17}[0-9X]$/;
const MOBILE_PATTERN = /^1[3-9]\d{9}$/;

function charLength(value) {
  return Array.from(value).length;
}

function normalizeIdNumber(value) {
  return value.trim().toUpperCase();
}

function validateCreateInput(body) {
  const details = [];

  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw new ValidationError([{ field: 'body', message: 'Request body must be a JSON object' }]);
  }

  let applicantName;
  if (typeof body.applicantName !== 'string') {
    details.push({ field: 'applicantName', message: 'applicantName is required and must be a string' });
  } else {
    applicantName = body.applicantName.trim();
    const length = charLength(applicantName);
    if (length < 2 || length > 50) {
      details.push({ field: 'applicantName', message: 'applicantName must be 2-50 characters after trimming' });
    }
  }

  let idNumber;
  if (typeof body.idNumber !== 'string') {
    details.push({ field: 'idNumber', message: 'idNumber is required and must be a string' });
  } else {
    idNumber = normalizeIdNumber(body.idNumber);
    if (!ID_NUMBER_PATTERN.test(idNumber)) {
      details.push({
        field: 'idNumber',
        message: 'idNumber must be an 18-character resident ID number (17 digits followed by a digit or X)',
      });
    }
  }

  let mobile;
  if (typeof body.mobile !== 'string') {
    details.push({ field: 'mobile', message: 'mobile is required and must be a string' });
  } else {
    mobile = body.mobile;
    if (!MOBILE_PATTERN.test(mobile)) {
      details.push({ field: 'mobile', message: 'mobile must be an 11-digit mainland China mobile number' });
    }
  }

  let cardType;
  if (typeof body.cardType !== 'string' || !CARD_TYPES.has(body.cardType)) {
    details.push({ field: 'cardType', message: 'cardType must be one of DEBIT, CREDIT' });
  } else {
    cardType = body.cardType;
  }

  if (details.length > 0) {
    throw new ValidationError(details);
  }

  return { applicantName, idNumber, mobile, cardType };
}

function validateRejectInput(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw new ValidationError([{ field: 'body', message: 'Request body must be a JSON object' }]);
  }

  if (typeof body.rejectReason !== 'string') {
    throw new ValidationError([{ field: 'rejectReason', message: 'rejectReason is required and must be a string' }]);
  }

  const rejectReason = body.rejectReason.trim();
  const length = charLength(rejectReason);
  if (length < 1 || length > 200) {
    throw new ValidationError([{ field: 'rejectReason', message: 'rejectReason must be 1-200 characters after trimming' }]);
  }

  return { rejectReason };
}

module.exports = {
  CARD_TYPES,
  ID_NUMBER_PATTERN,
  MOBILE_PATTERN,
  normalizeIdNumber,
  validateCreateInput,
  validateRejectInput,
};
