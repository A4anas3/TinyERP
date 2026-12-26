-- V4__training.sql
-- FirstGear Driving School - Training Module (Schedule & Operator Calls)
-- Schema `training` is created by V1. No cross-schema foreign keys.
-- Only writes outside `training` are default settings in common.setting (ON CONFLICT DO NOTHING).

CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE SEQUENCE IF NOT EXISTS training.lesson_no_seq START WITH 1 INCREMENT BY 1;

-- ============================================================================
-- Default settings in common.setting (WP5)
-- ============================================================================
INSERT INTO common.setting (setting_key, setting_value, description) VALUES
    ('car_lesson_minutes',        '45',          'Default car lesson length in minutes (used for trial lessons)'),
    ('scooter_lesson_minutes',    '30',          'Default scooter lesson length in minutes (used for trial lessons)'),
    ('booking_days_ahead',        '14',          'How many days ahead a learner can book online'),
    ('booking_min_notice_minutes','60',          'Minimum notice in minutes for a learner to book online'),
    ('max_lessons_per_day',       '1',           'Maximum lessons a learner may book per day online'),
    ('max_open_bookings',         '6',           'Maximum open future lessons a learner may hold online'),
    ('closed_dates',              '',            'Comma-separated school holiday dates (YYYY-MM-DD)'),
    ('test_car_hold_minutes',     '60',          'Minutes a test-day car stays held at the RTO after test time'),
    ('test_car_travel_minutes',   '30',          'Travel buffer in minutes to and from the RTO for test-day car'),
    ('no_show_wait_minutes',      '10',          'Minutes to wait after lesson start before marking no-show'),
    ('booking_call_mode',         'ONLINE_ONLY', 'When to create booking confirmation calls: OFF, ONLINE_ONLY, ALL'),
    ('next_day_call_mode',        'NOT_CONFIRMED','When to create next-day calls: OFF, NOT_CONFIRMED, ALL'),
    ('booking_call_due_minutes',  '120',         'Target minutes to make a booking confirmation call'),
    ('next_day_call_time',        '11:00',       'Time (IST) when next-day unconfirmed lessons join the call list'),
    ('call_from_time',            '09:00',       'Earliest IST time for normal operator calls'),
    ('call_to_time',              '19:30',       'Latest IST time for normal operator calls'),
    ('call_max_attempts',         '3',           'Maximum unanswered call attempts before marking NOT_REACHED'),
    ('call_retry_minutes',        '60',          'Minutes to wait before retrying an unanswered call'),
    ('unconfirmed_reminder_time', '18:00',       'Time (IST) to send automatic reminder for unconfirmed tomorrow lessons')
ON CONFLICT (setting_key) DO NOTHING;

-- ============================================================================
-- training.instructor
-- ============================================================================
CREATE TABLE training.instructor (
    id                  uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now(),
    created_by_email    text,
    version             bigint      NOT NULL DEFAULT 0,

    code                text        NOT NULL UNIQUE,
    full_name           text        NOT NULL,
    phone               text        NOT NULL,
    email               text        NOT NULL,
    gender              text        NOT NULL CHECK (gender IN ('FEMALE', 'MALE', 'OTHER')),
    can_teach_car       boolean     NOT NULL DEFAULT false,
    can_teach_scooter   boolean     NOT NULL DEFAULT false,
    max_minutes_per_day integer     NOT NULL DEFAULT 480 CHECK (max_minutes_per_day > 0),
    has_rate            boolean     NOT NULL DEFAULT false,
    joined_on           date,
    active              boolean     NOT NULL DEFAULT true
);

CREATE UNIQUE INDEX uq_instructor_email_lower ON training.instructor (lower(email));
CREATE INDEX idx_instructor_active ON training.instructor (active);

-- ============================================================================
-- training.instructor_rate (OWNER only — separate table for strict privacy)
-- ============================================================================
CREATE TABLE training.instructor_rate (
    id                  uuid           PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at          timestamptz    NOT NULL DEFAULT now(),
    updated_at          timestamptz    NOT NULL DEFAULT now(),
    created_by_email    text,
    version             bigint         NOT NULL DEFAULT 0,

    instructor_id       uuid           NOT NULL REFERENCES training.instructor (id),
    instructor_name     text           NOT NULL,
    hourly_rate         numeric(12,2)  NOT NULL CHECK (hourly_rate > 0),
    from_date           date           NOT NULL,

    CONSTRAINT uq_instructor_rate_date UNIQUE (instructor_id, from_date)
);

