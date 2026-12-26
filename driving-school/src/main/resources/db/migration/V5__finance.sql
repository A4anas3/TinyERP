-- Finance module schema (schema `finance` is already created by V1)
-- Prompt 4: Finance and Reports module

CREATE TABLE finance.invoice (
    id                      uuid            PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at              timestamptz     NOT NULL DEFAULT now(),
    updated_at              timestamptz     NOT NULL DEFAULT now(),
    created_by_email        text,
    version                 bigint          NOT NULL DEFAULT 0,

    invoice_no              text            UNIQUE,
    learner_id              uuid            NOT NULL,
    learner_name            text            NOT NULL,
    learner_phone           text,
    learner_email           text,
    learner_address         text,
    enrolment_id            uuid,
    course_code             text,
    course_name             text,
    school_name             text            NOT NULL,
    school_address          text,
    school_gstin            text,
    issued_on               date,
    taxable_amount          numeric(12,2)   NOT NULL DEFAULT 0,
    cgst_amount             numeric(12,2)   NOT NULL DEFAULT 0,
    sgst_amount             numeric(12,2)   NOT NULL DEFAULT 0,
    school_fee_total        numeric(12,2)   NOT NULL DEFAULT 0,
    government_fee_total    numeric(12,2)   NOT NULL DEFAULT 0,
    grand_total             numeric(12,2)   NOT NULL DEFAULT 0,
    paid_amount             numeric(12,2)   NOT NULL DEFAULT 0,
    due_amount              numeric(12,2)   NOT NULL DEFAULT 0,
    status                  text            NOT NULL CHECK (status IN ('DRAFT', 'ISSUED', 'PART_PAID', 'PAID', 'CANCELLED')),
    cancel_reason           text,
    source_ref              text            NOT NULL UNIQUE,
    pdf_path                text
);

CREATE INDEX idx_invoice_learner_id ON finance.invoice (learner_id);
CREATE INDEX idx_invoice_status_issued_on ON finance.invoice (status, issued_on);

CREATE TABLE finance.invoice_line (
    id                      uuid            PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at              timestamptz     NOT NULL DEFAULT now(),
    updated_at              timestamptz     NOT NULL DEFAULT now(),
    created_by_email        text,
    version                 bigint          NOT NULL DEFAULT 0,

    invoice_id              uuid            NOT NULL REFERENCES finance.invoice(id),
    invoice_no              text,
    issued_on               date,
    invoice_status          text            NOT NULL CHECK (invoice_status IN ('DRAFT', 'ISSUED', 'PART_PAID', 'PAID', 'CANCELLED')),
    learner_id              uuid            NOT NULL,
    course_code             text,
    course_name             text,
    income_type             text            NOT NULL CHECK (income_type IN ('COURSE_FEE', 'EXTRA_LESSON', 'REFRESHER', 'LICENCE_SERVICE', 'TRIAL', 'GOVERNMENT_FEE')),
    description             text            NOT NULL,
    tax_code                text,
    quantity                integer         NOT NULL CHECK (quantity > 0),
    unit_price              numeric(12,2)   NOT NULL,
    taxable_amount          numeric(12,2)   NOT NULL,
    gst_rate_percent        numeric(5,2)    NOT NULL,
    gst_amount              numeric(12,2)   NOT NULL,
    line_total              numeric(12,2)   NOT NULL,
    lesson_id               uuid
);

CREATE INDEX idx_invoice_line_report ON finance.invoice_line (issued_on, income_type, course_code);
CREATE INDEX idx_invoice_line_invoice_id ON finance.invoice_line (invoice_id);

