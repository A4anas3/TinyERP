-- V8__learner_fixes.sql
-- WP2 Learner & Licence fixes: preferences (L2, E2), suggested retest date (L18),
-- government fee idempotency (L23, L31), review next-course enquiry link (L22),
-- trigram search indexes (DB5), and unique partial indexes (DB6, L28).

-- L2 / E2: persist learner licence status and preferred lesson schedule on learner
ALTER TABLE learner.learner
    ADD COLUMN IF NOT EXISTS has_learner_licence boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS preferred_days      text[],
    ADD COLUMN IF NOT EXISTS preferred_time_from time,
    ADD COLUMN IF NOT EXISTS preferred_time_to   time;

-- L18: persist suggested retest date when a driving test is failed or absent
ALTER TABLE learner.rto_test
    ADD COLUMN IF NOT EXISTS suggested_retest_on date;

-- L22: track enquiry created when a learner accepts a next-course offer
ALTER TABLE learner.review
    ADD COLUMN IF NOT EXISTS follow_up_enquiry_id uuid;

-- L23 / L31: local record of submitted government fees with request_key idempotency
CREATE TABLE IF NOT EXISTS learner.government_fee (
    id               uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
    licence_case_id  uuid          NOT NULL,
    learner_id       uuid          NOT NULL,
    description      text          NOT NULL,
    amount           numeric(12,2) NOT NULL,
    paid_on          date          NOT NULL,
    request_key      text          NOT NULL,
    source_ref       text          NOT NULL,
    created_at       timestamptz   NOT NULL DEFAULT now(),
    updated_at       timestamptz   NOT NULL DEFAULT now(),
    created_by_email text,
    version          bigint        NOT NULL DEFAULT 0,
    CONSTRAINT fk_government_fee_licence_case FOREIGN KEY (licence_case_id) REFERENCES learner.licence_case (id),
    CONSTRAINT fk_government_fee_learner FOREIGN KEY (learner_id) REFERENCES learner.learner (id),
    CONSTRAINT chk_government_fee_amount CHECK (amount > 0),
    CONSTRAINT uq_government_fee_request_key UNIQUE (request_key),
    CONSTRAINT uq_government_fee_source_ref UNIQUE (source_ref)
);

CREATE INDEX IF NOT EXISTS idx_government_fee_case_id
    ON learner.government_fee (licence_case_id, created_at DESC);

-- DB5: trigram indexes matching lower(full_name) and phone LIKE queries
CREATE INDEX IF NOT EXISTS idx_enquiry_full_name_lower_trgm
    ON learner.enquiry USING gin (lower(full_name) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_enquiry_phone_trgm
    ON learner.enquiry USING gin (phone gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_learner_full_name_lower_trgm
    ON learner.learner USING gin (lower(full_name) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_learner_phone_trgm
    ON learner.learner USING gin (phone gin_trgm_ops);

-- DB6 / L28: enforce at most one open enrolment per learner & non-Refresher course,
-- and at most one open RTO test per licence case & test type.
CREATE UNIQUE INDEX IF NOT EXISTS uq_enrolment_open_learner_course
    ON learner.enrolment (learner_id, course_code)
    WHERE status IN ('DRAFT', 'AWAITING_SIGNATURE', 'ACTIVE') AND course_code <> 'REFRESHER';

CREATE UNIQUE INDEX IF NOT EXISTS uq_rto_test_open_case_type
    ON learner.rto_test (licence_case_id, test_type)
    WHERE status = 'BOOKED';
