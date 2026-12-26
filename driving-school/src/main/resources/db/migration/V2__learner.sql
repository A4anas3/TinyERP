-- V2__learner.sql
-- FirstGear Driving School ERP - Learner and Licence module schema, tables, indexes, and seeds.

-- Number sequences for human-readable identifiers
CREATE SEQUENCE IF NOT EXISTS learner.enquiry_no_seq START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE IF NOT EXISTS learner.learner_no_seq START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE IF NOT EXISTS learner.enrolment_no_seq START WITH 1 INCREMENT BY 1;

-- ============================================================================
-- learner.course
-- ============================================================================
CREATE TABLE learner.course (
    id                     uuid           PRIMARY KEY DEFAULT gen_random_uuid(),
    code                   text           NOT NULL,
    name                   text           NOT NULL,
    vehicle_type           text           NOT NULL,
    pricing_type           text           NOT NULL,
    price                  numeric(12,2)  NOT NULL,
    driving_lessons        integer        NOT NULL DEFAULT 0,
    lesson_minutes         integer        NOT NULL,
    simulator_sessions     integer        NOT NULL DEFAULT 0,
    includes_theory        boolean        NOT NULL DEFAULT false,
    includes_road_signs    boolean        NOT NULL DEFAULT false,
    includes_pickup        boolean        NOT NULL DEFAULT false,
    includes_licence_help  boolean        NOT NULL DEFAULT false,
    includes_test_car      boolean        NOT NULL DEFAULT false,
    licence_service_amount numeric(12,2)  NOT NULL DEFAULT 0.00,
    extra_lesson_price     numeric(12,2),
    min_age                integer        NOT NULL DEFAULT 18,
    next_course_code       text,
    active                 boolean        NOT NULL DEFAULT true,
    created_at             timestamptz    NOT NULL DEFAULT now(),
    updated_at             timestamptz    NOT NULL DEFAULT now(),
    created_by_email       text,
    version                bigint         NOT NULL DEFAULT 0,
    CONSTRAINT uq_course_code UNIQUE (code),
    CONSTRAINT chk_course_vehicle_type CHECK (vehicle_type IN ('CAR', 'SCOOTER', 'ANY')),
    CONSTRAINT chk_course_pricing_type CHECK (pricing_type IN ('PACKAGE', 'PER_LESSON')),
    CONSTRAINT chk_course_price CHECK (price >= 0),
    CONSTRAINT chk_course_licence_service_amount CHECK (licence_service_amount >= 0),
    CONSTRAINT chk_course_min_age CHECK (min_age >= 1)
);

-- Seed courses from Prompt 1
INSERT INTO learner.course (
    code, name, vehicle_type, pricing_type, price,
    driving_lessons, lesson_minutes, simulator_sessions,
    includes_theory, includes_road_signs, includes_pickup,
    includes_licence_help, includes_test_car,
    licence_service_amount, extra_lesson_price, min_age, next_course_code, active
) VALUES
    ('TWO_WHEELER', 'Two Wheeler Course',           'SCOOTER', 'PACKAGE',    3500.00,  10, 30, 0, false, true,  false, false, false,    0.00, 450.00, 18, 'CAR_LEARNER', true),
    ('CAR_LEARNER', 'Car Learner Course',           'CAR',     'PACKAGE',    7500.00,  20, 45, 4, true,  false, true,  false, false,    0.00, 450.00, 18, 'REFRESHER',   true),
    ('CAR_LICENCE', 'Car Learner + Licence Course', 'CAR',     'PACKAGE',   10500.00,  20, 45, 4, true,  false, true,  true,  true,  3000.00, 450.00, 18, 'REFRESHER',   true),
    ('REFRESHER',   'Refresher Driving Lessons',    'CAR',     'PER_LESSON',  700.00,   0, 60, 0, false, false, false, false, false,    0.00, 700.00, 18, NULL,          true)
ON CONFLICT (code) DO NOTHING;