CREATE TABLE finance.instalment (
    id                      uuid            PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at              timestamptz     NOT NULL DEFAULT now(),
    updated_at              timestamptz     NOT NULL DEFAULT now(),
    created_by_email        text,
    version                 bigint          NOT NULL DEFAULT 0,

    invoice_id              uuid            NOT NULL REFERENCES finance.invoice(id),
    invoice_no              text,
    learner_id              uuid            NOT NULL,
    learner_name            text            NOT NULL,
    learner_phone           text,
    course_name             text,
    instalment_no           integer         NOT NULL,
    label                   text            NOT NULL,
    due_on                  date,
    due_before_test         boolean         NOT NULL DEFAULT false,
    amount                  numeric(12,2)   NOT NULL CHECK (amount >= 0),
    paid_amount             numeric(12,2)   NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
    status                  text            NOT NULL CHECK (status IN ('PENDING', 'PART_PAID', 'PAID', 'CANCELLED')),

    CONSTRAINT uq_instalment_invoice_no UNIQUE (invoice_id, instalment_no)
);

CREATE INDEX idx_instalment_status_due_on ON finance.instalment (status, due_on);
CREATE INDEX idx_instalment_learner_id ON finance.instalment (learner_id);

CREATE TABLE finance.payment (
    id                      uuid            PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at              timestamptz     NOT NULL DEFAULT now(),
    updated_at              timestamptz     NOT NULL DEFAULT now(),
    created_by_email        text,
    version                 bigint          NOT NULL DEFAULT 0,

    receipt_no              text            NOT NULL UNIQUE,
    invoice_id              uuid            NOT NULL REFERENCES finance.invoice(id),
    invoice_no              text            NOT NULL,
    learner_id              uuid            NOT NULL,
    learner_name            text            NOT NULL,
    course_code             text,
    entry_type              text            NOT NULL CHECK (entry_type IN ('RECEIPT', 'REFUND')),
    amount                  numeric(12,2)   NOT NULL CHECK (amount > 0),
    mode                    text            NOT NULL CHECK (mode IN ('CASH', 'CARD', 'UPI')),
    reference_no            text,
    paid_at                 timestamptz     NOT NULL,
    received_by_email       text            NOT NULL,
    reverses_payment_id     uuid,
    request_key             text            NOT NULL UNIQUE,
    note                    text,
    receipt_path            text,

    CONSTRAINT chk_payment_ref_required CHECK (mode = 'CASH' OR (reference_no IS NOT NULL AND length(btrim(reference_no)) > 0))
);

CREATE INDEX idx_payment_paid_at ON finance.payment (paid_at);
CREATE INDEX idx_payment_learner_id ON finance.payment (learner_id);
CREATE INDEX idx_payment_invoice_id ON finance.payment (invoice_id);

CREATE TABLE finance.learner_account (
    id                      uuid            PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at              timestamptz     NOT NULL DEFAULT now(),
    updated_at              timestamptz     NOT NULL DEFAULT now(),
    created_by_email        text,
    version                 bigint          NOT NULL DEFAULT 0,

    learner_id              uuid            NOT NULL UNIQUE,
    learner_name            text            NOT NULL,
    learner_phone           text,
    learner_email           text,
    parent_email            text,
    parent_can_view         boolean         NOT NULL DEFAULT false,
    course_name             text,
    total_billed            numeric(12,2)   NOT NULL DEFAULT 0,
    total_paid              numeric(12,2)   NOT NULL DEFAULT 0,
    total_due               numeric(12,2)   NOT NULL DEFAULT 0,
    overdue_amount          numeric(12,2)   NOT NULL DEFAULT 0,
    next_due_on             date,
    last_payment_at         timestamptz,
    needs_settlement        boolean         NOT NULL DEFAULT false
);

CREATE INDEX idx_learner_account_due_positive ON finance.learner_account (total_due) WHERE total_due > 0;
CREATE INDEX idx_learner_account_learner_email ON finance.learner_account (lower(learner_email)) WHERE learner_email IS NOT NULL;
CREATE INDEX idx_learner_account_parent_email ON finance.learner_account (lower(parent_email)) WHERE parent_email IS NOT NULL;

