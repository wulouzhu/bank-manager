-- V1: create card_application table, constraints and indexes.
-- Dialect: SQLite 3 (runtime and tests use the same SQLite engine).
-- The script is idempotent and safe to execute repeatedly.
-- Timestamps are stored as UTC ISO-8601 strings (e.g. 2026-12-21T08:00:00.000Z).

CREATE TABLE IF NOT EXISTS card_application (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  applicant_name VARCHAR(50) NOT NULL,
  id_number VARCHAR(18) NOT NULL,
  mobile VARCHAR(11) NOT NULL,
  card_type VARCHAR(10) NOT NULL,
  status VARCHAR(10) NOT NULL DEFAULT 'PENDING',
  reject_reason VARCHAR(200) NULL,
  created_at TIMESTAMP NOT NULL,
  updated_at TIMESTAMP NOT NULL,
  CONSTRAINT ck_card_application_applicant_name CHECK (
    LENGTH(applicant_name) BETWEEN 2 AND 50 AND LENGTH(TRIM(applicant_name)) >= 2
  ),
  CONSTRAINT ck_card_application_id_number CHECK (LENGTH(id_number) = 18),
  CONSTRAINT ck_card_application_mobile CHECK (LENGTH(mobile) = 11),
  CONSTRAINT ck_card_application_card_type CHECK (card_type IN ('DEBIT', 'CREDIT')),
  CONSTRAINT ck_card_application_status CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  CONSTRAINT ck_card_application_reject_reason CHECK (
    (status = 'REJECTED' AND reject_reason IS NOT NULL AND LENGTH(TRIM(reject_reason)) >= 1 AND LENGTH(reject_reason) <= 200)
    OR (status <> 'REJECTED' AND reject_reason IS NULL)
  )
);

-- Only one active (PENDING/APPROVED) application per id_number + card_type.
-- REJECTED rows are excluded from the partial index so a new application is allowed.
CREATE UNIQUE INDEX IF NOT EXISTS uk_card_application_active
  ON card_application (id_number, card_type)
  WHERE status IN ('PENDING', 'APPROVED');