-- ============================================================================
-- learner.enquiry
-- ============================================================================
CREATE TABLE learner.enquiry (
    id                     uuid           PRIMARY KEY DEFAULT gen_random_uuid(),
    enquiry_no             text           NOT NULL,
    full_name              text           NOT NULL,
    phone                  text           NOT NULL,
    email                  text,
    date_of_birth          date,
    enquirer_name          text,
    enquirer_relation      text,
    enquirer_phone         text,
    source                 text           NOT NULL,
    vehicle_type           text           NOT NULL,
    course_code            text,
    course_name            text,
    has_learner_licence    boolean        NOT NULL DEFAULT false,
    preferred_days         text[],
    preferred_time_from    time,
    preferred_time_to      time,
    pickup_required        boolean        NOT NULL DEFAULT false,
    pickup_address         text,
    pickup_area            text,
    pickup_lat             numeric(9,6),
    pickup_lng             numeric(9,6),
    wants_woman_instructor boolean        NOT NULL DEFAULT false,
    trial_requested        boolean        NOT NULL DEFAULT false,
    trial_lesson_id        uuid,
    trial_at               timestamptz,
    trial_instructor_name  text,
    trial_status           text,
    trial_feedback         text,
    status                 text           NOT NULL DEFAULT 'NEW',
    lost_reason            text,
    next_follow_up_at      timestamptz,
    last_note              text,
    assigned_to_email      text,
    learner_id             uuid,
    converted_at           timestamptz,
    created_at             timestamptz    NOT NULL DEFAULT now(),
    updated_at             timestamptz    NOT NULL DEFAULT now(),
    created_by_email       text,
    version                bigint         NOT NULL DEFAULT 0,
    CONSTRAINT uq_enquiry_no UNIQUE (enquiry_no),
    CONSTRAINT chk_enquiry_source CHECK (source IN ('CALL', 'WALK_IN', 'WHATSAPP', 'WEBSITE', 'REFERRAL')),
    CONSTRAINT chk_enquiry_vehicle_type CHECK (vehicle_type IN ('CAR', 'SCOOTER')),
    CONSTRAINT chk_enquiry_status CHECK (status IN ('NEW', 'CONTACTED', 'TRIAL_BOOKED', 'TRIAL_DONE', 'CONVERTED', 'LOST'))
);

CREATE INDEX idx_enquiry_phone ON learner.enquiry (phone);
CREATE INDEX idx_enquiry_full_name_trgm ON learner.enquiry USING gin (full_name gin_trgm_ops);
CREATE INDEX idx_enquiry_status_follow_up ON learner.enquiry (status, next_follow_up_at);

-- ============================================================================
-- learner.enquiry_follow_up
-- ============================================================================
CREATE TABLE learner.enquiry_follow_up (
    id                uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
    enquiry_id        uuid         NOT NULL,
    channel           text         NOT NULL,
    note              text         NOT NULL,
    done_by_email     text         NOT NULL,
    done_at           timestamptz  NOT NULL,
    next_follow_up_at timestamptz,
    created_at        timestamptz  NOT NULL DEFAULT now(),
    updated_at        timestamptz  NOT NULL DEFAULT now(),
    created_by_email  text,
    version           bigint       NOT NULL DEFAULT 0,
    CONSTRAINT fk_follow_up_enquiry FOREIGN KEY (enquiry_id) REFERENCES learner.enquiry (id),
    CONSTRAINT chk_follow_up_channel CHECK (channel IN ('CALL', 'WHATSAPP', 'WALK_IN', 'EMAIL'))
);

CREATE INDEX idx_follow_up_enquiry_id ON learner.enquiry_follow_up (enquiry_id, done_at DESC);

