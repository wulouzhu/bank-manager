-- Rollback for V1: drop the card_application table and its indexes.
-- Safe to execute repeatedly. No production database is touched by this script.

DROP INDEX IF EXISTS uk_card_application_active;
DROP TABLE IF EXISTS card_application;