-- ============================================================================
-- training.instructor_shift
-- ============================================================================
CREATE TABLE training.instructor_shift (
    id                  uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now(),
    created_by_email    text,
    version             bigint      NOT NULL DEFAULT 0,

    instructor_id       uuid        NOT NULL REFERENCES training.instructor (id),
    day_of_week         integer     NOT NULL CHECK (day_of_week BETWEEN 1 AND 7),
    shift_name          text        NOT NULL CHECK (shift_name IN ('MORNING', 'EVENING', 'OTHER')),
    from_time           time        NOT NULL,
    to_time             time        NOT NULL,
    valid_from          date        NOT NULL,
    valid_to            date,

    CONSTRAINT chk_instructor_shift_time CHECK (to_time > from_time),
    CONSTRAINT chk_instructor_shift_valid_dates CHECK (valid_to IS NULL OR valid_to >= valid_from)
);

CREATE INDEX idx_instructor_shift_lookup ON training.instructor_shift (instructor_id, day_of_week);

-- ============================================================================
-- training.instructor_leave
-- ============================================================================
CREATE TABLE training.instructor_leave (
    id                  uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now(),
    created_by_email    text,
    version             bigint      NOT NULL DEFAULT 0,

    instructor_id       uuid        NOT NULL REFERENCES training.instructor (id),
    instructor_name     text        NOT NULL,
    leave_type          text        NOT NULL CHECK (leave_type IN ('LEAVE', 'SICK', 'OTHER')),
    from_at             timestamptz NOT NULL,
    to_at               timestamptz NOT NULL,
    note                text,
    lessons_affected    integer     NOT NULL DEFAULT 0 CHECK (lessons_affected >= 0),
    lessons_moved       integer     NOT NULL DEFAULT 0 CHECK (lessons_moved >= 0),
    lessons_pending     integer     NOT NULL DEFAULT 0 CHECK (lessons_pending >= 0),
    cancelled_at        timestamptz,
    cancelled_by_email  text,

    CONSTRAINT chk_instructor_leave_time CHECK (to_at > from_at)
);

CREATE INDEX idx_instructor_leave_active
    ON training.instructor_leave (instructor_id, from_at, to_at)
    WHERE cancelled_at IS NULL;

-- ============================================================================
-- training.bookable_vehicle (live copy of fleet.vehicle)
-- ============================================================================
CREATE TABLE training.bookable_vehicle (
    id                  uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now(),
    created_by_email    text,
    version             bigint      NOT NULL DEFAULT 0,

    vehicle_id          uuid        NOT NULL UNIQUE,
    code                text        NOT NULL,
    registration_no     text        NOT NULL,
    vehicle_type        text        NOT NULL CHECK (vehicle_type IN ('CAR', 'SCOOTER')),
    make                text,
    model               text,
    transmission        text,
    dual_control        boolean     NOT NULL DEFAULT false,
    status              text        NOT NULL,
    bookable            boolean     NOT NULL DEFAULT false,
    saved_at            timestamptz NOT NULL
);

CREATE INDEX idx_bookable_vehicle_type ON training.bookable_vehicle (vehicle_type, bookable);

-- ============================================================================
-- training.vehicle_block (no FK to bookable_vehicle: block may arrive first)
-- ============================================================================
CREATE TABLE training.vehicle_block (
    id                  uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now(),
    created_by_email    text,
    version             bigint      NOT NULL DEFAULT 0,

    vehicle_id          uuid        NOT NULL,
    vehicle_code        text,
    source_ref          text        NOT NULL,
    reason              text,
    from_at             timestamptz NOT NULL,
    until_at            timestamptz,
    removed_at          timestamptz,

    CONSTRAINT chk_vehicle_block_time CHECK (until_at IS NULL OR until_at > from_at),
    CONSTRAINT uq_vehicle_block_source UNIQUE (vehicle_id, source_ref)
);

CREATE INDEX idx_vehicle_block_active
    ON training.vehicle_block (vehicle_id)
    WHERE removed_at IS NULL;