-- ============================================================================
-- learner.learner
-- ============================================================================
CREATE TABLE learner.learner (
    id                     uuid           PRIMARY KEY DEFAULT gen_random_uuid(),
    learner_no             text           NOT NULL,
    enquiry_id             uuid,
    auth_user_id           text,
    full_name              text           NOT NULL,
    phone                  text           NOT NULL,
    email                  text,
    date_of_birth          date           NOT NULL,
    gender                 text,
    address                text,
    pickup_required        boolean        NOT NULL DEFAULT false,
    pickup_address         text,
    pickup_area            text,
    pickup_lat             numeric(9,6),
    pickup_lng             numeric(9,6),
    wants_woman_instructor boolean        NOT NULL DEFAULT false,
    parent_name            text,
    parent_phone           text,
    parent_email           text,
    parent_can_view        boolean        NOT NULL DEFAULT false,
    photo_path             text,
    status                 text           NOT NULL DEFAULT 'ACTIVE',
    current_enrolment_id   uuid,
    current_course_code    text,
    current_course_name    text,
    lessons_total          integer        NOT NULL DEFAULT 0,
    lessons_used           integer        NOT NULL DEFAULT 0,
    lessons_remaining      integer        NOT NULL DEFAULT 0,
    fee_due                numeric(12,2)  NOT NULL DEFAULT 0.00,
    licence_stage          text,
    ll_expires_on          date,
    documents_complete     boolean        NOT NULL DEFAULT false,
    created_at             timestamptz    NOT NULL DEFAULT now(),
    updated_at             timestamptz    NOT NULL DEFAULT now(),
    created_by_email       text,
    version                bigint         NOT NULL DEFAULT 0,
    CONSTRAINT uq_learner_no UNIQUE (learner_no),
    CONSTRAINT fk_learner_enquiry FOREIGN KEY (enquiry_id) REFERENCES learner.enquiry (id),
    CONSTRAINT chk_learner_status CHECK (status IN ('ACTIVE', 'COMPLETED', 'DROPPED'))
);

CREATE UNIQUE INDEX uq_learner_email_present ON learner.learner (lower(email)) WHERE email IS NOT NULL;
CREATE INDEX idx_learner_phone ON learner.learner (phone);
CREATE INDEX idx_learner_email ON learner.learner (email);
CREATE INDEX idx_learner_parent_email ON learner.learner (parent_email);
CREATE INDEX idx_learner_full_name_trgm ON learner.learner USING gin (full_name gin_trgm_ops);
CREATE INDEX idx_learner_status_licence_stage ON learner.learner (status, licence_stage);

-- ============================================================================
-- learner.learner_document
-- ============================================================================
CREATE TABLE learner.learner_document (
    id                uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
    learner_id        uuid         NOT NULL,
    learner_name      text,
    doc_type          text         NOT NULL,
    id_last_four      text,
    file_path         text         NOT NULL,
    file_name         text         NOT NULL,
    mime_type         text         NOT NULL,
    status            text         NOT NULL DEFAULT 'UPLOADED',
    reject_reason     text,
    verified_by_email text,
    verified_at       timestamptz,
    created_at        timestamptz  NOT NULL DEFAULT now(),
    updated_at        timestamptz  NOT NULL DEFAULT now(),
    created_by_email  text,
    version           bigint       NOT NULL DEFAULT 0,
    CONSTRAINT fk_learner_document_learner FOREIGN KEY (learner_id) REFERENCES learner.learner (id),
    CONSTRAINT chk_learner_document_type CHECK (doc_type IN ('ID_PROOF', 'ADDRESS_PROOF', 'AGE_PROOF', 'PHOTO', 'LEARNER_LICENCE', 'DRIVING_LICENCE', 'OTHER')),
    CONSTRAINT chk_learner_document_status CHECK (status IN ('UPLOADED', 'VERIFIED', 'REJECTED')),
    CONSTRAINT chk_learner_document_last_four CHECK (id_last_four IS NULL OR char_length(id_last_four) <= 4)
);

CREATE INDEX idx_learner_document_learner_id ON learner.learner_document (learner_id, doc_type);