CREATE TABLE finance.expense (
    id                      uuid            PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at              timestamptz     NOT NULL DEFAULT now(),
    updated_at              timestamptz     NOT NULL DEFAULT now(),
    created_by_email        text,
    version                 bigint          NOT NULL DEFAULT 0,

    expense_on              date            NOT NULL,
    category                text            NOT NULL CHECK (category IN ('FUEL', 'SERVICE', 'VEHICLE_PAPER', 'FINE', 'SALARY', 'RENT', 'OTHER')),
    description             text,
    amount                  numeric(12,2)   NOT NULL CHECK (amount >= 0),
    vehicle_id              uuid,
    vehicle_code            text,
    mode                    text            CHECK (mode IS NULL OR mode IN ('CASH', 'CARD', 'UPI', 'BANK')),
    source_ref              text,
    bill_path               text
);

CREATE INDEX idx_expense_on_category ON finance.expense (expense_on, category);
CREATE UNIQUE INDEX uq_expense_source_ref ON finance.expense (source_ref) WHERE source_ref IS NOT NULL;

CREATE TABLE finance.teaching_entry (
    id                      uuid            PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at              timestamptz     NOT NULL DEFAULT now(),
    updated_at              timestamptz     NOT NULL DEFAULT now(),
    created_by_email        text,
    version                 bigint          NOT NULL DEFAULT 0,

    lesson_id               uuid            NOT NULL UNIQUE,
    lesson_no               text            NOT NULL,
    instructor_id           uuid            NOT NULL,
    instructor_name         text            NOT NULL,
    instructor_email        text,
    taught_on               date            NOT NULL,
    minutes                 integer         NOT NULL CHECK (minutes >= 0),
    hourly_rate             numeric(12,2)   NOT NULL CHECK (hourly_rate >= 0),
    amount                  numeric(12,2)   NOT NULL CHECK (amount >= 0),
    payroll_id              uuid
);

CREATE INDEX idx_teaching_entry_instructor_taught_on ON finance.teaching_entry (instructor_id, taught_on);
CREATE INDEX idx_teaching_entry_taught_on ON finance.teaching_entry (taught_on);
CREATE INDEX idx_teaching_entry_instructor_email ON finance.teaching_entry (lower(instructor_email)) WHERE instructor_email IS NOT NULL;

CREATE TABLE finance.payroll (
    id                      uuid            PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at              timestamptz     NOT NULL DEFAULT now(),
    updated_at              timestamptz     NOT NULL DEFAULT now(),
    created_by_email        text,
    version                 bigint          NOT NULL DEFAULT 0,

    instructor_id           uuid            NOT NULL,
    instructor_name         text            NOT NULL,
    month                   date            NOT NULL CHECK (EXTRACT(DAY FROM month) = 1),
    lessons_count           integer         NOT NULL DEFAULT 0,
    total_minutes           integer         NOT NULL DEFAULT 0,
    gross_amount            numeric(12,2)   NOT NULL DEFAULT 0,
    addition_amount         numeric(12,2)   NOT NULL DEFAULT 0,
    deduction_amount        numeric(12,2)   NOT NULL DEFAULT 0,
    adjustment_note         text,
    net_amount              numeric(12,2)   NOT NULL DEFAULT 0,
    status                  text            NOT NULL CHECK (status IN ('DRAFT', 'APPROVED', 'PAID')),
    paid_on                 date,
    payment_mode            text            CHECK (payment_mode IS NULL OR payment_mode IN ('CASH', 'CARD', 'UPI', 'BANK')),
    payment_ref             text,

    CONSTRAINT uq_payroll_instructor_month UNIQUE (instructor_id, month),
    CONSTRAINT chk_payroll_adjustment_note CHECK (
        (addition_amount = 0 AND deduction_amount = 0)
        OR (adjustment_note IS NOT NULL AND length(btrim(adjustment_note)) > 0)
    )
);