-- ============================================================================
-- training.lesson_package (one row per enrolment)
-- ============================================================================
CREATE TABLE training.lesson_package (
    id                      uuid           PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at              timestamptz    NOT NULL DEFAULT now(),
    updated_at              timestamptz    NOT NULL DEFAULT now(),
    created_by_email        text,
    version                 bigint         NOT NULL DEFAULT 0,

    enrolment_id            uuid           NOT NULL UNIQUE,
    enrolment_no            text,
    learner_id              uuid           NOT NULL,
    learner_name            text           NOT NULL,
    learner_phone           text           NOT NULL,
    learner_email           text,
    parent_name             text,
    parent_phone            text,
    parent_email            text,
    parent_can_view         boolean        NOT NULL DEFAULT false,
    course_code             text           NOT NULL,
    course_name             text           NOT NULL,
    vehicle_type            text           NOT NULL CHECK (vehicle_type IN ('CAR', 'SCOOTER')),
    lesson_minutes          integer        NOT NULL CHECK (lesson_minutes > 0),
    lessons_total           integer        NOT NULL CHECK (lessons_total >= 0),
    lessons_used            integer        NOT NULL DEFAULT 0,
    lessons_booked          integer        NOT NULL DEFAULT 0,
    late_cancel_count       integer        NOT NULL DEFAULT 0 CHECK (late_cancel_count >= 0),
    no_show_count           integer        NOT NULL DEFAULT 0 CHECK (no_show_count >= 0),
    simulator_sessions      integer        NOT NULL DEFAULT 0 CHECK (simulator_sessions >= 0),
    includes_theory         boolean        NOT NULL DEFAULT false,
    includes_road_signs     boolean        NOT NULL DEFAULT false,
    includes_test_car       boolean        NOT NULL DEFAULT false,
    extra_lesson_price      numeric(12,2),
    pickup_required         boolean        NOT NULL DEFAULT false,
    pickup_address          text,
    pickup_area             text,
    pickup_lat              numeric(9,6),
    pickup_lng              numeric(9,6),
    wants_woman_instructor  boolean        NOT NULL DEFAULT false,
    preferred_days          text[],
    preferred_time_from     time,
    preferred_time_to       time,
    has_learner_licence     boolean        NOT NULL DEFAULT false,
    ll_number               text,
    ll_expires_on           date,
    has_driving_licence     boolean        NOT NULL DEFAULT false,
    usual_instructor_id     uuid,
    usual_instructor_name   text,
    usual_vehicle_id        uuid,
    usual_vehicle_code      text,
    last_lesson_on          date,
    status                  text           NOT NULL CHECK (status IN ('ACTIVE', 'COMPLETED', 'CANCELLED')),
    activated_at            timestamptz    NOT NULL,

    CONSTRAINT chk_package_counts CHECK (
        lessons_used >= 0 AND lessons_booked >= 0 AND lessons_used + lessons_booked <= lessons_total
    )
);

CREATE INDEX idx_lesson_package_learner_id ON training.lesson_package (learner_id);
CREATE INDEX idx_lesson_package_learner_email ON training.lesson_package (lower(learner_email));
CREATE INDEX idx_lesson_package_parent_email ON training.lesson_package (lower(parent_email));
CREATE INDEX idx_lesson_package_status_booked ON training.lesson_package (status, lessons_booked);

