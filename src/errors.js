'use strict';

class AppError extends Error {
  constructor(statusCode, code, message, details) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code;
    if (details !== undefined) {
      this.details = details;
    }
  }
}

class ValidationError extends AppError {
  constructor(details, message = 'Request validation failed') {
    super(400, 'VALIDATION_ERROR', message, details);
  }
}

class NotFoundError extends AppError {
  constructor(message = 'Card application not found') {
    super(404, 'NOT_FOUND', message);
  }
}

class ConflictError extends AppError {
  constructor(code, message) {
    super(409, code, message);
  }
}

module.exports = { AppError, ValidationError, NotFoundError, ConflictError };
