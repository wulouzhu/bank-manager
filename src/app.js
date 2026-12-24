'use strict';

const express = require('express');
const { AppError } = require('./errors');
const { createCardApplicationService } = require('./repository/cardApplicationRepository');
const { createCardApplicationRouter } = require('./routes/cardApplications');

function createApp({ db, logger = console } = {}) {
  const app = express();
  app.disable('x-powered-by');

  app.use((req, res, next) => {
    const startedAt = process.hrtime.bigint();
    res.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
      logger.info(`${req.method} ${req.originalUrl} -> ${res.statusCode} (${durationMs.toFixed(1)}ms)`);
    });
    next();
  });

  app.use(express.json({ limit: '100kb' }));

  app.get('/health', (req, res) => {
    res.json({ status: 'ok' });
  });

  const service = createCardApplicationService(db);
  app.use('/api/card-applications', createCardApplicationRouter(service));

  app.use((req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
  });

  app.use((err, req, res, next) => {
    if (res.headersSent) {
      return next(err);
    }
    if (err && err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: { code: 'INVALID_JSON', message: 'Request body is not valid JSON' } });
    }
    if (err && err.type === 'entity.too.large') {
      return res.status(413).json({ error: { code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large' } });
    }
    if (err instanceof AppError) {
      const error = { code: err.code, message: err.message };
      if (err.details !== undefined) {
        error.details = err.details;
      }
      return res.status(err.statusCode).json({ error });
    }
    logger.error(`Unhandled error: ${err && err.name ? err.name : 'Error'}${err && err.code ? ` (${err.code})` : ''}`);
    return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Internal server error' } });
  });

  return app;
}

module.exports = { createApp };