-- ============================================================================
-- training.lesson (single timetable table with DB-enforced exclusion constraints)
-- ============================================================================
CREATE TABLE training.lesson (
    id                      uuid           PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at              timestamptz    NOT NULL DEFAULT now(),
    updated_at              timestamptz    NOT NULL DEFAULT now(),
    created_by_email        text,
    version                 bigint         NOT NULL DEFAULT 0,

    lesson_no               text           NOT NULL UNIQUE,
    kind                    text           NOT NULL CHECK (kind IN ('PACKAGE', 'EXTRA', 'TRIAL', 'TEST_DAY')),
    status                  text           NOT NULL CHECK (status IN (
                                'BOOKED', 'NEEDS_REASSIGNMENT', 'IN_PROGRESS',
                                'COMPLETED', 'CANCELLED', 'LATE_CANCELLED', 'NO_SHOW'
                            )),
    package_id              uuid           REFERENCES training.lesson_package (id),
    enrolment_id            uuid,
    enquiry_id              uuid,
    rto_test_id             uuid,
    learner_id              uuid,
    learner_name            text           NOT NULL,
    learner_phone           text,
    learner_email           text,
    course_code             text,
    course_name             text,
    vehicle_type            text           NOT NULL CHECK (vehicle_type IN ('CAR', 'SCOOTER')),
    instructor_id           uuid           REFERENCES training.instructor (id),
    instructor_name         text,
    instructor_phone        text,
    instructor_email        text,
    vehicle_id              uuid,
    vehicle_code            text,
    registration_no         text,
    lesson_on               date           NOT NULL,
    from_at                 timestamptz    NOT NULL,
    to_at                   timestamptz    NOT NULL,
    busy_from_at            timestamptz    NOT NULL,
    busy_to_at              timestamptz    NOT NULL,
    lesson_minutes          integer        NOT NULL CHECK (lesson_minutes > 0),
    pickup_required         boolean        NOT NULL DEFAULT false,
    pickup_address          text,
    pickup_area             text,
    pickup_lat              numeric(9,6),
    pickup_lng              numeric(9,6),
    booked_via              text           NOT NULL CHECK (booked_via IN ('APP', 'STAFF', 'SYSTEM')),
    charge_amount           numeric(12,2),

    confirmation_status     text           NOT NULL DEFAULT 'PENDING'
                                CHECK (confirmation_status IN ('PENDING', 'CONFIRMED', 'NOT_REACHED')),
    confirmed_at            timestamptz,
    confirmed_via           text           CHECK (confirmed_via IS NULL OR confirmed_via IN (
                                'CALL', 'APP', 'WHATSAPP', 'IN_PERSON', 'BOOKING'
                            )),
    confirmed_by_email      text,
    call_attempts           integer        NOT NULL DEFAULT 0 CHECK (call_attempts >= 0),
    last_call_at            timestamptz,
    last_call_outcome       text,

    started_at              timestamptz,
    ended_at                timestamptz,
    taught_minutes          integer        CHECK (taught_minutes IS NULL OR taught_minutes >= 0),
    start_km                integer        CHECK (start_km IS NULL OR start_km >= 0),
    end_km                  integer        CHECK (end_km IS NULL OR end_km >= 0),
    hourly_rate             numeric(12,2),
    package_lesson_no       integer,
    trial_feedback          text,
    attention_reason        text,
    attention_ref           text,
    reassign_tries          integer        NOT NULL DEFAULT 0 CHECK (reassign_tries >= 0),
    cancelled_at            timestamptz,
    cancelled_by            text           CHECK (cancelled_by IS NULL OR cancelled_by IN ('LEARNER', 'SCHOOL')),
    cancel_reason           text,
    late_waived             boolean        NOT NULL DEFAULT false,
    waive_reason            text,
    moved_from_lesson_id    uuid,
    closed_at               timestamptz,
    closed_by_email         text,

    CONSTRAINT chk_lesson_time CHECK (
        to_at > from_at AND busy_from_at <= from_at AND busy_to_at >= to_at
    ),
    CONSTRAINT chk_lesson_vehicle CHECK (
        status NOT IN ('BOOKED', 'IN_PROGRESS', 'COMPLETED') OR vehicle_id IS NOT NULL
    ),
    CONSTRAINT chk_lesson_instructor CHECK (
        status NOT IN ('BOOKED', 'IN_PROGRESS', 'COMPLETED') OR instructor_id IS NOT NULL OR kind = 'TEST_DAY'
    ),
    CONSTRAINT chk_lesson_owner CHECK (
           (kind IN ('PACKAGE', 'EXTRA') AND package_id IS NOT NULL AND learner_id IS NOT NULL)
        OR (kind = 'TRIAL'    AND enquiry_id  IS NOT NULL)
        OR (kind = 'TEST_DAY' AND rto_test_id IS NOT NULL AND learner_id IS NOT NULL)
    ),
    CONSTRAINT chk_lesson_km CHECK (
        end_km IS NULL OR start_km IS NULL OR end_km >= start_km
    ),
    CONSTRAINT ex_lesson_instructor EXCLUDE USING gist (
        instructor_id WITH =,
        tstzrange(busy_from_at, busy_to_at, '[)') WITH &&
    ) WHERE (status IN ('BOOKED', 'NEEDS_REASSIGNMENT', 'IN_PROGRESS', 'COMPLETED')),
    CONSTRAINT ex_lesson_vehicle EXCLUDE USING gist (
        vehicle_id WITH =,
        tstzrange(busy_from_at, busy_to_at, '[)') WITH &&
    ) WHERE (status IN ('BOOKED', 'NEEDS_REASSIGNMENT', 'IN_PROGRESS', 'COMPLETED')),
    CONSTRAINT ex_lesson_learner EXCLUDE USING gist (
        learner_id WITH =,
        tstzrange(from_at, to_at, '[)') WITH &&
    ) WHERE (status IN ('BOOKED', 'NEEDS_REASSIGNMENT', 'IN_PROGRESS', 'COMPLETED'))
);

