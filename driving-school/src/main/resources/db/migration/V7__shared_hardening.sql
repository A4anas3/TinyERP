-- V7__shared_hardening.sql
-- WP1 shared hardening:
--   L11 / S13: common.stored_file tracks issued upload links, upload status, owner and claim status.
--   S15:       common.notification.next_attempt_at supports exponential backoff and claim leases.

-- ============================================================================
-- common.stored_file
-- ============================================================================
CREATE TABLE IF NOT EXISTS common.stored_file (
    id                  uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
    file_path           text         NOT NULL,
    category            text         NOT NULL,
    file_name           text         NOT NULL,
    mime_type           text         NOT NULL,
    expected_size_bytes bigint       NOT NULL,
    actual_size_bytes   bigint,
    uploaded_by_email   text,
    uploaded_at         timestamptz,
    used_by             text,
    used_at             timestamptz,
    status              text         NOT NULL DEFAULT 'PENDING_UPLOAD',
    created_at          timestamptz  NOT NULL DEFAULT now(),
    updated_at          timestamptz  NOT NULL DEFAULT now(),
    created_by_email    text,
    version             bigint       NOT NULL DEFAULT 0,
    CONSTRAINT uq_stored_file_path UNIQUE (file_path),
    CONSTRAINT chk_stored_file_status CHECK (status IN ('PENDING_UPLOAD', 'UPLOADED', 'CLAIMED', 'INTERNAL')),
    CONSTRAINT chk_stored_file_expected_size CHECK (expected_size_bytes > 0),
    CONSTRAINT chk_stored_file_actual_size CHECK (actual_size_bytes IS NULL OR actual_size_bytes > 0)
);

CREATE INDEX IF NOT EXISTS idx_stored_file_status_category
    ON common.stored_file (status, category);

CREATE INDEX IF NOT EXISTS idx_stored_file_uploaded_by
    ON common.stored_file (lower(uploaded_by_email));

-- ============================================================================
-- common.notification backoff / lease timestamp
-- ============================================================================
ALTER TABLE common.notification
    ADD COLUMN IF NOT EXISTS next_attempt_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_notification_due_dispatch
    ON common.notification (priority, scheduled_for, next_attempt_at)
    WHERE status = 'PENDING';
