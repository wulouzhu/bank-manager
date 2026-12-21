'use strict';

const { maskIdNumber } = require('../domain/masking');
const { NotFoundError, ConflictError } = require('../errors');

function toPublic(row) {
  return {
    id: row.id,
    applicantName: row.applicant_name,
    idNumber: maskIdNumber(row.id_number),
    mobile: row.mobile,
    cardType: row.card_type,
    status: row.status,
    rejectReason: row.reject_reason,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function createCardApplicationService(db) {
  const insertStmt = db.prepare(`
    INSERT INTO card_application
      (applicant_name, id_number, mobile, card_type, status, reject_reason, created_at, updated_at)
    VALUES (?, ?, ?, ?, 'PENDING', NULL, ?, ?)
  `);
  const findByIdStmt = db.prepare('SELECT * FROM card_application WHERE id = ?');
  const approveStmt = db.prepare(`
    UPDATE card_application
    SET status = 'APPROVED', reject_reason = NULL, updated_at = ?
    WHERE id = ? AND status = 'PENDING'
  `);
  const rejectStmt = db.prepare(`
    UPDATE card_application
    SET status = 'REJECTED', reject_reason = ?, updated_at = ?
    WHERE id = ? AND status = 'PENDING'
  `);

  function create(input) {
    const now = new Date().toISOString();
    let info;
    try {
      info = insertStmt.run(input.applicantName, input.idNumber, input.mobile, input.cardType, now, now);
    } catch (err) {
      if (err && err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        throw new ConflictError(
          'DUPLICATE_APPLICATION',
          'An active (PENDING or APPROVED) application already exists for this idNumber and cardType',
        );
      }
      throw err;
    }
    return toPublic(findByIdStmt.get(info.lastInsertRowid));
  }

  function getById(id) {
    const row = findByIdStmt.get(id);
    if (!row) {
      throw new NotFoundError();
    }
    return toPublic(row);
  }

  const approveTx = db.transaction((id) => {
    const now = new Date().toISOString();
    const info = approveStmt.run(now, id);
    if (info.changes === 0) {
      const existing = findByIdStmt.get(id);
      if (!existing) {
        throw new NotFoundError();
      }
      throw new ConflictError(
        'INVALID_STATE',
        `Card application is in status ${existing.status}; only PENDING applications can be approved`,
      );
    }
    return toPublic(findByIdStmt.get(id));
  });

  const rejectTx = db.transaction((id, rejectReason) => {
    const now = new Date().toISOString();
    const info = rejectStmt.run(rejectReason, now, id);
    if (info.changes === 0) {
      const existing = findByIdStmt.get(id);
      if (!existing) {
        throw new NotFoundError();
      }
      throw new ConflictError(
        'INVALID_STATE',
        `Card application is in status ${existing.status}; only PENDING applications can be rejected`,
      );
    }
    return toPublic(findByIdStmt.get(id));
  });

  return {
    create,
    getById,
    approve: (id) => approveTx(id),
    reject: (id, rejectReason) => rejectTx(id, rejectReason),
  };
}

module.exports = { createCardApplicationService, toPublic };
