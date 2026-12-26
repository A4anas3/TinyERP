-- V10__finance_fixes.sql
-- WP4: Finance module fixes (DB4, M4, M23, M24, M32, M33)

-- DB4 / M4: Link reissued invoices to cancelled originals and allow reissuing same source_ref
ALTER TABLE finance.invoice
    ADD COLUMN IF NOT EXISTS replaces_invoice_id uuid REFERENCES finance.invoice(id),
    ADD COLUMN IF NOT EXISTS credited_amount numeric(12,2) NOT NULL DEFAULT 0;

ALTER TABLE finance.invoice DROP CONSTRAINT IF EXISTS invoice_source_ref_key;

DROP INDEX IF EXISTS finance.uq_invoice_active_source_ref;
CREATE UNIQUE INDEX uq_invoice_active_source_ref
    ON finance.invoice (source_ref)
    WHERE status <> 'CANCELLED';

-- M32: Store CGST and SGST per line so GST reports sum line-level tax exactly
ALTER TABLE finance.invoice_line
    ADD COLUMN IF NOT EXISTS cgst_amount numeric(12,2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS sgst_amount numeric(12,2) NOT NULL DEFAULT 0;

UPDATE finance.invoice_line
SET cgst_amount = round(gst_amount / 2.0, 2),
    sgst_amount = gst_amount - round(gst_amount / 2.0, 2)
WHERE gst_amount <> 0 AND cgst_amount = 0 AND sgst_amount = 0;

-- M24: Credit notes issued during cancelled-course settlement
CREATE TABLE IF NOT EXISTS finance.credit_note (
    id                      uuid            PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at              timestamptz     NOT NULL DEFAULT now(),
    updated_at              timestamptz     NOT NULL DEFAULT now(),
    created_by_email        text,
    version                 bigint          NOT NULL DEFAULT 0,

    credit_note_no          text            NOT NULL UNIQUE,
    learner_id              uuid            NOT NULL,
    invoice_id              uuid            NOT NULL REFERENCES finance.invoice(id),
    invoice_no              text,
    issued_on               date            NOT NULL,
    amount                  numeric(12,2)   NOT NULL CHECK (amount > 0),
    taxable_amount          numeric(12,2)   NOT NULL DEFAULT 0,
    cgst_amount             numeric(12,2)   NOT NULL DEFAULT 0,
    sgst_amount             numeric(12,2)   NOT NULL DEFAULT 0,
    government_fee_amount   numeric(12,2)   NOT NULL DEFAULT 0,
    reason                  text            NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_credit_note_learner_id ON finance.credit_note (learner_id);
CREATE INDEX IF NOT EXISTS idx_credit_note_invoice_id ON finance.credit_note (invoice_id);
CREATE INDEX IF NOT EXISTS idx_credit_note_issued_on ON finance.credit_note (issued_on);

INSERT INTO finance.number_series (series_key, prefix, last_number, created_by_email)
VALUES ('CREDIT_NOTE:2026-27', 'CN/2026-27/', 0, 'system')
ON CONFLICT (series_key) DO NOTHING;

-- M33: Deduplicate LessonClosed events so repeated events do not double-count daily lesson stats
CREATE TABLE IF NOT EXISTS finance.processed_lesson (
    lesson_id       uuid            PRIMARY KEY,
    outcome         text            NOT NULL,
    taught_on       date            NOT NULL,
    processed_at    timestamptz     NOT NULL DEFAULT now()
);

-- M23: Normalize blank emails to NULL and enforce unique lower(learner_email)
UPDATE finance.learner_account
SET learner_email = NULL
WHERE learner_email IS NOT NULL AND btrim(learner_email) = '';

UPDATE finance.learner_account
SET parent_email = NULL
WHERE parent_email IS NOT NULL AND btrim(parent_email) = '';

DROP INDEX IF EXISTS finance.idx_learner_account_learner_email;
CREATE UNIQUE INDEX uq_learner_account_learner_email
    ON finance.learner_account (lower(learner_email))
    WHERE learner_email IS NOT NULL AND btrim(learner_email) <> '';