CREATE UNIQUE INDEX uq_lesson_open_trial ON training.lesson (enquiry_id)
    WHERE kind = 'TRIAL' AND status IN ('BOOKED', 'NEEDS_REASSIGNMENT', 'IN_PROGRESS');
CREATE UNIQUE INDEX uq_lesson_open_test ON training.lesson (rto_test_id)
    WHERE kind = 'TEST_DAY' AND status IN ('BOOKED', 'NEEDS_REASSIGNMENT', 'IN_PROGRESS');

CREATE INDEX idx_lesson_on_from ON training.lesson (lesson_on, from_at);
CREATE INDEX idx_lesson_instructor_on ON training.lesson (instructor_id, lesson_on);
CREATE INDEX idx_lesson_vehicle_on ON training.lesson (vehicle_id, lesson_on);
CREATE INDEX idx_lesson_learner_from ON training.lesson (learner_id, from_at);
CREATE INDEX idx_lesson_package_status ON training.lesson (package_id, status);
CREATE INDEX idx_lesson_on_confirm ON training.lesson (lesson_on, confirmation_status)
    WHERE status = 'BOOKED';
CREATE INDEX idx_lesson_attention_ref ON training.lesson (attention_ref)
    WHERE status = 'NEEDS_REASSIGNMENT';

-- ============================================================================
-- training.lesson_change_log (append-only audit trail)
-- ============================================================================
CREATE TABLE training.lesson_change_log (
    id                  uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now(),
    created_by_email    text,
    version             bigint      NOT NULL DEFAULT 0,

    lesson_id           uuid        NOT NULL REFERENCES training.lesson (id),
    lesson_no           text        NOT NULL,
    action              text        NOT NULL CHECK (action IN (
                            'BOOKED', 'MOVED', 'INSTRUCTOR_CHANGED', 'VEHICLE_CHANGED',
                            'NEEDS_REASSIGNMENT', 'CONFIRMED', 'CANCELLED', 'LATE_CANCELLED',
                            'WAIVED', 'GIVEN_BACK', 'STARTED', 'COMPLETED', 'NO_SHOW', 'STOPPED'
                        )),
    old_value           text,
    new_value           text,
    reason              text,
    source_ref          text,
    done_by_email       text,
    done_at             timestamptz NOT NULL
);

CREATE INDEX idx_lesson_change_log_lesson ON training.lesson_change_log (lesson_id);
CREATE INDEX idx_lesson_change_log_source ON training.lesson_change_log (source_ref);

-- ============================================================================
-- training.calendar_hold (theory/road signs/simulator time holds)
-- ============================================================================
CREATE TABLE training.calendar_hold (
    id                  uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now(),
    created_by_email    text,
    version             bigint      NOT NULL DEFAULT 0,

    person_type         text        NOT NULL CHECK (person_type IN ('INSTRUCTOR', 'LEARNER')),
    person_id           uuid        NOT NULL,
    from_at             timestamptz NOT NULL,
    to_at               timestamptz NOT NULL,
    source_ref          text        NOT NULL,
    reason              text,

    CONSTRAINT chk_calendar_hold_time CHECK (to_at > from_at),
    CONSTRAINT uq_calendar_hold_source UNIQUE (source_ref, person_type, person_id),
    CONSTRAINT ex_hold_person EXCLUDE USING gist (
        person_type WITH =,
        person_id WITH =,
        tstzrange(from_at, to_at, '[)') WITH &&
    )
);