CREATE TABLE finance.daily_summary (
    id                      uuid            PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at              timestamptz     NOT NULL DEFAULT now(),
    updated_at              timestamptz     NOT NULL DEFAULT now(),
    created_by_email        text,
    version                 bigint          NOT NULL DEFAULT 0,

    summary_on              date            NOT NULL UNIQUE,
    enquiries               integer         NOT NULL DEFAULT 0,
    enquiries_converted     integer         NOT NULL DEFAULT 0,
    enrolments              integer         NOT NULL DEFAULT 0,
    lessons_completed       integer         NOT NULL DEFAULT 0,
    lessons_late_cancelled  integer         NOT NULL DEFAULT 0,
    lessons_no_show         integer         NOT NULL DEFAULT 0,
    billed_net              numeric(12,2)   NOT NULL DEFAULT 0,
    gst_billed              numeric(12,2)   NOT NULL DEFAULT 0,
    government_fees_billed  numeric(12,2)   NOT NULL DEFAULT 0,
    received_cash           numeric(12,2)   NOT NULL DEFAULT 0,
    received_card           numeric(12,2)   NOT NULL DEFAULT 0,
    received_upi            numeric(12,2)   NOT NULL DEFAULT 0,
    refunds                 numeric(12,2)   NOT NULL DEFAULT 0,
    expenses                numeric(12,2)   NOT NULL DEFAULT 0,
    breakdowns              integer         NOT NULL DEFAULT 0,
    first_tests_taken       integer         NOT NULL DEFAULT 0,
    first_tests_passed      integer         NOT NULL DEFAULT 0
);

CREATE TABLE finance.daily_course_summary (
    id                      uuid            PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at              timestamptz     NOT NULL DEFAULT now(),
    updated_at              timestamptz     NOT NULL DEFAULT now(),
    created_by_email        text,
    version                 bigint          NOT NULL DEFAULT 0,

    summary_on              date            NOT NULL,
    course_code             text            NOT NULL,
    course_name             text            NOT NULL,
    income_type             text            NOT NULL CHECK (income_type IN ('COURSE_FEE', 'EXTRA_LESSON', 'REFRESHER', 'LICENCE_SERVICE', 'TRIAL', 'GOVERNMENT_FEE')),
    enrolments              integer         NOT NULL DEFAULT 0,
    billed_net              numeric(12,2)   NOT NULL DEFAULT 0,

    CONSTRAINT uq_daily_course_summary UNIQUE (summary_on, course_code, income_type)
);

CREATE TABLE finance.report_share (
    id                      uuid            PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at              timestamptz     NOT NULL DEFAULT now(),
    updated_at              timestamptz     NOT NULL DEFAULT now(),
    created_by_email        text,
    version                 bigint          NOT NULL DEFAULT 0,

    title                   text            NOT NULL,
    report_type             text            NOT NULL,
    period_from             date            NOT NULL,
    period_to               date            NOT NULL,
    token_hash              text            NOT NULL UNIQUE,
    report_data             jsonb           NOT NULL,
    expires_at              timestamptz     NOT NULL,
    revoked_at              timestamptz,
    view_count              integer         NOT NULL DEFAULT 0
);

CREATE TABLE finance.number_series (
    id                      uuid            PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at              timestamptz     NOT NULL DEFAULT now(),
    updated_at              timestamptz     NOT NULL DEFAULT now(),
    created_by_email        text,
    version                 bigint          NOT NULL DEFAULT 0,

    series_key              text            NOT NULL UNIQUE,
    prefix                  text            NOT NULL,
    last_number             integer         NOT NULL DEFAULT 0
);

-- Seed initial number series for FY 2026-27 (April 2026 to March 2027)
INSERT INTO finance.number_series (series_key, prefix, last_number, created_by_email)
VALUES
    ('INVOICE:2026-27', 'FG/2026-27/', 0, 'system'),
    ('RECEIPT:2026-27', 'RCP/2026-27/', 0, 'system')
ON CONFLICT (series_key) DO NOTHING;