-- ============================================================================
-- learner.enrolment
-- ============================================================================
CREATE TABLE learner.enrolment (
    id                     uuid           PRIMARY KEY DEFAULT gen_random_uuid(),
    enrolment_no           text           NOT NULL,
    learner_id             uuid           NOT NULL,
    learner_name           text,
    learner_phone          text,
    course_code            text           NOT NULL,
    course_name            text           NOT NULL,
    vehicle_type           text           NOT NULL,
    lessons_count          integer        NOT NULL,
    lesson_minutes         integer        NOT NULL,
    simulator_sessions     integer        NOT NULL DEFAULT 0,
    includes_licence_help  boolean        NOT NULL DEFAULT false,
    includes_test_car      boolean        NOT NULL DEFAULT false,
    licence_service_amount numeric(12,2)  NOT NULL DEFAULT 0.00,
    extra_lesson_price     numeric(12,2),
    list_price             numeric(12,2)  NOT NULL,
    discount_amount        numeric(12,2)  NOT NULL DEFAULT 0.00,
    agreed_price           numeric(12,2)  NOT NULL,
    form_version           text,
    form_pdf_path          text,
    signature_path         text,
    signed_by_name         text,
    signed_at              timestamptz,
    signed_ip              text,
    form_token_hash        text,
    form_token_expires_at  timestamptz,
    form_token_used_at     timestamptz,
    status                 text           NOT NULL DEFAULT 'DRAFT',
    activated_at           timestamptz,
    cancelled_at           timestamptz,
    cancel_reason          text,
    created_at             timestamptz    NOT NULL DEFAULT now(),
    updated_at             timestamptz    NOT NULL DEFAULT now(),
    created_by_email       text,
    version                bigint         NOT NULL DEFAULT 0,
    CONSTRAINT uq_enrolment_no UNIQUE (enrolment_no),
    CONSTRAINT fk_enrolment_learner FOREIGN KEY (learner_id) REFERENCES learner.learner (id),
    CONSTRAINT chk_enrolment_vehicle_type CHECK (vehicle_type IN ('CAR', 'SCOOTER')),
    CONSTRAINT chk_enrolment_status CHECK (status IN ('DRAFT', 'AWAITING_SIGNATURE', 'ACTIVE', 'COMPLETED', 'CANCELLED')),
    CONSTRAINT chk_enrolment_discount CHECK (discount_amount >= 0),
    CONSTRAINT chk_enrolment_agreed_price CHECK (agreed_price >= 0)
);

CREATE UNIQUE INDEX uq_enrolment_form_token_hash ON learner.enrolment (form_token_hash) WHERE form_token_hash IS NOT NULL;
CREATE INDEX idx_enrolment_learner_id ON learner.enrolment (learner_id, created_at DESC);

-- ============================================================================
-- learner.licence_case
-- ============================================================================
CREATE TABLE learner.licence_case (
    id                uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
    learner_id        uuid         NOT NULL,
    enrolment_id      uuid,
    learner_name      text,
    learner_phone     text,
    learner_email     text,
    course_name       text,
    vehicle_type      text         NOT NULL,
    handled_by        text         NOT NULL DEFAULT 'SCHOOL',
    stage             text         NOT NULL DEFAULT 'DOCS_PENDING',
    missing_documents text[],
    ll_application_no text,
    ll_test_at        timestamptz,
    ll_number         text,
    ll_issued_on      date,
    dl_eligible_on    date,
    ll_expires_on     date,
    mock_ready        boolean      NOT NULL DEFAULT false,
    mock_last_score   integer,
    dl_test_at        timestamptz,
    dl_attempts       integer      NOT NULL DEFAULT 0,
    passed_first_try  boolean,
    test_vehicle_id   uuid,
    test_vehicle_code text,
    dl_number         text,
    dl_issued_on      date,
    created_at        timestamptz  NOT NULL DEFAULT now(),
    updated_at        timestamptz  NOT NULL DEFAULT now(),
    created_by_email  text,
    version           bigint       NOT NULL DEFAULT 0,
    CONSTRAINT uq_licence_case_learner_vehicle UNIQUE (learner_id, vehicle_type),
    CONSTRAINT fk_licence_case_learner FOREIGN KEY (learner_id) REFERENCES learner.learner (id),
    CONSTRAINT chk_licence_case_vehicle_type CHECK (vehicle_type IN ('CAR', 'SCOOTER')),
    CONSTRAINT chk_licence_case_handled_by CHECK (handled_by IN ('SCHOOL', 'LEARNER')),
    CONSTRAINT chk_licence_case_stage CHECK (stage IN (
        'DOCS_PENDING', 'DOCS_COLLECTED', 'LL_APPLIED', 'LL_TEST_BOOKED',
        'LL_ISSUED', 'DL_TEST_BOOKED', 'PASSED', 'DL_ISSUED',
        'RETEST_NEEDED', 'LL_EXPIRED', 'CLOSED'
    ))
);