-- ============================================================================
-- training.call_task (operator's call queue — one open task per lesson)
-- ============================================================================
CREATE TABLE training.call_task (
    id                      uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at              timestamptz NOT NULL DEFAULT now(),
    updated_at              timestamptz NOT NULL DEFAULT now(),
    created_by_email        text,
    version                 bigint      NOT NULL DEFAULT 0,

    lesson_id               uuid        NOT NULL REFERENCES training.lesson (id),
    lesson_no               text        NOT NULL,
    lesson_kind             text        NOT NULL,
    lesson_on               date        NOT NULL,
    lesson_from_at          timestamptz NOT NULL,
    learner_id              uuid,
    enquiry_id              uuid,
    contact_name            text        NOT NULL,
    contact_phone           text        NOT NULL,
    other_contact_name      text,
    other_contact_phone     text,
    instructor_name         text,
    vehicle_code            text,
    pickup_address          text,
    task_type               text        NOT NULL CHECK (task_type IN (
                                'BOOKING_CONFIRM', 'NEXT_DAY_CONFIRM', 'CHANGE_NOTICE',
                                'NEW_TIME_NEEDED', 'MANUAL'
                            )),
    reason_text             text,
    priority                integer     NOT NULL CHECK (priority BETWEEN 1 AND 3),
    status                  text        NOT NULL CHECK (status IN (
                                'PENDING', 'NO_ANSWER', 'CALLBACK', 'CALLED',
                                'CONFIRMED', 'RESCHEDULED', 'CANCELLED', 'CLOSED'
                            )),
    due_at                  timestamptz NOT NULL,
    next_call_at            timestamptz,
    attempts                integer     NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    wrong_number            boolean     NOT NULL DEFAULT false,
    claimed_by_email        text,
    claimed_until           timestamptz,
    last_called_at          timestamptz,
    last_called_by_email    text,
    last_outcome            text,
    last_note               text,
    closed_at               timestamptz,
    closed_by_email         text,
    closed_reason           text        CHECK (closed_reason IS NULL OR closed_reason IN (
                                'CONFIRMED_IN_APP', 'LESSON_CANCELLED', 'LESSON_MOVED',
                                'LESSON_STARTED', 'TIME_PASSED', 'NOT_NEEDED'
                            ))
);

CREATE UNIQUE INDEX uq_call_task_open ON training.call_task (lesson_id)
    WHERE status IN ('PENDING', 'NO_ANSWER', 'CALLBACK', 'CALLED');
CREATE INDEX idx_call_task_queue ON training.call_task (status, priority, next_call_at);
CREATE INDEX idx_call_task_lesson_on ON training.call_task (lesson_on, status);
CREATE INDEX idx_call_task_phone ON training.call_task (contact_phone);

-- ============================================================================
-- training.call_log (append-only call history)
-- ============================================================================
CREATE TABLE training.call_log (
    id                  uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now(),
    created_by_email    text,
    version             bigint      NOT NULL DEFAULT 0,

    call_task_id        uuid        NOT NULL REFERENCES training.call_task (id),
    lesson_id           uuid        NOT NULL,
    lesson_no           text        NOT NULL,
    contact_name        text        NOT NULL,
    phone_called        text        NOT NULL,
    attempt_no          integer     NOT NULL CHECK (attempt_no >= 1),
    called_by_email     text        NOT NULL,
    called_at           timestamptz NOT NULL,
    spoke_to            text        NOT NULL CHECK (spoke_to IN ('LEARNER', 'PARENT', 'OTHER', 'NOBODY')),
    outcome             text        NOT NULL CHECK (outcome IN (
                            'CONFIRMED', 'NO_ANSWER', 'BUSY', 'SWITCHED_OFF',
                            'WRONG_NUMBER', 'CALLBACK', 'UNDECIDED', 'RESCHEDULED', 'CANCELLED'
                        )),
    note                text,
    callback_at         timestamptz,
    old_from_at         timestamptz,
    new_from_at         timestamptz,
    counted_as_used     boolean     NOT NULL DEFAULT false,
    request_key         text        NOT NULL UNIQUE
);

CREATE INDEX idx_call_log_called_at ON training.call_log (called_at);
CREATE INDEX idx_call_log_caller_at ON training.call_log (called_by_email, called_at);
CREATE INDEX idx_call_log_lesson_id ON training.call_log (lesson_id);
