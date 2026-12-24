'use strict';

const express = require('express');
const { validateCreateInput, validateRejectInput } = require('../domain/validation');
const { NotFoundError } = require('../errors');

function parseApplicationId(rawId) {
  if (typeof rawId !== 'string' || !/^\d+$/.test(rawId)) {
    throw new NotFoundError();
  }
  const id = Number(rawId);
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new NotFoundError();
  }
  return id;
}

function createCardApplicationRouter(service) {
  const router = express.Router();

  router.post('/', (req, res) => {
    const input = validateCreateInput(req.body);
    const application = service.create(input);
    res.status(201).json(application);
  });

  router.get('/:id', (req, res) => {
    const id = parseApplicationId(req.params.id);
    res.json(service.getById(id));
  });

  router.post('/:id/approve', (req, res) => {
    const id = parseApplicationId(req.params.id);
    res.json(service.approve(id));
  });

  router.post('/:id/reject', (req, res) => {
    const id = parseApplicationId(req.params.id);
    const { rejectReason } = validateRejectInput(req.body);
    res.json(service.reject(id, rejectReason));
  });

  return router;
}

module.exports = { createCardApplicationRouter, parseApplicationId };