CREATE INDEX idx_licence_case_stage ON learner.licence_case (stage);
CREATE INDEX idx_licence_case_ll_expires_on ON learner.licence_case (ll_expires_on);
CREATE INDEX idx_licence_case_dl_eligible_on ON learner.licence_case (dl_eligible_on);

-- ============================================================================
-- learner.rto_test
-- ============================================================================
CREATE TABLE learner.rto_test (
    id              uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
    licence_case_id uuid         NOT NULL,
    learner_id      uuid         NOT NULL,
    learner_name    text,
    learner_phone   text,
    test_type       text         NOT NULL,
    attempt_no      integer      NOT NULL,
    rto_office      text,
    booking_ref     text,
    slot_at         timestamptz  NOT NULL,
    status          text         NOT NULL DEFAULT 'BOOKED',
    vehicle_id      uuid,
    vehicle_code    text,
    test_lesson_id  uuid,
    result_note     text,
    result_by_email text,
    result_at       timestamptz,
    created_at      timestamptz  NOT NULL DEFAULT now(),
    updated_at      timestamptz  NOT NULL DEFAULT now(),
    created_by_email text,
    version         bigint       NOT NULL DEFAULT 0,
    CONSTRAINT fk_rto_test_licence_case FOREIGN KEY (licence_case_id) REFERENCES learner.licence_case (id),
    CONSTRAINT chk_rto_test_type CHECK (test_type IN ('LEARNER_LICENCE', 'DRIVING')),
    CONSTRAINT chk_rto_test_status CHECK (status IN ('BOOKED', 'PASSED', 'FAILED', 'ABSENT', 'RESCHEDULED', 'CANCELLED')),
    CONSTRAINT chk_rto_test_attempt_no CHECK (attempt_no >= 1)
);

CREATE INDEX idx_rto_test_slot_at ON learner.rto_test (slot_at);
CREATE INDEX idx_rto_test_learner_type ON learner.rto_test (learner_id, test_type);

-- ============================================================================
-- learner.licence_stage_log
-- ============================================================================
CREATE TABLE learner.licence_stage_log (
    id               uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
    licence_case_id  uuid         NOT NULL,
    learner_id       uuid         NOT NULL,
    from_stage       text,
    to_stage         text         NOT NULL,
    note             text,
    changed_by_email text,
    created_at       timestamptz  NOT NULL DEFAULT now(),
    updated_at       timestamptz  NOT NULL DEFAULT now(),
    created_by_email text,
    version          bigint       NOT NULL DEFAULT 0,
    CONSTRAINT fk_licence_stage_log_case FOREIGN KEY (licence_case_id) REFERENCES learner.licence_case (id)
);

CREATE INDEX idx_licence_stage_log_case_id ON learner.licence_stage_log (licence_case_id, created_at DESC);

-- ============================================================================
-- learner.review
-- ============================================================================
CREATE TABLE learner.review (
    id                  uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
    learner_id          uuid         NOT NULL,
    learner_name        text,
    course_name         text,
    requested_at        timestamptz  NOT NULL,
    rating              integer,
    comment             text,
    submitted_at        timestamptz,
    offered_course_code text,
    offered_course_name text,
    offer_status        text         NOT NULL DEFAULT 'OFFERED',
    created_at          timestamptz  NOT NULL DEFAULT now(),
    updated_at          timestamptz  NOT NULL DEFAULT now(),
    created_by_email    text,
    version             bigint       NOT NULL DEFAULT 0,
    CONSTRAINT chk_review_rating CHECK (rating IS NULL OR (rating BETWEEN 1 AND 5)),
    CONSTRAINT chk_review_offer_status CHECK (offer_status IN ('OFFERED', 'ACCEPTED', 'DECLINED'))
);

CREATE INDEX idx_review_learner_id ON learner.review (learner_id, requested_at DESC);
