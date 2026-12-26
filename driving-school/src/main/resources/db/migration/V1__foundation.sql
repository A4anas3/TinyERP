-- V1__foundation.sql
-- FirstGear Driving School ERP - Foundation schemas, common tables, and seed settings.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Create all 5 module schemas (one schema per module, zero cross-schema foreign keys).
CREATE SCHEMA IF NOT EXISTS common;
CREATE SCHEMA IF NOT EXISTS learner;
CREATE SCHEMA IF NOT EXISTS fleet;
CREATE SCHEMA IF NOT EXISTS training;
CREATE SCHEMA IF NOT EXISTS finance;

-- ============================================================================
-- common.setting
-- ============================================================================
CREATE TABLE common.setting (
    id                uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
    setting_key       text         NOT NULL,
    setting_value     text         NOT NULL,
    description       text,
    created_at        timestamptz  NOT NULL DEFAULT now(),
    updated_at        timestamptz  NOT NULL DEFAULT now(),
    created_by_email  text,
    version           bigint       NOT NULL DEFAULT 0,
    CONSTRAINT uq_setting_key UNIQUE (setting_key)
);

-- Seed all default settings (every value changeable by OWNER without code change).
INSERT INTO common.setting (setting_key, setting_value, description) VALUES
    ('open_time',                '06:00', 'Daily school opening time (Asia/Kolkata, HH:mm)'),
    ('close_time',               '20:00', 'Daily school closing time (Asia/Kolkata, HH:mm)'),
    ('late_cancel_hours',        '3',     'Hours before lesson start within which cancellation counts as late'),
    ('ll_wait_days',             '30',    'Minimum days after learner licence issue before driving test eligibility'),
    ('ll_valid_months',          '6',     'Validity period of a learner licence in months'),
    ('extra_lesson_price',       '450',   'Default charge for an extra driving lesson (INR)'),
    ('slot_step_minutes',        '15',    'Booking grid granularity in minutes'),
    ('pickup_buffer_before_min', '15',    'Travel buffer before a lesson when pick-up is required (minutes)'),
    ('pickup_buffer_after_min',  '0',     'Travel buffer after a lesson when pick-up is required (minutes)'),
    ('trial_fee',                '0',     'Fee charged for a trial lesson (INR)'),
    ('ll_check_mode',            'WARN',  'Learner licence check when booking driving lesson: OFF, WARN, or BLOCK'),
    ('gst_rate_percent',         '18',    'GST rate percentage (accountant to confirm)'),
    ('price_includes_gst',       'true',  'Whether listed course prices include GST (accountant to confirm)'),
    ('retest_gap_days',          '7',     'Minimum gap before suggesting a driving retest date (confirm with RTO)'),
    ('mock_question_count',      '15',    'Number of questions in a mock learner licence test'),
    ('mock_pass_percent',        '60',    'Minimum percentage required to pass a mock test'),
    ('mock_ready_percent',       '80',    'Average/threshold percentage required for mock readiness'),
    ('mock_ready_attempts',      '3',     'Number of passing mock attempts required for mock readiness'),
    ('school_name',              '',      'Registered driving school name (printed on GST bills and forms)'),
    ('school_address',           '',      'Registered driving school address'),
    ('school_gstin',             '',      'School GSTIN number'),
    ('breakdown_alert_phone',    '',      'Phone number notified urgently when a vehicle breaks down'),
    ('breakdown_alert_email',    '',      'Email address notified urgently when a vehicle breaks down')
ON CONFLICT (setting_key) DO NOTHING;

-- ============================================================================
-- common.notification
-- ============================================================================
CREATE TABLE common.notification (
    id                uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
    channel           text         NOT NULL,
    recipient_role    text,
    recipient_name    text,
    recipient_phone   text,
    recipient_email   text,
    template_code     text         NOT NULL,
    title             text,
    body              text         NOT NULL,
    priority          text         NOT NULL DEFAULT 'NORMAL',
    ref_type          text,
    ref_id            uuid,
    dedupe_key        text         NOT NULL,
    scheduled_for     timestamptz  NOT NULL DEFAULT now(),
    status            text         NOT NULL DEFAULT 'PENDING',
    attempts          integer      NOT NULL DEFAULT 0,
    last_error        text,
    sent_at           timestamptz,
    read_at           timestamptz,
    created_at        timestamptz  NOT NULL DEFAULT now(),
    updated_at        timestamptz  NOT NULL DEFAULT now(),
    created_by_email  text,
    version           bigint       NOT NULL DEFAULT 0,
    CONSTRAINT uq_notification_dedupe_key UNIQUE (dedupe_key),
    CONSTRAINT chk_notification_channel CHECK (channel IN ('IN_APP', 'SMS', 'WHATSAPP', 'EMAIL')),
    CONSTRAINT chk_notification_priority CHECK (priority IN ('NORMAL', 'URGENT')),
    CONSTRAINT chk_notification_status CHECK (status IN ('PENDING', 'SENT', 'FAILED', 'CANCELLED')),
    CONSTRAINT chk_notification_attempts CHECK (attempts >= 0)
);

CREATE INDEX idx_notification_status_scheduled ON common.notification (status, scheduled_for);
CREATE INDEX idx_notification_recipient_read ON common.notification (recipient_email, read_at);
