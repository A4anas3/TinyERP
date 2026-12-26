--
-- PostgreSQL database dump
--

\restrict iKXILioxlUf8agRHAxvCLyQE7780EbifvjpRvkScafb7MGx8caIlEo4OFjgdvs0

-- Dumped from database version 18.1
-- Dumped by pg_dump version 18.1

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: common; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA common;


--
-- Name: finance; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA finance;


--
-- Name: fleet; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA fleet;


--
-- Name: learner; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA learner;


--
-- Name: training; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA training;


--
-- Name: btree_gist; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA common;


--
-- Name: pg_trgm; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA common;


--
-- Name: pgcrypto; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA common;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: flyway_schema_history; Type: TABLE; Schema: common; Owner: -
--

CREATE TABLE common.flyway_schema_history (
    installed_rank integer NOT NULL,
    version character varying(50),
    description character varying(200) NOT NULL,
    type character varying(20) NOT NULL,
    script character varying(1000) NOT NULL,
    checksum integer,
    installed_by character varying(100) NOT NULL,
    installed_on timestamp without time zone DEFAULT now() NOT NULL,
    execution_time integer NOT NULL,
    success boolean NOT NULL
);


--
-- Name: notification; Type: TABLE; Schema: common; Owner: -
--

CREATE TABLE common.notification (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    channel text NOT NULL,
    recipient_role text,
    recipient_name text,
    recipient_phone text,
    recipient_email text,
    template_code text NOT NULL,
    title text,
    body text NOT NULL,
    priority text DEFAULT 'NORMAL'::text NOT NULL,
    ref_type text,
    ref_id uuid,
    dedupe_key text NOT NULL,
    scheduled_for timestamp with time zone DEFAULT now() NOT NULL,
    status text DEFAULT 'PENDING'::text NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    last_error text,
    sent_at timestamp with time zone,
    read_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    next_attempt_at timestamp with time zone,
    CONSTRAINT chk_notification_attempts CHECK ((attempts >= 0)),
    CONSTRAINT chk_notification_channel CHECK ((channel = ANY (ARRAY['IN_APP'::text, 'SMS'::text, 'WHATSAPP'::text, 'EMAIL'::text]))),
    CONSTRAINT chk_notification_priority CHECK ((priority = ANY (ARRAY['NORMAL'::text, 'URGENT'::text]))),
    CONSTRAINT chk_notification_status CHECK ((status = ANY (ARRAY['PENDING'::text, 'SENT'::text, 'FAILED'::text, 'CANCELLED'::text])))
);


--
-- Name: setting; Type: TABLE; Schema: common; Owner: -
--

CREATE TABLE common.setting (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    setting_key text NOT NULL,
    setting_value text NOT NULL,
    description text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL
);


--
-- Name: stored_file; Type: TABLE; Schema: common; Owner: -
--

CREATE TABLE common.stored_file (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    file_path text NOT NULL,
    category text NOT NULL,
    file_name text NOT NULL,
    mime_type text NOT NULL,
    expected_size_bytes bigint NOT NULL,
    actual_size_bytes bigint,
    uploaded_by_email text,
    uploaded_at timestamp with time zone,
    used_by text,
    used_at timestamp with time zone,
    status text DEFAULT 'PENDING_UPLOAD'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    CONSTRAINT chk_stored_file_actual_size CHECK (((actual_size_bytes IS NULL) OR (actual_size_bytes > 0))),
    CONSTRAINT chk_stored_file_expected_size CHECK ((expected_size_bytes > 0)),
    CONSTRAINT chk_stored_file_status CHECK ((status = ANY (ARRAY['PENDING_UPLOAD'::text, 'UPLOADED'::text, 'CLAIMED'::text, 'INTERNAL'::text])))
);


--
-- Name: credit_note; Type: TABLE; Schema: finance; Owner: -
--

CREATE TABLE finance.credit_note (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    credit_note_no text NOT NULL,
    learner_id uuid NOT NULL,
    invoice_id uuid NOT NULL,
    invoice_no text,
    issued_on date NOT NULL,
    amount numeric(12,2) NOT NULL,
    taxable_amount numeric(12,2) DEFAULT 0 NOT NULL,
    cgst_amount numeric(12,2) DEFAULT 0 NOT NULL,
    sgst_amount numeric(12,2) DEFAULT 0 NOT NULL,
    government_fee_amount numeric(12,2) DEFAULT 0 NOT NULL,
    reason text NOT NULL,
    CONSTRAINT credit_note_amount_check CHECK ((amount > (0)::numeric))
);


--
-- Name: daily_course_summary; Type: TABLE; Schema: finance; Owner: -
--

CREATE TABLE finance.daily_course_summary (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    summary_on date NOT NULL,
    course_code text NOT NULL,
    course_name text NOT NULL,
    income_type text NOT NULL,
    enrolments integer DEFAULT 0 NOT NULL,
    billed_net numeric(12,2) DEFAULT 0 NOT NULL,
    CONSTRAINT daily_course_summary_income_type_check CHECK ((income_type = ANY (ARRAY['COURSE_FEE'::text, 'EXTRA_LESSON'::text, 'REFRESHER'::text, 'LICENCE_SERVICE'::text, 'TRIAL'::text, 'GOVERNMENT_FEE'::text])))
);


--
-- Name: daily_summary; Type: TABLE; Schema: finance; Owner: -
--

CREATE TABLE finance.daily_summary (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    summary_on date NOT NULL,
    enquiries integer DEFAULT 0 NOT NULL,
    enquiries_converted integer DEFAULT 0 NOT NULL,
    enrolments integer DEFAULT 0 NOT NULL,
    lessons_completed integer DEFAULT 0 NOT NULL,
    lessons_late_cancelled integer DEFAULT 0 NOT NULL,
    lessons_no_show integer DEFAULT 0 NOT NULL,
    billed_net numeric(12,2) DEFAULT 0 NOT NULL,
    gst_billed numeric(12,2) DEFAULT 0 NOT NULL,
    government_fees_billed numeric(12,2) DEFAULT 0 NOT NULL,
    received_cash numeric(12,2) DEFAULT 0 NOT NULL,
    received_card numeric(12,2) DEFAULT 0 NOT NULL,
    received_upi numeric(12,2) DEFAULT 0 NOT NULL,
    refunds numeric(12,2) DEFAULT 0 NOT NULL,
    expenses numeric(12,2) DEFAULT 0 NOT NULL,
    breakdowns integer DEFAULT 0 NOT NULL,
    first_tests_taken integer DEFAULT 0 NOT NULL,
    first_tests_passed integer DEFAULT 0 NOT NULL
);


--
-- Name: expense; Type: TABLE; Schema: finance; Owner: -
--

CREATE TABLE finance.expense (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    expense_on date NOT NULL,
    category text NOT NULL,
    description text,
    amount numeric(12,2) NOT NULL,
    vehicle_id uuid,
    vehicle_code text,
    mode text,
    source_ref text,
    bill_path text,
    CONSTRAINT expense_amount_check CHECK ((amount >= (0)::numeric)),
    CONSTRAINT expense_category_check CHECK ((category = ANY (ARRAY['FUEL'::text, 'SERVICE'::text, 'VEHICLE_PAPER'::text, 'FINE'::text, 'SALARY'::text, 'RENT'::text, 'OTHER'::text]))),
    CONSTRAINT expense_mode_check CHECK (((mode IS NULL) OR (mode = ANY (ARRAY['CASH'::text, 'CARD'::text, 'UPI'::text, 'BANK'::text]))))
);


--
-- Name: instalment; Type: TABLE; Schema: finance; Owner: -
--

CREATE TABLE finance.instalment (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    invoice_id uuid NOT NULL,
    invoice_no text,
    learner_id uuid NOT NULL,
    learner_name text NOT NULL,
    learner_phone text,
    course_name text,
    instalment_no integer NOT NULL,
    label text NOT NULL,
    due_on date,
    due_before_test boolean DEFAULT false NOT NULL,
    amount numeric(12,2) NOT NULL,
    paid_amount numeric(12,2) DEFAULT 0 NOT NULL,
    status text NOT NULL,
    CONSTRAINT instalment_amount_check CHECK ((amount >= (0)::numeric)),
    CONSTRAINT instalment_paid_amount_check CHECK ((paid_amount >= (0)::numeric)),
    CONSTRAINT instalment_status_check CHECK ((status = ANY (ARRAY['PENDING'::text, 'PART_PAID'::text, 'PAID'::text, 'CANCELLED'::text])))
);


--
-- Name: invoice; Type: TABLE; Schema: finance; Owner: -
--

CREATE TABLE finance.invoice (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    invoice_no text,
    learner_id uuid NOT NULL,
    learner_name text NOT NULL,
    learner_phone text,
    learner_email text,
    learner_address text,
    enrolment_id uuid,
    course_code text,
    course_name text,
    school_name text NOT NULL,
    school_address text,
    school_gstin text,
    issued_on date,
    taxable_amount numeric(12,2) DEFAULT 0 NOT NULL,
    cgst_amount numeric(12,2) DEFAULT 0 NOT NULL,
    sgst_amount numeric(12,2) DEFAULT 0 NOT NULL,
    school_fee_total numeric(12,2) DEFAULT 0 NOT NULL,
    government_fee_total numeric(12,2) DEFAULT 0 NOT NULL,
    grand_total numeric(12,2) DEFAULT 0 NOT NULL,
    paid_amount numeric(12,2) DEFAULT 0 NOT NULL,
    due_amount numeric(12,2) DEFAULT 0 NOT NULL,
    status text NOT NULL,
    cancel_reason text,
    source_ref text NOT NULL,
    pdf_path text,
    replaces_invoice_id uuid,
    credited_amount numeric(12,2) DEFAULT 0 NOT NULL,
    CONSTRAINT invoice_status_check CHECK ((status = ANY (ARRAY['DRAFT'::text, 'ISSUED'::text, 'PART_PAID'::text, 'PAID'::text, 'CANCELLED'::text])))
);


--
-- Name: invoice_line; Type: TABLE; Schema: finance; Owner: -
--

CREATE TABLE finance.invoice_line (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    invoice_id uuid NOT NULL,
    invoice_no text,
    issued_on date,
    invoice_status text NOT NULL,
    learner_id uuid NOT NULL,
    course_code text,
    course_name text,
    income_type text NOT NULL,
    description text NOT NULL,
    tax_code text,
    quantity integer NOT NULL,
    unit_price numeric(12,2) NOT NULL,
    taxable_amount numeric(12,2) NOT NULL,
    gst_rate_percent numeric(5,2) NOT NULL,
    gst_amount numeric(12,2) NOT NULL,
    line_total numeric(12,2) NOT NULL,
    lesson_id uuid,
    cgst_amount numeric(12,2) DEFAULT 0 NOT NULL,
    sgst_amount numeric(12,2) DEFAULT 0 NOT NULL,
    CONSTRAINT invoice_line_income_type_check CHECK ((income_type = ANY (ARRAY['COURSE_FEE'::text, 'EXTRA_LESSON'::text, 'REFRESHER'::text, 'LICENCE_SERVICE'::text, 'TRIAL'::text, 'GOVERNMENT_FEE'::text]))),
    CONSTRAINT invoice_line_invoice_status_check CHECK ((invoice_status = ANY (ARRAY['DRAFT'::text, 'ISSUED'::text, 'PART_PAID'::text, 'PAID'::text, 'CANCELLED'::text]))),
    CONSTRAINT invoice_line_quantity_check CHECK ((quantity > 0))
);


--
-- Name: learner_account; Type: TABLE; Schema: finance; Owner: -
--

CREATE TABLE finance.learner_account (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    learner_id uuid NOT NULL,
    learner_name text NOT NULL,
    learner_phone text,
    learner_email text,
    parent_email text,
    parent_can_view boolean DEFAULT false NOT NULL,
    course_name text,
    total_billed numeric(12,2) DEFAULT 0 NOT NULL,
    total_paid numeric(12,2) DEFAULT 0 NOT NULL,
    total_due numeric(12,2) DEFAULT 0 NOT NULL,
    overdue_amount numeric(12,2) DEFAULT 0 NOT NULL,
    next_due_on date,
    last_payment_at timestamp with time zone,
    needs_settlement boolean DEFAULT false NOT NULL
);


--
-- Name: number_series; Type: TABLE; Schema: finance; Owner: -
--

CREATE TABLE finance.number_series (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    series_key text NOT NULL,
    prefix text NOT NULL,
    last_number integer DEFAULT 0 NOT NULL
);


--
-- Name: payment; Type: TABLE; Schema: finance; Owner: -
--

CREATE TABLE finance.payment (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    receipt_no text NOT NULL,
    invoice_id uuid NOT NULL,
    invoice_no text NOT NULL,
    learner_id uuid NOT NULL,
    learner_name text NOT NULL,
    course_code text,
    entry_type text NOT NULL,
    amount numeric(12,2) NOT NULL,
    mode text NOT NULL,
    reference_no text,
    paid_at timestamp with time zone NOT NULL,
    received_by_email text NOT NULL,
    reverses_payment_id uuid,
    request_key text NOT NULL,
    note text,
    receipt_path text,
    CONSTRAINT chk_payment_ref_required CHECK (((mode = 'CASH'::text) OR ((reference_no IS NOT NULL) AND (length(btrim(reference_no)) > 0)))),
    CONSTRAINT payment_amount_check CHECK ((amount > (0)::numeric)),
    CONSTRAINT payment_entry_type_check CHECK ((entry_type = ANY (ARRAY['RECEIPT'::text, 'REFUND'::text]))),
    CONSTRAINT payment_mode_check CHECK ((mode = ANY (ARRAY['CASH'::text, 'CARD'::text, 'UPI'::text])))
);


--
-- Name: payroll; Type: TABLE; Schema: finance; Owner: -
--

CREATE TABLE finance.payroll (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    instructor_id uuid NOT NULL,
    instructor_name text NOT NULL,
    month date NOT NULL,
    lessons_count integer DEFAULT 0 NOT NULL,
    total_minutes integer DEFAULT 0 NOT NULL,
    gross_amount numeric(12,2) DEFAULT 0 NOT NULL,
    addition_amount numeric(12,2) DEFAULT 0 NOT NULL,
    deduction_amount numeric(12,2) DEFAULT 0 NOT NULL,
    adjustment_note text,
    net_amount numeric(12,2) DEFAULT 0 NOT NULL,
    status text NOT NULL,
    paid_on date,
    payment_mode text,
    payment_ref text,
    CONSTRAINT chk_payroll_adjustment_note CHECK ((((addition_amount = (0)::numeric) AND (deduction_amount = (0)::numeric)) OR ((adjustment_note IS NOT NULL) AND (length(btrim(adjustment_note)) > 0)))),
    CONSTRAINT payroll_month_check CHECK ((EXTRACT(day FROM month) = (1)::numeric)),
    CONSTRAINT payroll_payment_mode_check CHECK (((payment_mode IS NULL) OR (payment_mode = ANY (ARRAY['CASH'::text, 'CARD'::text, 'UPI'::text, 'BANK'::text])))),
    CONSTRAINT payroll_status_check CHECK ((status = ANY (ARRAY['DRAFT'::text, 'APPROVED'::text, 'PAID'::text])))
);


--
-- Name: processed_lesson; Type: TABLE; Schema: finance; Owner: -
--

CREATE TABLE finance.processed_lesson (
    lesson_id uuid NOT NULL,
    outcome text NOT NULL,
    taught_on date NOT NULL,
    processed_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: report_share; Type: TABLE; Schema: finance; Owner: -
--

CREATE TABLE finance.report_share (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    title text NOT NULL,
    report_type text NOT NULL,
    period_from date NOT NULL,
    period_to date NOT NULL,
    token_hash text NOT NULL,
    report_data jsonb NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    revoked_at timestamp with time zone,
    view_count integer DEFAULT 0 NOT NULL
);


--
-- Name: teaching_entry; Type: TABLE; Schema: finance; Owner: -
--

CREATE TABLE finance.teaching_entry (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    lesson_id uuid NOT NULL,
    lesson_no text NOT NULL,
    instructor_id uuid NOT NULL,
    instructor_name text NOT NULL,
    instructor_email text,
    taught_on date NOT NULL,
    minutes integer NOT NULL,
    hourly_rate numeric(12,2) NOT NULL,
    amount numeric(12,2) NOT NULL,
    payroll_id uuid,
    CONSTRAINT teaching_entry_amount_check CHECK ((amount >= (0)::numeric)),
    CONSTRAINT teaching_entry_hourly_rate_check CHECK ((hourly_rate >= (0)::numeric)),
    CONSTRAINT teaching_entry_minutes_check CHECK ((minutes >= 0))
);


--
-- Name: breakdown; Type: TABLE; Schema: fleet; Owner: -
--

CREATE TABLE fleet.breakdown (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    breakdown_no text NOT NULL,
    vehicle_id uuid NOT NULL,
    vehicle_code text NOT NULL,
    lesson_id uuid,
    reported_at timestamp with time zone NOT NULL,
    reported_by_name text,
    reported_by_phone text,
    reported_by_email text,
    location text,
    problem text NOT NULL,
    photo_path text,
    blocked_until timestamp with time zone NOT NULL,
    status text NOT NULL,
    acknowledged_by_email text,
    acknowledged_at timestamp with time zone,
    lessons_affected integer DEFAULT 0 NOT NULL,
    lessons_moved integer DEFAULT 0 NOT NULL,
    lessons_pending integer DEFAULT 0 NOT NULL,
    resolved_at timestamp with time zone,
    downtime_minutes integer,
    repair_cost numeric(12,2),
    resolve_note text,
    CONSTRAINT chk_breakdown_downtime_non_negative CHECK (((downtime_minutes IS NULL) OR (downtime_minutes >= 0))),
    CONSTRAINT chk_breakdown_lessons_affected_non_negative CHECK ((lessons_affected >= 0)),
    CONSTRAINT chk_breakdown_lessons_moved_non_negative CHECK ((lessons_moved >= 0)),
    CONSTRAINT chk_breakdown_lessons_pending_non_negative CHECK ((lessons_pending >= 0)),
    CONSTRAINT chk_breakdown_repair_cost_non_negative CHECK (((repair_cost IS NULL) OR (repair_cost >= (0)::numeric))),
    CONSTRAINT chk_breakdown_status CHECK ((status = ANY (ARRAY['REPORTED'::text, 'ACKNOWLEDGED'::text, 'IN_REPAIR'::text, 'RESOLVED'::text])))
);


--
-- Name: breakdown_no_seq; Type: SEQUENCE; Schema: fleet; Owner: -
--

CREATE SEQUENCE fleet.breakdown_no_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: fuel_log; Type: TABLE; Schema: fleet; Owner: -
--

CREATE TABLE fleet.fuel_log (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    vehicle_id uuid NOT NULL,
    vehicle_code text NOT NULL,
    filled_at timestamp with time zone NOT NULL,
    quantity numeric(8,2) NOT NULL,
    quantity_unit text NOT NULL,
    amount numeric(12,2) NOT NULL,
    odometer_km integer NOT NULL,
    km_since_last integer,
    filled_by_name text,
    filled_by_email text,
    receipt_path text,
    CONSTRAINT chk_fuel_log_amount_non_negative CHECK ((amount >= (0)::numeric)),
    CONSTRAINT chk_fuel_log_km_since_last_non_negative CHECK (((km_since_last IS NULL) OR (km_since_last >= 0))),
    CONSTRAINT chk_fuel_log_odometer_non_negative CHECK ((odometer_km >= 0)),
    CONSTRAINT chk_fuel_log_quantity_positive CHECK ((quantity > (0)::numeric)),
    CONSTRAINT chk_fuel_log_unit CHECK ((quantity_unit = ANY (ARRAY['LITRE'::text, 'KG'::text, 'KWH'::text])))
);


--
-- Name: service_record; Type: TABLE; Schema: fleet; Owner: -
--

CREATE TABLE fleet.service_record (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    vehicle_id uuid NOT NULL,
    vehicle_code text NOT NULL,
    service_type text NOT NULL,
    breakdown_id uuid,
    status text NOT NULL,
    garage_name text,
    garage_phone text,
    planned_from timestamp with time zone NOT NULL,
    planned_to timestamp with time zone NOT NULL,
    actual_in_at timestamp with time zone,
    actual_out_at timestamp with time zone,
    odometer_km integer,
    work_done text,
    cost numeric(12,2),
    bill_path text,
    next_service_on date,
    next_service_km integer,
    CONSTRAINT chk_service_record_cost_non_negative CHECK (((cost IS NULL) OR (cost >= (0)::numeric))),
    CONSTRAINT chk_service_record_next_service_km_non_negative CHECK (((next_service_km IS NULL) OR (next_service_km >= 0))),
    CONSTRAINT chk_service_record_odometer_non_negative CHECK (((odometer_km IS NULL) OR (odometer_km >= 0))),
    CONSTRAINT chk_service_record_planned_window CHECK ((planned_to > planned_from)),
    CONSTRAINT chk_service_record_status CHECK ((status = ANY (ARRAY['PLANNED'::text, 'IN_GARAGE'::text, 'DONE'::text, 'CANCELLED'::text]))),
    CONSTRAINT chk_service_record_type CHECK ((service_type = ANY (ARRAY['SCHEDULED'::text, 'REPAIR'::text])))
);


--
-- Name: traffic_fine; Type: TABLE; Schema: fleet; Owner: -
--

CREATE TABLE fleet.traffic_fine (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    challan_no text NOT NULL,
    vehicle_id uuid NOT NULL,
    vehicle_code text NOT NULL,
    registration_no text NOT NULL,
    offence text NOT NULL,
    offence_at timestamp with time zone NOT NULL,
    location text,
    amount numeric(12,2) NOT NULL,
    due_on date,
    trace_status text NOT NULL,
    usage_log_id uuid,
    lesson_no text,
    instructor_id uuid,
    instructor_name text,
    learner_id uuid,
    learner_name text,
    driver_name text,
    confirmed_by_email text,
    confirm_note text,
    payment_status text NOT NULL,
    paid_on date,
    file_path text,
    CONSTRAINT chk_traffic_fine_amount_non_negative CHECK ((amount >= (0)::numeric)),
    CONSTRAINT chk_traffic_fine_payment_status CHECK ((payment_status = ANY (ARRAY['UNPAID'::text, 'PAID'::text, 'CONTESTED'::text]))),
    CONSTRAINT chk_traffic_fine_trace_status CHECK ((trace_status = ANY (ARRAY['MATCHED'::text, 'NOT_FOUND'::text, 'CONFIRMED'::text])))
);


--
-- Name: vehicle; Type: TABLE; Schema: fleet; Owner: -
--

CREATE TABLE fleet.vehicle (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    code text NOT NULL,
    registration_no text NOT NULL,
    vehicle_type text NOT NULL,
    make text,
    model text,
    manufacture_year integer,
    fuel_type text NOT NULL,
    transmission text,
    dual_control boolean DEFAULT false NOT NULL,
    chassis_no text,
    engine_no text,
    registered_on date,
    odometer_km integer DEFAULT 0 NOT NULL,
    status text NOT NULL,
    status_note text,
    insurance_expires_on date,
    puc_expires_on date,
    fitness_expires_on date,
    next_paper_expiry_on date,
    next_service_on date,
    next_service_km integer,
    last_service_on date,
    breakdown_count integer DEFAULT 0 NOT NULL,
    photo_path text,
    CONSTRAINT chk_vehicle_breakdown_count_non_negative CHECK ((breakdown_count >= 0)),
    CONSTRAINT chk_vehicle_fuel_type CHECK ((fuel_type = ANY (ARRAY['PETROL'::text, 'DIESEL'::text, 'CNG'::text, 'ELECTRIC'::text]))),
    CONSTRAINT chk_vehicle_next_service_km_non_negative CHECK (((next_service_km IS NULL) OR (next_service_km >= 0))),
    CONSTRAINT chk_vehicle_odometer_non_negative CHECK ((odometer_km >= 0)),
    CONSTRAINT chk_vehicle_registration_no_norm CHECK ((registration_no = upper(replace(registration_no, ' '::text, ''::text)))),
    CONSTRAINT chk_vehicle_status CHECK ((status = ANY (ARRAY['AVAILABLE'::text, 'IN_SERVICE'::text, 'BREAKDOWN'::text, 'RETIRED'::text]))),
    CONSTRAINT chk_vehicle_transmission CHECK (((transmission IS NULL) OR (transmission = ANY (ARRAY['MANUAL'::text, 'AUTOMATIC'::text])))),
    CONSTRAINT chk_vehicle_type CHECK ((vehicle_type = ANY (ARRAY['CAR'::text, 'SCOOTER'::text])))
);


--
-- Name: vehicle_document; Type: TABLE; Schema: fleet; Owner: -
--

CREATE TABLE fleet.vehicle_document (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    vehicle_id uuid NOT NULL,
    vehicle_code text NOT NULL,
    registration_no text,
    doc_type text NOT NULL,
    document_no text,
    issuer text,
    issued_on date,
    expires_on date,
    cost numeric(12,2),
    file_path text,
    is_current boolean DEFAULT true NOT NULL,
    CONSTRAINT chk_vehicle_document_cost_non_negative CHECK (((cost IS NULL) OR (cost >= (0)::numeric))),
    CONSTRAINT chk_vehicle_document_type CHECK ((doc_type = ANY (ARRAY['RC'::text, 'INSURANCE'::text, 'PUC'::text, 'FITNESS'::text, 'PERMIT'::text, 'ROAD_TAX'::text, 'OTHER'::text])))
);


--
-- Name: vehicle_monthly_cost; Type: TABLE; Schema: fleet; Owner: -
--

CREATE TABLE fleet.vehicle_monthly_cost (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    vehicle_id uuid NOT NULL,
    vehicle_code text NOT NULL,
    vehicle_type text NOT NULL,
    month date NOT NULL,
    fuel_cost numeric(12,2) DEFAULT 0.00 NOT NULL,
    service_cost numeric(12,2) DEFAULT 0.00 NOT NULL,
    paper_cost numeric(12,2) DEFAULT 0.00 NOT NULL,
    fine_cost numeric(12,2) DEFAULT 0.00 NOT NULL,
    total_cost numeric(12,2) DEFAULT 0.00 NOT NULL,
    km_run integer DEFAULT 0 NOT NULL,
    lessons_count integer DEFAULT 0 NOT NULL,
    breakdown_count integer DEFAULT 0 NOT NULL,
    downtime_minutes integer DEFAULT 0 NOT NULL,
    CONSTRAINT chk_vehicle_monthly_cost_month_first_day CHECK ((month = (date_trunc('month'::text, (month)::timestamp with time zone))::date)),
    CONSTRAINT chk_vehicle_monthly_cost_type CHECK ((vehicle_type = ANY (ARRAY['CAR'::text, 'SCOOTER'::text])))
);


--
-- Name: vehicle_usage_log; Type: TABLE; Schema: fleet; Owner: -
--

CREATE TABLE fleet.vehicle_usage_log (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    vehicle_id uuid NOT NULL,
    vehicle_code text NOT NULL,
    registration_no text NOT NULL,
    purpose text NOT NULL,
    from_at timestamp with time zone NOT NULL,
    to_at timestamp with time zone,
    lesson_id uuid,
    lesson_no text,
    instructor_id uuid,
    instructor_name text,
    learner_id uuid,
    learner_name text,
    other_driver_name text,
    start_km integer,
    end_km integer,
    CONSTRAINT chk_vehicle_usage_log_end_km_non_negative CHECK (((end_km IS NULL) OR (end_km >= 0))),
    CONSTRAINT chk_vehicle_usage_log_purpose CHECK ((purpose = ANY (ARRAY['LESSON'::text, 'TEST_DAY'::text, 'GARAGE'::text, 'OTHER'::text]))),
    CONSTRAINT chk_vehicle_usage_log_start_km_non_negative CHECK (((start_km IS NULL) OR (start_km >= 0))),
    CONSTRAINT chk_vehicle_usage_log_window CHECK (((to_at IS NULL) OR (to_at >= from_at)))
);


--
-- Name: course; Type: TABLE; Schema: learner; Owner: -
--

CREATE TABLE learner.course (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    code text NOT NULL,
    name text NOT NULL,
    vehicle_type text NOT NULL,
    pricing_type text NOT NULL,
    price numeric(12,2) NOT NULL,
    driving_lessons integer DEFAULT 0 NOT NULL,
    lesson_minutes integer NOT NULL,
    simulator_sessions integer DEFAULT 0 NOT NULL,
    includes_theory boolean DEFAULT false NOT NULL,
    includes_road_signs boolean DEFAULT false NOT NULL,
    includes_pickup boolean DEFAULT false NOT NULL,
    includes_licence_help boolean DEFAULT false NOT NULL,
    includes_test_car boolean DEFAULT false NOT NULL,
    licence_service_amount numeric(12,2) DEFAULT 0.00 NOT NULL,
    extra_lesson_price numeric(12,2),
    min_age integer DEFAULT 18 NOT NULL,
    next_course_code text,
    active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    CONSTRAINT chk_course_licence_service_amount CHECK ((licence_service_amount >= (0)::numeric)),
    CONSTRAINT chk_course_min_age CHECK ((min_age >= 1)),
    CONSTRAINT chk_course_price CHECK ((price >= (0)::numeric)),
    CONSTRAINT chk_course_pricing_type CHECK ((pricing_type = ANY (ARRAY['PACKAGE'::text, 'PER_LESSON'::text]))),
    CONSTRAINT chk_course_vehicle_type CHECK ((vehicle_type = ANY (ARRAY['CAR'::text, 'SCOOTER'::text, 'ANY'::text])))
);


--
-- Name: enquiry; Type: TABLE; Schema: learner; Owner: -
--

CREATE TABLE learner.enquiry (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    enquiry_no text NOT NULL,
    full_name text NOT NULL,
    phone text NOT NULL,
    email text,
    date_of_birth date,
    enquirer_name text,
    enquirer_relation text,
    enquirer_phone text,
    source text NOT NULL,
    vehicle_type text NOT NULL,
    course_code text,
    course_name text,
    has_learner_licence boolean DEFAULT false NOT NULL,
    preferred_days text[],
    preferred_time_from time without time zone,
    preferred_time_to time without time zone,
    pickup_required boolean DEFAULT false NOT NULL,
    pickup_address text,
    pickup_area text,
    pickup_lat numeric(9,6),
    pickup_lng numeric(9,6),
    wants_woman_instructor boolean DEFAULT false NOT NULL,
    trial_requested boolean DEFAULT false NOT NULL,
    trial_lesson_id uuid,
    trial_at timestamp with time zone,
    trial_instructor_name text,
    trial_status text,
    trial_feedback text,
    status text DEFAULT 'NEW'::text NOT NULL,
    lost_reason text,
    next_follow_up_at timestamp with time zone,
    last_note text,
    assigned_to_email text,
    learner_id uuid,
    converted_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    CONSTRAINT chk_enquiry_source CHECK ((source = ANY (ARRAY['CALL'::text, 'WALK_IN'::text, 'WHATSAPP'::text, 'WEBSITE'::text, 'REFERRAL'::text]))),
    CONSTRAINT chk_enquiry_status CHECK ((status = ANY (ARRAY['NEW'::text, 'CONTACTED'::text, 'TRIAL_BOOKED'::text, 'TRIAL_DONE'::text, 'CONVERTED'::text, 'LOST'::text]))),
    CONSTRAINT chk_enquiry_vehicle_type CHECK ((vehicle_type = ANY (ARRAY['CAR'::text, 'SCOOTER'::text])))
);


--
-- Name: enquiry_follow_up; Type: TABLE; Schema: learner; Owner: -
--

CREATE TABLE learner.enquiry_follow_up (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    enquiry_id uuid NOT NULL,
    channel text NOT NULL,
    note text NOT NULL,
    done_by_email text NOT NULL,
    done_at timestamp with time zone NOT NULL,
    next_follow_up_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    CONSTRAINT chk_follow_up_channel CHECK ((channel = ANY (ARRAY['CALL'::text, 'WHATSAPP'::text, 'WALK_IN'::text, 'EMAIL'::text])))
);


--
-- Name: enquiry_no_seq; Type: SEQUENCE; Schema: learner; Owner: -
--

CREATE SEQUENCE learner.enquiry_no_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: enrolment; Type: TABLE; Schema: learner; Owner: -
--

CREATE TABLE learner.enrolment (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    enrolment_no text NOT NULL,
    learner_id uuid NOT NULL,
    learner_name text,
    learner_phone text,
    course_code text NOT NULL,
    course_name text NOT NULL,
    vehicle_type text NOT NULL,
    lessons_count integer NOT NULL,
    lesson_minutes integer NOT NULL,
    simulator_sessions integer DEFAULT 0 NOT NULL,
    includes_licence_help boolean DEFAULT false NOT NULL,
    includes_test_car boolean DEFAULT false NOT NULL,
    licence_service_amount numeric(12,2) DEFAULT 0.00 NOT NULL,
    extra_lesson_price numeric(12,2),
    list_price numeric(12,2) NOT NULL,
    discount_amount numeric(12,2) DEFAULT 0.00 NOT NULL,
    agreed_price numeric(12,2) NOT NULL,
    form_version text,
    form_pdf_path text,
    signature_path text,
    signed_by_name text,
    signed_at timestamp with time zone,
    signed_ip text,
    form_token_hash text,
    form_token_expires_at timestamp with time zone,
    form_token_used_at timestamp with time zone,
    status text DEFAULT 'DRAFT'::text NOT NULL,
    activated_at timestamp with time zone,
    cancelled_at timestamp with time zone,
    cancel_reason text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    CONSTRAINT chk_enrolment_agreed_price CHECK ((agreed_price >= (0)::numeric)),
    CONSTRAINT chk_enrolment_discount CHECK ((discount_amount >= (0)::numeric)),
    CONSTRAINT chk_enrolment_status CHECK ((status = ANY (ARRAY['DRAFT'::text, 'AWAITING_SIGNATURE'::text, 'ACTIVE'::text, 'COMPLETED'::text, 'CANCELLED'::text]))),
    CONSTRAINT chk_enrolment_vehicle_type CHECK ((vehicle_type = ANY (ARRAY['CAR'::text, 'SCOOTER'::text])))
);


--
-- Name: enrolment_no_seq; Type: SEQUENCE; Schema: learner; Owner: -
--

CREATE SEQUENCE learner.enrolment_no_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: government_fee; Type: TABLE; Schema: learner; Owner: -
--

CREATE TABLE learner.government_fee (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    licence_case_id uuid NOT NULL,
    learner_id uuid NOT NULL,
    description text NOT NULL,
    amount numeric(12,2) NOT NULL,
    paid_on date NOT NULL,
    request_key text NOT NULL,
    source_ref text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    CONSTRAINT chk_government_fee_amount CHECK ((amount > (0)::numeric))
);


--
-- Name: learner; Type: TABLE; Schema: learner; Owner: -
--

CREATE TABLE learner.learner (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    learner_no text NOT NULL,
    enquiry_id uuid,
    auth_user_id text,
    full_name text NOT NULL,
    phone text NOT NULL,
    email text,
    date_of_birth date NOT NULL,
    gender text,
    address text,
    pickup_required boolean DEFAULT false NOT NULL,
    pickup_address text,
    pickup_area text,
    pickup_lat numeric(9,6),
    pickup_lng numeric(9,6),
    wants_woman_instructor boolean DEFAULT false NOT NULL,
    parent_name text,
    parent_phone text,
    parent_email text,
    parent_can_view boolean DEFAULT false NOT NULL,
    photo_path text,
    status text DEFAULT 'ACTIVE'::text NOT NULL,
    current_enrolment_id uuid,
    current_course_code text,
    current_course_name text,
    lessons_total integer DEFAULT 0 NOT NULL,
    lessons_used integer DEFAULT 0 NOT NULL,
    lessons_remaining integer DEFAULT 0 NOT NULL,
    fee_due numeric(12,2) DEFAULT 0.00 NOT NULL,
    licence_stage text,
    ll_expires_on date,
    documents_complete boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    has_learner_licence boolean DEFAULT false NOT NULL,
    preferred_days text[],
    preferred_time_from time without time zone,
    preferred_time_to time without time zone,
    CONSTRAINT chk_learner_status CHECK ((status = ANY (ARRAY['ACTIVE'::text, 'COMPLETED'::text, 'DROPPED'::text])))
);


--
-- Name: learner_document; Type: TABLE; Schema: learner; Owner: -
--

CREATE TABLE learner.learner_document (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    learner_id uuid NOT NULL,
    learner_name text,
    doc_type text NOT NULL,
    id_last_four text,
    file_path text NOT NULL,
    file_name text NOT NULL,
    mime_type text NOT NULL,
    status text DEFAULT 'UPLOADED'::text NOT NULL,
    reject_reason text,
    verified_by_email text,
    verified_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    CONSTRAINT chk_learner_document_last_four CHECK (((id_last_four IS NULL) OR (char_length(id_last_four) <= 4))),
    CONSTRAINT chk_learner_document_status CHECK ((status = ANY (ARRAY['UPLOADED'::text, 'VERIFIED'::text, 'REJECTED'::text]))),
    CONSTRAINT chk_learner_document_type CHECK ((doc_type = ANY (ARRAY['ID_PROOF'::text, 'ADDRESS_PROOF'::text, 'AGE_PROOF'::text, 'PHOTO'::text, 'LEARNER_LICENCE'::text, 'DRIVING_LICENCE'::text, 'OTHER'::text])))
);


--
-- Name: learner_no_seq; Type: SEQUENCE; Schema: learner; Owner: -
--

CREATE SEQUENCE learner.learner_no_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: licence_case; Type: TABLE; Schema: learner; Owner: -
--

CREATE TABLE learner.licence_case (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    learner_id uuid NOT NULL,
    enrolment_id uuid,
    learner_name text,
    learner_phone text,
    learner_email text,
    course_name text,
    vehicle_type text NOT NULL,
    handled_by text DEFAULT 'SCHOOL'::text NOT NULL,
    stage text DEFAULT 'DOCS_PENDING'::text NOT NULL,
    missing_documents text[],
    ll_application_no text,
    ll_test_at timestamp with time zone,
    ll_number text,
    ll_issued_on date,
    dl_eligible_on date,
    ll_expires_on date,
    mock_ready boolean DEFAULT false NOT NULL,
    mock_last_score integer,
    dl_test_at timestamp with time zone,
    dl_attempts integer DEFAULT 0 NOT NULL,
    passed_first_try boolean,
    test_vehicle_id uuid,
    test_vehicle_code text,
    dl_number text,
    dl_issued_on date,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    CONSTRAINT chk_licence_case_handled_by CHECK ((handled_by = ANY (ARRAY['SCHOOL'::text, 'LEARNER'::text]))),
    CONSTRAINT chk_licence_case_stage CHECK ((stage = ANY (ARRAY['DOCS_PENDING'::text, 'DOCS_COLLECTED'::text, 'LL_APPLIED'::text, 'LL_TEST_BOOKED'::text, 'LL_ISSUED'::text, 'DL_TEST_BOOKED'::text, 'PASSED'::text, 'DL_ISSUED'::text, 'RETEST_NEEDED'::text, 'LL_EXPIRED'::text, 'CLOSED'::text]))),
    CONSTRAINT chk_licence_case_vehicle_type CHECK ((vehicle_type = ANY (ARRAY['CAR'::text, 'SCOOTER'::text])))
);


--
-- Name: licence_stage_log; Type: TABLE; Schema: learner; Owner: -
--

CREATE TABLE learner.licence_stage_log (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    licence_case_id uuid NOT NULL,
    learner_id uuid NOT NULL,
    from_stage text,
    to_stage text NOT NULL,
    note text,
    changed_by_email text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL
);


--
-- Name: review; Type: TABLE; Schema: learner; Owner: -
--

CREATE TABLE learner.review (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    learner_id uuid NOT NULL,
    learner_name text,
    course_name text,
    requested_at timestamp with time zone NOT NULL,
    rating integer,
    comment text,
    submitted_at timestamp with time zone,
    offered_course_code text,
    offered_course_name text,
    offer_status text DEFAULT 'OFFERED'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    follow_up_enquiry_id uuid,
    CONSTRAINT chk_review_offer_status CHECK ((offer_status = ANY (ARRAY['OFFERED'::text, 'ACCEPTED'::text, 'DECLINED'::text]))),
    CONSTRAINT chk_review_rating CHECK (((rating IS NULL) OR ((rating >= 1) AND (rating <= 5))))
);


--
-- Name: rto_test; Type: TABLE; Schema: learner; Owner: -
--

CREATE TABLE learner.rto_test (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    licence_case_id uuid NOT NULL,
    learner_id uuid NOT NULL,
    learner_name text,
    learner_phone text,
    test_type text NOT NULL,
    attempt_no integer NOT NULL,
    rto_office text,
    booking_ref text,
    slot_at timestamp with time zone NOT NULL,
    status text DEFAULT 'BOOKED'::text NOT NULL,
    vehicle_id uuid,
    vehicle_code text,
    test_lesson_id uuid,
    result_note text,
    result_by_email text,
    result_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    suggested_retest_on date,
    CONSTRAINT chk_rto_test_attempt_no CHECK ((attempt_no >= 1)),
    CONSTRAINT chk_rto_test_status CHECK ((status = ANY (ARRAY['BOOKED'::text, 'PASSED'::text, 'FAILED'::text, 'ABSENT'::text, 'RESCHEDULED'::text, 'CANCELLED'::text]))),
    CONSTRAINT chk_rto_test_type CHECK ((test_type = ANY (ARRAY['LEARNER_LICENCE'::text, 'DRIVING'::text])))
);


--
-- Name: bookable_vehicle; Type: TABLE; Schema: training; Owner: -
--

CREATE TABLE training.bookable_vehicle (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    vehicle_id uuid NOT NULL,
    code text NOT NULL,
    registration_no text NOT NULL,
    vehicle_type text NOT NULL,
    make text,
    model text,
    transmission text,
    dual_control boolean DEFAULT false NOT NULL,
    status text NOT NULL,
    bookable boolean DEFAULT false NOT NULL,
    saved_at timestamp with time zone NOT NULL,
    CONSTRAINT bookable_vehicle_vehicle_type_check CHECK ((vehicle_type = ANY (ARRAY['CAR'::text, 'SCOOTER'::text])))
);


--
-- Name: calendar_hold; Type: TABLE; Schema: training; Owner: -
--

CREATE TABLE training.calendar_hold (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    person_type text NOT NULL,
    person_id uuid NOT NULL,
    from_at timestamp with time zone NOT NULL,
    to_at timestamp with time zone NOT NULL,
    source_ref text NOT NULL,
    reason text,
    CONSTRAINT calendar_hold_person_type_check CHECK ((person_type = ANY (ARRAY['INSTRUCTOR'::text, 'LEARNER'::text]))),
    CONSTRAINT chk_calendar_hold_time CHECK ((to_at > from_at))
);


--
-- Name: call_log; Type: TABLE; Schema: training; Owner: -
--

CREATE TABLE training.call_log (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    call_task_id uuid NOT NULL,
    lesson_id uuid NOT NULL,
    lesson_no text NOT NULL,
    contact_name text NOT NULL,
    phone_called text NOT NULL,
    attempt_no integer NOT NULL,
    called_by_email text NOT NULL,
    called_at timestamp with time zone NOT NULL,
    spoke_to text NOT NULL,
    outcome text NOT NULL,
    note text,
    callback_at timestamp with time zone,
    old_from_at timestamp with time zone,
    new_from_at timestamp with time zone,
    counted_as_used boolean DEFAULT false NOT NULL,
    request_key text NOT NULL,
    CONSTRAINT call_log_attempt_no_check CHECK ((attempt_no >= 1)),
    CONSTRAINT call_log_outcome_check CHECK ((outcome = ANY (ARRAY['CONFIRMED'::text, 'NO_ANSWER'::text, 'BUSY'::text, 'SWITCHED_OFF'::text, 'WRONG_NUMBER'::text, 'CALLBACK'::text, 'UNDECIDED'::text, 'RESCHEDULED'::text, 'CANCELLED'::text]))),
    CONSTRAINT call_log_spoke_to_check CHECK ((spoke_to = ANY (ARRAY['LEARNER'::text, 'PARENT'::text, 'OTHER'::text, 'NOBODY'::text])))
);


--
-- Name: call_task; Type: TABLE; Schema: training; Owner: -
--

CREATE TABLE training.call_task (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    lesson_id uuid NOT NULL,
    lesson_no text NOT NULL,
    lesson_kind text NOT NULL,
    lesson_on date NOT NULL,
    lesson_from_at timestamp with time zone NOT NULL,
    learner_id uuid,
    enquiry_id uuid,
    contact_name text NOT NULL,
    contact_phone text NOT NULL,
    other_contact_name text,
    other_contact_phone text,
    instructor_name text,
    vehicle_code text,
    pickup_address text,
    task_type text NOT NULL,
    reason_text text,
    priority integer NOT NULL,
    status text NOT NULL,
    due_at timestamp with time zone NOT NULL,
    next_call_at timestamp with time zone,
    attempts integer DEFAULT 0 NOT NULL,
    wrong_number boolean DEFAULT false NOT NULL,
    claimed_by_email text,
    claimed_until timestamp with time zone,
    last_called_at timestamp with time zone,
    last_called_by_email text,
    last_outcome text,
    last_note text,
    closed_at timestamp with time zone,
    closed_by_email text,
    closed_reason text,
    CONSTRAINT call_task_attempts_check CHECK ((attempts >= 0)),
    CONSTRAINT call_task_closed_reason_check CHECK (((closed_reason IS NULL) OR (closed_reason = ANY (ARRAY['CONFIRMED_IN_APP'::text, 'LESSON_CANCELLED'::text, 'LESSON_MOVED'::text, 'LESSON_STARTED'::text, 'TIME_PASSED'::text, 'NOT_NEEDED'::text])))),
    CONSTRAINT call_task_priority_check CHECK (((priority >= 1) AND (priority <= 3))),
    CONSTRAINT call_task_status_check CHECK ((status = ANY (ARRAY['PENDING'::text, 'NO_ANSWER'::text, 'CALLBACK'::text, 'CALLED'::text, 'CONFIRMED'::text, 'RESCHEDULED'::text, 'CANCELLED'::text, 'CLOSED'::text]))),
    CONSTRAINT call_task_task_type_check CHECK ((task_type = ANY (ARRAY['BOOKING_CONFIRM'::text, 'NEXT_DAY_CONFIRM'::text, 'CHANGE_NOTICE'::text, 'NEW_TIME_NEEDED'::text, 'MANUAL'::text])))
);


--
-- Name: class_booking; Type: TABLE; Schema: training; Owner: -
--

CREATE TABLE training.class_booking (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    session_id uuid NOT NULL,
    session_type text NOT NULL,
    title text NOT NULL,
    room text NOT NULL,
    starts_at timestamp with time zone NOT NULL,
    ends_at timestamp with time zone NOT NULL,
    package_id uuid NOT NULL,
    learner_id uuid NOT NULL,
    learner_name text NOT NULL,
    learner_phone text,
    learner_email text,
    status text DEFAULT 'BOOKED'::text NOT NULL,
    booked_via text DEFAULT 'APP'::text NOT NULL,
    marked_by_email text,
    marked_at timestamp with time zone,
    CONSTRAINT chk_class_booking_status CHECK ((status = ANY (ARRAY['BOOKED'::text, 'ATTENDED'::text, 'MISSED'::text, 'CANCELLED'::text]))),
    CONSTRAINT chk_class_booking_type CHECK ((session_type = ANY (ARRAY['THEORY'::text, 'ROAD_SIGNS'::text, 'SIMULATOR'::text]))),
    CONSTRAINT chk_class_booking_via CHECK ((booked_via = ANY (ARRAY['APP'::text, 'STAFF'::text])))
);


--
-- Name: class_session; Type: TABLE; Schema: training; Owner: -
--

CREATE TABLE training.class_session (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    session_type text NOT NULL,
    title text NOT NULL,
    room text NOT NULL,
    vehicle_type text,
    starts_at timestamp with time zone NOT NULL,
    ends_at timestamp with time zone NOT NULL,
    teacher_instructor_id uuid,
    teacher_name text NOT NULL,
    capacity integer NOT NULL,
    booked_count integer DEFAULT 0 NOT NULL,
    status text DEFAULT 'SCHEDULED'::text NOT NULL,
    cancel_reason text,
    CONSTRAINT chk_class_session_booked CHECK (((booked_count >= 0) AND (booked_count <= capacity))),
    CONSTRAINT chk_class_session_capacity CHECK ((capacity > 0)),
    CONSTRAINT chk_class_session_status CHECK ((status = ANY (ARRAY['SCHEDULED'::text, 'DONE'::text, 'CANCELLED'::text]))),
    CONSTRAINT chk_class_session_time CHECK ((ends_at > starts_at)),
    CONSTRAINT chk_class_session_type CHECK ((session_type = ANY (ARRAY['THEORY'::text, 'ROAD_SIGNS'::text, 'SIMULATOR'::text]))),
    CONSTRAINT chk_class_session_vehicle CHECK (((vehicle_type IS NULL) OR (vehicle_type = ANY (ARRAY['CAR'::text, 'SCOOTER'::text]))))
);


--
-- Name: instructor; Type: TABLE; Schema: training; Owner: -
--

CREATE TABLE training.instructor (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    code text NOT NULL,
    full_name text NOT NULL,
    phone text NOT NULL,
    email text NOT NULL,
    gender text NOT NULL,
    can_teach_car boolean DEFAULT false NOT NULL,
    can_teach_scooter boolean DEFAULT false NOT NULL,
    max_minutes_per_day integer DEFAULT 480 NOT NULL,
    has_rate boolean DEFAULT false NOT NULL,
    joined_on date,
    active boolean DEFAULT true NOT NULL,
    CONSTRAINT instructor_gender_check CHECK ((gender = ANY (ARRAY['FEMALE'::text, 'MALE'::text, 'OTHER'::text]))),
    CONSTRAINT instructor_max_minutes_per_day_check CHECK ((max_minutes_per_day > 0))
);


--
-- Name: instructor_leave; Type: TABLE; Schema: training; Owner: -
--

CREATE TABLE training.instructor_leave (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    instructor_id uuid NOT NULL,
    instructor_name text NOT NULL,
    leave_type text NOT NULL,
    from_at timestamp with time zone NOT NULL,
    to_at timestamp with time zone NOT NULL,
    note text,
    lessons_affected integer DEFAULT 0 NOT NULL,
    lessons_moved integer DEFAULT 0 NOT NULL,
    lessons_pending integer DEFAULT 0 NOT NULL,
    cancelled_at timestamp with time zone,
    cancelled_by_email text,
    CONSTRAINT chk_instructor_leave_time CHECK ((to_at > from_at)),
    CONSTRAINT instructor_leave_leave_type_check CHECK ((leave_type = ANY (ARRAY['LEAVE'::text, 'SICK'::text, 'OTHER'::text]))),
    CONSTRAINT instructor_leave_lessons_affected_check CHECK ((lessons_affected >= 0)),
    CONSTRAINT instructor_leave_lessons_moved_check CHECK ((lessons_moved >= 0)),
    CONSTRAINT instructor_leave_lessons_pending_check CHECK ((lessons_pending >= 0))
);


--
-- Name: instructor_rate; Type: TABLE; Schema: training; Owner: -
--

CREATE TABLE training.instructor_rate (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    instructor_id uuid NOT NULL,
    instructor_name text NOT NULL,
    hourly_rate numeric(12,2) NOT NULL,
    from_date date NOT NULL,
    CONSTRAINT instructor_rate_hourly_rate_check CHECK ((hourly_rate > (0)::numeric))
);


--
-- Name: instructor_shift; Type: TABLE; Schema: training; Owner: -
--

CREATE TABLE training.instructor_shift (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    instructor_id uuid NOT NULL,
    day_of_week integer NOT NULL,
    shift_name text NOT NULL,
    from_time time without time zone NOT NULL,
    to_time time without time zone NOT NULL,
    valid_from date NOT NULL,
    valid_to date,
    CONSTRAINT chk_instructor_shift_time CHECK ((to_time > from_time)),
    CONSTRAINT chk_instructor_shift_valid_dates CHECK (((valid_to IS NULL) OR (valid_to >= valid_from))),
    CONSTRAINT instructor_shift_day_of_week_check CHECK (((day_of_week >= 1) AND (day_of_week <= 7))),
    CONSTRAINT instructor_shift_shift_name_check CHECK ((shift_name = ANY (ARRAY['MORNING'::text, 'EVENING'::text, 'OTHER'::text])))
);


--
-- Name: learner_skill; Type: TABLE; Schema: training; Owner: -
--

CREATE TABLE training.learner_skill (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    learner_id uuid NOT NULL,
    vehicle_type text NOT NULL,
    skill_code text NOT NULL,
    skill_name text NOT NULL,
    sort_order integer NOT NULL,
    latest_rating integer NOT NULL,
    previous_rating integer,
    times_practised integer NOT NULL,
    last_practised_on date NOT NULL,
    last_instructor_name text,
    CONSTRAINT chk_learner_skill_latest CHECK (((latest_rating >= 1) AND (latest_rating <= 4))),
    CONSTRAINT chk_learner_skill_prev CHECK (((previous_rating IS NULL) OR ((previous_rating >= 1) AND (previous_rating <= 4)))),
    CONSTRAINT chk_learner_skill_times CHECK ((times_practised >= 1)),
    CONSTRAINT chk_learner_skill_vehicle CHECK ((vehicle_type = ANY (ARRAY['CAR'::text, 'SCOOTER'::text])))
);


--
-- Name: lesson; Type: TABLE; Schema: training; Owner: -
--

CREATE TABLE training.lesson (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    lesson_no text NOT NULL,
    kind text NOT NULL,
    status text NOT NULL,
    package_id uuid,
    enrolment_id uuid,
    enquiry_id uuid,
    rto_test_id uuid,
    learner_id uuid,
    learner_name text NOT NULL,
    learner_phone text,
    learner_email text,
    course_code text,
    course_name text,
    vehicle_type text NOT NULL,
    instructor_id uuid,
    instructor_name text,
    instructor_phone text,
    instructor_email text,
    vehicle_id uuid,
    vehicle_code text,
    registration_no text,
    lesson_on date NOT NULL,
    from_at timestamp with time zone NOT NULL,
    to_at timestamp with time zone NOT NULL,
    busy_from_at timestamp with time zone NOT NULL,
    busy_to_at timestamp with time zone NOT NULL,
    lesson_minutes integer NOT NULL,
    pickup_required boolean DEFAULT false NOT NULL,
    pickup_address text,
    pickup_area text,
    pickup_lat numeric(9,6),
    pickup_lng numeric(9,6),
    booked_via text NOT NULL,
    charge_amount numeric(12,2),
    confirmation_status text DEFAULT 'PENDING'::text NOT NULL,
    confirmed_at timestamp with time zone,
    confirmed_via text,
    confirmed_by_email text,
    call_attempts integer DEFAULT 0 NOT NULL,
    last_call_at timestamp with time zone,
    last_call_outcome text,
    started_at timestamp with time zone,
    ended_at timestamp with time zone,
    taught_minutes integer,
    start_km integer,
    end_km integer,
    hourly_rate numeric(12,2),
    package_lesson_no integer,
    trial_feedback text,
    attention_reason text,
    attention_ref text,
    reassign_tries integer DEFAULT 0 NOT NULL,
    cancelled_at timestamp with time zone,
    cancelled_by text,
    cancel_reason text,
    late_waived boolean DEFAULT false NOT NULL,
    waive_reason text,
    moved_from_lesson_id uuid,
    closed_at timestamp with time zone,
    closed_by_email text,
    CONSTRAINT chk_lesson_instructor CHECK (((status <> ALL (ARRAY['BOOKED'::text, 'IN_PROGRESS'::text, 'COMPLETED'::text])) OR (instructor_id IS NOT NULL) OR (kind = 'TEST_DAY'::text))),
    CONSTRAINT chk_lesson_km CHECK (((end_km IS NULL) OR (start_km IS NULL) OR (end_km >= start_km))),
    CONSTRAINT chk_lesson_owner CHECK ((((kind = ANY (ARRAY['PACKAGE'::text, 'EXTRA'::text])) AND (package_id IS NOT NULL) AND (learner_id IS NOT NULL)) OR ((kind = 'TRIAL'::text) AND (enquiry_id IS NOT NULL)) OR ((kind = 'TEST_DAY'::text) AND (rto_test_id IS NOT NULL) AND (learner_id IS NOT NULL)))),
    CONSTRAINT chk_lesson_time CHECK (((to_at > from_at) AND (busy_from_at <= from_at) AND (busy_to_at >= to_at))),
    CONSTRAINT chk_lesson_vehicle CHECK (((status <> ALL (ARRAY['BOOKED'::text, 'IN_PROGRESS'::text, 'COMPLETED'::text])) OR (vehicle_id IS NOT NULL))),
    CONSTRAINT lesson_booked_via_check CHECK ((booked_via = ANY (ARRAY['APP'::text, 'STAFF'::text, 'SYSTEM'::text]))),
    CONSTRAINT lesson_call_attempts_check CHECK ((call_attempts >= 0)),
    CONSTRAINT lesson_cancelled_by_check CHECK (((cancelled_by IS NULL) OR (cancelled_by = ANY (ARRAY['LEARNER'::text, 'SCHOOL'::text])))),
    CONSTRAINT lesson_confirmation_status_check CHECK ((confirmation_status = ANY (ARRAY['PENDING'::text, 'CONFIRMED'::text, 'NOT_REACHED'::text]))),
    CONSTRAINT lesson_confirmed_via_check CHECK (((confirmed_via IS NULL) OR (confirmed_via = ANY (ARRAY['CALL'::text, 'APP'::text, 'WHATSAPP'::text, 'IN_PERSON'::text, 'BOOKING'::text])))),
    CONSTRAINT lesson_end_km_check CHECK (((end_km IS NULL) OR (end_km >= 0))),
    CONSTRAINT lesson_kind_check CHECK ((kind = ANY (ARRAY['PACKAGE'::text, 'EXTRA'::text, 'TRIAL'::text, 'TEST_DAY'::text]))),
    CONSTRAINT lesson_lesson_minutes_check CHECK ((lesson_minutes > 0)),
    CONSTRAINT lesson_reassign_tries_check CHECK ((reassign_tries >= 0)),
    CONSTRAINT lesson_start_km_check CHECK (((start_km IS NULL) OR (start_km >= 0))),
    CONSTRAINT lesson_status_check CHECK ((status = ANY (ARRAY['BOOKED'::text, 'NEEDS_REASSIGNMENT'::text, 'IN_PROGRESS'::text, 'COMPLETED'::text, 'CANCELLED'::text, 'LATE_CANCELLED'::text, 'NO_SHOW'::text]))),
    CONSTRAINT lesson_taught_minutes_check CHECK (((taught_minutes IS NULL) OR (taught_minutes >= 0))),
    CONSTRAINT lesson_vehicle_type_check CHECK ((vehicle_type = ANY (ARRAY['CAR'::text, 'SCOOTER'::text])))
);


--
-- Name: lesson_change_log; Type: TABLE; Schema: training; Owner: -
--

CREATE TABLE training.lesson_change_log (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    lesson_id uuid NOT NULL,
    lesson_no text NOT NULL,
    action text NOT NULL,
    old_value text,
    new_value text,
    reason text,
    source_ref text,
    done_by_email text,
    done_at timestamp with time zone NOT NULL,
    CONSTRAINT lesson_change_log_action_check CHECK ((action = ANY (ARRAY['BOOKED'::text, 'MOVED'::text, 'INSTRUCTOR_CHANGED'::text, 'VEHICLE_CHANGED'::text, 'NEEDS_REASSIGNMENT'::text, 'CONFIRMED'::text, 'CANCELLED'::text, 'LATE_CANCELLED'::text, 'WAIVED'::text, 'GIVEN_BACK'::text, 'STARTED'::text, 'COMPLETED'::text, 'NO_SHOW'::text, 'STOPPED'::text])))
);


--
-- Name: lesson_feedback; Type: TABLE; Schema: training; Owner: -
--

CREATE TABLE training.lesson_feedback (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    lesson_id uuid NOT NULL,
    lesson_no text NOT NULL,
    lesson_on date NOT NULL,
    learner_id uuid NOT NULL,
    learner_name text NOT NULL,
    instructor_id uuid NOT NULL,
    instructor_name text NOT NULL,
    rating integer NOT NULL,
    comment text,
    handled_by_email text,
    handled_note text,
    handled_at timestamp with time zone,
    CONSTRAINT chk_lesson_feedback_rating CHECK (((rating >= 1) AND (rating <= 5)))
);


--
-- Name: lesson_no_seq; Type: SEQUENCE; Schema: training; Owner: -
--

CREATE SEQUENCE training.lesson_no_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: lesson_note; Type: TABLE; Schema: training; Owner: -
--

CREATE TABLE training.lesson_note (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    lesson_id uuid NOT NULL,
    lesson_no text NOT NULL,
    lesson_on date NOT NULL,
    package_lesson_no integer,
    learner_id uuid NOT NULL,
    learner_name text NOT NULL,
    vehicle_type text NOT NULL,
    instructor_id uuid NOT NULL,
    instructor_name text NOT NULL,
    instructor_email text,
    status text DEFAULT 'PENDING'::text NOT NULL,
    practised text,
    overall_rating integer,
    next_focus text,
    staff_note text,
    written_at timestamp with time zone,
    written_by_email text,
    lesson_closed_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT chk_lesson_note_rating CHECK (((overall_rating IS NULL) OR ((overall_rating >= 1) AND (overall_rating <= 4)))),
    CONSTRAINT chk_lesson_note_status CHECK ((status = ANY (ARRAY['PENDING'::text, 'WRITTEN'::text]))),
    CONSTRAINT chk_lesson_note_vehicle CHECK ((vehicle_type = ANY (ARRAY['CAR'::text, 'SCOOTER'::text])))
);


--
-- Name: lesson_package; Type: TABLE; Schema: training; Owner: -
--

CREATE TABLE training.lesson_package (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    enrolment_id uuid NOT NULL,
    enrolment_no text,
    learner_id uuid NOT NULL,
    learner_name text NOT NULL,
    learner_phone text NOT NULL,
    learner_email text,
    parent_name text,
    parent_phone text,
    parent_email text,
    parent_can_view boolean DEFAULT false NOT NULL,
    course_code text NOT NULL,
    course_name text NOT NULL,
    vehicle_type text NOT NULL,
    lesson_minutes integer NOT NULL,
    lessons_total integer NOT NULL,
    lessons_used integer DEFAULT 0 NOT NULL,
    lessons_booked integer DEFAULT 0 NOT NULL,
    late_cancel_count integer DEFAULT 0 NOT NULL,
    no_show_count integer DEFAULT 0 NOT NULL,
    simulator_sessions integer DEFAULT 0 NOT NULL,
    includes_theory boolean DEFAULT false NOT NULL,
    includes_road_signs boolean DEFAULT false NOT NULL,
    includes_test_car boolean DEFAULT false NOT NULL,
    extra_lesson_price numeric(12,2),
    pickup_required boolean DEFAULT false NOT NULL,
    pickup_address text,
    pickup_area text,
    pickup_lat numeric(9,6),
    pickup_lng numeric(9,6),
    wants_woman_instructor boolean DEFAULT false NOT NULL,
    preferred_days text[],
    preferred_time_from time without time zone,
    preferred_time_to time without time zone,
    has_learner_licence boolean DEFAULT false NOT NULL,
    ll_number text,
    ll_expires_on date,
    has_driving_licence boolean DEFAULT false NOT NULL,
    usual_instructor_id uuid,
    usual_instructor_name text,
    usual_vehicle_id uuid,
    usual_vehicle_code text,
    last_lesson_on date,
    status text NOT NULL,
    activated_at timestamp with time zone NOT NULL,
    CONSTRAINT chk_package_counts CHECK (((lessons_used >= 0) AND (lessons_booked >= 0) AND ((lessons_used + lessons_booked) <= lessons_total))),
    CONSTRAINT lesson_package_late_cancel_count_check CHECK ((late_cancel_count >= 0)),
    CONSTRAINT lesson_package_lesson_minutes_check CHECK ((lesson_minutes > 0)),
    CONSTRAINT lesson_package_lessons_total_check CHECK ((lessons_total >= 0)),
    CONSTRAINT lesson_package_no_show_count_check CHECK ((no_show_count >= 0)),
    CONSTRAINT lesson_package_simulator_sessions_check CHECK ((simulator_sessions >= 0)),
    CONSTRAINT lesson_package_status_check CHECK ((status = ANY (ARRAY['ACTIVE'::text, 'COMPLETED'::text, 'CANCELLED'::text]))),
    CONSTRAINT lesson_package_vehicle_type_check CHECK ((vehicle_type = ANY (ARRAY['CAR'::text, 'SCOOTER'::text])))
);


--
-- Name: lesson_skill; Type: TABLE; Schema: training; Owner: -
--

CREATE TABLE training.lesson_skill (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    lesson_note_id uuid NOT NULL,
    lesson_id uuid NOT NULL,
    lesson_on date NOT NULL,
    learner_id uuid NOT NULL,
    vehicle_type text NOT NULL,
    skill_code text NOT NULL,
    skill_name text NOT NULL,
    rating integer NOT NULL,
    CONSTRAINT chk_lesson_skill_rating CHECK (((rating >= 1) AND (rating <= 4))),
    CONSTRAINT chk_lesson_skill_vehicle CHECK ((vehicle_type = ANY (ARRAY['CAR'::text, 'SCOOTER'::text])))
);


--
-- Name: mock_answer; Type: TABLE; Schema: training; Owner: -
--

CREATE TABLE training.mock_answer (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    mock_test_id uuid NOT NULL,
    question_no integer NOT NULL,
    question_id uuid NOT NULL,
    question_text text NOT NULL,
    picture_path text,
    option_1 text NOT NULL,
    option_2 text NOT NULL,
    option_3 text,
    option_4 text,
    correct_option integer NOT NULL,
    explanation text,
    chosen_option integer,
    is_correct boolean,
    CONSTRAINT chk_mock_answer_chosen CHECK (((chosen_option IS NULL) OR ((chosen_option >= 1) AND (chosen_option <= 4)))),
    CONSTRAINT chk_mock_answer_correct CHECK (((correct_option >= 1) AND (correct_option <= 4)))
);


--
-- Name: mock_test; Type: TABLE; Schema: training; Owner: -
--

CREATE TABLE training.mock_test (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    learner_id uuid NOT NULL,
    learner_name text NOT NULL,
    vehicle_type text NOT NULL,
    status text DEFAULT 'STARTED'::text NOT NULL,
    started_at timestamp with time zone NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    submitted_at timestamp with time zone,
    question_count integer NOT NULL,
    correct_count integer,
    score_percent integer,
    pass_percent integer NOT NULL,
    passed boolean,
    CONSTRAINT chk_mock_test_count CHECK ((question_count > 0)),
    CONSTRAINT chk_mock_test_status CHECK ((status = ANY (ARRAY['STARTED'::text, 'SUBMITTED'::text, 'EXPIRED'::text]))),
    CONSTRAINT chk_mock_test_vehicle CHECK ((vehicle_type = ANY (ARRAY['CAR'::text, 'SCOOTER'::text])))
);


--
-- Name: progress_package_copy; Type: TABLE; Schema: training; Owner: -
--

CREATE TABLE training.progress_package_copy (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    enrolment_id uuid NOT NULL,
    learner_id uuid NOT NULL,
    learner_name text NOT NULL,
    learner_phone text,
    learner_email text,
    parent_email text,
    parent_can_view boolean DEFAULT false NOT NULL,
    course_code text,
    vehicle_type text NOT NULL,
    includes_theory boolean DEFAULT false NOT NULL,
    includes_road_signs boolean DEFAULT false NOT NULL,
    simulator_sessions integer DEFAULT 0 NOT NULL,
    status text DEFAULT 'ACTIVE'::text NOT NULL,
    activated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT chk_progress_pkg_sim CHECK ((simulator_sessions >= 0)),
    CONSTRAINT chk_progress_pkg_status CHECK ((status = ANY (ARRAY['ACTIVE'::text, 'COMPLETED'::text, 'CANCELLED'::text]))),
    CONSTRAINT chk_progress_pkg_vehicle CHECK ((vehicle_type = ANY (ARRAY['CAR'::text, 'SCOOTER'::text])))
);


--
-- Name: question; Type: TABLE; Schema: training; Owner: -
--

CREATE TABLE training.question (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    code text NOT NULL,
    vehicle_type text DEFAULT 'ANY'::text NOT NULL,
    topic text NOT NULL,
    question_text text NOT NULL,
    picture_path text,
    option_1 text NOT NULL,
    option_2 text NOT NULL,
    option_3 text,
    option_4 text,
    correct_option integer NOT NULL,
    explanation text,
    active boolean DEFAULT true NOT NULL,
    CONSTRAINT chk_question_correct CHECK (((correct_option >= 1) AND (correct_option <= 4))),
    CONSTRAINT chk_question_topic CHECK ((topic = ANY (ARRAY['ROAD_SIGN'::text, 'TRAFFIC_RULE'::text, 'SAFETY'::text, 'LICENCE_RULE'::text]))),
    CONSTRAINT chk_question_vehicle CHECK ((vehicle_type = ANY (ARRAY['ANY'::text, 'CAR'::text, 'SCOOTER'::text])))
);


--
-- Name: readiness; Type: TABLE; Schema: training; Owner: -
--

CREATE TABLE training.readiness (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    learner_id uuid NOT NULL,
    learner_name text NOT NULL,
    learner_phone text,
    vehicle_type text NOT NULL,
    mock_ready boolean DEFAULT false NOT NULL,
    last_score_percent integer,
    good_in_a_row integer DEFAULT 0 NOT NULL,
    tests_taken integer DEFAULT 0 NOT NULL,
    last_test_at timestamp with time zone,
    CONSTRAINT chk_readiness_vehicle CHECK ((vehicle_type = ANY (ARRAY['CAR'::text, 'SCOOTER'::text])))
);


--
-- Name: skill; Type: TABLE; Schema: training; Owner: -
--

CREATE TABLE training.skill (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    code text NOT NULL,
    name text NOT NULL,
    vehicle_type text NOT NULL,
    sort_order integer NOT NULL,
    active boolean DEFAULT true NOT NULL,
    CONSTRAINT chk_skill_vehicle CHECK ((vehicle_type = ANY (ARRAY['CAR'::text, 'SCOOTER'::text])))
);


--
-- Name: vehicle_block; Type: TABLE; Schema: training; Owner: -
--

CREATE TABLE training.vehicle_block (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_email text,
    version bigint DEFAULT 0 NOT NULL,
    vehicle_id uuid NOT NULL,
    vehicle_code text,
    source_ref text NOT NULL,
    reason text,
    from_at timestamp with time zone NOT NULL,
    until_at timestamp with time zone,
    removed_at timestamp with time zone,
    CONSTRAINT chk_vehicle_block_time CHECK (((until_at IS NULL) OR (until_at > from_at)))
);


--
-- Data for Name: flyway_schema_history; Type: TABLE DATA; Schema: common; Owner: -
--

COPY common.flyway_schema_history (installed_rank, version, description, type, script, checksum, installed_by, installed_on, execution_time, success) FROM stdin;
0	\N	<< Flyway Schema Creation >>	SCHEMA	"common","learner","fleet","training","finance"	\N	postgres	2026-12-26 14:13:51.022719	0	t
1	1	foundation	SQL	V1__foundation.sql	-1812674348	postgres	2026-12-26 14:13:51.076841	248	t
2	2	learner	SQL	V2__learner.sql	1024122924	postgres	2026-12-26 14:13:51.348972	91	t
3	3	fleet	SQL	V3__fleet.sql	-619331523	postgres	2026-12-26 14:13:51.462291	78	t
4	4	training	SQL	V4__training.sql	-448496322	postgres	2026-12-26 14:13:51.563332	376	t
5	5	finance	SQL	V5__finance.sql	-850803237	postgres	2026-12-26 14:13:51.956279	81	t
6	6	plan alignment	SQL	V6__plan_alignment.sql	997108361	postgres	2026-12-26 14:13:52.050517	4	t
7	7	shared hardening	SQL	V7__shared_hardening.sql	2016147041	postgres	2026-12-26 14:13:52.060285	11	t
8	8	learner fixes	SQL	V8__learner_fixes.sql	-110250128	postgres	2026-12-26 14:13:52.078133	16	t
9	9	fleet fixes	SQL	V9__fleet_fixes.sql	1223183306	postgres	2026-12-26 14:13:52.100136	9	t
10	10	finance fixes	SQL	V10__finance_fixes.sql	2110009716	postgres	2026-12-26 14:13:52.113991	23	t
11	11	training progress	SQL	V11__training_progress.sql	-740240963	postgres	2026-12-26 14:13:52.143876	71	t
\.


--
-- Data for Name: notification; Type: TABLE DATA; Schema: common; Owner: -
--

COPY common.notification (id, channel, recipient_role, recipient_name, recipient_phone, recipient_email, template_code, title, body, priority, ref_type, ref_id, dedupe_key, scheduled_for, status, attempts, last_error, sent_at, read_at, created_at, updated_at, created_by_email, version, next_attempt_at) FROM stdin;
8bdaa7be-7dda-429b-8ce3-dfc4c754dde8	IN_APP	LEARNER	Shruti Sawant	9860000033	learner.pune.33@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000019 is booked for Tue 29 Dec, 9:00 AM with Meenakshi Joshi (CAR-04).	NORMAL	LESSON	8ed470d2-5c4f-49ec-8dfd-a97ab6c65434	LESSON_BOOKED:8ed470d2-5c4f-49ec-8dfd-a97ab6c65434:1798515000:APP	2026-12-26 14:38:24.146406+05:30	SENT	1	\N	2026-12-26 14:39:28.008101+05:30	\N	2026-12-26 14:38:24.146406+05:30	2026-12-26 14:39:28.008101+05:30	test.staff@firstgear.local	2	\N
366cfadc-56fb-407f-bb34-6a14bf06c09c	IN_APP	LEARNER	Nandini Rane	9860000034	learner.pune.34@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000022 is booked for Thu 31 Dec, 10:00 AM with Sunita Deshmukh (CAR-02).	NORMAL	LESSON	00eb4934-88a4-41e0-8727-09bd8c00e18d	LESSON_BOOKED:00eb4934-88a4-41e0-8727-09bd8c00e18d:1798691400:APP	2026-12-26 14:38:24.34662+05:30	SENT	1	\N	2026-12-26 14:39:28.0174+05:30	\N	2026-12-26 14:38:24.347959+05:30	2026-12-26 14:39:28.0174+05:30	test.staff@firstgear.local	2	\N
b8f00db9-fe3d-497e-9177-d2ca1f3a7f8f	IN_APP	LEARNER	Pooja Rane	9860000008	learner.local.8@demo.firstgear.test	CALL_MISSED	Please confirm your lesson	We tried to call you about lesson DEMO-8-2 on Mon 28 Dec, 11:00 AM. Please confirm in the app.	NORMAL	LESSON	0c7618e7-3df6-42f3-a580-d92718315411	CALL_MISSED:15385928-1a4a-4a87-9901-70bb3639931f:APP	2026-12-26 14:35:38.87936+05:30	SENT	1	\N	2026-12-26 14:36:27.805348+05:30	\N	2026-12-26 14:35:38.881642+05:30	2026-12-26 14:36:27.805348+05:30	test.staff@firstgear.local	2	\N
7e2fe86f-aa82-4576-8e21-f1cc317b2cde	IN_APP	STAFF	Fleet Desk	\N	\N	BREAKDOWN_REPORTED	URGENT Breakdown: CAR-06 (BD-2026-0001)	Vehicle CAR-06 (MH12FG1006) reported a breakdown at Baner Road. Problem: Battery weak near Baner signal. Blocked until 2026-12-26T14:30:00Z.	URGENT	BREAKDOWN	7ad17988-575e-4432-8b5b-20128f6e3190	BREAKDOWN_INAPP:7ad17988-575e-4432-8b5b-20128f6e3190	2026-12-26 14:25:46.645264+05:30	SENT	1	\N	2026-12-26 14:25:46.677639+05:30	\N	2026-12-26 14:25:46.645264+05:30	2026-12-26 14:25:46.677639+05:30	test.staff@firstgear.local	2	\N
54db2316-916d-41d7-917b-f6aaf7b879c9	IN_APP	STAFF	Fleet Desk	\N	\N	BREAKDOWN_REPORTED	URGENT Breakdown: CAR-11 (BD-2026-0002)	Vehicle CAR-11 (MH12FG1011) reported a breakdown at Viman Nagar. Problem: Front tyre puncture during pickup. Blocked until 2026-12-26T14:30:00Z.	URGENT	BREAKDOWN	e1ec06ce-7ae0-4a22-83d5-bc1ef547ac8b	BREAKDOWN_INAPP:e1ec06ce-7ae0-4a22-83d5-bc1ef547ac8b	2026-12-26 14:25:46.764443+05:30	SENT	1	\N	2026-12-26 14:25:46.777727+05:30	\N	2026-12-26 14:25:46.764443+05:30	2026-12-26 14:25:46.778268+05:30	test.staff@firstgear.local	2	\N
17e82078-38b1-4db8-a852-6d862847477b	IN_APP	STAFF	Fleet Desk	\N	\N	BREAKDOWN_REPORTED	URGENT Breakdown: CAR-07 (BD-2026-0003)	Vehicle CAR-07 (MH12FG1007) reported a breakdown at Kothrud Depot. Problem: Engine won't start at 7 AM pickup (starter motor issue). Blocked until 2026-12-26T14:30:00Z.	URGENT	BREAKDOWN	21db8e5d-b30f-4430-842c-ed837238c446	BREAKDOWN_INAPP:21db8e5d-b30f-4430-842c-ed837238c446	2026-12-26 14:25:46.823909+05:30	SENT	1	\N	2026-12-26 14:25:46.834762+05:30	\N	2026-12-26 14:25:46.823909+05:30	2026-12-26 14:25:46.834762+05:30	test.staff@firstgear.local	2	\N
0f34ce8a-7a07-4d59-9ade-f93efc97ff0c	IN_APP	LEARNER	Aarav Kadam	9860000037	learner.pune.37@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000028 is booked for Thu 31 Dec, 8:00 AM with Vikram Shinde (CAR-03).	NORMAL	LESSON	bdf8347a-771f-425d-a029-3d15c598553a	LESSON_BOOKED:bdf8347a-771f-425d-a029-3d15c598553a:1798684200:APP	2026-12-26 14:38:24.744859+05:30	SENT	1	\N	2026-12-26 14:39:28.032613+05:30	\N	2026-12-26 14:38:24.744859+05:30	2026-12-26 14:39:28.032613+05:30	test.staff@firstgear.local	2	\N
3752c55d-16f6-43a5-bdc2-3f0a7555acb9	IN_APP	LEARNER	Pooja Pawar	9860000038	learner.pune.38@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000029 is booked for Tue 29 Dec, 9:00 AM with Anjali Kale (CAR-05).	NORMAL	LESSON	3c6d6f86-a804-405f-8f0d-b9e129837017	LESSON_BOOKED:3c6d6f86-a804-405f-8f0d-b9e129837017:1798515000:APP	2026-12-26 14:38:24.793202+05:30	SENT	1	\N	2026-12-26 14:39:28.034147+05:30	\N	2026-12-26 14:38:24.794353+05:30	2026-12-26 14:39:28.034147+05:30	test.staff@firstgear.local	2	\N
91ee73fc-5cc4-422a-a2ca-e11efba14c0f	IN_APP	LEARNER	Sakshi Kulkarni	9860000039	learner.pune.39@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000031 is booked for Tue 29 Dec, 10:00 AM with Rajesh Kulkarni (CAR-04).	NORMAL	LESSON	4f2e6dd8-9aea-4a99-85d3-367a4aeea93e	LESSON_BOOKED:4f2e6dd8-9aea-4a99-85d3-367a4aeea93e:1798518600:APP	2026-12-26 14:38:24.933303+05:30	SENT	1	\N	2026-12-26 14:39:28.037192+05:30	\N	2026-12-26 14:38:24.933303+05:30	2026-12-26 14:39:28.037192+05:30	test.staff@firstgear.local	2	\N
ff38976c-2c97-47fb-b61d-2eda72ff7b10	IN_APP	LEARNER	Sakshi Kulkarni	9860000039	learner.pune.39@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000032 is booked for Thu 31 Dec, 10:00 AM with Vikram Shinde (CAR-03).	NORMAL	LESSON	e74d85be-45d5-4ce8-afad-9a54b26819ce	LESSON_BOOKED:e74d85be-45d5-4ce8-afad-9a54b26819ce:1798691400:APP	2026-12-26 14:38:25.010822+05:30	SENT	1	\N	2026-12-26 14:39:28.042799+05:30	\N	2026-12-26 14:38:25.011821+05:30	2026-12-26 14:39:28.042799+05:30	test.staff@firstgear.local	2	\N
01f7fdc0-9674-4872-ab69-f2a734694f86	IN_APP	LEARNER	Isha Jadhav	9860000004	learner.local.4@demo.firstgear.test	CALL_MISSED	Please confirm your lesson	We tried to call you about lesson DEMO-4-2 on Mon 28 Dec, 9:00 AM. Please confirm in the app.	NORMAL	LESSON	89c3cdef-59ae-448c-9640-532595ffef05	CALL_MISSED:c8815d67-f770-483b-8ed7-58cdc1af9d88:APP	2026-12-26 14:35:38.956973+05:30	SENT	1	\N	2026-12-26 14:36:27.810929+05:30	\N	2026-12-26 14:35:38.962094+05:30	2026-12-26 14:36:27.810929+05:30	test.staff@firstgear.local	2	\N
8e0cd592-97e5-4685-bc48-9cc207a1e997	IN_APP	LEARNER	Yash Sawant	9860000042	learner.pune.42@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000037 is booked for Tue 29 Dec, 8:00 AM with Meenakshi Joshi (CAR-04).	NORMAL	LESSON	02e80900-2268-4ee0-89f9-d411d732ca2b	LESSON_BOOKED:02e80900-2268-4ee0-89f9-d411d732ca2b:1798511400:APP	2026-12-26 14:38:25.304008+05:30	SENT	1	\N	2026-12-26 14:39:28.053058+05:30	\N	2026-12-26 14:38:25.305008+05:30	2026-12-26 14:39:28.053058+05:30	test.staff@firstgear.local	2	\N
e5a1c05c-e517-4e08-8e59-f4d51313a3c8	IN_APP	LEARNER	Yash Sawant	9860000042	learner.pune.42@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000038 is booked for Thu 31 Dec, 8:00 AM with Meenakshi Joshi (CAR-04).	NORMAL	LESSON	3e12b5de-1777-4924-a840-258c15c16be4	LESSON_BOOKED:3e12b5de-1777-4924-a840-258c15c16be4:1798684200:APP	2026-12-26 14:38:25.375565+05:30	SENT	1	\N	2026-12-26 14:39:28.053058+05:30	\N	2026-12-26 14:38:25.376562+05:30	2026-12-26 14:39:28.053058+05:30	test.staff@firstgear.local	2	\N
a90f76a9-541b-4900-9f93-5488513944a6	IN_APP	LEARNER	Diya Kale	9860000043	learner.pune.43@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000039 is booked for Tue 29 Dec, 9:00 AM with Sanjay Patil (CAR-06).	NORMAL	LESSON	34f3ee06-965b-4d2c-a556-4cae41a875ec	LESSON_BOOKED:34f3ee06-965b-4d2c-a556-4cae41a875ec:1798515000:APP	2026-12-26 14:38:25.446902+05:30	SENT	1	\N	2026-12-26 14:39:28.053058+05:30	\N	2026-12-26 14:38:25.4489+05:30	2026-12-26 14:39:28.053058+05:30	test.staff@firstgear.local	2	\N
286f056f-1aab-4aad-9b29-73c7d2033d1d	IN_APP	LEARNER	Aniket Deshmukh	9860000056	learner.pune.56@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000066 is booked for Wed 30 Dec, 1:00 PM with Sunita Deshmukh (CAR-02).	NORMAL	LESSON	4e6bc396-d868-47ce-8f6c-875b55f564b7	LESSON_BOOKED:4e6bc396-d868-47ce-8f6c-875b55f564b7:1798615800:APP	2026-12-26 14:39:01.592548+05:30	SENT	1	\N	2026-12-26 14:41:28.207661+05:30	\N	2026-12-26 14:39:01.592548+05:30	2026-12-26 14:41:28.207661+05:30	test.staff@firstgear.local	2	\N
cdea259c-57f3-4e00-a2d3-ee95547053e7	IN_APP	LEARNER	Kavya Bhosale	9860000051	learner.pune.51@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000056 is booked for Wed 30 Dec, 12:00 PM with Rajesh Kulkarni (SCOOTER-01).	NORMAL	LESSON	35de10d7-16d7-4f3c-ae25-7081da85f2b6	LESSON_BOOKED:35de10d7-16d7-4f3c-ae25-7081da85f2b6:1798612200:APP	2026-12-26 14:39:00.911086+05:30	SENT	1	\N	2026-12-26 14:40:28.156205+05:30	\N	2026-12-26 14:39:00.912098+05:30	2026-12-26 14:40:28.156205+05:30	test.staff@firstgear.local	2	\N
463586ed-d983-4db7-8a81-82e6ee1bd0df	IN_APP	LEARNER	Nandini Rane	9860000034	learner.pune.34@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000021 is booked for Tue 29 Dec, 10:00 AM with Meenakshi Joshi (CAR-03).	NORMAL	LESSON	b85c4f89-0012-41b5-b065-f16d93684222	LESSON_BOOKED:b85c4f89-0012-41b5-b065-f16d93684222:1798518600:APP	2026-12-26 14:38:24.281064+05:30	SENT	1	\N	2026-12-26 14:39:28.014602+05:30	\N	2026-12-26 14:38:24.281064+05:30	2026-12-26 14:39:28.014602+05:30	test.staff@firstgear.local	2	\N
a88a33b9-fb14-45c9-bff6-a7fdc6393605	IN_APP	LEARNER	Sahil Kulkarni	9860000028	learner.pune.28@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000011 is booked for Tue 29 Dec, 10:00 AM with Sunita Deshmukh (CAR-02).	NORMAL	LESSON	1ea8b9a2-54e9-4c87-b2ee-ddb58429d257	LESSON_BOOKED:1ea8b9a2-54e9-4c87-b2ee-ddb58429d257:1798518600:APP	2026-12-26 14:38:23.58379+05:30	SENT	1	\N	2026-12-26 14:38:27.946395+05:30	\N	2026-12-26 14:38:23.58379+05:30	2026-12-26 14:38:27.946395+05:30	test.staff@firstgear.local	2	\N
64672161-449a-4e47-9141-a3604c1bedb8	IN_APP	LEARNER	Tanvi Deshmukh	9860000053	learner.pune.53@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000059 is booked for Mon 28 Dec, 10:00 AM with Sunita Deshmukh (CAR-02).	NORMAL	LESSON	d7b150ba-b993-40a1-b1f0-e3fa3a5abda1	LESSON_BOOKED:d7b150ba-b993-40a1-b1f0-e3fa3a5abda1:1798432200:APP	2026-12-26 14:39:01.122947+05:30	SENT	1	\N	2026-12-26 14:40:28.166662+05:30	\N	2026-12-26 14:39:01.124161+05:30	2026-12-26 14:40:28.166662+05:30	test.staff@firstgear.local	2	\N
585c6163-beb6-42b2-b18a-d1323455aa52	IN_APP	LEARNER	Yash Gokhale	9860000048	learner.pune.48@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000049 is booked for Tue 29 Dec, 9:00 AM with Mahesh Pawar (CAR-07).	NORMAL	LESSON	5f5b68f1-66db-4b21-83f1-c4a41fa1e163	LESSON_BOOKED:5f5b68f1-66db-4b21-83f1-c4a41fa1e163:1798515000:APP	2026-12-26 14:38:26.05318+05:30	SENT	1	\N	2026-12-26 14:40:28.126584+05:30	\N	2026-12-26 14:38:26.054234+05:30	2026-12-26 14:40:28.126584+05:30	test.staff@firstgear.local	2	\N
b3140fe8-a2a9-46bb-afbc-3c362b602aa3	IN_APP	LEARNER	Varun Naik	9860000050	learner.pune.50@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000054 is booked for Wed 30 Dec, 11:00 AM with Rajesh Kulkarni (SCOOTER-01).	NORMAL	LESSON	88994f71-b573-4740-a22c-09e7e5aecb0f	LESSON_BOOKED:88994f71-b573-4740-a22c-09e7e5aecb0f:1798608600:APP	2026-12-26 14:39:00.777555+05:30	SENT	1	\N	2026-12-26 14:40:28.156205+05:30	\N	2026-12-26 14:39:00.778854+05:30	2026-12-26 14:40:28.156205+05:30	test.staff@firstgear.local	2	\N
6767c8ac-1f50-4f65-9a22-471a59d136fe	IN_APP	LEARNER	Saanvi Gaikwad	9860000029	learner.pune.29@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000005 is booked for Tue 29 Dec, 9:00 AM with Rajesh Kulkarni (CAR-01).	NORMAL	LESSON	5f0d5853-6a41-4c2d-89bd-013457cd9bee	LESSON_BOOKED:5f0d5853-6a41-4c2d-89bd-013457cd9bee:1798515000:APP	2026-12-26 14:38:09.420545+05:30	SENT	1	\N	2026-12-26 14:38:27.923322+05:30	\N	2026-12-26 14:38:09.421553+05:30	2026-12-26 14:38:27.923322+05:30	test.staff@firstgear.local	2	\N
9c046b5e-b577-4553-992b-7cb22b155ebd	IN_APP	LEARNER	Sahil More	9860000027	learner.pune.27@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000009 is booked for Tue 29 Dec, 9:00 AM with Vikram Shinde (CAR-03).	NORMAL	LESSON	b293ed1e-506d-486e-81a2-94acce1d1b6c	LESSON_BOOKED:b293ed1e-506d-486e-81a2-94acce1d1b6c:1798515000:APP	2026-12-26 14:38:23.422982+05:30	SENT	1	\N	2026-12-26 14:38:27.938871+05:30	\N	2026-12-26 14:38:23.422982+05:30	2026-12-26 14:38:27.938871+05:30	test.staff@firstgear.local	2	\N
c348906b-ce8d-4e5b-8790-94d960360318	IN_APP	LEARNER	Aditi More	9860000057	learner.pune.57@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000068 is booked for Wed 30 Dec, 10:00 AM with Vikram Shinde (CAR-03).	NORMAL	LESSON	fb5bfdaf-62c9-4bf5-a8a9-c27aefe29cb4	LESSON_BOOKED:fb5bfdaf-62c9-4bf5-a8a9-c27aefe29cb4:1798605000:APP	2026-12-26 14:39:01.732421+05:30	SENT	1	\N	2026-12-26 14:41:28.212112+05:30	\N	2026-12-26 14:39:01.737457+05:30	2026-12-26 14:41:28.212112+05:30	test.staff@firstgear.local	2	\N
42817e2a-45bf-416e-9206-1ec8a5b14d40	IN_APP	LEARNER	Sakshi Patil	9860000045	learner.pune.45@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000044 is booked for Thu 31 Dec, 11:00 AM with Sanjay Patil (CAR-02).	NORMAL	LESSON	4e9b15f2-2d42-44d6-a489-f482c991a631	LESSON_BOOKED:4e9b15f2-2d42-44d6-a489-f482c991a631:1798695000:APP	2026-12-26 14:38:25.746326+05:30	SENT	1	\N	2026-12-26 14:40:28.106999+05:30	\N	2026-12-26 14:38:25.747364+05:30	2026-12-26 14:40:28.106999+05:30	test.staff@firstgear.local	2	\N
baebdacc-eaaa-4859-9ab1-74eadbec68d0	IN_APP	LEARNER	Akshay Joshi	9860000035	learner.pune.35@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000024 is booked for Thu 31 Dec, 11:00 AM with Sunita Deshmukh (CAR-01).	NORMAL	LESSON	fa11671c-0803-4db1-80a2-38202fd59dd7	LESSON_BOOKED:fa11671c-0803-4db1-80a2-38202fd59dd7:1798695000:APP	2026-12-26 14:38:24.501113+05:30	SENT	1	\N	2026-12-26 14:39:28.023371+05:30	\N	2026-12-26 14:38:24.502306+05:30	2026-12-26 14:39:28.023371+05:30	test.staff@firstgear.local	2	\N
16b549b2-1e8a-4684-a580-a31086315c29	IN_APP	LEARNER	Atharva Sawant	9860000040	learner.pune.40@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000034 is booked for Thu 31 Dec, 11:00 AM with Meenakshi Joshi (SCOOTER-02).	NORMAL	LESSON	ea191e94-78b2-49ef-bc98-098e66eb8ec4	LESSON_BOOKED:ea191e94-78b2-49ef-bc98-098e66eb8ec4:1798695000:APP	2026-12-26 14:38:25.113695+05:30	SENT	1	\N	2026-12-26 14:39:28.04578+05:30	\N	2026-12-26 14:38:25.114688+05:30	2026-12-26 14:39:28.04578+05:30	test.staff@firstgear.local	2	\N
25c62026-7193-4c29-8b95-5b7de0438a76	IN_APP	LEARNER	Pranav Chavan	9860000030	learner.pune.30@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000014 is booked for Thu 31 Dec, 11:00 AM with Rajesh Kulkarni (SCOOTER-01).	NORMAL	LESSON	159820dc-e208-466e-9c36-4918b330edcd	LESSON_BOOKED:159820dc-e208-466e-9c36-4918b330edcd:1798695000:APP	2026-12-26 14:38:23.797685+05:30	SENT	1	\N	2026-12-26 14:38:27.955761+05:30	\N	2026-12-26 14:38:23.798865+05:30	2026-12-26 14:38:27.955761+05:30	test.staff@firstgear.local	2	\N
52a6b1b6-8a4a-4f7c-9250-19b4fa00377d	IN_APP	LEARNER	Tejas Salunkhe	9860000052	learner.pune.52@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000058 is booked for Wed 30 Dec, 1:00 PM with Rajesh Kulkarni (CAR-01).	NORMAL	LESSON	8cd09760-5548-4701-aad4-aeb68bf9fc16	LESSON_BOOKED:8cd09760-5548-4701-aad4-aeb68bf9fc16:1798615800:APP	2026-12-26 14:39:01.048805+05:30	SENT	1	\N	2026-12-26 14:40:28.161978+05:30	\N	2026-12-26 14:39:01.048805+05:30	2026-12-26 14:40:28.161978+05:30	test.staff@firstgear.local	2	\N
5a5a2083-f43d-446a-91fe-d891d33bccac	IN_APP	LEARNER	Sneha Kale	9860000049	learner.pune.49@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000052 is booked for Wed 30 Dec, 10:00 AM with Rajesh Kulkarni (CAR-01).	NORMAL	LESSON	5eb1117b-61f1-4f57-847d-25849c4b1a08	LESSON_BOOKED:5eb1117b-61f1-4f57-847d-25849c4b1a08:1798605000:APP	2026-12-26 14:39:00.667792+05:30	SENT	1	\N	2026-12-26 14:40:28.1502+05:30	\N	2026-12-26 14:39:00.670628+05:30	2026-12-26 14:40:28.1502+05:30	test.staff@firstgear.local	2	\N
7b1507f8-b5f4-4d00-a6b0-3a3227460300	IN_APP	LEARNER	Shruti Sawant	9860000033	learner.pune.33@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000020 is booked for Thu 31 Dec, 9:00 AM with Sunita Deshmukh (CAR-02).	NORMAL	LESSON	b652e8ba-11d0-4a50-8187-4991dac8eaab	LESSON_BOOKED:b652e8ba-11d0-4a50-8187-4991dac8eaab:1798687800:APP	2026-12-26 14:38:24.222938+05:30	SENT	1	\N	2026-12-26 14:39:28.012913+05:30	\N	2026-12-26 14:38:24.222938+05:30	2026-12-26 14:39:28.012913+05:30	test.staff@firstgear.local	2	\N
567fae42-418d-4d14-af98-fa0da62a074a	IN_APP	LEARNER	Akshay Joshi	9860000035	learner.pune.35@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000023 is booked for Tue 29 Dec, 11:00 AM with Sunita Deshmukh (CAR-01).	NORMAL	LESSON	71b499e6-72be-4c21-a21a-1108d65de3e1	LESSON_BOOKED:71b499e6-72be-4c21-a21a-1108d65de3e1:1798522200:APP	2026-12-26 14:38:24.417572+05:30	SENT	1	\N	2026-12-26 14:39:28.020662+05:30	\N	2026-12-26 14:38:24.418817+05:30	2026-12-26 14:39:28.020662+05:30	test.staff@firstgear.local	2	\N
ea75c6b6-c3e2-4cf6-932b-14afe177d471	IN_APP	LEARNER	Nandini More	9860000036	learner.pune.36@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000025 is booked for Tue 29 Dec, 12:00 PM with Sunita Deshmukh (CAR-01).	NORMAL	LESSON	fc469060-98b3-421e-a87e-f639b4d4438b	LESSON_BOOKED:fc469060-98b3-421e-a87e-f639b4d4438b:1798525800:APP	2026-12-26 14:38:24.542792+05:30	SENT	1	\N	2026-12-26 14:39:28.026639+05:30	\N	2026-12-26 14:38:24.544072+05:30	2026-12-26 14:39:28.027202+05:30	test.staff@firstgear.local	2	\N
57490b8e-1259-4203-b9b2-b113459d306d	IN_APP	LEARNER	Aarav Kadam	9860000037	learner.pune.37@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000027 is booked for Tue 29 Dec, 8:00 AM with Vikram Shinde (CAR-03).	NORMAL	LESSON	ce42c06f-0d82-4b59-ade5-80e027089019	LESSON_BOOKED:ce42c06f-0d82-4b59-ade5-80e027089019:1798511400:APP	2026-12-26 14:38:24.676275+05:30	SENT	1	\N	2026-12-26 14:39:28.031576+05:30	\N	2026-12-26 14:38:24.676275+05:30	2026-12-26 14:39:28.031576+05:30	test.staff@firstgear.local	2	\N
9ba33722-13b3-438b-9949-14c8eb9c3636	IN_APP	LEARNER	Karan Sawant	9860000041	learner.pune.41@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000035 is booked for Tue 29 Dec, 12:00 PM with Meenakshi Joshi (SCOOTER-03).	NORMAL	LESSON	0050aa84-9ac1-4838-a0df-cfd46d67e590	LESSON_BOOKED:0050aa84-9ac1-4838-a0df-cfd46d67e590:1798525800:APP	2026-12-26 14:38:25.15997+05:30	SENT	1	\N	2026-12-26 14:39:28.04578+05:30	\N	2026-12-26 14:38:25.15997+05:30	2026-12-26 14:39:28.04578+05:30	test.staff@firstgear.local	2	\N
e68b55d1-b2b0-4550-99ce-6b0ba52f86f8	IN_APP	LEARNER	Pooja Patil	9860000044	learner.pune.44@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000041 is booked for Tue 29 Dec, 10:00 AM with Anjali Kale (CAR-05).	NORMAL	LESSON	8fd761a5-034c-46be-801e-65a37668390a	LESSON_BOOKED:8fd761a5-034c-46be-801e-65a37668390a:1798518600:APP	2026-12-26 14:38:25.572127+05:30	SENT	1	\N	2026-12-26 14:39:28.063257+05:30	\N	2026-12-26 14:38:25.573185+05:30	2026-12-26 14:39:28.063257+05:30	test.staff@firstgear.local	2	\N
fa67dece-fb6e-473a-bde6-1f57771c7c88	IN_APP	LEARNER	Pooja Patil	9860000044	learner.pune.44@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000042 is booked for Thu 31 Dec, 10:00 AM with Meenakshi Joshi (CAR-04).	NORMAL	LESSON	415cf0d9-8f37-43cb-bbfb-a4a0cfc6a7f6	LESSON_BOOKED:415cf0d9-8f37-43cb-bbfb-a4a0cfc6a7f6:1798691400:APP	2026-12-26 14:38:25.62479+05:30	SENT	1	\N	2026-12-26 14:39:28.063257+05:30	\N	2026-12-26 14:38:25.62579+05:30	2026-12-26 14:39:28.063257+05:30	test.staff@firstgear.local	2	\N
8dadad13-1e6a-4502-8aef-6a1bb4e436c4	IN_APP	LEARNER	Ananya Gaikwad	9860000047	learner.pune.47@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000048 is booked for Thu 31 Dec, 8:00 AM with Sanjay Patil (CAR-05).	NORMAL	LESSON	377efdbd-c401-4eb8-88c2-fa502253c595	LESSON_BOOKED:377efdbd-c401-4eb8-88c2-fa502253c595:1798684200:APP	2026-12-26 14:38:25.985531+05:30	SENT	1	\N	2026-12-26 14:40:28.122089+05:30	\N	2026-12-26 14:38:25.985531+05:30	2026-12-26 14:40:28.122089+05:30	test.staff@firstgear.local	2	\N
d58bd69a-6493-42b4-9f89-7ca19c73aad8	IN_APP	LEARNER	Tejas Bhosale	9860000032	learner.pune.32@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000018 is booked for Thu 31 Dec, 8:00 AM with Sunita Deshmukh (CAR-02).	NORMAL	LESSON	8ce63b26-a365-4ac0-990c-5d940a2d75da	LESSON_BOOKED:8ce63b26-a365-4ac0-990c-5d940a2d75da:1798684200:APP	2026-12-26 14:38:24.065859+05:30	SENT	1	\N	2026-12-26 14:39:28.004826+05:30	\N	2026-12-26 14:38:24.065859+05:30	2026-12-26 14:39:28.004826+05:30	test.staff@firstgear.local	2	\N
32f6c586-dc50-43a5-8bf7-fc7d8e88be3d	IN_APP	LEARNER	Karan Kadam	9860000054	learner.pune.54@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000061 is booked for Mon 28 Dec, 11:00 AM with Vikram Shinde (CAR-04).	NORMAL	LESSON	73b35748-3dd2-4857-b80a-8089f7b13e15	LESSON_BOOKED:73b35748-3dd2-4857-b80a-8089f7b13e15:1798435800:APP	2026-12-26 14:39:01.250507+05:30	SENT	1	\N	2026-12-26 14:40:28.172606+05:30	\N	2026-12-26 14:39:01.251608+05:30	2026-12-26 14:40:28.172606+05:30	test.staff@firstgear.local	2	\N
5b744328-a39f-4dee-aabc-cea4f323a836	IN_APP	LEARNER	Pranav Kale	9860000046	learner.pune.46@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000045 is booked for Tue 29 Dec, 12:00 PM with Vikram Shinde (CAR-02).	NORMAL	LESSON	db686c56-50d7-4fc7-8684-45ce9c629e65	LESSON_BOOKED:db686c56-50d7-4fc7-8684-45ce9c629e65:1798525800:APP	2026-12-26 14:38:25.806814+05:30	SENT	1	\N	2026-12-26 14:40:28.110278+05:30	\N	2026-12-26 14:38:25.807814+05:30	2026-12-26 14:40:28.110891+05:30	test.staff@firstgear.local	2	\N
bafe0a8d-cdae-475b-8663-2be65bc6f090	IN_APP	LEARNER	Sahil Kulkarni	9860000028	learner.pune.28@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000012 is booked for Thu 31 Dec, 10:00 AM with Rajesh Kulkarni (CAR-01).	NORMAL	LESSON	100b0bb0-f318-43f7-8f83-cffea832913c	LESSON_BOOKED:100b0bb0-f318-43f7-8f83-cffea832913c:1798691400:APP	2026-12-26 14:38:23.666974+05:30	SENT	1	\N	2026-12-26 14:38:27.95044+05:30	\N	2026-12-26 14:38:23.666974+05:30	2026-12-26 14:38:27.95044+05:30	test.staff@firstgear.local	2	\N
966c2138-8dc5-404a-88bd-8af9b198467a	IN_APP	LEARNER	Pranav Kale	9860000046	learner.pune.46@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000046 is booked for Thu 31 Dec, 12:00 PM with Vikram Shinde (CAR-02).	NORMAL	LESSON	162837a5-da1d-4870-b355-90ffc60bea29	LESSON_BOOKED:162837a5-da1d-4870-b355-90ffc60bea29:1798698600:APP	2026-12-26 14:38:25.867241+05:30	SENT	1	\N	2026-12-26 14:40:28.117742+05:30	\N	2026-12-26 14:38:25.868243+05:30	2026-12-26 14:40:28.117742+05:30	test.staff@firstgear.local	2	\N
ed0a3391-b35d-4c47-993f-cc9deeee8f45	IN_APP	LEARNER	Ananya Rane	9860000031	learner.pune.31@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000016 is booked for Thu 31 Dec, 12:00 PM with Rajesh Kulkarni (SCOOTER-01).	NORMAL	LESSON	6f591958-bb26-4429-b736-ae3c59189a7a	LESSON_BOOKED:6f591958-bb26-4429-b736-ae3c59189a7a:1798698600:APP	2026-12-26 14:38:23.92398+05:30	SENT	1	\N	2026-12-26 14:38:27.959576+05:30	\N	2026-12-26 14:38:23.924531+05:30	2026-12-26 14:38:27.959576+05:30	test.staff@firstgear.local	2	\N
f7802917-70c8-4da3-8fb0-80464140581c	IN_APP	LEARNER	Nandini More	9860000036	learner.pune.36@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000026 is booked for Thu 31 Dec, 12:00 PM with Sunita Deshmukh (CAR-01).	NORMAL	LESSON	8a610881-3c02-4678-bba6-82eeadc35b31	LESSON_BOOKED:8a610881-3c02-4678-bba6-82eeadc35b31:1798698600:APP	2026-12-26 14:38:24.610167+05:30	SENT	1	\N	2026-12-26 14:39:28.029376+05:30	\N	2026-12-26 14:38:24.611167+05:30	2026-12-26 14:39:28.029376+05:30	test.staff@firstgear.local	2	\N
e53b0be8-71a7-4d4f-9fbe-53c1d4fd43b3	IN_APP	LEARNER	Karan Sawant	9860000041	learner.pune.41@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000036 is booked for Thu 31 Dec, 12:00 PM with Meenakshi Joshi (SCOOTER-02).	NORMAL	LESSON	89ded4c7-8395-4e3c-8f4a-dfd57a474486	LESSON_BOOKED:89ded4c7-8395-4e3c-8f4a-dfd57a474486:1798698600:APP	2026-12-26 14:38:25.223581+05:30	SENT	1	\N	2026-12-26 14:39:28.053058+05:30	\N	2026-12-26 14:38:25.224395+05:30	2026-12-26 14:39:28.053058+05:30	test.staff@firstgear.local	2	\N
923b63cf-d569-447d-b38c-655240942aaf	IN_APP	LEARNER	Sneha Kale	9860000049	learner.pune.49@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000051 is booked for Mon 28 Dec, 10:00 AM with Rajesh Kulkarni (CAR-01).	NORMAL	LESSON	374148ee-0f76-4330-b6c8-68581f4a995a	LESSON_BOOKED:374148ee-0f76-4330-b6c8-68581f4a995a:1798432200:APP	2026-12-26 14:39:00.609081+05:30	SENT	1	\N	2026-12-26 14:40:28.14912+05:30	\N	2026-12-26 14:39:00.610085+05:30	2026-12-26 14:40:28.14912+05:30	test.staff@firstgear.local	2	\N
9032348f-6412-4378-8b78-e8ae4c95452b	IN_APP	LEARNER	Aniket Deshmukh	9860000056	learner.pune.56@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000065 is booked for Mon 28 Dec, 1:00 PM with Sunita Deshmukh (CAR-02).	NORMAL	LESSON	6eeec939-9218-4caa-85ad-130f0b93fdc9	LESSON_BOOKED:6eeec939-9218-4caa-85ad-130f0b93fdc9:1798443000:APP	2026-12-26 14:39:01.528796+05:30	SENT	1	\N	2026-12-26 14:41:28.193434+05:30	\N	2026-12-26 14:39:01.529815+05:30	2026-12-26 14:41:28.193434+05:30	test.staff@firstgear.local	2	\N
5fe56b52-25be-4d4a-9539-a770abfb3555	IN_APP	LEARNER	Yash Gokhale	9860000048	learner.pune.48@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000050 is booked for Thu 31 Dec, 9:00 AM with Sanjay Patil (CAR-05).	NORMAL	LESSON	faac2eab-1c96-4c46-aa00-3401b0110c38	LESSON_BOOKED:faac2eab-1c96-4c46-aa00-3401b0110c38:1798687800:APP	2026-12-26 14:38:26.115721+05:30	SENT	1	\N	2026-12-26 14:40:28.129285+05:30	\N	2026-12-26 14:38:26.115721+05:30	2026-12-26 14:40:28.12981+05:30	test.staff@firstgear.local	2	\N
1b35b33e-9f79-4502-ba8f-90f6ccb0c0f4	IN_APP	LEARNER	Kavya Bhosale	9860000051	learner.pune.51@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000055 is booked for Mon 28 Dec, 12:00 PM with Rajesh Kulkarni (SCOOTER-01).	NORMAL	LESSON	0c33a172-0d47-4f69-8a0c-e25dd8ef9b76	LESSON_BOOKED:0c33a172-0d47-4f69-8a0c-e25dd8ef9b76:1798439400:APP	2026-12-26 14:39:00.840241+05:30	SENT	1	\N	2026-12-26 14:40:28.156205+05:30	\N	2026-12-26 14:39:00.840558+05:30	2026-12-26 14:40:28.156205+05:30	test.staff@firstgear.local	2	\N
89324f99-22e3-4b26-ab2c-dcf782ffb43e	IN_APP	LEARNER	Pooja Pawar	9860000038	learner.pune.38@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000030 is booked for Thu 31 Dec, 9:00 AM with Meenakshi Joshi (CAR-03).	NORMAL	LESSON	4958b64e-beec-4b37-a540-fc66fe419b7d	LESSON_BOOKED:4958b64e-beec-4b37-a540-fc66fe419b7d:1798687800:APP	2026-12-26 14:38:24.848748+05:30	SENT	1	\N	2026-12-26 14:39:28.037192+05:30	\N	2026-12-26 14:38:24.848748+05:30	2026-12-26 14:39:28.037192+05:30	test.staff@firstgear.local	2	\N
33501b22-7cab-48e9-b479-f627366d483c	IN_APP	LEARNER	Diya Kale	9860000043	learner.pune.43@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000040 is booked for Thu 31 Dec, 9:00 AM with Vikram Shinde (CAR-04).	NORMAL	LESSON	69704785-4d41-48d6-a146-bd2384761dd5	LESSON_BOOKED:69704785-4d41-48d6-a146-bd2384761dd5:1798687800:APP	2026-12-26 14:38:25.52729+05:30	SENT	1	\N	2026-12-26 14:39:28.061738+05:30	\N	2026-12-26 14:38:25.52729+05:30	2026-12-26 14:39:28.061738+05:30	test.staff@firstgear.local	2	\N
89a0ef0f-15cc-4927-afca-99e6ebd6b668	IN_APP	LEARNER	Karan Kadam	9860000054	learner.pune.54@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000062 is booked for Wed 30 Dec, 11:00 AM with Sunita Deshmukh (CAR-02).	NORMAL	LESSON	078e409e-7aef-43ea-bb75-59aae5f9ec26	LESSON_BOOKED:078e409e-7aef-43ea-bb75-59aae5f9ec26:1798608600:APP	2026-12-26 14:39:01.315516+05:30	SENT	1	\N	2026-12-26 14:41:28.187145+05:30	\N	2026-12-26 14:39:01.316516+05:30	2026-12-26 14:41:28.187145+05:30	test.staff@firstgear.local	2	\N
c802564d-ae28-4d48-95b9-05dce5ffe14b	IN_APP	LEARNER	Sakshi Patil	9860000045	learner.pune.45@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000043 is booked for Tue 29 Dec, 11:00 AM with Vikram Shinde (CAR-02).	NORMAL	LESSON	b582a759-3e0e-4440-894f-53dd7142a7d7	LESSON_BOOKED:b582a759-3e0e-4440-894f-53dd7142a7d7:1798522200:APP	2026-12-26 14:38:25.685527+05:30	SENT	1	\N	2026-12-26 14:40:28.103488+05:30	\N	2026-12-26 14:38:25.686527+05:30	2026-12-26 14:40:28.103488+05:30	test.staff@firstgear.local	2	\N
20e5c960-e667-4fc5-b2a7-41c30c5626f2	IN_APP	LEARNER	Atharva Sawant	9860000040	learner.pune.40@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000033 is booked for Tue 29 Dec, 11:00 AM with Meenakshi Joshi (SCOOTER-03).	NORMAL	LESSON	c1e20f3e-9f6d-4df9-ada3-f92b1b867a83	LESSON_BOOKED:c1e20f3e-9f6d-4df9-ada3-f92b1b867a83:1798522200:APP	2026-12-26 14:38:25.056159+05:30	SENT	1	\N	2026-12-26 14:39:28.04578+05:30	\N	2026-12-26 14:38:25.057468+05:30	2026-12-26 14:39:28.04578+05:30	test.staff@firstgear.local	2	\N
706cdf46-7e17-4bf5-8f90-b2b80f272783	IN_APP	LEARNER	Ananya Gaikwad	9860000047	learner.pune.47@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000047 is booked for Tue 29 Dec, 8:00 AM with Sanjay Patil (CAR-05).	NORMAL	LESSON	988cf61f-c74d-4995-a1c1-78696a8cb4e4	LESSON_BOOKED:988cf61f-c74d-4995-a1c1-78696a8cb4e4:1798511400:APP	2026-12-26 14:38:25.925931+05:30	SENT	1	\N	2026-12-26 14:40:28.120419+05:30	\N	2026-12-26 14:38:25.926902+05:30	2026-12-26 14:40:28.120419+05:30	test.staff@firstgear.local	2	\N
cff0c42a-2b67-442a-9234-9ea5cd2a99fe	IN_APP	LEARNER	Pooja Kadam	9860000025	learner.pune.25@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000006 is booked for Tue 29 Dec, 9:00 AM with Sunita Deshmukh (CAR-02).	NORMAL	LESSON	de926689-73c3-49c3-a8fe-96755623d462	LESSON_BOOKED:de926689-73c3-49c3-a8fe-96755623d462:1798515000:APP	2026-12-26 14:38:09.530416+05:30	SENT	1	\N	2026-12-26 14:38:27.927591+05:30	\N	2026-12-26 14:38:09.530416+05:30	2026-12-26 14:38:27.927591+05:30	test.staff@firstgear.local	2	\N
0f6bbdff-a00d-4d8d-b651-aa5cc06b3fb3	IN_APP	LEARNER	Varun Naik	9860000050	learner.pune.50@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000053 is booked for Mon 28 Dec, 11:00 AM with Deepa Gokhale (SCOOTER-01).	NORMAL	LESSON	25d2786c-30dc-49a3-9637-51caf074f365	LESSON_BOOKED:25d2786c-30dc-49a3-9637-51caf074f365:1798435800:APP	2026-12-26 14:39:00.722626+05:30	SENT	1	\N	2026-12-26 14:40:28.153216+05:30	\N	2026-12-26 14:39:00.722626+05:30	2026-12-26 14:40:28.153216+05:30	test.staff@firstgear.local	2	\N
3662ee5b-c0eb-4a56-bd55-a01d1fe76f6c	IN_APP	LEARNER	Saanvi Thorat	9860000055	learner.pune.55@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000063 is booked for Mon 28 Dec, 12:00 PM with Vikram Shinde (CAR-01).	NORMAL	LESSON	135c1eaa-903f-4631-b978-3e5ea58ceea7	LESSON_BOOKED:135c1eaa-903f-4631-b978-3e5ea58ceea7:1798439400:APP	2026-12-26 14:39:01.381391+05:30	SENT	1	\N	2026-12-26 14:41:28.193434+05:30	\N	2026-12-26 14:39:01.38239+05:30	2026-12-26 14:41:28.193434+05:30	test.staff@firstgear.local	2	\N
bfe45153-af39-4cf3-932c-c77f9c3dad58	IN_APP	LEARNER	Yash More	9860000026	learner.pune.26@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000007 is booked for Tue 29 Dec, 8:00 AM with Rajesh Kulkarni (CAR-01).	NORMAL	LESSON	7cac725d-5cf7-41c2-8945-25d9e53b7387	LESSON_BOOKED:7cac725d-5cf7-41c2-8945-25d9e53b7387:1798511400:APP	2026-12-26 14:38:23.249105+05:30	SENT	1	\N	2026-12-26 14:38:27.930794+05:30	\N	2026-12-26 14:38:23.249105+05:30	2026-12-26 14:38:27.930794+05:30	test.staff@firstgear.local	2	\N
eaa888c1-3121-477e-a503-c85789dfff82	IN_APP	LEARNER	Yash More	9860000026	learner.pune.26@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000008 is booked for Thu 31 Dec, 8:00 AM with Rajesh Kulkarni (CAR-01).	NORMAL	LESSON	1e852e31-d54f-4298-98fe-93e227ab8d4b	LESSON_BOOKED:1e852e31-d54f-4298-98fe-93e227ab8d4b:1798684200:APP	2026-12-26 14:38:23.333683+05:30	SENT	1	\N	2026-12-26 14:38:27.937359+05:30	\N	2026-12-26 14:38:23.339948+05:30	2026-12-26 14:38:27.937359+05:30	test.staff@firstgear.local	2	\N
905d608b-240f-4540-8d84-50c7b13c8f92	IN_APP	LEARNER	Sahil More	9860000027	learner.pune.27@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000010 is booked for Thu 31 Dec, 9:00 AM with Rajesh Kulkarni (CAR-01).	NORMAL	LESSON	912edb9a-cc79-4613-95f8-15a31a64baa3	LESSON_BOOKED:912edb9a-cc79-4613-95f8-15a31a64baa3:1798687800:APP	2026-12-26 14:38:23.496352+05:30	SENT	1	\N	2026-12-26 14:38:27.938871+05:30	\N	2026-12-26 14:38:23.497348+05:30	2026-12-26 14:38:27.938871+05:30	test.staff@firstgear.local	2	\N
3324313e-54c1-4b56-92d5-0785dbea8540	IN_APP	LEARNER	Pranav Chavan	9860000030	learner.pune.30@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000013 is booked for Tue 29 Dec, 11:00 AM with Rajesh Kulkarni (SCOOTER-02).	NORMAL	LESSON	c37060b6-8e68-4e47-8e26-b733646e9dbc	LESSON_BOOKED:c37060b6-8e68-4e47-8e26-b733646e9dbc:1798522200:APP	2026-12-26 14:38:23.72953+05:30	SENT	1	\N	2026-12-26 14:38:27.952761+05:30	\N	2026-12-26 14:38:23.72953+05:30	2026-12-26 14:38:27.952761+05:30	test.staff@firstgear.local	2	\N
49c9344f-6b72-436d-a88f-dfed96883e26	IN_APP	LEARNER	Ananya Rane	9860000031	learner.pune.31@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000015 is booked for Tue 29 Dec, 12:00 PM with Rajesh Kulkarni (SCOOTER-02).	NORMAL	LESSON	20594512-6d74-4eed-b957-59596cea160a	LESSON_BOOKED:20594512-6d74-4eed-b957-59596cea160a:1798525800:APP	2026-12-26 14:38:23.845349+05:30	SENT	1	\N	2026-12-26 14:38:27.957569+05:30	\N	2026-12-26 14:38:23.847258+05:30	2026-12-26 14:38:27.957569+05:30	test.staff@firstgear.local	2	\N
6b144467-3bed-47ae-aa5c-825b26d21767	IN_APP	LEARNER	Tejas Bhosale	9860000032	learner.pune.32@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000017 is booked for Tue 29 Dec, 8:00 AM with Sunita Deshmukh (CAR-02).	NORMAL	LESSON	bca7b461-b921-4e7b-8fed-84502d9e31bb	LESSON_BOOKED:bca7b461-b921-4e7b-8fed-84502d9e31bb:1798511400:APP	2026-12-26 14:38:24.001628+05:30	SENT	1	\N	2026-12-26 14:38:27.959576+05:30	\N	2026-12-26 14:38:24.002624+05:30	2026-12-26 14:38:27.959576+05:30	test.staff@firstgear.local	2	\N
b3987138-d390-403c-999f-034cdbd0e9d5	IN_APP	LEARNER	Aditi More	9860000057	learner.pune.57@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000067 is booked for Mon 28 Dec, 10:00 AM with Vikram Shinde (CAR-03).	NORMAL	LESSON	c09ba533-1d58-4386-a591-777e2c72b720	LESSON_BOOKED:c09ba533-1d58-4386-a591-777e2c72b720:1798432200:APP	2026-12-26 14:39:01.670393+05:30	SENT	1	\N	2026-12-26 14:41:28.211016+05:30	\N	2026-12-26 14:39:01.670393+05:30	2026-12-26 14:41:28.211016+05:30	test.staff@firstgear.local	2	\N
dad6547c-8b5c-4132-bea0-4697489b721f	IN_APP	LEARNER	Tejas Salunkhe	9860000052	learner.pune.52@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000057 is booked for Mon 28 Dec, 1:00 PM with Rajesh Kulkarni (CAR-01).	NORMAL	LESSON	a3f73ce4-5470-4372-9d1e-d80ee0cbf823	LESSON_BOOKED:a3f73ce4-5470-4372-9d1e-d80ee0cbf823:1798443000:APP	2026-12-26 14:39:00.975746+05:30	SENT	1	\N	2026-12-26 14:40:28.161978+05:30	\N	2026-12-26 14:39:00.976746+05:30	2026-12-26 14:40:28.161978+05:30	test.staff@firstgear.local	2	\N
b905d3d0-63d1-4890-bc42-4a3f08d3d643	IN_APP	LEARNER	Tanvi Deshmukh	9860000053	learner.pune.53@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000060 is booked for Wed 30 Dec, 10:00 AM with Sunita Deshmukh (CAR-02).	NORMAL	LESSON	87203e5c-bb8a-40b5-b1fa-e087257774e8	LESSON_BOOKED:87203e5c-bb8a-40b5-b1fa-e087257774e8:1798605000:APP	2026-12-26 14:39:01.192093+05:30	SENT	1	\N	2026-12-26 14:40:28.166662+05:30	\N	2026-12-26 14:39:01.194094+05:30	2026-12-26 14:40:28.166662+05:30	test.staff@firstgear.local	2	\N
b52a657c-83eb-4ec5-8cb7-d8e579fa49bc	IN_APP	LEARNER	Saanvi Thorat	9860000055	learner.pune.55@demo.firstgear.test	LESSON_BOOKED	Lesson booked	Your lesson LSN-2026-000064 is booked for Wed 30 Dec, 12:00 PM with Sunita Deshmukh (CAR-01).	NORMAL	LESSON	9bb0ab06-88fe-4316-9606-0077849f9d03	LESSON_BOOKED:9bb0ab06-88fe-4316-9606-0077849f9d03:1798612200:APP	2026-12-26 14:39:01.452613+05:30	SENT	1	\N	2026-12-26 14:41:28.193434+05:30	\N	2026-12-26 14:39:01.454943+05:30	2026-12-26 14:41:28.193434+05:30	test.staff@firstgear.local	2	\N
\.


--
-- Data for Name: setting; Type: TABLE DATA; Schema: common; Owner: -
--

COPY common.setting (id, setting_key, setting_value, description, created_at, updated_at, created_by_email, version) FROM stdin;
1cc365bf-7166-4812-854e-e4e13001f622	open_time	06:00	Daily school opening time (Asia/Kolkata, HH:mm)	2026-12-26 14:13:51.097942+05:30	2026-12-26 14:13:51.097942+05:30	\N	0
160793d9-14b2-47e1-a32c-83e3d8d977a8	close_time	20:00	Daily school closing time (Asia/Kolkata, HH:mm)	2026-12-26 14:13:51.097942+05:30	2026-12-26 14:13:51.097942+05:30	\N	0
eb9ea8a2-da0b-4886-bd74-c4325bb08fbb	late_cancel_hours	3	Hours before lesson start within which cancellation counts as late	2026-12-26 14:13:51.097942+05:30	2026-12-26 14:13:51.097942+05:30	\N	0
587f37bc-88e1-46c6-9d70-c806c132da17	ll_wait_days	30	Minimum days after learner licence issue before driving test eligibility	2026-12-26 14:13:51.097942+05:30	2026-12-26 14:13:51.097942+05:30	\N	0
1046f474-0eea-4b0f-8d9d-5df2599ebcf5	ll_valid_months	6	Validity period of a learner licence in months	2026-12-26 14:13:51.097942+05:30	2026-12-26 14:13:51.097942+05:30	\N	0
41c12c82-eedb-49be-bfce-1c8ec56fae5e	extra_lesson_price	450	Default charge for an extra driving lesson (INR)	2026-12-26 14:13:51.097942+05:30	2026-12-26 14:13:51.097942+05:30	\N	0
8189b94c-a015-4f52-b64f-3cc6f77d2411	slot_step_minutes	15	Booking grid granularity in minutes	2026-12-26 14:13:51.097942+05:30	2026-12-26 14:13:51.097942+05:30	\N	0
015b10aa-eae3-41a0-8bfe-22dc7d67ec59	pickup_buffer_before_min	15	Travel buffer before a lesson when pick-up is required (minutes)	2026-12-26 14:13:51.097942+05:30	2026-12-26 14:13:51.097942+05:30	\N	0
6038109e-023b-4b28-8228-ad64d9ada6f2	pickup_buffer_after_min	0	Travel buffer after a lesson when pick-up is required (minutes)	2026-12-26 14:13:51.097942+05:30	2026-12-26 14:13:51.097942+05:30	\N	0
3ad4dbc0-417a-4ee1-a619-83250eae253b	trial_fee	0	Fee charged for a trial lesson (INR)	2026-12-26 14:13:51.097942+05:30	2026-12-26 14:13:51.097942+05:30	\N	0
cb5a3de9-f698-4bd2-9ca2-b820c91ad2f0	ll_check_mode	WARN	Learner licence check when booking driving lesson: OFF, WARN, or BLOCK	2026-12-26 14:13:51.097942+05:30	2026-12-26 14:13:51.097942+05:30	\N	0
38f843dc-bc08-41cc-81a3-05e63f132cac	gst_rate_percent	18	GST rate percentage (accountant to confirm)	2026-12-26 14:13:51.097942+05:30	2026-12-26 14:13:51.097942+05:30	\N	0
76b26fac-5888-4dc2-bc94-8ce36d97a65c	price_includes_gst	true	Whether listed course prices include GST (accountant to confirm)	2026-12-26 14:13:51.097942+05:30	2026-12-26 14:13:51.097942+05:30	\N	0
6c5fb2a9-7511-45f3-a899-aaa7facade28	retest_gap_days	7	Minimum gap before suggesting a driving retest date (confirm with RTO)	2026-12-26 14:13:51.097942+05:30	2026-12-26 14:13:51.097942+05:30	\N	0
60a7aa19-78d5-4929-aeda-626188976046	mock_question_count	15	Number of questions in a mock learner licence test	2026-12-26 14:13:51.097942+05:30	2026-12-26 14:13:51.097942+05:30	\N	0
786e17f7-d43c-44f9-a5ef-a1114f73be89	mock_pass_percent	60	Minimum percentage required to pass a mock test	2026-12-26 14:13:51.097942+05:30	2026-12-26 14:13:51.097942+05:30	\N	0
53e1b49a-2565-4401-872c-d8f96f124bbf	mock_ready_percent	80	Average/threshold percentage required for mock readiness	2026-12-26 14:13:51.097942+05:30	2026-12-26 14:13:51.097942+05:30	\N	0
72e3e051-93bf-4b1b-a095-7885e27677e9	mock_ready_attempts	3	Number of passing mock attempts required for mock readiness	2026-12-26 14:13:51.097942+05:30	2026-12-26 14:13:51.097942+05:30	\N	0
f3c52fcd-74a8-4687-b61a-1af345393976	school_name		Registered driving school name (printed on GST bills and forms)	2026-12-26 14:13:51.097942+05:30	2026-12-26 14:13:51.097942+05:30	\N	0
426a2858-9218-45f9-92c7-7bf572c1bccf	school_address		Registered driving school address	2026-12-26 14:13:51.097942+05:30	2026-12-26 14:13:51.097942+05:30	\N	0
d7c41934-f259-415b-9e8a-88d725501f15	school_gstin		School GSTIN number	2026-12-26 14:13:51.097942+05:30	2026-12-26 14:13:51.097942+05:30	\N	0
e9ef81dd-666a-419d-8c01-6cd73bc18bdd	breakdown_alert_phone		Phone number notified urgently when a vehicle breaks down	2026-12-26 14:13:51.097942+05:30	2026-12-26 14:13:51.097942+05:30	\N	0
4f6e38b4-5819-4dbc-8200-3606e33231e6	breakdown_alert_email		Email address notified urgently when a vehicle breaks down	2026-12-26 14:13:51.097942+05:30	2026-12-26 14:13:51.097942+05:30	\N	0
e1d95d04-fee7-4341-ba8b-610d0a1e4012	car_lesson_minutes	45	Default car lesson length in minutes (used for trial lessons)	2026-12-26 14:13:51.575789+05:30	2026-12-26 14:13:51.575789+05:30	\N	0
1e43c49d-4df3-41ba-b2bd-fc39471b29f3	scooter_lesson_minutes	30	Default scooter lesson length in minutes (used for trial lessons)	2026-12-26 14:13:51.575789+05:30	2026-12-26 14:13:51.575789+05:30	\N	0
d6d76215-24fd-447a-a5c3-209ddaf3aacb	booking_days_ahead	14	How many days ahead a learner can book online	2026-12-26 14:13:51.575789+05:30	2026-12-26 14:13:51.575789+05:30	\N	0
19afe969-ee6d-45a1-a691-4cfd6b1a75e5	booking_min_notice_minutes	60	Minimum notice in minutes for a learner to book online	2026-12-26 14:13:51.575789+05:30	2026-12-26 14:13:51.575789+05:30	\N	0
a31204d6-7715-49ed-ab42-32e3df68f366	max_lessons_per_day	1	Maximum lessons a learner may book per day online	2026-12-26 14:13:51.575789+05:30	2026-12-26 14:13:51.575789+05:30	\N	0
049e441a-3d06-469b-9c71-f26cb3140110	max_open_bookings	6	Maximum open future lessons a learner may hold online	2026-12-26 14:13:51.575789+05:30	2026-12-26 14:13:51.575789+05:30	\N	0
349267fb-2763-4a1d-a9e6-3c7b25d80958	closed_dates		Comma-separated school holiday dates (YYYY-MM-DD)	2026-12-26 14:13:51.575789+05:30	2026-12-26 14:13:51.575789+05:30	\N	0
52dd6cfe-f692-4509-9af2-db3d45468c1f	test_car_hold_minutes	60	Minutes a test-day car stays held at the RTO after test time	2026-12-26 14:13:51.575789+05:30	2026-12-26 14:13:51.575789+05:30	\N	0
b3bb28ff-e805-4894-95bd-7100a87819cc	test_car_travel_minutes	30	Travel buffer in minutes to and from the RTO for test-day car	2026-12-26 14:13:51.575789+05:30	2026-12-26 14:13:51.575789+05:30	\N	0
47e1f5a3-2404-4045-a260-971153e61e67	no_show_wait_minutes	10	Minutes to wait after lesson start before marking no-show	2026-12-26 14:13:51.575789+05:30	2026-12-26 14:13:51.575789+05:30	\N	0
9d6308d5-77e0-449b-8cfa-971f64449f46	booking_call_mode	ONLINE_ONLY	When to create booking confirmation calls: OFF, ONLINE_ONLY, ALL	2026-12-26 14:13:51.575789+05:30	2026-12-26 14:13:51.575789+05:30	\N	0
fd5b85c8-32f2-413a-925e-b1aa9112da01	next_day_call_mode	NOT_CONFIRMED	When to create next-day calls: OFF, NOT_CONFIRMED, ALL	2026-12-26 14:13:51.575789+05:30	2026-12-26 14:13:51.575789+05:30	\N	0
9a264ede-d8fe-487e-8197-19cb34fa313a	booking_call_due_minutes	120	Target minutes to make a booking confirmation call	2026-12-26 14:13:51.575789+05:30	2026-12-26 14:13:51.575789+05:30	\N	0
cdb4befd-6131-4d3b-abdd-91156f7d7909	next_day_call_time	11:00	Time (IST) when next-day unconfirmed lessons join the call list	2026-12-26 14:13:51.575789+05:30	2026-12-26 14:13:51.575789+05:30	\N	0
eb6e1896-ef77-41e6-b566-cea20bc0c74d	call_from_time	09:00	Earliest IST time for normal operator calls	2026-12-26 14:13:51.575789+05:30	2026-12-26 14:13:51.575789+05:30	\N	0
73315af4-b3a1-418a-bc84-ec0e3328aa75	call_to_time	19:30	Latest IST time for normal operator calls	2026-12-26 14:13:51.575789+05:30	2026-12-26 14:13:51.575789+05:30	\N	0
f0c80a5c-c60b-42a4-a51f-f254944fd059	call_max_attempts	3	Maximum unanswered call attempts before marking NOT_REACHED	2026-12-26 14:13:51.575789+05:30	2026-12-26 14:13:51.575789+05:30	\N	0
662dd69d-26ee-4395-9420-5fec37d8b1ac	call_retry_minutes	60	Minutes to wait before retrying an unanswered call	2026-12-26 14:13:51.575789+05:30	2026-12-26 14:13:51.575789+05:30	\N	0
678b355d-147f-44c0-ad03-ecd55ea82f65	unconfirmed_reminder_time	18:00	Time (IST) to send automatic reminder for unconfirmed tomorrow lessons	2026-12-26 14:13:51.575789+05:30	2026-12-26 14:13:51.575789+05:30	\N	0
804b2027-a30a-40ce-b406-e4f9b1605be7	mock_time_limit_minutes	15	Time limit for one mock learner licence test (minutes)	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	\N	0
3955de26-f07f-415e-ad4f-b0508685e572	simulator_minutes	30	Default duration of a simulator session (minutes)	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	\N	0
ee70a785-d526-411c-a2a2-13223c097b3c	note_edit_hours	48	Hours after lesson completion during which the instructor can edit the note	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	\N	0
\.


--
-- Data for Name: stored_file; Type: TABLE DATA; Schema: common; Owner: -
--

COPY common.stored_file (id, file_path, category, file_name, mime_type, expected_size_bytes, actual_size_bytes, uploaded_by_email, uploaded_at, used_by, used_at, status, created_at, updated_at, created_by_email, version) FROM stdin;
623f4aab-21b2-4945-b60a-852463c66bb1	learner-docs/02eb60ff-a20b-4e65-ab9d-f4c57d2af881.png	learner-docs	photo.png	image/png	70	70	test.staff@firstgear.local	2026-12-26 14:25:40.069834+05:30	c1c031dc-1761-434e-b8bf-2d733ff64bc1	2026-12-26 14:25:40.158642+05:30	CLAIMED	2026-12-26 14:25:40.048963+05:30	2026-12-26 14:25:40.160297+05:30	test.staff@firstgear.local	2
7a369dce-4d87-48a5-9251-73bb89c0e625	learner-docs/8a31a484-7377-4510-91ef-f1eb75711108.pdf	learner-docs	id.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:25:40.099947+05:30	c1c031dc-1761-434e-b8bf-2d733ff64bc1	2026-12-26 14:25:40.230114+05:30	CLAIMED	2026-12-26 14:25:40.083784+05:30	2026-12-26 14:25:40.230114+05:30	test.staff@firstgear.local	2
9703a42a-9948-4abc-9c52-7618deb1ecf8	learner-docs/886593e3-f7f4-4b01-b325-d0ce0df3325b.pdf	learner-docs	addr.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:25:40.118551+05:30	c1c031dc-1761-434e-b8bf-2d733ff64bc1	2026-12-26 14:25:40.254506+05:30	CLAIMED	2026-12-26 14:25:40.104624+05:30	2026-12-26 14:25:40.261717+05:30	test.staff@firstgear.local	2
d1255707-50d5-45a4-9f90-fd73d77fb792	learner-docs/ecdf5324-4436-498e-a2bb-871e86feffc4.pdf	learner-docs	age.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:25:40.132467+05:30	c1c031dc-1761-434e-b8bf-2d733ff64bc1	2026-12-26 14:25:40.308847+05:30	CLAIMED	2026-12-26 14:25:40.125493+05:30	2026-12-26 14:25:40.308847+05:30	test.staff@firstgear.local	2
ea5f9b2e-3f84-41e9-b92e-4350b4655c5b	signatures/c1d40c02-79a3-4e55-931e-776a70bc5b55.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:25:40.470998+05:30	\N	\N	INTERNAL	2026-12-26 14:25:40.471999+05:30	2026-12-26 14:25:40.471999+05:30	\N	0
71d83875-019f-4db3-97cf-686f39d5c74f	enrolment-pdfs/674f6914-284b-4ffd-b91d-6d09aa30d056.pdf	enrolment-pdfs	ENR-2026-0001.pdf	application/pdf	1735	1735	\N	2026-12-26 14:25:40.723323+05:30	\N	\N	INTERNAL	2026-12-26 14:25:40.723323+05:30	2026-12-26 14:25:40.723323+05:30	\N	0
684084d0-dcb9-4055-8b47-eb14b9b02b9c	learner-docs/4cf65c15-7c6a-4ca5-9b91-aa5aa62a9e6d.png	learner-docs	photo.png	image/png	70	70	test.staff@firstgear.local	2026-12-26 14:25:41.151897+05:30	d3423994-4904-424f-aeec-06b9c2e47414	2026-12-26 14:25:41.237428+05:30	CLAIMED	2026-12-26 14:25:41.124556+05:30	2026-12-26 14:25:41.238313+05:30	test.staff@firstgear.local	2
6fd61a3e-b8c9-4d15-9e46-7b0997eec0d3	learner-docs/4e3238c1-d6f8-4b5c-9262-c08c9a539781.pdf	learner-docs	id.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:25:41.17973+05:30	d3423994-4904-424f-aeec-06b9c2e47414	2026-12-26 14:25:41.27914+05:30	CLAIMED	2026-12-26 14:25:41.160065+05:30	2026-12-26 14:25:41.27914+05:30	test.staff@firstgear.local	2
7ac91106-bb4c-4337-98c0-e8c7fb01568c	learner-docs/4ebaf5f6-060b-491b-bb0c-885823b069a9.pdf	learner-docs	addr.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:25:41.210462+05:30	d3423994-4904-424f-aeec-06b9c2e47414	2026-12-26 14:25:41.311128+05:30	CLAIMED	2026-12-26 14:25:41.186389+05:30	2026-12-26 14:25:41.311128+05:30	test.staff@firstgear.local	2
6766c7ed-2ba4-45e6-8089-c472b0d79abf	learner-docs/c759259b-d66f-4176-aa5b-d9e2d7ce6750.pdf	learner-docs	age.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:25:41.225791+05:30	d3423994-4904-424f-aeec-06b9c2e47414	2026-12-26 14:25:41.348695+05:30	CLAIMED	2026-12-26 14:25:41.217425+05:30	2026-12-26 14:25:41.349536+05:30	test.staff@firstgear.local	2
7bf9ed60-e5a2-4f09-b3ab-6ed574bfb33c	signatures/be0aea17-e8b8-483d-8610-4d2e8c06dfbc.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:25:41.417502+05:30	\N	\N	INTERNAL	2026-12-26 14:25:41.417502+05:30	2026-12-26 14:25:41.417502+05:30	\N	0
cb243630-15f8-43f1-b669-43228200dbff	enrolment-pdfs/f35d7e56-fa6b-4b09-b06c-5cea76694557.pdf	enrolment-pdfs	ENR-2026-0002.pdf	application/pdf	1726	1726	\N	2026-12-26 14:25:41.423935+05:30	\N	\N	INTERNAL	2026-12-26 14:25:41.426067+05:30	2026-12-26 14:25:41.426067+05:30	\N	0
95d74283-db32-467e-9bab-1702eafba83a	learner-docs/a3636feb-d68f-411b-a24c-55b9ebd6aaf4.png	learner-docs	photo.png	image/png	70	70	test.staff@firstgear.local	2026-12-26 14:25:41.689071+05:30	97e46b81-7b94-4abc-9f42-efa8aae78e30	2026-12-26 14:25:41.747695+05:30	CLAIMED	2026-12-26 14:25:41.678229+05:30	2026-12-26 14:25:41.747695+05:30	test.staff@firstgear.local	2
d057aa32-6b26-4138-ade4-da74749de87e	learner-docs/8ed12f9a-6249-4555-8fde-d96d22536f99.pdf	learner-docs	id.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:25:41.698209+05:30	97e46b81-7b94-4abc-9f42-efa8aae78e30	2026-12-26 14:25:41.78456+05:30	CLAIMED	2026-12-26 14:25:41.697277+05:30	2026-12-26 14:25:41.785558+05:30	test.staff@firstgear.local	2
898d5796-59c9-4d24-afeb-8bca90392a78	learner-docs/b746f3f7-0694-4396-b8c9-a840d20a3257.pdf	learner-docs	addr.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:25:41.72634+05:30	97e46b81-7b94-4abc-9f42-efa8aae78e30	2026-12-26 14:25:41.822423+05:30	CLAIMED	2026-12-26 14:25:41.720431+05:30	2026-12-26 14:25:41.82435+05:30	test.staff@firstgear.local	2
b2deb350-c609-4242-9112-2781e108eea2	learner-docs/a09c2261-cabf-4cc4-ae13-5ce6d2e938db.pdf	learner-docs	age.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:25:41.740529+05:30	97e46b81-7b94-4abc-9f42-efa8aae78e30	2026-12-26 14:25:41.845356+05:30	CLAIMED	2026-12-26 14:25:41.734526+05:30	2026-12-26 14:25:41.846355+05:30	test.staff@firstgear.local	2
4834ed8b-870e-45c5-a617-1667d327f474	signatures/9c9431ce-6b54-4bf3-b36d-f032687b3aa6.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:25:41.905109+05:30	\N	\N	INTERNAL	2026-12-26 14:25:41.905109+05:30	2026-12-26 14:25:41.905109+05:30	\N	0
99a351e9-ad31-44b6-b845-a80976c12a24	enrolment-pdfs/88832ec6-d21b-485d-b387-9ea1e4de7eb3.pdf	enrolment-pdfs	ENR-2026-0003.pdf	application/pdf	1717	1717	\N	2026-12-26 14:25:41.912973+05:30	\N	\N	INTERNAL	2026-12-26 14:25:41.912973+05:30	2026-12-26 14:25:41.912973+05:30	\N	0
ca46f038-8240-47ed-80b0-7e8b4684deb5	learner-docs/e0a4ace6-2368-4115-b253-9cec57934521.png	learner-docs	photo.png	image/png	70	70	test.staff@firstgear.local	2026-12-26 14:25:42.098639+05:30	5984d517-ee21-4247-ade2-3c40d084880c	2026-12-26 14:25:42.156441+05:30	CLAIMED	2026-12-26 14:25:42.098639+05:30	2026-12-26 14:25:42.156441+05:30	test.staff@firstgear.local	2
1539881c-05bd-44a6-b18f-b58a87640596	learner-docs/dd77f12f-8298-45ed-b032-822cbce665c7.pdf	learner-docs	id.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:25:42.123448+05:30	5984d517-ee21-4247-ade2-3c40d084880c	2026-12-26 14:25:42.185419+05:30	CLAIMED	2026-12-26 14:25:42.116558+05:30	2026-12-26 14:25:42.186429+05:30	test.staff@firstgear.local	2
97c6288a-21e2-409b-a770-3963dfea11de	learner-docs/5d4d9d34-278d-41ff-9d64-64c0767a830c.pdf	learner-docs	addr.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:25:42.135863+05:30	5984d517-ee21-4247-ade2-3c40d084880c	2026-12-26 14:25:42.238232+05:30	CLAIMED	2026-12-26 14:25:42.128641+05:30	2026-12-26 14:25:42.238232+05:30	test.staff@firstgear.local	2
9a814813-93a7-4819-9873-1aa5c0380936	learner-docs/e2513125-df52-4654-afb0-eb3a28fa987b.pdf	learner-docs	age.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:25:42.149463+05:30	5984d517-ee21-4247-ade2-3c40d084880c	2026-12-26 14:25:42.270107+05:30	CLAIMED	2026-12-26 14:25:42.142443+05:30	2026-12-26 14:25:42.270107+05:30	test.staff@firstgear.local	2
e3dd78d4-1ea4-4627-bde6-964471e3467c	signatures/b8e328c7-8566-4f49-b2ef-57b5320e211f.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:25:42.357237+05:30	\N	\N	INTERNAL	2026-12-26 14:25:42.357237+05:30	2026-12-26 14:25:42.357237+05:30	\N	0
ba1446da-39e2-481f-9e60-bff25f48b5eb	enrolment-pdfs/9bd53917-fad2-4a8f-88ec-304abbc260e9.pdf	enrolment-pdfs	ENR-2026-0004.pdf	application/pdf	1721	1721	\N	2026-12-26 14:25:42.366895+05:30	\N	\N	INTERNAL	2026-12-26 14:25:42.366895+05:30	2026-12-26 14:25:42.366895+05:30	\N	0
72286a00-74ca-494e-8a88-63ea5a97626d	learner-docs/91a176ca-7dba-4f66-ad1a-5307d56e7c27.png	learner-docs	photo.png	image/png	70	70	test.staff@firstgear.local	2026-12-26 14:25:42.554831+05:30	5273cc8b-2658-4f8c-a7f3-ec80a1476866	2026-12-26 14:25:42.610916+05:30	CLAIMED	2026-12-26 14:25:42.54846+05:30	2026-12-26 14:25:42.611916+05:30	test.staff@firstgear.local	2
ef564ce0-60d2-4625-a46b-0e00676fe5a0	learner-docs/0cbd213b-ab95-48d8-af28-3cb65e4ca352.pdf	learner-docs	addr.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:25:42.572683+05:30	5273cc8b-2658-4f8c-a7f3-ec80a1476866	2026-12-26 14:25:42.656527+05:30	CLAIMED	2026-12-26 14:25:42.569669+05:30	2026-12-26 14:25:42.656527+05:30	test.staff@firstgear.local	2
a2b436ab-19c7-483a-8c41-f30b97cdb57d	learner-docs/86648bfe-5ab4-457b-b9b1-c9cd8e44e725.pdf	learner-docs	age.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:25:42.602916+05:30	5273cc8b-2658-4f8c-a7f3-ec80a1476866	2026-12-26 14:25:42.683603+05:30	CLAIMED	2026-12-26 14:25:42.578396+05:30	2026-12-26 14:25:42.684923+05:30	test.staff@firstgear.local	2
3f48c905-2ada-44de-949b-d8d3a43de22a	learner-docs/1c5dd9da-4eaf-4bdf-9163-762f69f89dcb.pdf	learner-docs	id.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:25:42.564578+05:30	5273cc8b-2658-4f8c-a7f3-ec80a1476866	2026-12-26 14:25:42.635321+05:30	CLAIMED	2026-12-26 14:25:42.560416+05:30	2026-12-26 14:25:42.635321+05:30	test.staff@firstgear.local	2
99557a58-9af3-497d-a926-a61ff2f60bb8	learner-docs/44bc8536-5d21-4498-9b89-c393b1669045.pdf	learner-docs	addr.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:25:44.000086+05:30	50f9c819-606d-4f8c-8614-631b8b808ec9	2026-12-26 14:25:44.097264+05:30	CLAIMED	2026-12-26 14:25:43.993086+05:30	2026-12-26 14:25:44.097264+05:30	test.staff@firstgear.local	2
4e1353b0-9b57-44de-89e8-49e60b0174e4	learner-docs/922585ce-7252-4b74-8140-29264ca54afa.png	learner-docs	photo.png	image/png	70	70	test.staff@firstgear.local	2026-12-26 14:34:01.979812+05:30	5da934d3-dc08-4791-98e3-247822471643	2026-12-26 14:34:02.060612+05:30	CLAIMED	2026-12-26 14:34:01.95738+05:30	2026-12-26 14:34:02.060612+05:30	test.staff@firstgear.local	2
57f2ccf4-9821-4403-800e-4013185cd8f0	learner-docs/bfd7902c-6e67-4457-9f99-5f0d3ba54aff.pdf	learner-docs	age.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:25:44.430941+05:30	4f9022cd-751f-41c4-a967-67a3ebc4dec8	2026-12-26 14:25:44.501985+05:30	CLAIMED	2026-12-26 14:25:44.425604+05:30	2026-12-26 14:25:44.501985+05:30	test.staff@firstgear.local	2
a32dcc46-1b4f-4c26-b5d3-3ed31bc6d088	learner-docs/e5155f21-0518-4e68-b0eb-675c0d3a491e.pdf	learner-docs	age.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:34:02.052548+05:30	5da934d3-dc08-4791-98e3-247822471643	2026-12-26 14:34:02.13239+05:30	CLAIMED	2026-12-26 14:34:02.04704+05:30	2026-12-26 14:34:02.13239+05:30	test.staff@firstgear.local	2
53d0a904-2952-4cac-8b4b-f57adb96bb7f	learner-docs/a6e9274e-fe98-449c-a8f8-052932524871.pdf	learner-docs	id.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:25:45.418871+05:30	c31ddb77-15d4-46d9-9b50-e57fbf1a7e88	2026-12-26 14:25:45.493612+05:30	CLAIMED	2026-12-26 14:25:45.413758+05:30	2026-12-26 14:25:45.493612+05:30	test.staff@firstgear.local	2
707aa638-d859-44c4-abd7-1f0faf5b8a9a	learner-docs/ae8cb006-1d77-4076-8bbb-c5feefa99897.pdf	learner-docs	age.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:34:02.284078+05:30	da671fe5-d37f-4786-a09a-b5b777ee5686	2026-12-26 14:34:02.389478+05:30	CLAIMED	2026-12-26 14:34:02.279809+05:30	2026-12-26 14:34:02.390889+05:30	test.staff@firstgear.local	2
2e9ddb50-db3c-427a-8f7d-d9ce058afda3	learner-docs/12ebf4e9-eb98-453c-951c-700c946f6711.pdf	learner-docs	age.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:34:02.560912+05:30	6b8b9a0d-9785-4981-9c74-da7b79e8676a	2026-12-26 14:34:02.67443+05:30	CLAIMED	2026-12-26 14:34:02.560912+05:30	2026-12-26 14:34:02.67443+05:30	test.staff@firstgear.local	2
514080b2-6c6d-405d-b8c6-71c41f147b8c	learner-docs/b02746a1-b810-4ce9-a954-eb67849b3724.pdf	learner-docs	age.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:34:02.778117+05:30	739ee8b4-8a03-47ce-8128-a82123db8d9b	2026-12-26 14:34:02.880155+05:30	CLAIMED	2026-12-26 14:34:02.772524+05:30	2026-12-26 14:34:02.880155+05:30	test.staff@firstgear.local	2
663204cb-6e94-4941-a22b-00cb9958a3a8	learner-docs/2cabb816-e202-41fd-a443-2b3b03cbee34.pdf	learner-docs	age.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:34:02.998822+05:30	eb01a985-386c-43ce-8179-9a4373887d89	2026-12-26 14:34:03.053213+05:30	CLAIMED	2026-12-26 14:34:02.993019+05:30	2026-12-26 14:34:03.053213+05:30	test.staff@firstgear.local	2
3c285ce0-b7bb-42cc-9d7d-2a66d53b0c41	learner-docs/597328d5-8874-4854-9d2b-04b5c680e3cf.pdf	learner-docs	age.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:34:03.209698+05:30	a0b1c28e-55fb-4f80-a14a-a0c8cfed8cdf	2026-12-26 14:34:03.333861+05:30	CLAIMED	2026-12-26 14:34:03.202745+05:30	2026-12-26 14:34:03.333861+05:30	test.staff@firstgear.local	2
e94ff04d-f04d-4e80-be4b-49468729ed4b	signatures/981963f1-69d2-479a-a86e-18bdfc0f70a6.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:35:39.11776+05:30	\N	\N	INTERNAL	2026-12-26 14:35:39.11776+05:30	2026-12-26 14:35:39.11776+05:30	\N	0
3d5d8e85-8050-4c2b-8727-ae455f75d90d	enrolment-pdfs/6ed72752-6f6a-4729-95f4-a99786a7a864.pdf	enrolment-pdfs	ENR-2026-0015.pdf	application/pdf	1727	1727	\N	2026-12-26 14:35:39.124797+05:30	\N	\N	INTERNAL	2026-12-26 14:35:39.124797+05:30	2026-12-26 14:35:39.124797+05:30	\N	0
5a209d58-6ae7-4655-b54c-a70ab69846aa	signatures/42acbc99-8309-4f19-a89c-44c6db48e7d6.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:35:39.429488+05:30	\N	\N	INTERNAL	2026-12-26 14:35:39.429488+05:30	2026-12-26 14:35:39.429488+05:30	\N	0
40afd613-51a9-49cd-a417-4d6fbcab8b10	enrolment-pdfs/1790981d-5978-4b46-8584-1bf097515502.pdf	enrolment-pdfs	ENR-2026-0020.pdf	application/pdf	1730	1730	\N	2026-12-26 14:35:39.429488+05:30	\N	\N	INTERNAL	2026-12-26 14:35:39.429488+05:30	2026-12-26 14:35:39.429488+05:30	\N	0
a0ceac21-e472-45c4-b34d-30dd0747b48a	learner-docs/67a55634-4197-457b-bc69-5c3e895cf569.pdf	learner-docs	addr.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:37:48.565638+05:30	ca060d8b-bb20-4ab9-a727-a51cd7d7bf29	2026-12-26 14:37:48.640047+05:30	CLAIMED	2026-12-26 14:37:48.558218+05:30	2026-12-26 14:37:48.640047+05:30	test.staff@firstgear.local	2
d6bfed2b-a3a1-470c-ad9f-cb1eabe7e6ab	learner-docs/54ddda06-8d89-470c-a330-943311f4dc12.png	learner-docs	photo.png	image/png	70	70	test.staff@firstgear.local	2026-12-26 14:37:48.908024+05:30	68d1665c-b287-4a8a-a754-f66553372def	2026-12-26 14:37:48.959777+05:30	CLAIMED	2026-12-26 14:37:48.90212+05:30	2026-12-26 14:37:48.959777+05:30	test.staff@firstgear.local	2
a2bcd7b3-ebb3-4635-bf7f-f223f5d01e88	learner-docs/8fd0358b-5e20-483b-bedd-e11e822f0970.pdf	learner-docs	age.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:37:49.366713+05:30	66d76045-d92a-4100-865c-07b5e03304be	2026-12-26 14:37:49.486691+05:30	CLAIMED	2026-12-26 14:37:49.354842+05:30	2026-12-26 14:37:49.486691+05:30	test.staff@firstgear.local	2
f2b7c14c-ba2c-480c-ade8-650d30447686	learner-docs/9c7ec2ab-ef1e-49c7-a28e-2216f888c0eb.pdf	learner-docs	id.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:37:49.707075+05:30	bce39c75-ba31-4f2d-8f7e-b6fae8bd4b3c	2026-12-26 14:37:49.747509+05:30	CLAIMED	2026-12-26 14:37:49.698801+05:30	2026-12-26 14:37:49.747509+05:30	test.staff@firstgear.local	2
224e85df-78f1-4e70-abae-5aaf96b27f2c	learner-docs/9693d1d6-b941-4223-b617-d77447b5c069.png	learner-docs	photo.png	image/png	70	70	test.staff@firstgear.local	2026-12-26 14:37:49.949181+05:30	caac6568-38c7-4b32-9715-53dbbc282e51	2026-12-26 14:37:49.977795+05:30	CLAIMED	2026-12-26 14:37:49.943688+05:30	2026-12-26 14:37:49.978408+05:30	test.staff@firstgear.local	2
86d631fb-a7a7-45df-9aa7-530d6e324bad	learner-docs/b43355dc-f1e4-429c-a0bd-936181f8b096.pdf	learner-docs	id.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:37:49.949181+05:30	caac6568-38c7-4b32-9715-53dbbc282e51	2026-12-26 14:37:49.997361+05:30	CLAIMED	2026-12-26 14:37:49.949181+05:30	2026-12-26 14:37:49.997892+05:30	test.staff@firstgear.local	2
9646efe2-a6d9-4250-ad68-a149a26ebac3	learner-docs/ce01c1ed-7049-4470-9ec3-6fe92bc020ba.png	learner-docs	photo.png	image/png	70	70	test.staff@firstgear.local	2026-12-26 14:37:50.171466+05:30	9ae016f4-4538-48c2-8a04-3e34bfcc2856	2026-12-26 14:37:50.223228+05:30	CLAIMED	2026-12-26 14:37:50.163402+05:30	2026-12-26 14:37:50.223228+05:30	test.staff@firstgear.local	2
c34c826b-e623-4dd6-a8bd-7920b7a1761d	learner-docs/a77b5087-47ae-4895-a91f-e46f01b4ce22.pdf	learner-docs	id.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:37:50.492666+05:30	ed0645ca-59be-4883-8c9c-5bff41bf3e15	2026-12-26 14:37:50.544929+05:30	CLAIMED	2026-12-26 14:37:50.486506+05:30	2026-12-26 14:37:50.545929+05:30	test.staff@firstgear.local	2
f3882c29-256c-4904-b2d8-a44007a22fd1	signatures/1ca04df5-e22f-4e2b-afc9-d6d8c1f4de12.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:37:50.997763+05:30	\N	\N	INTERNAL	2026-12-26 14:37:50.997763+05:30	2026-12-26 14:37:50.997763+05:30	\N	0
e8854b30-7200-4eaa-a5ee-02b1c45509b1	enrolment-pdfs/4183e697-6283-4902-bb0e-7ebe84928b95.pdf	enrolment-pdfs	ENR-2026-0032.pdf	application/pdf	1722	1722	\N	2026-12-26 14:37:51.002863+05:30	\N	\N	INTERNAL	2026-12-26 14:37:51.002863+05:30	2026-12-26 14:37:51.002863+05:30	\N	0
b807e037-b4f2-4058-9b53-9c6d13e5b27c	enrolment-pdfs/08ff7430-6cc4-487b-a574-3087c7252400.pdf	enrolment-pdfs	ENR-2026-0033.pdf	application/pdf	1720	1720	\N	2026-12-26 14:37:51.115058+05:30	\N	\N	INTERNAL	2026-12-26 14:37:51.115058+05:30	2026-12-26 14:37:51.115058+05:30	\N	0
02c2cf9e-df2c-4a1c-b3df-f9624d3feb20	enrolment-pdfs/c08d4fc6-155a-41d6-b6be-458248890ce9.pdf	enrolment-pdfs	ENR-2026-0036.pdf	application/pdf	1728	1728	\N	2026-12-26 14:37:51.50207+05:30	\N	\N	INTERNAL	2026-12-26 14:37:51.50207+05:30	2026-12-26 14:37:51.50207+05:30	\N	0
f97137cf-9c2f-4c25-a664-08c35d97bbad	signatures/55ea8f47-3a76-42f1-a99d-37d46926920f.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:37:51.628903+05:30	\N	\N	INTERNAL	2026-12-26 14:37:51.628903+05:30	2026-12-26 14:37:51.628903+05:30	\N	0
68635e84-059a-451d-a0f9-6a1df08aeec8	signatures/5659ecd7-f6ce-4f45-8112-82523d3fb1b1.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:37:52.294966+05:30	\N	\N	INTERNAL	2026-12-26 14:37:52.294966+05:30	2026-12-26 14:37:52.294966+05:30	\N	0
f024c2c5-ec0c-4df3-9607-7534e7f09dbb	signatures/589832e3-2940-4bbb-bf26-9828fc2ff6f7.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:25:42.726661+05:30	\N	\N	INTERNAL	2026-12-26 14:25:42.72775+05:30	2026-12-26 14:25:42.72775+05:30	\N	0
dd9e7f6e-f60f-4b95-9b56-a5ec62418a9e	enrolment-pdfs/21b752af-3445-4110-9cd0-3100ecb5a744.pdf	enrolment-pdfs	ENR-2026-0005.pdf	application/pdf	1718	1718	\N	2026-12-26 14:25:42.733596+05:30	\N	\N	INTERNAL	2026-12-26 14:25:42.733596+05:30	2026-12-26 14:25:42.733596+05:30	\N	0
90ac7228-3313-497c-9d63-ddd2eeb3b1d5	learner-docs/32249625-deac-4785-8442-b1a03fb77730.png	learner-docs	photo.png	image/png	70	70	test.staff@firstgear.local	2026-12-26 14:25:43.027147+05:30	c32189b3-8887-44f3-a66f-65ab68a79422	2026-12-26 14:25:43.100905+05:30	CLAIMED	2026-12-26 14:25:43.022386+05:30	2026-12-26 14:25:43.103174+05:30	test.staff@firstgear.local	2
31979b07-3768-4f53-b0e0-3ce1197de3c4	learner-docs/d059f713-28b8-424f-b3fb-d09a46c6f77e.pdf	learner-docs	id.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:34:02.006027+05:30	5da934d3-dc08-4791-98e3-247822471643	2026-12-26 14:34:02.089075+05:30	CLAIMED	2026-12-26 14:34:01.985626+05:30	2026-12-26 14:34:02.089075+05:30	test.staff@firstgear.local	2
3cfc017d-de53-4426-808a-723bad9ad764	learner-docs/10c32027-f681-48ae-af69-d6df154153de.pdf	learner-docs	id.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:25:43.473634+05:30	22321a97-db3c-4f4b-b900-662a97353116	2026-12-26 14:25:43.585951+05:30	CLAIMED	2026-12-26 14:25:43.457553+05:30	2026-12-26 14:25:43.586455+05:30	test.staff@firstgear.local	2
c6286495-60be-4d1f-ae6e-d0ffb9a0673d	learner-docs/b3a0c0ec-b649-4c75-8e2b-3543931b19b0.pdf	learner-docs	id.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:25:43.986077+05:30	50f9c819-606d-4f8c-8614-631b8b808ec9	2026-12-26 14:25:44.055779+05:30	CLAIMED	2026-12-26 14:25:43.979272+05:30	2026-12-26 14:25:44.055779+05:30	test.staff@firstgear.local	2
cc088f97-fe18-43f4-b7e9-418f362214b1	signatures/66b4f2ec-74ef-4257-8d6a-99a3e205c47b.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:25:44.182592+05:30	\N	\N	INTERNAL	2026-12-26 14:25:44.182592+05:30	2026-12-26 14:25:44.182592+05:30	\N	0
123fb451-11e7-4140-8b4d-36348fe6f8d6	enrolment-pdfs/13a9e611-8eb8-43c7-a4a5-bcfd34bfc100.pdf	enrolment-pdfs	ENR-2026-0008.pdf	application/pdf	1724	1724	\N	2026-12-26 14:25:44.187574+05:30	\N	\N	INTERNAL	2026-12-26 14:25:44.187574+05:30	2026-12-26 14:25:44.187574+05:30	\N	0
6cb6bf33-ea94-4f00-87f2-712f5a9b1ed2	learner-docs/7f50103b-180e-4d3b-bb05-f969e6667cc2.png	learner-docs	photo.png	image/png	70	70	test.staff@firstgear.local	2026-12-26 14:34:02.24156+05:30	da671fe5-d37f-4786-a09a-b5b777ee5686	2026-12-26 14:34:02.290467+05:30	CLAIMED	2026-12-26 14:34:02.226375+05:30	2026-12-26 14:34:02.290467+05:30	test.staff@firstgear.local	2
d102a5ec-3f01-4be6-9da2-77de7926d68a	learner-docs/8ba84517-58d1-44de-9075-c1012c5f874b.pdf	learner-docs	id.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:34:02.24948+05:30	da671fe5-d37f-4786-a09a-b5b777ee5686	2026-12-26 14:34:02.330783+05:30	CLAIMED	2026-12-26 14:34:02.24456+05:30	2026-12-26 14:34:02.330783+05:30	test.staff@firstgear.local	2
fde58925-05c5-47a3-a27c-4c9777cecff8	learner-docs/f1736fb2-65c7-4233-b088-02e1031a528c.png	learner-docs	photo.png	image/png	70	70	test.staff@firstgear.local	2026-12-26 14:25:44.394079+05:30	4f9022cd-751f-41c4-a967-67a3ebc4dec8	2026-12-26 14:25:44.440306+05:30	CLAIMED	2026-12-26 14:25:44.38335+05:30	2026-12-26 14:25:44.441416+05:30	test.staff@firstgear.local	2
adea9d3a-8d21-43c7-920d-c90ddb2b8c7d	learner-docs/9e71be07-ef36-4202-a79b-72b17ad5ca82.pdf	learner-docs	addr.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:25:44.419556+05:30	4f9022cd-751f-41c4-a967-67a3ebc4dec8	2026-12-26 14:25:44.481829+05:30	CLAIMED	2026-12-26 14:25:44.413082+05:30	2026-12-26 14:25:44.481829+05:30	test.staff@firstgear.local	2
c5f7b531-d927-442b-bded-6a32457b254a	learner-docs/3c4fdb1a-6fa7-49c9-8ba1-dcfc823b92c6.pdf	learner-docs	id.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:25:44.800333+05:30	dd6a5a71-7315-4437-9e56-dba6d9ef0639	2026-12-26 14:25:44.849996+05:30	CLAIMED	2026-12-26 14:25:44.78332+05:30	2026-12-26 14:25:44.849996+05:30	test.staff@firstgear.local	2
d523be8c-7bc9-4414-99c4-10727f912520	learner-docs/443acb8e-2a9d-43e8-b2cf-e0a17a69417b.png	learner-docs	photo.png	image/png	70	70	test.staff@firstgear.local	2026-12-26 14:34:02.470925+05:30	6b8b9a0d-9785-4981-9c74-da7b79e8676a	2026-12-26 14:34:02.583516+05:30	CLAIMED	2026-12-26 14:34:02.45117+05:30	2026-12-26 14:34:02.583516+05:30	test.staff@firstgear.local	2
499dfb28-76f5-429f-8c9d-0e83963fb328	learner-docs/cdc8e71b-fc59-44f8-998a-a45e06419812.pdf	learner-docs	id.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:34:02.50342+05:30	6b8b9a0d-9785-4981-9c74-da7b79e8676a	2026-12-26 14:34:02.632154+05:30	CLAIMED	2026-12-26 14:34:02.498714+05:30	2026-12-26 14:34:02.633158+05:30	test.staff@firstgear.local	2
64a96aa4-5b95-45f3-aeb4-981ee0d8e0b9	learner-docs/4524b522-cff3-43c1-ba0d-a32286167b5e.png	learner-docs	photo.png	image/png	70	70	test.staff@firstgear.local	2026-12-26 14:25:45.391062+05:30	c31ddb77-15d4-46d9-9b50-e57fbf1a7e88	2026-12-26 14:25:45.475115+05:30	CLAIMED	2026-12-26 14:25:45.370247+05:30	2026-12-26 14:25:45.475115+05:30	test.staff@firstgear.local	2
01e2e53e-d18a-4759-aa36-bf73af770216	learner-docs/ddc5fae3-b877-45dc-9ee0-d8a656b67972.pdf	learner-docs	age.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:25:45.459921+05:30	c31ddb77-15d4-46d9-9b50-e57fbf1a7e88	2026-12-26 14:25:45.52647+05:30	CLAIMED	2026-12-26 14:25:45.459921+05:30	2026-12-26 14:25:45.527471+05:30	test.staff@firstgear.local	2
c00f9265-de2b-4720-86ab-4632f38110e8	learner-docs/6efbc210-2b54-4b98-9981-c99122029b5f.png	learner-docs	photo.png	image/png	70	70	test.staff@firstgear.local	2026-12-26 14:34:02.747238+05:30	739ee8b4-8a03-47ce-8128-a82123db8d9b	2026-12-26 14:34:02.782637+05:30	CLAIMED	2026-12-26 14:34:02.742179+05:30	2026-12-26 14:34:02.782637+05:30	test.staff@firstgear.local	2
3b6de946-d6b9-4d0f-a744-15fbea6f5bf5	learner-docs/5364f746-b0b0-4e61-a2bb-21e083437573.pdf	learner-docs	id.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:34:02.756822+05:30	739ee8b4-8a03-47ce-8128-a82123db8d9b	2026-12-26 14:34:02.802492+05:30	CLAIMED	2026-12-26 14:34:02.751447+05:30	2026-12-26 14:34:02.802492+05:30	test.staff@firstgear.local	2
f9e5bf2f-cd70-4135-a9b8-efa1bc094951	learner-docs/bb29d646-5f95-4651-9fa7-c14dfaf18baf.png	learner-docs	photo.png	image/png	70	70	test.staff@firstgear.local	2026-12-26 14:34:02.964725+05:30	eb01a985-386c-43ce-8179-9a4373887d89	2026-12-26 14:34:03.007508+05:30	CLAIMED	2026-12-26 14:34:02.942832+05:30	2026-12-26 14:34:03.007508+05:30	test.staff@firstgear.local	2
ff196b3c-d7d3-45a2-9eb6-2c6d32c23c96	learner-docs/8cbedb2c-4ce2-46fc-a263-e52128aa1f16.pdf	learner-docs	id.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:34:02.975784+05:30	eb01a985-386c-43ce-8179-9a4373887d89	2026-12-26 14:34:03.025549+05:30	CLAIMED	2026-12-26 14:34:02.970656+05:30	2026-12-26 14:34:03.025549+05:30	test.staff@firstgear.local	2
2cc1ebc7-8684-45a5-8ba4-7f3b2481ba8a	learner-docs/22b8b200-dea9-449d-8771-336c14a203a1.png	learner-docs	photo.png	image/png	70	70	test.staff@firstgear.local	2026-12-26 14:34:03.161772+05:30	a0b1c28e-55fb-4f80-a14a-a0c8cfed8cdf	2026-12-26 14:34:03.215975+05:30	CLAIMED	2026-12-26 14:34:03.144394+05:30	2026-12-26 14:34:03.216975+05:30	test.staff@firstgear.local	2
da66afbf-766f-41b6-abb8-10975095b07e	learner-docs/3fad307b-611f-46f3-91c6-a22236aa6de5.pdf	learner-docs	id.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:34:03.181572+05:30	a0b1c28e-55fb-4f80-a14a-a0c8cfed8cdf	2026-12-26 14:34:03.256951+05:30	CLAIMED	2026-12-26 14:34:03.16626+05:30	2026-12-26 14:34:03.257951+05:30	test.staff@firstgear.local	2
3294147a-fb8b-421e-a878-e028ba36f143	learner-docs/0bb4c0ce-ad6d-44d1-b053-e8ab8d13c780.png	learner-docs	photo.png	image/png	70	70	test.staff@firstgear.local	2026-12-26 14:34:03.394173+05:30	ecf3166f-aef0-4d02-bcf9-04a610b1f0bf	2026-12-26 14:34:03.418837+05:30	CLAIMED	2026-12-26 14:34:03.388762+05:30	2026-12-26 14:34:03.418837+05:30	test.staff@firstgear.local	2
9377b299-efd2-4e1f-ab85-866d757bb20e	learner-docs/b1ab194f-653c-4ca3-93db-edbe2105b58d.pdf	learner-docs	id.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:34:03.402907+05:30	ecf3166f-aef0-4d02-bcf9-04a610b1f0bf	2026-12-26 14:34:03.42844+05:30	CLAIMED	2026-12-26 14:34:03.397151+05:30	2026-12-26 14:34:03.42844+05:30	test.staff@firstgear.local	2
5bff1a85-fe5b-4edb-a027-8019a6249ed6	signatures/0349a341-de10-421e-8411-e49ae490bbc0.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:35:39.188389+05:30	\N	\N	INTERNAL	2026-12-26 14:35:39.188389+05:30	2026-12-26 14:35:39.188389+05:30	\N	0
efc9b4b7-eb69-4c7a-b470-a643f7c515bd	enrolment-pdfs/1ddb52a8-1e5b-4d1a-81b2-b6af36be9b83.pdf	enrolment-pdfs	ENR-2026-0016.pdf	application/pdf	1730	1730	\N	2026-12-26 14:35:39.188389+05:30	\N	\N	INTERNAL	2026-12-26 14:35:39.188389+05:30	2026-12-26 14:35:39.188389+05:30	\N	0
4dfea979-a3f9-42bb-a808-8f53d1b0e3eb	signatures/e1adebaa-bb64-4144-8f16-2b9cf11f71f7.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:37:49.139889+05:30	\N	\N	INTERNAL	2026-12-26 14:37:49.139889+05:30	2026-12-26 14:37:49.139889+05:30	\N	0
5e7d41ed-520e-4d79-a348-756b51fee494	learner-docs/fbf7f319-9c20-477b-a89e-c8e2758e9dea.pdf	learner-docs	id.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:25:43.040582+05:30	c32189b3-8887-44f3-a66f-65ab68a79422	2026-12-26 14:25:43.133097+05:30	CLAIMED	2026-12-26 14:25:43.036363+05:30	2026-12-26 14:25:43.133097+05:30	test.staff@firstgear.local	2
025745df-e378-45d1-9c65-010b82d2cbab	learner-docs/a1d14efd-168f-4900-9f10-3901cb4eb631.pdf	learner-docs	addr.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:34:02.030887+05:30	5da934d3-dc08-4791-98e3-247822471643	2026-12-26 14:34:02.118282+05:30	CLAIMED	2026-12-26 14:34:02.023503+05:30	2026-12-26 14:34:02.118282+05:30	test.staff@firstgear.local	2
ef407d74-e49d-4541-9e26-b5691bfff849	learner-docs/34df096b-9eda-461a-b7cd-32c017bf6fff.pdf	learner-docs	addr.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:25:43.505399+05:30	22321a97-db3c-4f4b-b900-662a97353116	2026-12-26 14:25:43.638008+05:30	CLAIMED	2026-12-26 14:25:43.489628+05:30	2026-12-26 14:25:43.638008+05:30	test.staff@firstgear.local	2
77712635-7102-44b7-aaec-dca31d183d43	learner-docs/c1458b8f-1ea5-48f9-9596-c8407ff83f8f.pdf	learner-docs	addr.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:34:02.275108+05:30	da671fe5-d37f-4786-a09a-b5b777ee5686	2026-12-26 14:34:02.361426+05:30	CLAIMED	2026-12-26 14:34:02.269505+05:30	2026-12-26 14:34:02.361426+05:30	test.staff@firstgear.local	2
66af5e35-3244-4cd1-8991-61e0b107c996	learner-docs/75d3bb18-3fce-4c96-af49-11a963648fda.png	learner-docs	photo.png	image/png	70	70	test.staff@firstgear.local	2026-12-26 14:25:43.973892+05:30	50f9c819-606d-4f8c-8614-631b8b808ec9	2026-12-26 14:25:44.030399+05:30	CLAIMED	2026-12-26 14:25:43.958085+05:30	2026-12-26 14:25:44.031401+05:30	test.staff@firstgear.local	2
ce859e63-1106-4d2a-99ee-0b144eeb502b	learner-docs/1e896b9d-0369-4d6d-8226-931a7981f143.pdf	learner-docs	id.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:25:44.40765+05:30	4f9022cd-751f-41c4-a967-67a3ebc4dec8	2026-12-26 14:25:44.458824+05:30	CLAIMED	2026-12-26 14:25:44.400147+05:30	2026-12-26 14:25:44.458824+05:30	test.staff@firstgear.local	2
ebe36897-5870-484c-807f-b6de44fe2364	learner-docs/688e959c-eeb3-4d54-913c-c669e773fb72.pdf	learner-docs	addr.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:34:02.540446+05:30	6b8b9a0d-9785-4981-9c74-da7b79e8676a	2026-12-26 14:34:02.646276+05:30	CLAIMED	2026-12-26 14:34:02.5187+05:30	2026-12-26 14:34:02.646276+05:30	test.staff@firstgear.local	2
34de66ab-06c0-4a84-a32e-cfd99b5ceec2	learner-docs/a5a12c5f-c6c2-4f35-997c-2c1c0a096968.pdf	learner-docs	dl.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:25:44.812179+05:30	dd6a5a71-7315-4437-9e56-dba6d9ef0639	2026-12-26 14:25:44.868745+05:30	CLAIMED	2026-12-26 14:25:44.806446+05:30	2026-12-26 14:25:44.868745+05:30	test.staff@firstgear.local	2
e24c9d88-b2e1-4590-992d-612d5d6b5507	signatures/7b790a3a-9c66-4eca-90de-3763eed344bf.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:25:44.914119+05:30	\N	\N	INTERNAL	2026-12-26 14:25:44.914119+05:30	2026-12-26 14:25:44.914119+05:30	\N	0
ee0113cd-1eef-4cba-96e6-66c9bc24acf6	enrolment-pdfs/27680744-f3d2-469f-82e5-68570bf436c1.pdf	enrolment-pdfs	ENR-2026-0010.pdf	application/pdf	1720	1720	\N	2026-12-26 14:25:44.922146+05:30	\N	\N	INTERNAL	2026-12-26 14:25:44.922146+05:30	2026-12-26 14:25:44.922146+05:30	\N	0
f5def11a-7695-45bd-9da3-bacab68758bf	signatures/d7c5dc0b-e536-4328-812f-b496070d61f8.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:25:45.567546+05:30	\N	\N	INTERNAL	2026-12-26 14:25:45.567546+05:30	2026-12-26 14:25:45.567546+05:30	\N	0
45f5f762-d205-4def-9b9a-429d5bd5455d	enrolment-pdfs/0e759d8b-00f4-43ce-b5b7-d24eafb22667.pdf	enrolment-pdfs	ENR-2026-0012.pdf	application/pdf	1729	1729	\N	2026-12-26 14:25:45.5736+05:30	\N	\N	INTERNAL	2026-12-26 14:25:45.5736+05:30	2026-12-26 14:25:45.5736+05:30	\N	0
c5ee7254-429a-46a3-9d93-6e41330a964a	learner-docs/d7076821-657e-441a-b350-70b3b71334bb.pdf	learner-docs	addr.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:34:02.767703+05:30	739ee8b4-8a03-47ce-8128-a82123db8d9b	2026-12-26 14:34:02.847352+05:30	CLAIMED	2026-12-26 14:34:02.762236+05:30	2026-12-26 14:34:02.847352+05:30	test.staff@firstgear.local	2
8801a53c-983d-4e75-9784-c861c0db7034	learner-docs/c2af80bf-749f-4d91-985c-bc06d1d0d8e9.pdf	learner-docs	addr.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:34:02.987744+05:30	eb01a985-386c-43ce-8179-9a4373887d89	2026-12-26 14:34:03.042071+05:30	CLAIMED	2026-12-26 14:34:02.981851+05:30	2026-12-26 14:34:03.042071+05:30	test.staff@firstgear.local	2
9fbb4fba-1ee8-4961-80f1-03be18b3af84	learner-docs/c2a88170-b23e-4242-b6be-daed96792895.pdf	learner-docs	addr.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:34:03.200256+05:30	a0b1c28e-55fb-4f80-a14a-a0c8cfed8cdf	2026-12-26 14:34:03.287792+05:30	CLAIMED	2026-12-26 14:34:03.193275+05:30	2026-12-26 14:34:03.287792+05:30	test.staff@firstgear.local	2
2084de4a-b14e-494f-abaf-18ec54fc4312	learner-docs/45ff383e-1032-40a0-90ff-a9d2fc141d62.pdf	learner-docs	dl.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:34:03.410145+05:30	ecf3166f-aef0-4d02-bcf9-04a610b1f0bf	2026-12-26 14:34:03.459936+05:30	CLAIMED	2026-12-26 14:34:03.407595+05:30	2026-12-26 14:34:03.459936+05:30	test.staff@firstgear.local	2
3d5ef19c-2e22-4ea9-a08f-9069c1d7fa37	learner-docs/866c5703-2c4f-43c2-a6d9-8e70210ee7e5.png	learner-docs	photo.png	image/png	70	70	test.staff@firstgear.local	2026-12-26 14:37:48.53038+05:30	ca060d8b-bb20-4ab9-a727-a51cd7d7bf29	2026-12-26 14:37:48.590859+05:30	CLAIMED	2026-12-26 14:37:48.511135+05:30	2026-12-26 14:37:48.591859+05:30	test.staff@firstgear.local	2
f7fdda30-7690-44db-8557-8ee117878fb4	learner-docs/469ac4f8-8093-4d63-a92e-9caa619dc592.pdf	learner-docs	age.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:37:48.953151+05:30	68d1665c-b287-4a8a-a754-f66553372def	2026-12-26 14:37:49.072979+05:30	CLAIMED	2026-12-26 14:37:48.948122+05:30	2026-12-26 14:37:49.072979+05:30	test.staff@firstgear.local	2
b7f64cbd-3d40-4f37-9e04-72c0b0b6e613	learner-docs/9beee476-4021-4489-af21-74847935d6d7.pdf	learner-docs	id.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:37:49.311733+05:30	66d76045-d92a-4100-865c-07b5e03304be	2026-12-26 14:37:49.42382+05:30	CLAIMED	2026-12-26 14:37:49.290305+05:30	2026-12-26 14:37:49.42382+05:30	test.staff@firstgear.local	2
0f4597a6-7261-419b-a77a-1e955641a99f	signatures/25e13ebb-df4c-40e0-8a1d-78b64761742f.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:37:49.848267+05:30	\N	\N	INTERNAL	2026-12-26 14:37:49.848267+05:30	2026-12-26 14:37:49.848267+05:30	\N	0
13d8ce84-f242-4a67-90b9-d5dac6a7aace	enrolment-pdfs/736b9d32-68a6-440e-93f1-48f53fd718fa.pdf	enrolment-pdfs	ENR-2026-0028.pdf	application/pdf	1732	1732	\N	2026-12-26 14:37:49.851805+05:30	\N	\N	INTERNAL	2026-12-26 14:37:49.851805+05:30	2026-12-26 14:37:49.851805+05:30	\N	0
b8381ab2-06d2-40ce-9674-05d13550af2f	learner-docs/bc067e23-81de-4a19-81e6-7529f97af8dd.pdf	learner-docs	dl.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:37:49.970143+05:30	caac6568-38c7-4b32-9715-53dbbc282e51	2026-12-26 14:37:50.014174+05:30	CLAIMED	2026-12-26 14:37:49.949181+05:30	2026-12-26 14:37:50.015173+05:30	test.staff@firstgear.local	2
bda6513b-1942-48e1-a8e8-2e6d3fec575c	signatures/c95aeca0-89fc-4027-91cd-c4b4e196715d.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:37:50.072632+05:30	\N	\N	INTERNAL	2026-12-26 14:37:50.072632+05:30	2026-12-26 14:37:50.072632+05:30	\N	0
1deab90b-78d9-408c-b542-f2e6fb6eb0ae	enrolment-pdfs/db47e6ef-2869-406a-b1c1-0f6b43723059.pdf	enrolment-pdfs	ENR-2026-0029.pdf	application/pdf	1723	1723	\N	2026-12-26 14:37:50.077939+05:30	\N	\N	INTERNAL	2026-12-26 14:37:50.077939+05:30	2026-12-26 14:37:50.077939+05:30	\N	0
bdd57110-fa76-42d7-811f-1f07083b0d76	learner-docs/dddefb16-4555-49a8-b53d-f1bc3cff9f97.pdf	learner-docs	age.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:37:50.214004+05:30	9ae016f4-4538-48c2-8a04-3e34bfcc2856	2026-12-26 14:37:50.292004+05:30	CLAIMED	2026-12-26 14:37:50.20447+05:30	2026-12-26 14:37:50.292541+05:30	test.staff@firstgear.local	2
611c9d3c-0630-4a14-9de3-274e1f1f73d4	signatures/df503cea-fb2c-4c01-a8ec-cc688d3101f0.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:37:50.33875+05:30	\N	\N	INTERNAL	2026-12-26 14:37:50.33875+05:30	2026-12-26 14:37:50.33875+05:30	\N	0
4298ded4-edf0-4dfb-bd0e-7599f7ea58b5	enrolment-pdfs/7ddb4635-261e-47d0-84d6-27af8984fc05.pdf	enrolment-pdfs	ENR-2026-0030.pdf	application/pdf	1730	1730	\N	2026-12-26 14:37:50.344315+05:30	\N	\N	INTERNAL	2026-12-26 14:37:50.344315+05:30	2026-12-26 14:37:50.344315+05:30	\N	0
7322e48a-ecc6-4849-9d2d-bb2c5c73bb27	learner-docs/ac3fd581-24d6-44f5-955f-0e32cd6b5100.pdf	learner-docs	addr.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:37:50.503121+05:30	ed0645ca-59be-4883-8c9c-5bff41bf3e15	2026-12-26 14:37:50.600806+05:30	CLAIMED	2026-12-26 14:37:50.497674+05:30	2026-12-26 14:37:50.600806+05:30	test.staff@firstgear.local	2
efde1222-1a1b-42bb-984d-eb47f554e951	signatures/f8d351d1-2e10-40f4-9027-087bc70e83d3.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:37:50.69586+05:30	\N	\N	INTERNAL	2026-12-26 14:37:50.69586+05:30	2026-12-26 14:37:50.69586+05:30	\N	0
28de426f-342d-420c-9fe2-1d81927e552e	signatures/a98d1e62-42ff-4b99-b838-59c0386c7a2a.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:35:38.988295+05:30	\N	\N	INTERNAL	2026-12-26 14:35:38.988295+05:30	2026-12-26 14:35:38.988295+05:30	\N	0
f1115f07-2ea8-40b3-87a1-dc7fd089a71c	enrolment-pdfs/eea508df-a928-4386-862e-597b56e4f952.pdf	enrolment-pdfs	ENR-2026-0013.pdf	application/pdf	1721	1721	\N	2026-12-26 14:35:38.993298+05:30	\N	\N	INTERNAL	2026-12-26 14:35:38.993298+05:30	2026-12-26 14:35:38.993298+05:30	\N	0
0ce6d57c-16e4-4a88-9075-acc00ef3635c	signatures/d1d9425e-3259-4e81-aa80-e36382c88ed3.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:35:39.255406+05:30	\N	\N	INTERNAL	2026-12-26 14:35:39.255406+05:30	2026-12-26 14:35:39.255406+05:30	\N	0
ed76ea6a-31ab-4aef-9f54-d413adcebe7c	enrolment-pdfs/bd854bf4-be51-47c2-9de9-f73b27e6e6bc.pdf	enrolment-pdfs	ENR-2026-0017.pdf	application/pdf	1726	1726	\N	2026-12-26 14:35:39.259433+05:30	\N	\N	INTERNAL	2026-12-26 14:35:39.259433+05:30	2026-12-26 14:35:39.259433+05:30	\N	0
38cdb736-ea1f-4479-9dce-bf4d982016ff	learner-docs/07940a7a-4a41-4f53-9d42-69e145f6d91c.pdf	learner-docs	addr.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:25:43.063269+05:30	c32189b3-8887-44f3-a66f-65ab68a79422	2026-12-26 14:25:43.157159+05:30	CLAIMED	2026-12-26 14:25:43.057085+05:30	2026-12-26 14:25:43.157159+05:30	test.staff@firstgear.local	2
3ea001f5-0e13-4402-85c9-02d2f03a352b	learner-docs/65cae769-6c84-4312-b9a4-652b5df19211.pdf	learner-docs	age.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:25:43.076971+05:30	c32189b3-8887-44f3-a66f-65ab68a79422	2026-12-26 14:25:43.17995+05:30	CLAIMED	2026-12-26 14:25:43.068806+05:30	2026-12-26 14:25:43.180962+05:30	test.staff@firstgear.local	2
1c16b3b7-3e68-4b84-bbeb-e1036ca59240	signatures/037536dc-ba70-490e-a7ae-69a2863b6140.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:35:39.304031+05:30	\N	\N	INTERNAL	2026-12-26 14:35:39.304031+05:30	2026-12-26 14:35:39.304031+05:30	\N	0
5e6681a9-0e9a-45e8-845c-9b8f1c7e9537	enrolment-pdfs/e51f158d-9531-4d9e-b36a-b76f13a5f6b6.pdf	enrolment-pdfs	ENR-2026-0018.pdf	application/pdf	1728	1728	\N	2026-12-26 14:35:39.304031+05:30	\N	\N	INTERNAL	2026-12-26 14:35:39.304031+05:30	2026-12-26 14:35:39.304031+05:30	\N	0
dd2d0792-4a8a-45bc-9363-c0ca307a4b01	learner-docs/899d6ee7-d191-4d7a-89c6-d0a77e7dedf8.pdf	learner-docs	age.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:25:43.521328+05:30	22321a97-db3c-4f4b-b900-662a97353116	2026-12-26 14:25:43.661215+05:30	CLAIMED	2026-12-26 14:25:43.521328+05:30	2026-12-26 14:25:43.661215+05:30	test.staff@firstgear.local	2
0413b138-00d2-4946-8ada-14b92c99db01	learner-docs/30b2812d-1745-4c89-900f-59937a4521b9.pdf	learner-docs	age.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:25:44.022237+05:30	50f9c819-606d-4f8c-8614-631b8b808ec9	2026-12-26 14:25:44.131778+05:30	CLAIMED	2026-12-26 14:25:44.01593+05:30	2026-12-26 14:25:44.131778+05:30	test.staff@firstgear.local	2
5ec676c1-4e43-428e-8d5c-af6e60069c34	signatures/700891e1-9c30-4126-9fff-8fb7ad659420.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:25:44.560799+05:30	\N	\N	INTERNAL	2026-12-26 14:25:44.560799+05:30	2026-12-26 14:25:44.560799+05:30	\N	0
408476fc-15bd-4c70-9f55-736d7bbc3bc8	enrolment-pdfs/92bc6f26-4175-4557-b60b-1872059c1ccd.pdf	enrolment-pdfs	ENR-2026-0009.pdf	application/pdf	1725	1725	\N	2026-12-26 14:25:44.569115+05:30	\N	\N	INTERNAL	2026-12-26 14:25:44.569115+05:30	2026-12-26 14:25:44.569115+05:30	\N	0
2bb4c028-ca62-4c33-8381-0b0004d39a3a	learner-docs/e4100bee-2366-47d4-9253-88c5b3838613.pdf	learner-docs	id.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:37:48.558218+05:30	ca060d8b-bb20-4ab9-a727-a51cd7d7bf29	2026-12-26 14:37:48.610483+05:30	CLAIMED	2026-12-26 14:37:48.553621+05:30	2026-12-26 14:37:48.610483+05:30	test.staff@firstgear.local	2
d8c64206-a95c-4c40-805c-e59a43412e1f	learner-docs/0bea14dd-d480-4bcf-8b8f-e31505c266d4.png	learner-docs	photo.png	image/png	70	70	test.staff@firstgear.local	2026-12-26 14:25:44.763593+05:30	dd6a5a71-7315-4437-9e56-dba6d9ef0639	2026-12-26 14:25:44.81842+05:30	CLAIMED	2026-12-26 14:25:44.755607+05:30	2026-12-26 14:25:44.81842+05:30	test.staff@firstgear.local	2
de9ecd13-e260-43fd-82f3-1b3ceaba73cb	learner-docs/ef574acb-33c6-489f-947b-15f5918453ff.pdf	learner-docs	age.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:37:48.580487+05:30	ca060d8b-bb20-4ab9-a727-a51cd7d7bf29	2026-12-26 14:37:48.680767+05:30	CLAIMED	2026-12-26 14:37:48.576501+05:30	2026-12-26 14:37:48.680767+05:30	test.staff@firstgear.local	2
214b7c0f-4f46-4341-a5ea-bbc4cb86ee81	learner-docs/b49512c4-9724-4dab-9af0-1eefa68ad8a3.pdf	learner-docs	addr.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:25:45.457039+05:30	c31ddb77-15d4-46d9-9b50-e57fbf1a7e88	2026-12-26 14:25:45.510573+05:30	CLAIMED	2026-12-26 14:25:45.434859+05:30	2026-12-26 14:25:45.511574+05:30	test.staff@firstgear.local	2
3b5e9b28-5cfc-4692-afbd-42f312ba4c6f	learner-docs/54d7ada8-df28-46c5-b0eb-deb87910df01.pdf	learner-docs	id.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:37:48.913473+05:30	68d1665c-b287-4a8a-a754-f66553372def	2026-12-26 14:37:49.000786+05:30	CLAIMED	2026-12-26 14:37:48.913473+05:30	2026-12-26 14:37:49.000786+05:30	test.staff@firstgear.local	2
05d14b03-b843-43cc-bda6-6353012e2a52	signatures/ae7b7a41-4ea9-46c1-9056-212773071baa.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:37:49.56148+05:30	\N	\N	INTERNAL	2026-12-26 14:37:49.56148+05:30	2026-12-26 14:37:49.56148+05:30	\N	0
24f71250-31f1-4aa9-8ccc-ed18fc88ffb6	enrolment-pdfs/27dcb287-f626-440b-a1d1-85c28f8269ec.pdf	enrolment-pdfs	ENR-2026-0027.pdf	application/pdf	1727	1727	\N	2026-12-26 14:37:49.568434+05:30	\N	\N	INTERNAL	2026-12-26 14:37:49.568434+05:30	2026-12-26 14:37:49.568434+05:30	\N	0
654d1d31-f3cf-47be-a80b-e8b5fdcd4d15	learner-docs/5488737a-4593-41a7-bde4-a51da97a0ea4.pdf	learner-docs	addr.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:37:49.719142+05:30	bce39c75-ba31-4f2d-8f7e-b6fae8bd4b3c	2026-12-26 14:37:49.775794+05:30	CLAIMED	2026-12-26 14:37:49.712085+05:30	2026-12-26 14:37:49.77684+05:30	test.staff@firstgear.local	2
987feaa9-9895-413b-bc92-55dc609e7112	learner-docs/282ade29-e675-4fa4-97c8-b6387d90fe68.pdf	learner-docs	id.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:37:50.185804+05:30	9ae016f4-4538-48c2-8a04-3e34bfcc2856	2026-12-26 14:37:50.248274+05:30	CLAIMED	2026-12-26 14:37:50.178117+05:30	2026-12-26 14:37:50.248274+05:30	test.staff@firstgear.local	2
903d8536-f1ca-4143-96c2-9247e1a75707	learner-docs/2e79528c-8537-486f-b809-cef73a5d3f34.pdf	learner-docs	age.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:37:50.514926+05:30	ed0645ca-59be-4883-8c9c-5bff41bf3e15	2026-12-26 14:37:50.622274+05:30	CLAIMED	2026-12-26 14:37:50.508153+05:30	2026-12-26 14:37:50.622274+05:30	test.staff@firstgear.local	2
0e8bdd29-ee6f-42c7-b7dd-db8fda77e4ae	enrolment-pdfs/2e3099c3-b69b-4c95-a712-8cf7919062c5.pdf	enrolment-pdfs	ENR-2026-0031.pdf	application/pdf	1729	1729	\N	2026-12-26 14:37:50.701793+05:30	\N	\N	INTERNAL	2026-12-26 14:37:50.701793+05:30	2026-12-26 14:37:50.701793+05:30	\N	0
413a0354-cd93-4f34-b4ba-6c6cc9a98999	learner-docs/afe1aacb-fa2e-42fd-af96-a1523f598a97.pdf	learner-docs	id.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:37:50.834437+05:30	19bc9c59-bb06-4554-9fd8-3239d1b060ec	2026-12-26 14:37:50.884984+05:30	CLAIMED	2026-12-26 14:37:50.828163+05:30	2026-12-26 14:37:50.884984+05:30	test.staff@firstgear.local	2
0f6f6d65-ca24-4890-892f-848d95f5c593	learner-docs/1285f746-ccfd-4d99-8bde-4ab92c70d516.pdf	learner-docs	addr.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:37:50.84474+05:30	19bc9c59-bb06-4554-9fd8-3239d1b060ec	2026-12-26 14:37:50.941043+05:30	CLAIMED	2026-12-26 14:37:50.839477+05:30	2026-12-26 14:37:50.942044+05:30	test.staff@firstgear.local	2
29d70a70-20c9-491c-a1d9-580c92fe97d7	signatures/e7a80481-9853-4707-af4b-0e4daa1395b9.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:37:51.249772+05:30	\N	\N	INTERNAL	2026-12-26 14:37:51.249772+05:30	2026-12-26 14:37:51.249772+05:30	\N	0
9e2fec54-08d6-4050-846b-cd50059157dc	enrolment-pdfs/20dfcc9b-d164-4e6e-8a9b-ab4e17208d1e.pdf	enrolment-pdfs	ENR-2026-0034.pdf	application/pdf	1721	1721	\N	2026-12-26 14:37:51.266018+05:30	\N	\N	INTERNAL	2026-12-26 14:37:51.266018+05:30	2026-12-26 14:37:51.266018+05:30	\N	0
8c7df28b-12b6-46e5-879a-6ca316c5f48a	signatures/dfd3b404-1132-42ed-92fa-32ac3050f000.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:37:51.384321+05:30	\N	\N	INTERNAL	2026-12-26 14:37:51.384321+05:30	2026-12-26 14:37:51.384321+05:30	\N	0
cdc23d0f-fa5b-4a63-a592-273f04c4cbc4	enrolment-pdfs/d872bc61-3176-41f6-8d7b-d95f3dca18f2.pdf	enrolment-pdfs	ENR-2026-0035.pdf	application/pdf	1730	1730	\N	2026-12-26 14:37:51.391156+05:30	\N	\N	INTERNAL	2026-12-26 14:37:51.391156+05:30	2026-12-26 14:37:51.391156+05:30	\N	0
ddff54fc-cd23-4538-a236-83ae210cc773	signatures/6eea23b6-e34e-4772-874a-404bd2dc8131.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:37:51.497417+05:30	\N	\N	INTERNAL	2026-12-26 14:37:51.497417+05:30	2026-12-26 14:37:51.497417+05:30	\N	0
3a8f25ea-4fa9-4811-96bd-847f47ac83dc	signatures/56a543d8-b885-4492-b0c7-0f70777f43fb.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:37:52.109131+05:30	\N	\N	INTERNAL	2026-12-26 14:37:52.109131+05:30	2026-12-26 14:37:52.109131+05:30	\N	0
4e089ccb-3b46-40bc-91bd-fccf39d88a92	signatures/0b969764-c274-4db9-804b-20c74e6e8e23.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:25:43.236335+05:30	\N	\N	INTERNAL	2026-12-26 14:25:43.236335+05:30	2026-12-26 14:25:43.236335+05:30	\N	0
a1721824-3220-4507-92cd-098dd6fdcf20	enrolment-pdfs/6add1674-6bf3-4207-aef2-31a21b429bf7.pdf	enrolment-pdfs	ENR-2026-0006.pdf	application/pdf	1724	1724	\N	2026-12-26 14:25:43.243373+05:30	\N	\N	INTERNAL	2026-12-26 14:25:43.243373+05:30	2026-12-26 14:25:43.243373+05:30	\N	0
8365dc2f-7a41-4daf-bb4f-67055d17b05d	signatures/366d45bb-d3ae-4967-b350-37d8b227899f.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:35:39.048553+05:30	\N	\N	INTERNAL	2026-12-26 14:35:39.048553+05:30	2026-12-26 14:35:39.048553+05:30	\N	0
c9ab1cd2-30f0-4997-91a7-49fec278c7e2	enrolment-pdfs/7e0a8b7f-3b44-4c03-a991-c57056c8c421.pdf	enrolment-pdfs	ENR-2026-0014.pdf	application/pdf	1723	1723	\N	2026-12-26 14:35:39.053672+05:30	\N	\N	INTERNAL	2026-12-26 14:35:39.054123+05:30	2026-12-26 14:35:39.054123+05:30	\N	0
5841827d-8508-4420-961b-dfe5b20806b6	learner-docs/3bee58d4-74c7-438f-acc4-35802bab7a22.png	learner-docs	photo.png	image/png	70	70	test.staff@firstgear.local	2026-12-26 14:25:43.457553+05:30	22321a97-db3c-4f4b-b900-662a97353116	2026-12-26 14:25:43.53729+05:30	CLAIMED	2026-12-26 14:25:43.457553+05:30	2026-12-26 14:25:43.53729+05:30	test.staff@firstgear.local	2
847b48f7-563d-48a3-afa5-be0ba78fddb9	signatures/b9d90c77-895b-483e-8d3e-387a35c5595b.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:25:43.71658+05:30	\N	\N	INTERNAL	2026-12-26 14:25:43.71658+05:30	2026-12-26 14:25:43.71658+05:30	\N	0
ee402012-24d0-462d-8e6c-c55b0ac1d355	enrolment-pdfs/f31b3a2b-cbe8-4a44-858c-68458506c6bd.pdf	enrolment-pdfs	ENR-2026-0007.pdf	application/pdf	1727	1727	\N	2026-12-26 14:25:43.723462+05:30	\N	\N	INTERNAL	2026-12-26 14:25:43.723462+05:30	2026-12-26 14:25:43.723462+05:30	\N	0
77b4b252-a71d-45a5-b922-5e98685c5db9	signatures/bb876b0c-76c9-4d17-868d-d28adbf01980.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:35:39.367107+05:30	\N	\N	INTERNAL	2026-12-26 14:35:39.367107+05:30	2026-12-26 14:35:39.367107+05:30	\N	0
a0befe64-456b-4d95-a9a4-913d36b799a3	enrolment-pdfs/67215a89-8056-4aae-b233-f8f729406fe4.pdf	enrolment-pdfs	ENR-2026-0019.pdf	application/pdf	1727	1727	\N	2026-12-26 14:35:39.371544+05:30	\N	\N	INTERNAL	2026-12-26 14:35:39.371544+05:30	2026-12-26 14:35:39.371544+05:30	\N	0
3ed438d8-8dd0-4a9b-9030-37d3798358df	signatures/dc49241a-93af-46f7-ae67-4d1bcdbf361e.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:37:48.756564+05:30	\N	\N	INTERNAL	2026-12-26 14:37:48.756564+05:30	2026-12-26 14:37:48.756564+05:30	\N	0
e6dcd7ee-bfb6-4a8e-903c-93c5d8bf67e1	enrolment-pdfs/ff102835-bd11-49e0-8f65-e47188e5c54c.pdf	enrolment-pdfs	ENR-2026-0025.pdf	application/pdf	1727	1727	\N	2026-12-26 14:37:48.760681+05:30	\N	\N	INTERNAL	2026-12-26 14:37:48.760681+05:30	2026-12-26 14:37:48.760681+05:30	\N	0
1d773ed4-9b09-46a8-aad2-98909708a919	learner-docs/d0ef7939-b9bb-4d9a-ad02-6ede8a646745.pdf	learner-docs	addr.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:37:48.943306+05:30	68d1665c-b287-4a8a-a754-f66553372def	2026-12-26 14:37:49.029912+05:30	CLAIMED	2026-12-26 14:37:48.933787+05:30	2026-12-26 14:37:49.029912+05:30	test.staff@firstgear.local	2
74dde95b-9f57-4a8b-83ce-490a0ecae80d	enrolment-pdfs/a28adcfc-899f-4a4c-9a1a-82c894a805ce.pdf	enrolment-pdfs	ENR-2026-0026.pdf	application/pdf	1726	1726	\N	2026-12-26 14:37:49.142995+05:30	\N	\N	INTERNAL	2026-12-26 14:37:49.142995+05:30	2026-12-26 14:37:49.142995+05:30	\N	0
ce2d2f0b-f112-4027-9648-c8c4ad0f98a1	learner-docs/ff785080-6c4f-4cbf-8040-152c732957fa.png	learner-docs	photo.png	image/png	70	70	test.staff@firstgear.local	2026-12-26 14:25:45.018861+05:30	b409f85a-e268-4ce2-ba4b-4306ce97304a	2026-12-26 14:25:45.077349+05:30	CLAIMED	2026-12-26 14:25:45.011628+05:30	2026-12-26 14:25:45.078105+05:30	test.staff@firstgear.local	2
d73a7052-094e-40ad-89c4-1c10ce687e76	learner-docs/9cfd30d0-53af-408f-94d6-b5a5f447dea1.pdf	learner-docs	id.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:25:45.045782+05:30	b409f85a-e268-4ce2-ba4b-4306ce97304a	2026-12-26 14:25:45.116646+05:30	CLAIMED	2026-12-26 14:25:45.025876+05:30	2026-12-26 14:25:45.116646+05:30	test.staff@firstgear.local	2
9e3ebee0-9d23-4df1-8b54-96b856877be0	learner-docs/b7fc4d6f-4bca-48a8-aa1c-43f59d6e6ca5.pdf	learner-docs	addr.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:25:45.057346+05:30	b409f85a-e268-4ce2-ba4b-4306ce97304a	2026-12-26 14:25:45.134959+05:30	CLAIMED	2026-12-26 14:25:45.051936+05:30	2026-12-26 14:25:45.134959+05:30	test.staff@firstgear.local	2
298eba0f-e47e-4784-8e49-3ed9cf6bed1b	learner-docs/6c359a56-2828-43f1-aece-330b8e6bd3f4.pdf	learner-docs	age.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:25:45.064245+05:30	b409f85a-e268-4ce2-ba4b-4306ce97304a	2026-12-26 14:25:45.162795+05:30	CLAIMED	2026-12-26 14:25:45.064245+05:30	2026-12-26 14:25:45.162795+05:30	test.staff@firstgear.local	2
4a958156-fa10-4e5c-b746-04fb90f40d95	signatures/d45dcf4b-095d-427c-b7e4-a697b5153d58.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:25:45.248385+05:30	\N	\N	INTERNAL	2026-12-26 14:25:45.248385+05:30	2026-12-26 14:25:45.248385+05:30	\N	0
80363b01-f368-41cc-8021-5e1907ecc76c	enrolment-pdfs/60836945-fc6e-48af-a5c9-53a5893fd3ad.pdf	enrolment-pdfs	ENR-2026-0011.pdf	application/pdf	1729	1729	\N	2026-12-26 14:25:45.253836+05:30	\N	\N	INTERNAL	2026-12-26 14:25:45.253836+05:30	2026-12-26 14:25:45.253836+05:30	\N	0
7c76f401-32cd-4991-a611-232602444557	learner-docs/0d23f89d-9d41-4ed5-8a3c-d7fab9d80ffe.png	learner-docs	photo.png	image/png	70	70	test.staff@firstgear.local	2026-12-26 14:37:49.283452+05:30	66d76045-d92a-4100-865c-07b5e03304be	2026-12-26 14:37:49.392128+05:30	CLAIMED	2026-12-26 14:37:49.279842+05:30	2026-12-26 14:37:49.392128+05:30	test.staff@firstgear.local	2
27dcb837-c59a-47b9-ac88-b6db9ed8e190	learner-docs/c0af3a7e-3979-405e-9673-3d34b00fbe25.pdf	learner-docs	addr.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:37:49.351218+05:30	66d76045-d92a-4100-865c-07b5e03304be	2026-12-26 14:37:49.454668+05:30	CLAIMED	2026-12-26 14:37:49.333468+05:30	2026-12-26 14:37:49.455667+05:30	test.staff@firstgear.local	2
8ab0d0ab-abfd-4e5a-b832-297c04bcda50	learner-docs/5dd3602f-e835-4a9d-be4e-b7c1f69da80d.png	learner-docs	photo.png	image/png	70	70	test.staff@firstgear.local	2026-12-26 14:37:49.694991+05:30	bce39c75-ba31-4f2d-8f7e-b6fae8bd4b3c	2026-12-26 14:37:49.738017+05:30	CLAIMED	2026-12-26 14:37:49.689211+05:30	2026-12-26 14:37:49.738017+05:30	test.staff@firstgear.local	2
b50075b0-87f6-45bf-9b25-6cec65cf8b01	learner-docs/71471e10-4980-4759-9d8f-b31cc5bddc26.pdf	learner-docs	age.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:37:49.719676+05:30	bce39c75-ba31-4f2d-8f7e-b6fae8bd4b3c	2026-12-26 14:37:49.807909+05:30	CLAIMED	2026-12-26 14:37:49.719676+05:30	2026-12-26 14:37:49.807909+05:30	test.staff@firstgear.local	2
1a3ed440-fd05-4e4f-a050-f7a9a82db8c0	learner-docs/bdd6f82a-3403-4873-b797-3062bb13d7d6.pdf	learner-docs	addr.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:37:50.199443+05:30	9ae016f4-4538-48c2-8a04-3e34bfcc2856	2026-12-26 14:37:50.271447+05:30	CLAIMED	2026-12-26 14:37:50.19261+05:30	2026-12-26 14:37:50.272451+05:30	test.staff@firstgear.local	2
ff1aec02-b2c6-49cb-93d9-f38904523b11	learner-docs/89a05ca7-1e44-48b8-b5a4-235a4fd48219.png	learner-docs	photo.png	image/png	70	70	test.staff@firstgear.local	2026-12-26 14:37:50.466632+05:30	ed0645ca-59be-4883-8c9c-5bff41bf3e15	2026-12-26 14:37:50.523213+05:30	CLAIMED	2026-12-26 14:37:50.449359+05:30	2026-12-26 14:37:50.523213+05:30	test.staff@firstgear.local	2
b61e15ea-7be0-462b-a3ce-bbfda1cb34a2	learner-docs/088ca688-e694-4ebe-8861-0c4816bf10a7.png	learner-docs	photo.png	image/png	70	70	test.staff@firstgear.local	2026-12-26 14:37:50.822497+05:30	19bc9c59-bb06-4554-9fd8-3239d1b060ec	2026-12-26 14:37:50.861436+05:30	CLAIMED	2026-12-26 14:37:50.817752+05:30	2026-12-26 14:37:50.861436+05:30	test.staff@firstgear.local	2
d870a299-5665-458e-ac50-b84a1ea2f859	learner-docs/d643561b-c659-4046-b609-c59520fdab4f.pdf	learner-docs	age.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:37:50.854355+05:30	19bc9c59-bb06-4554-9fd8-3239d1b060ec	2026-12-26 14:37:50.950714+05:30	CLAIMED	2026-12-26 14:37:50.851918+05:30	2026-12-26 14:37:50.950714+05:30	test.staff@firstgear.local	2
e48128d3-1115-48a1-9da4-f3ca344bb08f	signatures/d30a9758-49bf-4f9b-81fc-405fba3b8932.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:37:51.10942+05:30	\N	\N	INTERNAL	2026-12-26 14:37:51.110417+05:30	2026-12-26 14:37:51.110417+05:30	\N	0
2d6812e4-3967-4bf3-83ae-b9ee8bd6ae6e	enrolment-pdfs/96c0f932-97b1-4ed0-807f-c24b30515a7a.pdf	enrolment-pdfs	ENR-2026-0037.pdf	application/pdf	1727	1727	\N	2026-12-26 14:37:51.632282+05:30	\N	\N	INTERNAL	2026-12-26 14:37:51.632282+05:30	2026-12-26 14:37:51.632282+05:30	\N	0
6ce798a6-0ee8-48e9-ac56-863f3d1d5c88	learner-docs/63051c49-c7f0-4a14-a66f-0d6ad02807a1.pdf	learner-docs	id.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:37:51.883861+05:30	8bed5975-9db8-419d-af17-e6f29767721e	2026-12-26 14:37:51.931732+05:30	CLAIMED	2026-12-26 14:37:51.882145+05:30	2026-12-26 14:37:51.931732+05:30	test.staff@firstgear.local	2
012c1465-00d2-4a7e-ae40-75afa1c99b4b	signatures/7ab1e766-4365-4e90-b9a3-f67166d31ca9.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:37:52.412649+05:30	\N	\N	INTERNAL	2026-12-26 14:37:52.412649+05:30	2026-12-26 14:37:52.412649+05:30	\N	0
ef00444c-4b77-48e8-9f25-a89f2d407e5b	enrolment-pdfs/6a0eb043-f4a6-4995-81f3-63591ebaac74.pdf	enrolment-pdfs	ENR-2026-0042.pdf	application/pdf	1723	1723	\N	2026-12-26 14:37:52.416873+05:30	\N	\N	INTERNAL	2026-12-26 14:37:52.416873+05:30	2026-12-26 14:37:52.416873+05:30	\N	0
788d8cc5-a54f-49ea-b5aa-72e485b32d27	signatures/182e6ad5-4481-45d5-8635-cfc72a410c81.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:37:53.152921+05:30	\N	\N	INTERNAL	2026-12-26 14:37:53.152921+05:30	2026-12-26 14:37:53.152921+05:30	\N	0
66f9f239-9d42-41ec-a68b-0ce8e273cbc3	enrolment-pdfs/b6a2b531-79af-4725-aabe-5544bcd79417.pdf	enrolment-pdfs	ENR-2026-0047.pdf	application/pdf	1729	1729	\N	2026-12-26 14:37:53.152921+05:30	\N	\N	INTERNAL	2026-12-26 14:37:53.152921+05:30	2026-12-26 14:37:53.152921+05:30	\N	0
9a51f569-8023-4920-b510-96a916cd422c	learner-docs/22344e3a-2ddf-401e-a5f6-28f56cbd21dc.png	learner-docs	photo.png	image/png	70	70	test.staff@firstgear.local	2026-12-26 14:38:49.020405+05:30	40284968-4e4a-4648-bef9-f23f0f360234	2026-12-26 14:38:49.09451+05:30	CLAIMED	2026-12-26 14:38:49.00319+05:30	2026-12-26 14:38:49.09451+05:30	test.staff@firstgear.local	2
8b0cbfe2-7d24-406f-b4ef-5ea473374f5c	learner-docs/24ab2cfc-449d-41fa-bd9e-6fe123f0c5fa.pdf	learner-docs	dl.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:38:49.066975+05:30	40284968-4e4a-4648-bef9-f23f0f360234	2026-12-26 14:38:49.163459+05:30	CLAIMED	2026-12-26 14:38:49.052066+05:30	2026-12-26 14:38:49.163459+05:30	test.staff@firstgear.local	2
fe5735c3-bc4e-4d57-b382-194783469b2e	signatures/764a5d70-9b68-4def-a1cd-6577af025e2a.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:38:49.212492+05:30	\N	\N	INTERNAL	2026-12-26 14:38:49.214069+05:30	2026-12-26 14:38:49.214069+05:30	\N	0
f48d9549-2eda-4f5d-9587-a11fe8f0c6d8	enrolment-pdfs/c492fe22-1be7-445b-8ab5-cf57f8aa7c0f.pdf	enrolment-pdfs	ENR-2026-0049.pdf	application/pdf	1721	1721	\N	2026-12-26 14:38:49.218707+05:30	\N	\N	INTERNAL	2026-12-26 14:38:49.218707+05:30	2026-12-26 14:38:49.218707+05:30	\N	0
a877254b-70f4-4eee-a907-263d151257b2	learner-docs/f2aca60f-c94f-44d5-ad5f-09a16f368f28.pdf	learner-docs	id.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:38:49.344906+05:30	9a07d8fe-c563-4c9b-995c-9ee12e7dc091	2026-12-26 14:38:49.445244+05:30	CLAIMED	2026-12-26 14:38:49.338987+05:30	2026-12-26 14:38:49.445244+05:30	test.staff@firstgear.local	2
f0660c82-be2d-4791-853b-515d93cf98d0	signatures/942b6850-0629-4549-9668-010cc561adfc.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:38:49.911863+05:30	\N	\N	INTERNAL	2026-12-26 14:38:49.911863+05:30	2026-12-26 14:38:49.911863+05:30	\N	0
8305cf30-c27e-46ef-8363-294b943c70cd	enrolment-pdfs/bdd177a8-8bd6-4e45-8d99-d9fc99f52844.pdf	enrolment-pdfs	ENR-2026-0051.pdf	application/pdf	1732	1732	\N	2026-12-26 14:38:49.91641+05:30	\N	\N	INTERNAL	2026-12-26 14:38:49.91641+05:30	2026-12-26 14:38:49.91641+05:30	\N	0
076416a5-9a25-42cf-a733-779b9cf7dd1c	learner-docs/29ae0a34-b6fc-4e9c-b783-c30090d07077.pdf	learner-docs	addr.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:38:50.051133+05:30	e114e8b0-a87f-4229-841d-f15c54b8d8ca	2026-12-26 14:38:50.130328+05:30	CLAIMED	2026-12-26 14:38:50.043439+05:30	2026-12-26 14:38:50.130328+05:30	test.staff@firstgear.local	2
bdf4600c-0bf5-427f-a8ab-6f12be8c7670	learner-docs/b8e5dd9c-2866-4d00-8a3e-5c1d25ee5b17.png	learner-docs	photo.png	image/png	70	70	test.staff@firstgear.local	2026-12-26 14:38:50.361677+05:30	b76ada6c-13be-41b7-a479-618ae5669367	2026-12-26 14:38:50.407895+05:30	CLAIMED	2026-12-26 14:38:50.342371+05:30	2026-12-26 14:38:50.408422+05:30	test.staff@firstgear.local	2
fc4c7bd7-fc44-478d-be3a-c415412e23ce	learner-docs/c0d67cef-009d-4a8e-9a54-f8a33bcf53ac.pdf	learner-docs	age.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:38:50.709558+05:30	b2305bdf-f8bc-4f6e-a438-a6b21b2de052	2026-12-26 14:38:50.803429+05:30	CLAIMED	2026-12-26 14:38:50.7034+05:30	2026-12-26 14:38:50.803429+05:30	test.staff@firstgear.local	2
9a5b8aaf-814c-49c9-afa7-180bd595a650	learner-docs/60b5e91a-10dc-4285-b765-130bb8d0b3a9.pdf	learner-docs	id.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:38:50.999439+05:30	8458e74b-b00c-48a5-99e1-c499b4f44837	2026-12-26 14:38:51.096968+05:30	CLAIMED	2026-12-26 14:38:50.982792+05:30	2026-12-26 14:38:51.096968+05:30	test.staff@firstgear.local	2
a8f78e59-a88d-4507-aefb-17e40098ebdf	signatures/09d7d82d-df7b-44cb-8c4e-d14942493fc3.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:38:51.648624+05:30	\N	\N	INTERNAL	2026-12-26 14:38:51.648624+05:30	2026-12-26 14:38:51.648624+05:30	\N	0
9449e5a8-c834-46a1-a071-c2e24a866f1c	enrolment-pdfs/073a8a38-ba37-49e8-84db-712957d4f6e0.pdf	enrolment-pdfs	ENR-2026-0056.pdf	application/pdf	1732	1732	\N	2026-12-26 14:38:51.655138+05:30	\N	\N	INTERNAL	2026-12-26 14:38:51.655138+05:30	2026-12-26 14:38:51.655138+05:30	\N	0
cf0729ee-c429-457e-a586-995e53407f17	learner-docs/9214269e-9237-4014-bd0a-49cdaa9ff816.pdf	learner-docs	addr.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:38:51.841092+05:30	fb737881-6ede-4096-a010-16a2b4a2d9b7	2026-12-26 14:38:51.917147+05:30	CLAIMED	2026-12-26 14:38:51.835911+05:30	2026-12-26 14:38:51.917147+05:30	test.staff@firstgear.local	2
d0dd4c8a-376d-4598-add7-9098addfe850	signatures/a8b26423-959a-4e34-b20f-e39b3850dac0.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:37:51.768231+05:30	\N	\N	INTERNAL	2026-12-26 14:37:51.77034+05:30	2026-12-26 14:37:51.77034+05:30	\N	0
aa6c716b-e4c5-4dfa-a483-b9195fbe8c1d	enrolment-pdfs/bc6a9002-08f7-429b-b91d-770f7dc3ef64.pdf	enrolment-pdfs	ENR-2026-0038.pdf	application/pdf	1726	1726	\N	2026-12-26 14:37:51.775981+05:30	\N	\N	INTERNAL	2026-12-26 14:37:51.775981+05:30	2026-12-26 14:37:51.775981+05:30	\N	0
2ebb23f7-1f93-4061-8b9e-9db64543535c	signatures/8135492f-f14d-49e5-ad2c-898ca4758296.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:37:52.530762+05:30	\N	\N	INTERNAL	2026-12-26 14:37:52.530762+05:30	2026-12-26 14:37:52.530762+05:30	\N	0
dcfa7d42-4630-4e4c-9b7a-761f782caeb4	enrolment-pdfs/3e530614-5552-4d21-9008-3dd47d94bd23.pdf	enrolment-pdfs	ENR-2026-0043.pdf	application/pdf	1719	1719	\N	2026-12-26 14:37:52.539829+05:30	\N	\N	INTERNAL	2026-12-26 14:37:52.539829+05:30	2026-12-26 14:37:52.539829+05:30	\N	0
30636a14-ac88-493d-a380-97001832cb7f	signatures/37ffe655-36cc-404b-9ac1-31c181f66f5c.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:37:53.291701+05:30	\N	\N	INTERNAL	2026-12-26 14:37:53.291701+05:30	2026-12-26 14:37:53.291701+05:30	\N	0
a2b3e092-f760-4ebd-a537-ab738370f627	enrolment-pdfs/17a09984-06f2-4a32-86dd-11acae7d097b.pdf	enrolment-pdfs	ENR-2026-0048.pdf	application/pdf	1730	1730	\N	2026-12-26 14:37:53.295257+05:30	\N	\N	INTERNAL	2026-12-26 14:37:53.295257+05:30	2026-12-26 14:37:53.295257+05:30	\N	0
735885a6-6ff2-418e-b93f-27a1b0d625ad	learner-docs/b1682cfd-183e-4ec1-9937-9c0654545404.pdf	learner-docs	id.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:38:49.047041+05:30	40284968-4e4a-4648-bef9-f23f0f360234	2026-12-26 14:38:49.128201+05:30	CLAIMED	2026-12-26 14:38:49.040241+05:30	2026-12-26 14:38:49.128201+05:30	test.staff@firstgear.local	2
10dd54c0-b0f8-4102-b924-abba8efc0686	learner-docs/a582f840-462f-40fd-9f78-4c2363edeaea.png	learner-docs	photo.png	image/png	70	70	test.staff@firstgear.local	2026-12-26 14:38:49.33373+05:30	9a07d8fe-c563-4c9b-995c-9ee12e7dc091	2026-12-26 14:38:49.424494+05:30	CLAIMED	2026-12-26 14:38:49.305445+05:30	2026-12-26 14:38:49.426509+05:30	test.staff@firstgear.local	2
0ef34539-d81a-4058-ba58-b1e16e85ae59	learner-docs/b5011db4-908a-4c09-b513-7bd1409fe9d2.pdf	learner-docs	age.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:38:49.770412+05:30	99882b7d-0b1c-4238-b302-772ef279ab85	2026-12-26 14:38:49.872939+05:30	CLAIMED	2026-12-26 14:38:49.754175+05:30	2026-12-26 14:38:49.872939+05:30	test.staff@firstgear.local	2
622726d1-fc4f-439f-83fc-1dde52e47a04	learner-docs/5bdc83c2-2132-462c-ae1e-ebe5e29f5ba2.pdf	learner-docs	id.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:38:50.036569+05:30	e114e8b0-a87f-4229-841d-f15c54b8d8ca	2026-12-26 14:38:50.1127+05:30	CLAIMED	2026-12-26 14:38:50.028972+05:30	2026-12-26 14:38:50.1127+05:30	test.staff@firstgear.local	2
611e66d6-86ff-4066-b436-15e6ca69e608	signatures/3c88fb53-a5cf-493d-819e-83a73a2812ac.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:38:50.524833+05:30	\N	\N	INTERNAL	2026-12-26 14:38:50.524833+05:30	2026-12-26 14:38:50.524833+05:30	\N	0
96d01bc1-711b-485a-a520-f5843d3d72f3	enrolment-pdfs/7ec2ff9b-7831-4747-a12b-3c4655b32e04.pdf	enrolment-pdfs	ENR-2026-0053.pdf	application/pdf	1720	1720	\N	2026-12-26 14:38:50.530981+05:30	\N	\N	INTERNAL	2026-12-26 14:38:50.530981+05:30	2026-12-26 14:38:50.530981+05:30	\N	0
be1dfe53-38c9-4e60-9995-f68a92417a37	learner-docs/be077c22-bd3a-417b-9ffe-b1dddcd57260.pdf	learner-docs	addr.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:38:50.680021+05:30	b2305bdf-f8bc-4f6e-a438-a6b21b2de052	2026-12-26 14:38:50.783548+05:30	CLAIMED	2026-12-26 14:38:50.674904+05:30	2026-12-26 14:38:50.78393+05:30	test.staff@firstgear.local	2
d4b405ab-40c4-4b2e-af01-b07e7512ba3f	learner-docs/8e68b1a0-85ab-4d9e-9d76-d506482433b9.png	learner-docs	photo.png	image/png	70	70	test.staff@firstgear.local	2026-12-26 14:38:50.978182+05:30	8458e74b-b00c-48a5-99e1-c499b4f44837	2026-12-26 14:38:51.080352+05:30	CLAIMED	2026-12-26 14:38:50.972596+05:30	2026-12-26 14:38:51.080352+05:30	test.staff@firstgear.local	2
241ea969-4992-4f28-9e3f-649252902405	learner-docs/ede1c410-2967-4736-86e5-a9065f6c68a9.pdf	learner-docs	age.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:38:51.472503+05:30	eae1e5b5-04a9-4e46-853b-e707a9c7243c	2026-12-26 14:38:51.600104+05:30	CLAIMED	2026-12-26 14:38:51.467607+05:30	2026-12-26 14:38:51.600104+05:30	test.staff@firstgear.local	2
e627663d-daa0-4c24-a7a3-a78015ab10a0	learner-docs/70776c1d-9208-4e59-a1ff-a4f22530f1ef.pdf	learner-docs	id.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:38:51.819708+05:30	fb737881-6ede-4096-a010-16a2b4a2d9b7	2026-12-26 14:38:51.896357+05:30	CLAIMED	2026-12-26 14:38:51.81405+05:30	2026-12-26 14:38:51.896357+05:30	test.staff@firstgear.local	2
a0014e8b-d898-431d-a5c1-72c884c77a1e	learner-docs/db0e3280-6f4f-4dbe-9bc1-cf86b77b2eea.pdf	learner-docs	dl.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:38:52.220346+05:30	fd969c07-c8a3-48ae-8d97-dd9467ce7910	2026-12-26 14:38:52.274559+05:30	CLAIMED	2026-12-26 14:38:52.214157+05:30	2026-12-26 14:38:52.275563+05:30	test.staff@firstgear.local	2
638996a6-46fc-48fd-9a48-b590d86d752b	learner-docs/82880c6a-9d6f-450b-9bd7-b3e81ea71ac1.png	learner-docs	photo.png	image/png	70	70	test.staff@firstgear.local	2026-12-26 14:37:51.877135+05:30	8bed5975-9db8-419d-af17-e6f29767721e	2026-12-26 14:37:51.915831+05:30	CLAIMED	2026-12-26 14:37:51.871064+05:30	2026-12-26 14:37:51.915831+05:30	test.staff@firstgear.local	2
7e8761de-1089-4cfa-b50b-92df0db916d6	learner-docs/ea0752b8-775c-415a-927a-71de9c93671f.pdf	learner-docs	addr.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:38:49.374837+05:30	9a07d8fe-c563-4c9b-995c-9ee12e7dc091	2026-12-26 14:38:49.485581+05:30	CLAIMED	2026-12-26 14:38:49.358741+05:30	2026-12-26 14:38:49.485581+05:30	test.staff@firstgear.local	2
fa816bd4-0b2a-499c-af1f-98ebb2b28f78	learner-docs/a24c3c06-0eb6-465d-99a6-9172a0826f62.png	learner-docs	photo.png	image/png	70	70	test.staff@firstgear.local	2026-12-26 14:38:49.708064+05:30	99882b7d-0b1c-4238-b302-772ef279ab85	2026-12-26 14:38:49.777397+05:30	CLAIMED	2026-12-26 14:38:49.688435+05:30	2026-12-26 14:38:49.778395+05:30	test.staff@firstgear.local	2
9338af0d-86d8-4720-95a5-6a2172c6d71c	learner-docs/333ab149-ae1e-4a28-8ed6-42da2212f404.pdf	learner-docs	age.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:38:50.066167+05:30	e114e8b0-a87f-4229-841d-f15c54b8d8ca	2026-12-26 14:38:50.156061+05:30	CLAIMED	2026-12-26 14:38:50.058109+05:30	2026-12-26 14:38:50.156061+05:30	test.staff@firstgear.local	2
ad592cb4-317d-4648-95f3-ab4f8b3715d9	learner-docs/24269cf9-c40b-4089-a206-0ef8e25d0748.pdf	learner-docs	id.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:38:50.374456+05:30	b76ada6c-13be-41b7-a479-618ae5669367	2026-12-26 14:38:50.439572+05:30	CLAIMED	2026-12-26 14:38:50.367268+05:30	2026-12-26 14:38:50.439572+05:30	test.staff@firstgear.local	2
d7ee1b7c-8eb0-461c-81f7-f3b342defdf1	signatures/22a716a5-af33-41da-8734-01e4e6d1bc14.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:38:50.843749+05:30	\N	\N	INTERNAL	2026-12-26 14:38:50.843749+05:30	2026-12-26 14:38:50.843749+05:30	\N	0
d16f5ac1-bb0e-46d6-9a92-c2f988fb949b	enrolment-pdfs/a4adf0a8-cec7-4baf-86e3-cc64ca97f749.pdf	enrolment-pdfs	ENR-2026-0054.pdf	application/pdf	1718	1718	\N	2026-12-26 14:38:50.848821+05:30	\N	\N	INTERNAL	2026-12-26 14:38:50.848821+05:30	2026-12-26 14:38:50.848821+05:30	\N	0
d105f822-ce92-437d-abc3-a3fc8603e1ac	learner-docs/3e4c26a7-bbc1-49e1-9342-85ff9ed8c4b6.pdf	learner-docs	addr.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:38:51.02228+05:30	8458e74b-b00c-48a5-99e1-c499b4f44837	2026-12-26 14:38:51.114338+05:30	CLAIMED	2026-12-26 14:38:51.00687+05:30	2026-12-26 14:38:51.114338+05:30	test.staff@firstgear.local	2
7ad85d10-b624-4e36-b19a-a223d07cbde2	learner-docs/082e502e-cbf9-41f1-8147-e0c0b85533e5.png	learner-docs	photo.png	image/png	70	70	test.staff@firstgear.local	2026-12-26 14:38:51.369925+05:30	eae1e5b5-04a9-4e46-853b-e707a9c7243c	2026-12-26 14:38:51.490048+05:30	CLAIMED	2026-12-26 14:38:51.342895+05:30	2026-12-26 14:38:51.490048+05:30	test.staff@firstgear.local	2
9cdb3b60-a42c-4ed2-a91f-2ea4b1fe4eba	learner-docs/955a0fa6-42b5-43e6-ada8-1b1d02fe5ae5.pdf	learner-docs	age.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:38:51.861439+05:30	fb737881-6ede-4096-a010-16a2b4a2d9b7	2026-12-26 14:38:51.935662+05:30	CLAIMED	2026-12-26 14:38:51.855995+05:30	2026-12-26 14:38:51.935662+05:30	test.staff@firstgear.local	2
aa2ce085-123b-490d-892e-7d7632653dc2	learner-docs/f4fb0049-f615-4326-ab8f-091bc7983dd0.pdf	learner-docs	dl.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:37:51.897022+05:30	8bed5975-9db8-419d-af17-e6f29767721e	2026-12-26 14:37:51.94806+05:30	CLAIMED	2026-12-26 14:37:51.892884+05:30	2026-12-26 14:37:51.94806+05:30	test.staff@firstgear.local	2
b7e6126a-7906-4fd0-895d-012b2a3fc783	signatures/c5245fe0-0ad1-425b-8221-5f1237985472.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:37:51.981118+05:30	\N	\N	INTERNAL	2026-12-26 14:37:51.987081+05:30	2026-12-26 14:37:51.987081+05:30	\N	0
affbc454-26c0-4476-9eb8-0b1b0410926c	enrolment-pdfs/41ea3652-ecd9-442f-8521-a9a9f80c8780.pdf	enrolment-pdfs	ENR-2026-0039.pdf	application/pdf	1723	1723	\N	2026-12-26 14:37:51.987588+05:30	\N	\N	INTERNAL	2026-12-26 14:37:51.987588+05:30	2026-12-26 14:37:51.987588+05:30	\N	0
f356f216-f200-42f7-af63-762f26882077	learner-docs/da98f559-a24c-40f3-a121-eb0fe2590892.pdf	learner-docs	age.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:38:49.415745+05:30	9a07d8fe-c563-4c9b-995c-9ee12e7dc091	2026-12-26 14:38:49.509205+05:30	CLAIMED	2026-12-26 14:38:49.397922+05:30	2026-12-26 14:38:49.510204+05:30	test.staff@firstgear.local	2
82a56094-1a09-42d5-987c-dfd6992c72e0	learner-docs/c4609d99-a0f9-4240-9f0f-2ea6f460fd7a.pdf	learner-docs	id.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:38:49.737711+05:30	99882b7d-0b1c-4238-b302-772ef279ab85	2026-12-26 14:38:49.799873+05:30	CLAIMED	2026-12-26 14:38:49.712728+05:30	2026-12-26 14:38:49.802396+05:30	test.staff@firstgear.local	2
ca03754d-6bec-494a-9949-684452e5d8d0	signatures/eb02f0c9-b7cf-454a-b797-2dd3cb2e7c4d.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:38:50.229339+05:30	\N	\N	INTERNAL	2026-12-26 14:38:50.229339+05:30	2026-12-26 14:38:50.229339+05:30	\N	0
d5f38577-e78d-4717-b3dd-8afbbddc0a51	enrolment-pdfs/66677f81-ec80-4b38-8f2d-117f82eded49.pdf	enrolment-pdfs	ENR-2026-0052.pdf	application/pdf	1723	1723	\N	2026-12-26 14:38:50.235464+05:30	\N	\N	INTERNAL	2026-12-26 14:38:50.235464+05:30	2026-12-26 14:38:50.235464+05:30	\N	0
d2546e08-be68-4576-ae03-5610b9581208	learner-docs/f493c0e0-069c-4e50-a1f3-afa39b808967.pdf	learner-docs	addr.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:38:50.385879+05:30	b76ada6c-13be-41b7-a479-618ae5669367	2026-12-26 14:38:50.458046+05:30	CLAIMED	2026-12-26 14:38:50.379459+05:30	2026-12-26 14:38:50.458046+05:30	test.staff@firstgear.local	2
115d2df3-424b-4d2e-b6f1-207a404ecc4f	learner-docs/86bce5ad-8ed2-46d8-8eb3-2ad60df10bbe.png	learner-docs	photo.png	image/png	70	70	test.staff@firstgear.local	2026-12-26 14:38:50.641532+05:30	b2305bdf-f8bc-4f6e-a438-a6b21b2de052	2026-12-26 14:38:50.735495+05:30	CLAIMED	2026-12-26 14:38:50.634549+05:30	2026-12-26 14:38:50.736512+05:30	test.staff@firstgear.local	2
3e163f1e-93ef-491d-aa3d-add8c34b58aa	learner-docs/2670848a-e3a9-4249-9566-3f3c5fcabe01.pdf	learner-docs	age.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:38:51.057+05:30	8458e74b-b00c-48a5-99e1-c499b4f44837	2026-12-26 14:38:51.133011+05:30	CLAIMED	2026-12-26 14:38:51.042915+05:30	2026-12-26 14:38:51.133011+05:30	test.staff@firstgear.local	2
4583b491-c77c-4252-bb1a-223df3fc5216	learner-docs/325143db-d7d8-4163-8dc8-172d132a3531.pdf	learner-docs	id.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:38:51.411601+05:30	eae1e5b5-04a9-4e46-853b-e707a9c7243c	2026-12-26 14:38:51.539233+05:30	CLAIMED	2026-12-26 14:38:51.395595+05:30	2026-12-26 14:38:51.539233+05:30	test.staff@firstgear.local	2
9bfdaea8-8df9-422e-b80b-c2eef96d5e6d	signatures/7cced972-687f-4f94-9578-0381f657b3f3.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:38:51.99594+05:30	\N	\N	INTERNAL	2026-12-26 14:38:51.99594+05:30	2026-12-26 14:38:51.99594+05:30	\N	0
fd053f9e-b09b-4670-b740-8eebebfc6ccd	enrolment-pdfs/84a17c69-b5a4-4730-bbe4-cf9635874a99.pdf	enrolment-pdfs	ENR-2026-0057.pdf	application/pdf	1727	1727	\N	2026-12-26 14:38:52.002776+05:30	\N	\N	INTERNAL	2026-12-26 14:38:52.002776+05:30	2026-12-26 14:38:52.002776+05:30	\N	0
7a9c77d5-8b63-429a-84f5-a8d20ccc2e73	learner-docs/5e1fdc42-fd4f-48c1-a04d-aa18966d7750.png	learner-docs	photo.png	image/png	70	70	test.staff@firstgear.local	2026-12-26 14:38:52.192941+05:30	fd969c07-c8a3-48ae-8d97-dd9467ce7910	2026-12-26 14:38:52.231028+05:30	CLAIMED	2026-12-26 14:38:52.18491+05:30	2026-12-26 14:38:52.232148+05:30	test.staff@firstgear.local	2
3996d325-5e88-4389-8396-76fb6f469080	enrolment-pdfs/5a4eaae7-f745-4bd4-abcd-f30cd74c9753.pdf	enrolment-pdfs	ENR-2026-0040.pdf	application/pdf	1730	1730	\N	2026-12-26 14:37:52.113335+05:30	\N	\N	INTERNAL	2026-12-26 14:37:52.113335+05:30	2026-12-26 14:37:52.113335+05:30	\N	0
4905895b-0a4b-473c-b2fe-c32597468617	signatures/ebd0a131-1163-40a9-b645-c304e8eef323.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:37:52.849905+05:30	\N	\N	INTERNAL	2026-12-26 14:37:52.849905+05:30	2026-12-26 14:37:52.849905+05:30	\N	0
292d0610-2069-42a6-b419-b54ac9752974	enrolment-pdfs/b71a4088-09b5-40f1-94dd-87fa19a56298.pdf	enrolment-pdfs	ENR-2026-0045.pdf	application/pdf	1728	1728	\N	2026-12-26 14:37:52.849905+05:30	\N	\N	INTERNAL	2026-12-26 14:37:52.849905+05:30	2026-12-26 14:37:52.849905+05:30	\N	0
9734292a-56df-4bfe-ae0e-f384e8d9a802	signatures/c566235e-9d55-4459-80b8-b1656f51378c.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:38:49.592856+05:30	\N	\N	INTERNAL	2026-12-26 14:38:49.592856+05:30	2026-12-26 14:38:49.592856+05:30	\N	0
02ed4041-76fc-41be-bb7c-95bbf42215f9	enrolment-pdfs/112509be-8b56-4087-a6c2-7a28d9d03d95.pdf	enrolment-pdfs	ENR-2026-0050.pdf	application/pdf	1727	1727	\N	2026-12-26 14:38:49.596991+05:30	\N	\N	INTERNAL	2026-12-26 14:38:49.596991+05:30	2026-12-26 14:38:49.596991+05:30	\N	0
df9a3081-d565-4e2b-bbc3-037f8ee6d53c	learner-docs/82b2b039-9ad3-4ac4-a1d0-f69dbab93f99.pdf	learner-docs	addr.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:38:49.748647+05:30	99882b7d-0b1c-4238-b302-772ef279ab85	2026-12-26 14:38:49.842125+05:30	CLAIMED	2026-12-26 14:38:49.742656+05:30	2026-12-26 14:38:49.843125+05:30	test.staff@firstgear.local	2
4d2ee1e6-ac33-49c9-936e-8f5c8e65f1da	learner-docs/62ea38f8-dfcd-4890-b6ca-7cfb73e27a24.png	learner-docs	photo.png	image/png	70	70	test.staff@firstgear.local	2026-12-26 14:38:50.022921+05:30	e114e8b0-a87f-4229-841d-f15c54b8d8ca	2026-12-26 14:38:50.079438+05:30	CLAIMED	2026-12-26 14:38:50.015002+05:30	2026-12-26 14:38:50.079438+05:30	test.staff@firstgear.local	2
9c3d9263-417b-4245-a9d0-eef5b2600b4a	learner-docs/28883639-615d-44ad-89e4-3825dd6a77df.pdf	learner-docs	age.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:38:50.394268+05:30	b76ada6c-13be-41b7-a479-618ae5669367	2026-12-26 14:38:50.47905+05:30	CLAIMED	2026-12-26 14:38:50.39236+05:30	2026-12-26 14:38:50.47905+05:30	test.staff@firstgear.local	2
eb7f8cfa-de83-4eb0-aaab-0c8f5be43f55	learner-docs/33a466f8-ab89-4ea3-a9ac-a140e58f8709.pdf	learner-docs	id.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:38:50.653981+05:30	b2305bdf-f8bc-4f6e-a438-a6b21b2de052	2026-12-26 14:38:50.755145+05:30	CLAIMED	2026-12-26 14:38:50.647203+05:30	2026-12-26 14:38:50.755693+05:30	test.staff@firstgear.local	2
5f952646-806b-486b-a3ac-a512d0a6bc35	signatures/e149b7b4-0973-448e-a361-24a23f398a84.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:38:51.229338+05:30	\N	\N	INTERNAL	2026-12-26 14:38:51.229338+05:30	2026-12-26 14:38:51.229338+05:30	\N	0
d60ce0ff-7984-4cbe-9416-cff37a8c2be5	enrolment-pdfs/f89dc828-8b1e-4d7b-8e3b-427d7b71a7bc.pdf	enrolment-pdfs	ENR-2026-0055.pdf	application/pdf	1728	1728	\N	2026-12-26 14:38:51.236794+05:30	\N	\N	INTERNAL	2026-12-26 14:38:51.237807+05:30	2026-12-26 14:38:51.237807+05:30	\N	0
b54be835-7300-44e5-bfd0-a49c91bf90d4	learner-docs/249a7fa9-fad3-414c-82f3-f5c6921ca4c9.pdf	learner-docs	addr.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:38:51.439135+05:30	eae1e5b5-04a9-4e46-853b-e707a9c7243c	2026-12-26 14:38:51.569397+05:30	CLAIMED	2026-12-26 14:38:51.432346+05:30	2026-12-26 14:38:51.569397+05:30	test.staff@firstgear.local	2
c2e2ce6d-08ba-4660-b34e-c9b38b927ee5	learner-docs/fcf9e641-1f75-4690-9433-5002e8d8abd2.png	learner-docs	photo.png	image/png	70	70	test.staff@firstgear.local	2026-12-26 14:38:51.795321+05:30	fb737881-6ede-4096-a010-16a2b4a2d9b7	2026-12-26 14:38:51.868839+05:30	CLAIMED	2026-12-26 14:38:51.771085+05:30	2026-12-26 14:38:51.868839+05:30	test.staff@firstgear.local	2
d3244b0c-db99-4fec-89dc-b07d1df3848e	learner-docs/a649949a-864b-45fa-9d5f-751832162361.pdf	learner-docs	id.pdf	application/pdf	322	322	test.staff@firstgear.local	2026-12-26 14:38:52.208235+05:30	fd969c07-c8a3-48ae-8d97-dd9467ce7910	2026-12-26 14:38:52.253795+05:30	CLAIMED	2026-12-26 14:38:52.200738+05:30	2026-12-26 14:38:52.253795+05:30	test.staff@firstgear.local	2
39384bbd-4681-446b-818c-7feffdf410b3	enrolment-pdfs/b6deebaf-3126-4f88-9cc4-5a0ea4cc056f.pdf	enrolment-pdfs	ENR-2026-0041.pdf	application/pdf	1728	1728	\N	2026-12-26 14:37:52.300463+05:30	\N	\N	INTERNAL	2026-12-26 14:37:52.300463+05:30	2026-12-26 14:37:52.300463+05:30	\N	0
431f0172-8622-4fc5-9a30-f9a7a554593b	signatures/967bd553-e38e-40ef-8a4c-6c14d32883ec.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:37:53.002498+05:30	\N	\N	INTERNAL	2026-12-26 14:37:53.002498+05:30	2026-12-26 14:37:53.002498+05:30	\N	0
05874e8f-1540-4295-aa20-76d96ffefe51	enrolment-pdfs/19641d90-46d9-4f25-a249-2974dc09f017.pdf	enrolment-pdfs	ENR-2026-0046.pdf	application/pdf	1728	1728	\N	2026-12-26 14:37:53.006897+05:30	\N	\N	INTERNAL	2026-12-26 14:37:53.006897+05:30	2026-12-26 14:37:53.006897+05:30	\N	0
215c1295-330d-467a-8cae-287071c0a2ce	signatures/d07529f2-7675-4598-acb9-10963c6dbd77.png	signatures	signature.png	image/png	70	70	\N	2026-12-26 14:37:52.684161+05:30	\N	\N	INTERNAL	2026-12-26 14:37:52.684161+05:30	2026-12-26 14:37:52.684161+05:30	\N	0
5057db90-0b59-4287-8dc6-f3cb329c96d0	enrolment-pdfs/d7bca94d-f1af-4221-84cd-14d4f1e33ffc.pdf	enrolment-pdfs	ENR-2026-0044.pdf	application/pdf	1719	1719	\N	2026-12-26 14:37:52.692797+05:30	\N	\N	INTERNAL	2026-12-26 14:37:52.692797+05:30	2026-12-26 14:37:52.692797+05:30	\N	0
\.


--
-- Data for Name: credit_note; Type: TABLE DATA; Schema: finance; Owner: -
--

COPY finance.credit_note (id, created_at, updated_at, created_by_email, version, credit_note_no, learner_id, invoice_id, invoice_no, issued_on, amount, taxable_amount, cgst_amount, sgst_amount, government_fee_amount, reason) FROM stdin;
\.


--
-- Data for Name: daily_course_summary; Type: TABLE DATA; Schema: finance; Owner: -
--

COPY finance.daily_course_summary (id, created_at, updated_at, created_by_email, version, summary_on, course_code, course_name, income_type, enrolments, billed_net) FROM stdin;
ff0da8e8-6541-420c-b27e-681a9c113630	2026-12-26 14:25:44.915315+05:30	2026-12-26 14:38:49.211125+05:30	\N	0	2026-12-26	REFRESHER	Refresher Driving Lessons	REFRESHER	5	14830.50
bdc0f324-7c9e-4b6e-80d1-911b11a5ed25	2026-12-26 14:25:40.468208+05:30	2026-12-26 14:38:49.911398+05:30	\N	0	2026-12-26	TWO_WHEELER	Two Wheeler Course	COURSE_FEE	11	32203.37
fd4a507d-9bfe-40d3-a41f-10e8ac628703	2026-12-26 14:25:41.904148+05:30	2026-12-26 14:38:50.842751+05:30	\N	0	2026-12-26	CAR_LEARNER	Car Learner Course	COURSE_FEE	14	88135.56
3a85baae-27da-4cb9-a1ae-b4a03f892c38	2026-12-26 14:25:43.234933+05:30	2026-12-26 14:38:51.997314+05:30	\N	0	2026-12-26	CAR_LICENCE	Car Learner + Licence Course	COURSE_FEE	23	144491.47
da237bf5-34ae-416f-bac9-77fe168848ad	2026-12-26 14:25:43.234933+05:30	2026-12-26 14:38:51.997314+05:30	\N	0	2026-12-26	CAR_LICENCE	Car Learner + Licence Course	LICENCE_SERVICE	0	58474.74
\.


--
-- Data for Name: daily_summary; Type: TABLE DATA; Schema: finance; Owner: -
--

COPY finance.daily_summary (id, created_at, updated_at, created_by_email, version, summary_on, enquiries, enquiries_converted, enrolments, lessons_completed, lessons_late_cancelled, lessons_no_show, billed_net, gst_billed, government_fees_billed, received_cash, received_card, received_upi, refunds, expenses, breakdowns, first_tests_taken, first_tests_passed) FROM stdin;
01c12b6c-76b3-4b6c-8d2d-b69b02758be9	2026-12-26 14:25:45.746997+05:30	2026-12-26 14:25:46.197046+05:30	\N	0	2026-12-16	0	0	0	0	0	0	0.00	0.00	0.00	0.00	0.00	0.00	0.00	28920.00	0	0	0
294d3d01-7815-402b-87a1-e2fbef19caa8	2026-12-26 14:25:39.236367+05:30	2026-12-26 14:38:52.354059+05:30	\N	0	2026-12-26	136	61	53	12	0	0	338135.64	60864.36	2500.00	115000.00	66250.00	65750.00	500.00	48550.00	3	6	5
d9e1c907-325f-4df5-bd77-ec31080cb6c4	2026-12-26 14:25:46.865081+05:30	2026-12-26 14:25:46.865081+05:30	\N	0	2026-12-22	0	0	0	0	0	0	0.00	0.00	0.00	0.00	0.00	0.00	0.00	500.00	0	0	0
b8fa5ff5-98ef-45b0-ac75-642f8db824a1	2026-12-26 14:25:45.805917+05:30	2026-12-26 14:25:46.952081+05:30	\N	0	2026-12-21	0	0	0	0	0	0	0.00	0.00	0.00	0.00	0.00	0.00	0.00	31120.00	0	0	0
2c0505a3-37e7-4906-953c-18477010b201	2026-12-26 14:25:46.969461+05:30	2026-12-26 14:25:46.969461+05:30	\N	0	2026-12-12	0	0	0	0	0	0	0.00	0.00	0.00	0.00	0.00	0.00	0.00	500.00	0	0	0
f962a1af-c3b0-434b-83d3-8dabcc908f14	2026-12-26 14:25:46.994933+05:30	2026-12-26 14:25:46.994933+05:30	\N	0	2026-12-11	0	0	0	0	0	0	0.00	0.00	0.00	0.00	0.00	0.00	0.00	1000.00	0	0	0
9938cfeb-0f9a-43c3-8107-83f125deb03f	2026-12-26 14:25:46.240391+05:30	2026-12-26 14:25:47.034896+05:30	\N	0	2026-12-23	0	0	0	0	0	0	0.00	0.00	0.00	0.00	0.00	0.00	0.00	18100.00	0	0	0
4d9c3093-62bb-437c-bb43-09ff74f9d310	2026-12-26 14:25:47.042309+05:30	2026-12-26 14:25:47.042309+05:30	\N	0	2026-12-20	0	0	0	0	0	0	0.00	0.00	0.00	0.00	0.00	0.00	0.00	4200.00	0	0	0
16764810-fe07-4c67-b44a-a97dd9f1938c	2026-12-26 14:25:47.05021+05:30	2026-12-26 14:25:47.05021+05:30	\N	0	2026-12-17	0	0	0	0	0	0	0.00	0.00	0.00	0.00	0.00	0.00	0.00	6000.00	0	0	0
\.


--
-- Data for Name: expense; Type: TABLE DATA; Schema: finance; Owner: -
--

COPY finance.expense (id, created_at, updated_at, created_by_email, version, expense_on, category, description, amount, vehicle_id, vehicle_code, mode, source_ref, bill_path) FROM stdin;
200b8b5b-8900-4ea1-bc3f-f350794a3658	2026-12-26 14:25:45.766225+05:30	2026-12-26 14:25:45.766225+05:30	system	0	2026-12-16	FUEL	Fuel fill 25.0 LITRE for CAR-01	2550.00	10000000-0000-0000-0000-000000000001	CAR-01	\N	FUEL:3ed63fac-8736-497a-89e8-16bc359f27a9	\N
399267f6-2798-4dd4-807e-2892216e0f48	2026-12-26 14:25:45.814392+05:30	2026-12-26 14:25:45.814392+05:30	system	0	2026-12-21	FUEL	Fuel fill 25.0 LITRE for CAR-01	2650.00	10000000-0000-0000-0000-000000000001	CAR-01	\N	FUEL:3505c6a7-e5d8-48c1-a1f4-ccb17c574cdc	\N
9817f027-01af-468c-b8a7-71a95ee135f9	2026-12-26 14:25:45.830785+05:30	2026-12-26 14:25:45.830785+05:30	system	0	2026-12-16	FUEL	Fuel fill 25.0 LITRE for CAR-02	2600.00	10000000-0000-0000-0000-000000000002	CAR-02	\N	FUEL:fd45ab7f-7a59-4e0b-8fdf-fc62c82a48cf	\N
c51c730d-12f9-4b1d-9798-77f2459010c8	2026-12-26 14:25:45.844603+05:30	2026-12-26 14:25:45.844603+05:30	system	0	2026-12-21	FUEL	Fuel fill 25.0 LITRE for CAR-02	2700.00	10000000-0000-0000-0000-000000000002	CAR-02	\N	FUEL:99c383ac-de4e-463b-b7b0-9a2670a92b65	\N
73b7e470-6cbe-4b47-aabe-2e10ae46789e	2026-12-26 14:25:45.86243+05:30	2026-12-26 14:25:45.86243+05:30	system	0	2026-12-16	FUEL	Fuel fill 25.0 LITRE for CAR-03	2650.00	10000000-0000-0000-0000-000000000003	CAR-03	\N	FUEL:e734935f-bb84-4142-b246-13d488d977eb	\N
5bb1cdf7-115e-4e85-a8a8-7fb4d8fb98e2	2026-12-26 14:25:45.877532+05:30	2026-12-26 14:25:45.877532+05:30	system	0	2026-12-21	FUEL	Fuel fill 25.0 LITRE for CAR-03	2750.00	10000000-0000-0000-0000-000000000003	CAR-03	\N	FUEL:f9771b4a-4f8b-49f6-9cf0-9db069718a35	\N
fb7e34ba-9ffe-4235-a75d-d25db9d72dcd	2026-12-26 14:25:45.907087+05:30	2026-12-26 14:25:45.907087+05:30	system	0	2026-12-16	FUEL	Fuel fill 10.5 KG for CAR-04	1040.00	10000000-0000-0000-0000-000000000004	CAR-04	\N	FUEL:31c9407b-8856-4dcb-9cfe-ef286d36e75d	\N
272c3371-030e-40f1-8532-b08e4889adc5	2026-12-26 14:25:45.936187+05:30	2026-12-26 14:25:45.936187+05:30	system	0	2026-12-21	FUEL	Fuel fill 10.5 KG for CAR-04	1140.00	10000000-0000-0000-0000-000000000004	CAR-04	\N	FUEL:e6a39d2c-5d4b-4eec-adf3-acb1eaf3ab73	\N
399aff99-f1d0-461a-a43e-5b4c27385481	2026-12-26 14:25:45.962983+05:30	2026-12-26 14:25:45.962983+05:30	system	0	2026-12-16	FUEL	Fuel fill 10.5 KG for CAR-05	1090.00	10000000-0000-0000-0000-000000000005	CAR-05	\N	FUEL:98ef10a9-9a76-4457-a0d9-c278682a7397	\N
7284755d-3f24-4fd8-8364-6a960b325aeb	2026-12-26 14:25:45.979968+05:30	2026-12-26 14:25:45.979968+05:30	system	0	2026-12-21	FUEL	Fuel fill 10.5 KG for CAR-05	1190.00	10000000-0000-0000-0000-000000000005	CAR-05	\N	FUEL:6af491b8-8d81-4305-b680-fb9895cd7ab5	\N
15eb9422-3ecb-44ac-8aee-7381d80f627a	2026-12-26 14:25:45.994141+05:30	2026-12-26 14:25:45.994141+05:30	system	0	2026-12-16	FUEL	Fuel fill 10.5 KG for CAR-06	1140.00	10000000-0000-0000-0000-000000000006	CAR-06	\N	FUEL:8d18822b-4a82-4373-b051-aa2a0cb2266f	\N
eae130ad-9a3a-4ca1-8aee-22c5492ffcd7	2026-12-26 14:25:46.008566+05:30	2026-12-26 14:25:46.008566+05:30	system	0	2026-12-21	FUEL	Fuel fill 10.5 KG for CAR-06	1240.00	10000000-0000-0000-0000-000000000006	CAR-06	\N	FUEL:d2c74fad-addf-4c43-b33c-fd094a38f553	\N
4957a1b1-4892-4d5c-865a-3c468860ce79	2026-12-26 14:25:46.024339+05:30	2026-12-26 14:25:46.024339+05:30	system	0	2026-12-16	FUEL	Fuel fill 25.0 LITRE for CAR-07	2850.00	10000000-0000-0000-0000-000000000007	CAR-07	\N	FUEL:eea7da23-de32-4fd6-9c92-7ff69d81c600	\N
a8d6b4de-7e39-4489-b324-247ad7c967c7	2026-12-26 14:25:46.038777+05:30	2026-12-26 14:25:46.038777+05:30	system	0	2026-12-21	FUEL	Fuel fill 25.0 LITRE for CAR-07	2950.00	10000000-0000-0000-0000-000000000007	CAR-07	\N	FUEL:5346a625-58d9-4c75-861d-a809dcd33a30	\N
216bd416-c4af-4244-9243-8a0c8e97c2f1	2026-12-26 14:25:46.06693+05:30	2026-12-26 14:25:46.06693+05:30	system	0	2026-12-16	FUEL	Fuel fill 25.0 LITRE for CAR-08	2900.00	10000000-0000-0000-0000-000000000008	CAR-08	\N	FUEL:c56806c2-2e2b-4401-86ca-26ae09f96298	\N
e1af5785-8efc-4ff0-a719-b44d5feedbfa	2026-12-26 14:25:46.082542+05:30	2026-12-26 14:25:46.082542+05:30	system	0	2026-12-21	FUEL	Fuel fill 25.0 LITRE for CAR-08	3000.00	10000000-0000-0000-0000-000000000008	CAR-08	\N	FUEL:a2d49e2d-dbdf-4036-8160-ecb105935f5b	\N
3bb84cf5-38bf-4369-b4d7-f23b47631f44	2026-12-26 14:25:46.097895+05:30	2026-12-26 14:25:46.097895+05:30	system	0	2026-12-16	FUEL	Fuel fill 25.0 LITRE for CAR-09	2950.00	10000000-0000-0000-0000-000000000009	CAR-09	\N	FUEL:f583ee9f-edcb-4f6f-8b69-734f5aa3d4c8	\N
beb1b362-ae76-47da-aa65-d370ea425655	2026-12-26 14:25:46.126728+05:30	2026-12-26 14:25:46.126728+05:30	system	0	2026-12-21	FUEL	Fuel fill 25.0 LITRE for CAR-09	3050.00	10000000-0000-0000-0000-000000000009	CAR-09	\N	FUEL:592e9a25-d72c-4a17-bfda-dfcf6657771e	\N
7e9d45fe-387f-4e1f-a065-b519e2f37e5a	2026-12-26 14:25:46.142122+05:30	2026-12-26 14:25:46.142122+05:30	system	0	2026-12-16	FUEL	Fuel fill 25.0 LITRE for CAR-10	3000.00	10000000-0000-0000-0000-000000000010	CAR-10	\N	FUEL:2565db41-049d-413a-b29f-720482cdbee7	\N
fac11b44-6fd8-40b1-a5b7-b3f101431b12	2026-12-26 14:25:46.15709+05:30	2026-12-26 14:25:46.15709+05:30	system	0	2026-12-21	FUEL	Fuel fill 25.0 LITRE for CAR-10	3100.00	10000000-0000-0000-0000-000000000010	CAR-10	\N	FUEL:9e1f3b84-5707-4dfe-ba16-86e3f39259eb	\N
1f07626d-67a4-4387-8126-ce695566a5e2	2026-12-26 14:25:46.17272+05:30	2026-12-26 14:25:46.17272+05:30	system	0	2026-12-16	FUEL	Fuel fill 25.0 LITRE for CAR-11	3050.00	10000000-0000-0000-0000-000000000011	CAR-11	\N	FUEL:5e01fe24-df9d-48fa-afeb-c40747a96855	\N
c5e2feb9-7493-41b4-be52-8e72e5739890	2026-12-26 14:25:46.187877+05:30	2026-12-26 14:25:46.187877+05:30	system	0	2026-12-21	FUEL	Fuel fill 25.0 LITRE for CAR-11	3150.00	10000000-0000-0000-0000-000000000011	CAR-11	\N	FUEL:8060a2db-35cd-4871-9ac1-e7a88ee0a81d	\N
ca4cbcda-28af-46f2-93b2-12f2c70bb09d	2026-12-26 14:25:46.202825+05:30	2026-12-26 14:25:46.202825+05:30	system	0	2026-12-16	FUEL	Fuel fill 25.0 LITRE for CAR-12	3100.00	10000000-0000-0000-0000-000000000012	CAR-12	\N	FUEL:563d8943-570e-4a82-a030-7c448513a289	\N
c5ed1d8a-4472-4277-8961-0351f31ac88d	2026-12-26 14:25:46.231584+05:30	2026-12-26 14:25:46.231584+05:30	system	0	2026-12-21	FUEL	Fuel fill 25.0 LITRE for CAR-12	3200.00	10000000-0000-0000-0000-000000000012	CAR-12	\N	FUEL:4060e852-d47e-4a74-a2ae-282bd50a471a	\N
b92f09dc-ef0d-4e2c-a02e-a2c3d5cb82c2	2026-12-26 14:25:46.249708+05:30	2026-12-26 14:25:46.249708+05:30	system	0	2026-12-23	FUEL	Fuel fill 3.5 LITRE for SCOOTER-01	365.00	20000000-0000-0000-0000-000000000001	SCOOTER-01	\N	FUEL:df53443d-e398-4440-8d65-9b6c52abe552	\N
b135c8f3-da27-4fe1-9917-2ceb1f729cbd	2026-12-26 14:25:46.268163+05:30	2026-12-26 14:25:46.268163+05:30	system	0	2026-12-23	FUEL	Fuel fill 3.5 LITRE for SCOOTER-02	380.00	20000000-0000-0000-0000-000000000002	SCOOTER-02	\N	FUEL:b90049aa-9190-4643-9400-f1bc0fe03a0b	\N
95d569b0-719d-4251-9617-15dbb43edb81	2026-12-26 14:25:46.284453+05:30	2026-12-26 14:25:46.284453+05:30	system	0	2026-12-23	FUEL	Fuel fill 3.5 LITRE for SCOOTER-03	395.00	20000000-0000-0000-0000-000000000003	SCOOTER-03	\N	FUEL:8a4677fc-9fd8-4135-84e8-e7546c787810	\N
7310fd8b-1b3f-49b0-a618-2e6b9c8a4ba5	2026-12-26 14:25:46.30337+05:30	2026-12-26 14:25:46.30337+05:30	system	0	2026-12-23	FUEL	Fuel fill 3.5 LITRE for SCOOTER-04	410.00	20000000-0000-0000-0000-000000000004	SCOOTER-04	\N	FUEL:7129bb55-4436-42dd-a59b-d0e212d651f8	\N
3cd67d36-f7cd-4969-888f-35a60169f57d	2026-12-26 14:25:46.415739+05:30	2026-12-26 14:25:46.415739+05:30	system	0	2026-12-23	SERVICE	SCHEDULED service cost for CAR-01	4200.00	10000000-0000-0000-0000-000000000001	CAR-01	\N	SERVICE:6850049f-b3f4-4241-b744-7da6aa73c2bb	\N
b0e9bd56-e600-4c9b-99ba-a8e8a6c12ba9	2026-12-26 14:25:46.477508+05:30	2026-12-26 14:25:46.477508+05:30	system	0	2026-12-23	SERVICE	SCHEDULED service cost for CAR-03	3850.00	10000000-0000-0000-0000-000000000003	CAR-03	\N	SERVICE:9063a53e-6ba6-4e75-ad62-225c24dad192	\N
e14111ae-befd-41ed-8926-819283190b88	2026-12-26 14:25:46.747274+05:30	2026-12-26 14:25:46.747274+05:30	system	0	2026-12-26	SERVICE	Breakdown repair cost for BD-2026-0001 (CAR-06)	2900.00	10000000-0000-0000-0000-000000000006	CAR-06	\N	SERVICE:7ad17988-575e-4432-8b5b-20128f6e3190	\N
fa86510f-6ace-4cca-828c-40832b5e4885	2026-12-26 14:25:46.800279+05:30	2026-12-26 14:25:46.800279+05:30	system	0	2026-12-26	SERVICE	Breakdown repair cost for BD-2026-0002 (CAR-11)	650.00	10000000-0000-0000-0000-000000000011	CAR-11	\N	SERVICE:e1ec06ce-7ae0-4a22-83d5-bc1ef547ac8b	\N
1c721c59-b428-427b-bf0e-5d1cf4fbcc71	2026-12-26 14:25:46.879091+05:30	2026-12-26 14:25:46.879091+05:30	system	0	2026-12-22	FINE	Traffic fine challan MH12CH-LOCAL-0000 for CAR-01	500.00	10000000-0000-0000-0000-000000000001	CAR-01	\N	FINE:91733c46-d0b4-48c4-a2d6-a08fd6f6b1ce	\N
cf9a603f-bc0c-46d3-8bc8-25b23927cf71	2026-12-26 14:25:46.957758+05:30	2026-12-26 14:25:46.957758+05:30	system	0	2026-12-21	FINE	Traffic fine challan MH12CH-LOCAL-0001 for CAR-02	1000.00	10000000-0000-0000-0000-000000000002	CAR-02	\N	FINE:cecf2a17-6786-4f35-ad53-436359ae0b5a	\N
15c87e4e-ce33-4706-9253-5273bb5504bb	2026-12-26 14:25:46.982805+05:30	2026-12-26 14:25:46.982805+05:30	system	0	2026-12-12	FINE	Traffic fine challan MH12CH-LOCAL-0002 for CAR-12	500.00	10000000-0000-0000-0000-000000000012	CAR-12	\N	FINE:bd6e1d51-da53-457e-be4f-f656d9d274b6	\N
f794fce8-09be-45ea-adbb-043cfd4ce9b1	2026-12-26 14:25:47.004203+05:30	2026-12-26 14:25:47.004203+05:30	system	0	2026-12-11	FINE	Traffic fine challan MH12CH-LOCAL-0003 for SCOOTER-01	1000.00	20000000-0000-0000-0000-000000000001	SCOOTER-01	\N	FINE:d6082aa7-23cf-4b38-935f-593165d9070b	\N
df80cace-ad21-49e3-b588-9f65c1669997	2026-12-26 14:25:47.024731+05:30	2026-12-26 14:25:47.024731+05:30	test.owner@firstgear.local	0	2026-12-26	RENT	Kothrud office & parking yard rent	45000.00	\N	\N	BANK	\N	\N
72065cd9-136f-49e6-8b17-789c986e9278	2026-12-26 14:25:47.033903+05:30	2026-12-26 14:25:47.033903+05:30	test.owner@firstgear.local	0	2026-12-23	OTHER	Electricity & internet bill	8500.00	\N	\N	UPI	\N	\N
406c05ec-8af3-4c0e-9410-aaff53601b5e	2026-12-26 14:25:47.041445+05:30	2026-12-26 14:25:47.041445+05:30	test.owner@firstgear.local	0	2026-12-20	OTHER	Printed road-signs handbook & stationery	4200.00	\N	\N	CASH	\N	\N
9e57c983-5367-44dc-a77e-87d0b518f987	2026-12-26 14:25:47.04789+05:30	2026-12-26 14:25:47.04789+05:30	test.owner@firstgear.local	0	2026-12-17	OTHER	Simulator maintenance check	6000.00	\N	\N	UPI	\N	\N
\.


--
-- Data for Name: instalment; Type: TABLE DATA; Schema: finance; Owner: -
--

COPY finance.instalment (id, created_at, updated_at, created_by_email, version, invoice_id, invoice_no, learner_id, learner_name, learner_phone, course_name, instalment_no, label, due_on, due_before_test, amount, paid_amount, status) FROM stdin;
5c6ebcc1-51f1-4448-bbca-21456f51b0e2	2026-12-26 14:38:49.240818+05:30	2026-12-26 14:38:49.240818+05:30	\N	0	8810542e-6155-4508-a1a8-e5eb06e63154	FG/2026-27/0050	40284968-4e4a-4648-bef9-f23f0f360234	Sneha Kale	9860000049	Refresher Driving Lessons	1	On joining	2026-12-26	f	1750.00	0.00	PENDING
b890d0b5-0b5a-4076-96e9-dc7595dc8b7b	2026-12-26 14:38:49.24187+05:30	2026-12-26 14:38:49.24187+05:30	\N	0	8810542e-6155-4508-a1a8-e5eb06e63154	FG/2026-27/0050	40284968-4e4a-4648-bef9-f23f0f360234	Sneha Kale	9860000049	Refresher Driving Lessons	2	Before test	\N	t	1750.00	0.00	PENDING
57ed6aaa-85de-4807-9788-15ed8d7182fb	2026-12-26 14:25:40.798387+05:30	2026-12-26 14:25:40.904461+05:30	\N	1	7d95d82d-f302-4a98-960e-18b0a1fc3629	FG/2026-27/0001	c1c031dc-1761-434e-b8bf-2d733ff64bc1	Aarohi Patil	9860000000	Two Wheeler Course	1	On joining	2026-12-26	f	1500.00	1500.00	PAID
2ed4f4ed-19b8-42f1-9c09-098c139ec196	2026-12-26 14:25:40.798387+05:30	2026-12-26 14:25:40.904461+05:30	\N	1	7d95d82d-f302-4a98-960e-18b0a1fc3629	FG/2026-27/0001	c1c031dc-1761-434e-b8bf-2d733ff64bc1	Aarohi Patil	9860000000	Two Wheeler Course	2	Before test	\N	t	1500.00	1500.00	PAID
1cb394e8-1eb3-4cd8-8983-83263dd3d78d	2026-12-26 14:25:41.036365+05:30	2026-12-26 14:25:41.036365+05:30	test.staff@firstgear.local	0	034ee0f7-2a58-4e1b-ab44-767028250ddb	FG/2026-27/0002	c1c031dc-1761-434e-b8bf-2d733ff64bc1	Aarohi Patil	9860000000	Two Wheeler Course	1	RTO Learner & Driving Test Fee (paid on 2026-11-21)	2026-12-26	f	500.00	0.00	PENDING
9e0da7ca-efc2-4c20-95d3-11b6cc4a32b2	2026-12-26 14:25:41.461466+05:30	2026-12-26 14:25:41.535701+05:30	\N	1	d9fd06e7-9909-4e20-ba45-2dea495cd49d	FG/2026-27/0003	d3423994-4904-424f-aeec-06b9c2e47414	Aditya Pawar	9860000001	Two Wheeler Course	1	On joining	2026-12-26	f	1750.00	1750.00	PAID
46921454-813f-4d79-9160-0e63f11ed42f	2026-12-26 14:25:41.461466+05:30	2026-12-26 14:25:41.535701+05:30	\N	1	d9fd06e7-9909-4e20-ba45-2dea495cd49d	FG/2026-27/0003	d3423994-4904-424f-aeec-06b9c2e47414	Aditya Pawar	9860000001	Two Wheeler Course	2	Before test	\N	t	1750.00	1750.00	PAID
835ff40b-eff9-4cb0-885d-20da931421a6	2026-12-26 14:25:41.934379+05:30	2026-12-26 14:25:41.984317+05:30	\N	1	1cac8f8d-0519-4c85-a724-60c2fe234389	FG/2026-27/0004	97e46b81-7b94-4abc-9f42-efa8aae78e30	Aditi Sawant	9860000002	Car Learner Course	1	On joining	2026-12-26	f	3750.00	3750.00	PAID
8c3e6f09-367c-4147-bea8-65496dca1523	2026-12-26 14:25:41.934379+05:30	2026-12-26 14:25:41.984317+05:30	\N	1	1cac8f8d-0519-4c85-a724-60c2fe234389	FG/2026-27/0004	97e46b81-7b94-4abc-9f42-efa8aae78e30	Aditi Sawant	9860000002	Car Learner Course	2	Before test	\N	t	3750.00	3750.00	PAID
22556c83-f56d-4209-ae46-12f0aedd379e	2026-12-26 14:25:42.05591+05:30	2026-12-26 14:25:42.05591+05:30	test.staff@firstgear.local	0	ed24236e-462d-489a-9618-b788b20d4279	FG/2026-27/0005	97e46b81-7b94-4abc-9f42-efa8aae78e30	Aditi Sawant	9860000002	Car Learner Course	1	RTO Learner & Driving Test Fee (paid on 2026-11-19)	2026-12-26	f	500.00	0.00	PENDING
a21894d5-90be-49c3-a6de-274c0d48ae24	2026-12-26 14:25:42.384625+05:30	2026-12-26 14:25:42.436982+05:30	\N	1	e438b331-b102-4f44-ab68-5b61a3df2b62	FG/2026-27/0006	5984d517-ee21-4247-ade2-3c40d084880c	Ameya Bhosale	9860000003	Car Learner Course	1	On joining	2026-12-26	f	3750.00	3750.00	PAID
25b9608e-61b0-4777-a175-9395291c8501	2026-12-26 14:25:42.384625+05:30	2026-12-26 14:25:42.436982+05:30	\N	1	e438b331-b102-4f44-ab68-5b61a3df2b62	FG/2026-27/0006	5984d517-ee21-4247-ade2-3c40d084880c	Ameya Bhosale	9860000003	Car Learner Course	2	Before test	\N	t	3750.00	3750.00	PAID
51bcad93-90b4-4941-b87e-14bcf78d5bb8	2026-12-26 14:25:42.759686+05:30	2026-12-26 14:25:42.810717+05:30	\N	1	501dc0ed-8506-4a2b-b631-029e787d13f0	FG/2026-27/0007	5273cc8b-2658-4f8c-a7f3-ec80a1476866	Isha Jadhav	9860000004	Car Learner Course	1	On joining	2026-12-26	f	3750.00	3750.00	PAID
e3aa1c29-2495-464d-92cd-ddf4f7dce0fa	2026-12-26 14:25:42.759686+05:30	2026-12-26 14:25:42.810717+05:30	\N	1	501dc0ed-8506-4a2b-b631-029e787d13f0	FG/2026-27/0007	5273cc8b-2658-4f8c-a7f3-ec80a1476866	Isha Jadhav	9860000004	Car Learner Course	2	Before test	\N	t	3750.00	3750.00	PAID
6205f6f9-7ab2-4c31-983e-498e330f7dcf	2026-12-26 14:25:42.949662+05:30	2026-12-26 14:25:42.949662+05:30	test.staff@firstgear.local	0	b653d149-972a-4653-891c-0bd306836e25	FG/2026-27/0008	5273cc8b-2658-4f8c-a7f3-ec80a1476866	Isha Jadhav	9860000004	Car Learner Course	1	RTO Learner & Driving Test Fee (paid on 2026-11-17)	2026-12-26	f	500.00	0.00	PENDING
4a4874ad-9424-46d3-85a7-fe47a3dafdc2	2026-12-26 14:25:43.269209+05:30	2026-12-26 14:25:43.269209+05:30	\N	0	fb9a982c-10c2-41ed-abd0-2df1b9995374	FG/2026-27/0009	c32189b3-8887-44f3-a66f-65ab68a79422	Arjun Thorat	9860000005	Car Learner + Licence Course	2	Before test	\N	t	5250.00	0.00	PENDING
b6656390-23a0-495a-b481-c151ff3263b9	2026-12-26 14:25:43.269209+05:30	2026-12-26 14:25:43.316872+05:30	\N	1	fb9a982c-10c2-41ed-abd0-2df1b9995374	FG/2026-27/0009	c32189b3-8887-44f3-a66f-65ab68a79422	Arjun Thorat	9860000005	Car Learner + Licence Course	1	On joining	2026-12-26	f	5250.00	5250.00	PAID
4f65c46c-fa45-4fd5-b441-addfafb13ceb	2026-12-26 14:25:43.743191+05:30	2026-12-26 14:25:43.743191+05:30	\N	0	96ab2050-d800-468f-951c-75ebdc27ac49	FG/2026-27/0010	22321a97-db3c-4f4b-b900-662a97353116	Meera Shinde	9860000006	Car Learner + Licence Course	2	Before test	\N	t	5250.00	0.00	PENDING
524255a1-894b-411f-b0c4-40113bb5b711	2026-12-26 14:25:43.743191+05:30	2026-12-26 14:25:43.777304+05:30	\N	1	96ab2050-d800-468f-951c-75ebdc27ac49	FG/2026-27/0010	22321a97-db3c-4f4b-b900-662a97353116	Meera Shinde	9860000006	Car Learner + Licence Course	1	On joining	2026-12-26	f	5250.00	5250.00	PAID
595cd91d-cca6-4a3c-987f-a38dbea049cc	2026-12-26 14:25:43.880486+05:30	2026-12-26 14:25:43.880486+05:30	test.staff@firstgear.local	0	6d622840-9ff2-4884-8d48-a525ce4e2f8a	FG/2026-27/0011	22321a97-db3c-4f4b-b900-662a97353116	Meera Shinde	9860000006	Car Learner + Licence Course	1	RTO Learner & Driving Test Fee (paid on 2026-11-15)	2026-12-26	f	500.00	0.00	PENDING
fa4287e7-d76d-43ae-98a6-2a9eee68c991	2026-12-26 14:25:44.215373+05:30	2026-12-26 14:25:44.215373+05:30	\N	0	9aedda44-856f-47fc-9230-429844be98d6	FG/2026-27/0012	50f9c819-606d-4f8c-8614-631b8b808ec9	Dev Naik	9860000007	Car Learner + Licence Course	2	Before test	\N	t	5000.00	0.00	PENDING
230ad03d-f623-43e7-8ee8-25ab1a215ca3	2026-12-26 14:25:44.215373+05:30	2026-12-26 14:25:44.251962+05:30	\N	1	9aedda44-856f-47fc-9230-429844be98d6	FG/2026-27/0012	50f9c819-606d-4f8c-8614-631b8b808ec9	Dev Naik	9860000007	Car Learner + Licence Course	1	On joining	2026-12-26	f	5000.00	5000.00	PAID
259ca4a7-6b38-413b-8e9c-47a627500fd5	2026-12-26 14:25:44.597932+05:30	2026-12-26 14:25:44.597932+05:30	\N	0	1f7d902c-d59d-4eb6-882a-95c7b9e924b9	FG/2026-27/0013	4f9022cd-751f-41c4-a967-67a3ebc4dec8	Pooja Rane	9860000008	Car Learner + Licence Course	2	Before test	\N	t	5250.00	0.00	PENDING
b4fe5f45-38b6-427e-87df-d62576a52653	2026-12-26 14:25:44.70178+05:30	2026-12-26 14:25:44.70178+05:30	test.staff@firstgear.local	0	90d652d9-c8dd-42b4-b7b8-8964768240b3	FG/2026-27/0014	4f9022cd-751f-41c4-a967-67a3ebc4dec8	Pooja Rane	9860000008	Car Learner + Licence Course	1	RTO Learner & Driving Test Fee (paid on 2026-11-13)	2026-12-26	f	500.00	0.00	PENDING
1d4cb716-6cde-40c2-8a56-2a4b8c8d6bac	2026-12-26 14:25:44.939102+05:30	2026-12-26 14:25:44.939102+05:30	\N	0	02a5d9c7-ff85-46ca-8c3b-7fc212077abd	FG/2026-27/0015	dd6a5a71-7315-4437-9e56-dba6d9ef0639	Karan Chavan	9860000009	Refresher Driving Lessons	1	On joining	2026-12-26	f	1750.00	0.00	PENDING
e3d83fb0-0281-4569-8c60-d3f41812dd33	2026-12-26 14:25:44.939102+05:30	2026-12-26 14:25:44.939102+05:30	\N	0	02a5d9c7-ff85-46ca-8c3b-7fc212077abd	FG/2026-27/0015	dd6a5a71-7315-4437-9e56-dba6d9ef0639	Karan Chavan	9860000009	Refresher Driving Lessons	2	Before test	\N	t	1750.00	0.00	PENDING
c1a14f94-f3fd-4595-b79a-f1039c271e72	2026-12-26 14:25:45.274778+05:30	2026-12-26 14:25:45.307614+05:30	\N	1	8389482e-c5bc-4f1a-9ead-a0584f205bae	FG/2026-27/0016	b409f85a-e268-4ce2-ba4b-4306ce97304a	Rhea More	9860000010	Two Wheeler Course	1	On joining	2026-12-26	f	1750.00	1750.00	PAID
df23ff7a-70cc-4681-8945-d1309e95e91d	2026-12-26 14:25:45.274778+05:30	2026-12-26 14:25:45.307614+05:30	\N	1	8389482e-c5bc-4f1a-9ead-a0584f205bae	FG/2026-27/0016	b409f85a-e268-4ce2-ba4b-4306ce97304a	Rhea More	9860000010	Two Wheeler Course	2	Before test	\N	t	1750.00	1750.00	PAID
fce42428-82b6-4d2f-ac57-98c5d88b651a	2026-12-26 14:25:45.592747+05:30	2026-12-26 14:25:45.626319+05:30	\N	1	35487275-0c7c-48fc-8e22-908d5d3986e6	FG/2026-27/0017	c31ddb77-15d4-46d9-9b50-e57fbf1a7e88	Nikhil Kulkarni	9860000011	Two Wheeler Course	1	On joining	2026-12-26	f	1750.00	1750.00	PAID
8bdedbc2-59fd-411d-b567-1ea8920a1afe	2026-12-26 14:25:45.593063+05:30	2026-12-26 14:25:45.626319+05:30	\N	1	35487275-0c7c-48fc-8e22-908d5d3986e6	FG/2026-27/0017	c31ddb77-15d4-46d9-9b50-e57fbf1a7e88	Nikhil Kulkarni	9860000011	Two Wheeler Course	2	Before test	\N	t	1750.00	1750.00	PAID
85c7006d-fb5a-40ce-a072-b0c9136bccab	2026-12-26 14:35:39.013454+05:30	2026-12-26 14:35:39.013454+05:30	\N	0	4c80bfc9-df0a-47fc-bd9d-380d4efe2575	FG/2026-27/0018	5da934d3-dc08-4791-98e3-247822471643	Pranav Gaikwad	9860000013	Car Learner Course	2	Before test	\N	t	3750.00	0.00	PENDING
3bc2222a-229d-49bc-9b9b-8b4963db5594	2026-12-26 14:25:44.597932+05:30	2026-12-26 14:25:44.597932+05:30	\N	0	1f7d902c-d59d-4eb6-882a-95c7b9e924b9	FG/2026-27/0013	4f9022cd-751f-41c4-a967-67a3ebc4dec8	Pooja Rane	9860000008	Car Learner + Licence Course	1	On joining	2026-12-23	f	5250.00	0.00	PENDING
c46c9afc-0d54-4102-8e49-928ca83a48e4	2026-12-26 14:35:39.013454+05:30	2026-12-26 14:35:39.013454+05:30	\N	0	4c80bfc9-df0a-47fc-bd9d-380d4efe2575	FG/2026-27/0018	5da934d3-dc08-4791-98e3-247822471643	Pranav Gaikwad	9860000013	Car Learner Course	1	On joining	2026-12-23	f	3750.00	0.00	PENDING
6a8a3ab7-7625-4789-b67f-151ec4cc2a52	2026-12-26 14:35:39.07436+05:30	2026-12-26 14:36:51.753131+05:30	\N	1	e9d867d9-4f0c-459b-87b5-513ee9480917	FG/2026-27/0019	da671fe5-d37f-4786-a09a-b5b777ee5686	Sneha Deshmukh	9860000014	Car Learner Course	1	On joining	2026-12-26	f	3500.00	3500.00	PAID
ba7c8efa-6851-461c-b888-0bebb68cb910	2026-12-26 14:35:39.07436+05:30	2026-12-26 14:36:51.753131+05:30	\N	1	e9d867d9-4f0c-459b-87b5-513ee9480917	FG/2026-27/0019	da671fe5-d37f-4786-a09a-b5b777ee5686	Sneha Deshmukh	9860000014	Car Learner Course	2	Before test	\N	t	3500.00	3500.00	PAID
832d4b60-98bb-4ac7-9004-a5eb83cd86a7	2026-12-26 14:35:39.45536+05:30	2026-12-26 14:35:39.45536+05:30	\N	0	6a6c0885-10ed-4074-832b-537943390457	FG/2026-27/0025	b68e3c67-869d-411f-a28b-5909ce60fff4	Aarohi Patil	9860000020	Two Wheeler Course	1	On joining	2026-12-26	f	1750.00	0.00	PENDING
889a66d2-6ac5-4852-893d-2ff61d7dd570	2026-12-26 14:35:39.45536+05:30	2026-12-26 14:35:39.45536+05:30	\N	0	6a6c0885-10ed-4074-832b-537943390457	FG/2026-27/0025	b68e3c67-869d-411f-a28b-5909ce60fff4	Aarohi Patil	9860000020	Two Wheeler Course	2	Before test	\N	t	1750.00	0.00	PENDING
681eec2f-160f-4e41-bbca-6e4a41b0ce27	2026-12-26 14:35:39.140602+05:30	2026-12-26 14:36:51.712693+05:30	\N	1	5f4a079b-4063-49d9-9fe8-5963c757c312	FG/2026-27/0020	6b8b9a0d-9785-4981-9c74-da7b79e8676a	Rohan Apte	9860000015	Car Learner + Licence Course	1	On joining	2026-12-26	f	5250.00	5250.00	PAID
b176371d-27c2-4411-ba9b-0789c784359d	2026-12-26 14:35:39.140602+05:30	2026-12-26 14:36:51.712693+05:30	\N	1	5f4a079b-4063-49d9-9fe8-5963c757c312	FG/2026-27/0020	6b8b9a0d-9785-4981-9c74-da7b79e8676a	Rohan Apte	9860000015	Car Learner + Licence Course	2	Before test	\N	t	5250.00	5250.00	PAID
3b678c63-b999-4916-974c-87f77cb19c15	2026-12-26 14:38:49.616248+05:30	2026-12-26 14:38:49.65093+05:30	\N	1	d63420f7-b56f-4a81-89d1-1bbfb6d5d9cf	FG/2026-27/0051	9a07d8fe-c563-4c9b-995c-9ee12e7dc091	Varun Naik	9860000050	Two Wheeler Course	1	On joining	2026-12-26	f	1750.00	1750.00	PAID
e0a8dced-e76a-4d48-a9b5-7370b195b087	2026-12-26 14:38:49.616248+05:30	2026-12-26 14:38:49.65093+05:30	\N	1	d63420f7-b56f-4a81-89d1-1bbfb6d5d9cf	FG/2026-27/0051	9a07d8fe-c563-4c9b-995c-9ee12e7dc091	Varun Naik	9860000050	Two Wheeler Course	2	Before test	\N	t	1750.00	1750.00	PAID
b4dbd487-12f8-4e2e-96f6-111bf05322e2	2026-12-26 14:38:51.254865+05:30	2026-12-26 14:38:51.254865+05:30	\N	0	bc4e2034-4ade-4653-9084-db9233b87638	FG/2026-27/0056	8458e74b-b00c-48a5-99e1-c499b4f44837	Saanvi Thorat	9860000055	Car Learner + Licence Course	2	Before test	\N	t	5250.00	0.00	PENDING
0324296c-05a1-47a2-87f8-fecc2b16af9e	2026-12-26 14:38:51.254865+05:30	2026-12-26 14:38:51.291229+05:30	\N	1	bc4e2034-4ade-4653-9084-db9233b87638	FG/2026-27/0056	8458e74b-b00c-48a5-99e1-c499b4f44837	Saanvi Thorat	9860000055	Car Learner + Licence Course	1	On joining	2026-12-26	f	5250.00	5250.00	PAID
c5eac499-abd2-4595-a8ec-11cc7a392862	2026-12-26 14:35:39.207052+05:30	2026-12-26 14:35:39.207052+05:30	\N	0	2fbfbb4a-0560-4729-aaab-a1e965cbf2b4	FG/2026-27/0021	739ee8b4-8a03-47ce-8128-a82123db8d9b	Vaishnavi Kadam	9860000016	Car Learner + Licence Course	2	Before test	\N	t	5250.00	0.00	PENDING
77eaf395-965a-4c34-809c-7f04604a0330	2026-12-26 14:35:39.207052+05:30	2026-12-26 14:36:51.683341+05:30	\N	1	2fbfbb4a-0560-4729-aaab-a1e965cbf2b4	FG/2026-27/0021	739ee8b4-8a03-47ce-8128-a82123db8d9b	Vaishnavi Kadam	9860000016	Car Learner + Licence Course	1	On joining	2026-12-26	f	5250.00	5000.00	PART_PAID
fa7947a8-55ec-44ed-b7cb-936b750eb9b2	2026-12-26 14:38:49.931752+05:30	2026-12-26 14:38:49.968935+05:30	\N	1	ed3a2052-c440-4e53-85aa-36d20f892b53	FG/2026-27/0052	99882b7d-0b1c-4238-b302-772ef279ab85	Kavya Bhosale	9860000051	Two Wheeler Course	1	On joining	2026-12-26	f	1750.00	1750.00	PAID
5d77f3b1-cbc0-48ce-a167-d71d688b01a1	2026-12-26 14:38:49.931752+05:30	2026-12-26 14:38:49.968935+05:30	\N	1	ed3a2052-c440-4e53-85aa-36d20f892b53	FG/2026-27/0052	99882b7d-0b1c-4238-b302-772ef279ab85	Kavya Bhosale	9860000051	Two Wheeler Course	2	Before test	\N	t	1750.00	1750.00	PAID
9a73ef21-b1c0-4032-86bf-e36eef08b909	2026-12-26 14:38:51.669546+05:30	2026-12-26 14:38:51.669546+05:30	\N	0	c06fcb75-025a-474e-8186-2af1e17e59e2	FG/2026-27/0057	eae1e5b5-04a9-4e46-853b-e707a9c7243c	Aniket Deshmukh	9860000056	Car Learner + Licence Course	2	Before test	\N	t	5000.00	0.00	PENDING
130386ec-f009-4f3c-a0b1-23ec3d3f0caa	2026-12-26 14:38:51.669546+05:30	2026-12-26 14:38:51.728069+05:30	\N	1	c06fcb75-025a-474e-8186-2af1e17e59e2	FG/2026-27/0057	eae1e5b5-04a9-4e46-853b-e707a9c7243c	Aniket Deshmukh	9860000056	Car Learner + Licence Course	1	On joining	2026-12-26	f	5000.00	5000.00	PAID
13584923-fa70-4ee9-b983-fdf734545a0a	2026-12-26 14:38:50.261805+05:30	2026-12-26 14:38:50.302351+05:30	\N	1	86c9dd05-5b23-41f8-be90-cd2e5e80c3a3	FG/2026-27/0053	e114e8b0-a87f-4229-841d-f15c54b8d8ca	Tejas Salunkhe	9860000052	Car Learner Course	1	On joining	2026-12-26	f	3750.00	3750.00	PAID
c091d71e-4e45-41bc-b251-7f2657724af5	2026-12-26 14:38:50.261805+05:30	2026-12-26 14:38:50.302351+05:30	\N	1	86c9dd05-5b23-41f8-be90-cd2e5e80c3a3	FG/2026-27/0053	e114e8b0-a87f-4229-841d-f15c54b8d8ca	Tejas Salunkhe	9860000052	Car Learner Course	2	Before test	\N	t	3750.00	3750.00	PAID
d49c10de-2e56-404e-8ae8-eefe296e221a	2026-12-26 14:35:39.333665+05:30	2026-12-26 14:36:51.628685+05:30	\N	1	3e8d791b-2b81-4689-ba22-e892539dbb1d	FG/2026-27/0023	a0b1c28e-55fb-4f80-a14a-a0c8cfed8cdf	Gauri Kale	9860000018	Car Learner + Licence Course	1	On joining	2026-12-26	f	5250.00	5250.00	PAID
1e32c6cb-85ec-4521-8dce-87cbe535fb10	2026-12-26 14:35:39.333665+05:30	2026-12-26 14:36:51.628685+05:30	\N	1	3e8d791b-2b81-4689-ba22-e892539dbb1d	FG/2026-27/0023	a0b1c28e-55fb-4f80-a14a-a0c8cfed8cdf	Gauri Kale	9860000018	Car Learner + Licence Course	2	Before test	\N	t	5250.00	5250.00	PAID
3dc295a5-f3d3-443f-aa5b-563d4e56a6cb	2026-12-26 14:35:39.277446+05:30	2026-12-26 14:36:51.648581+05:30	\N	1	b80e7234-9f1f-40d7-82aa-c4bca90235ed	FG/2026-27/0022	eb01a985-386c-43ce-8179-9a4373887d89	Sahil Joshi	9860000017	Car Learner + Licence Course	1	On joining	2026-12-26	f	5250.00	5250.00	PAID
ff577dd4-c354-474a-82fe-02448a26d6d2	2026-12-26 14:35:39.277446+05:30	2026-12-26 14:36:51.648581+05:30	\N	1	b80e7234-9f1f-40d7-82aa-c4bca90235ed	FG/2026-27/0022	eb01a985-386c-43ce-8179-9a4373887d89	Sahil Joshi	9860000017	Car Learner + Licence Course	2	Before test	\N	t	5250.00	3250.00	PART_PAID
9aa94c17-af33-43d9-ab5f-2de8845b0aa2	2026-12-26 14:38:52.021879+05:30	2026-12-26 14:38:52.021879+05:30	\N	0	24482d09-e472-449c-85cb-90f3cca458cb	FG/2026-27/0058	fb737881-6ede-4096-a010-16a2b4a2d9b7	Aditi More	9860000057	Car Learner + Licence Course	2	Before test	\N	t	5250.00	0.00	PENDING
3d5b5c4b-7e63-4140-9db7-20e8abd3155c	2026-12-26 14:38:52.021879+05:30	2026-12-26 14:38:52.064688+05:30	\N	1	24482d09-e472-449c-85cb-90f3cca458cb	FG/2026-27/0058	fb737881-6ede-4096-a010-16a2b4a2d9b7	Aditi More	9860000057	Car Learner + Licence Course	1	On joining	2026-12-26	f	5250.00	5250.00	PAID
6bd4bd63-abd1-4fc4-8536-0d25560e9b08	2026-12-26 14:35:39.381577+05:30	2026-12-26 14:36:04.962242+05:30	\N	1	f4e220d5-da57-42bb-bb5d-197bab0625cf	FG/2026-27/0024	ecf3166f-aef0-4d02-bcf9-04a610b1f0bf	Siddharth Salunkhe	9860000019	Refresher Driving Lessons	1	On joining	2026-12-26	f	1750.00	1750.00	PAID
7cce05a4-11a5-453f-9ff3-efb8e7d1cb54	2026-12-26 14:35:39.381577+05:30	2026-12-26 14:36:51.604715+05:30	\N	2	f4e220d5-da57-42bb-bb5d-197bab0625cf	FG/2026-27/0024	ecf3166f-aef0-4d02-bcf9-04a610b1f0bf	Siddharth Salunkhe	9860000019	Refresher Driving Lessons	2	Before test	\N	t	1750.00	1250.00	PART_PAID
4b4af4b9-3a75-4a4d-b267-326321599026	2026-12-26 14:37:48.782017+05:30	2026-12-26 14:37:48.782017+05:30	\N	0	8b0ba712-3ff0-4372-91b6-06f49d0f7d8d	FG/2026-27/0026	ca060d8b-bb20-4ab9-a727-a51cd7d7bf29	Pooja Kadam	9860000025	Car Learner + Licence Course	2	Before test	\N	t	5250.00	0.00	PENDING
9f16aeff-161a-41f5-a3ce-bde04614b1be	2026-12-26 14:37:48.782017+05:30	2026-12-26 14:37:48.850373+05:30	\N	1	8b0ba712-3ff0-4372-91b6-06f49d0f7d8d	FG/2026-27/0026	ca060d8b-bb20-4ab9-a727-a51cd7d7bf29	Pooja Kadam	9860000025	Car Learner + Licence Course	1	On joining	2026-12-26	f	5250.00	5250.00	PAID
43d740ed-0a78-4c02-90cc-a2831c6af5b2	2026-12-26 14:37:49.163308+05:30	2026-12-26 14:37:49.163308+05:30	\N	0	ef1b7788-2ff6-4c8c-b1b1-eda0c7bbd62a	FG/2026-27/0027	68d1665c-b287-4a8a-a754-f66553372def	Yash More	9860000026	Car Learner + Licence Course	2	Before test	\N	t	5250.00	0.00	PENDING
3edea31b-39d2-48f0-a6dc-b2d3c30a4bb3	2026-12-26 14:37:49.163308+05:30	2026-12-26 14:37:49.242937+05:30	\N	1	ef1b7788-2ff6-4c8c-b1b1-eda0c7bbd62a	FG/2026-27/0027	68d1665c-b287-4a8a-a754-f66553372def	Yash More	9860000026	Car Learner + Licence Course	1	On joining	2026-12-26	f	5250.00	5250.00	PAID
31efdf56-2a1a-404a-8a48-8d80ae06ba13	2026-12-26 14:37:49.588537+05:30	2026-12-26 14:37:49.588537+05:30	\N	0	259add49-e7bf-483a-91a2-7205c7e262f0	FG/2026-27/0028	66d76045-d92a-4100-865c-07b5e03304be	Sahil More	9860000027	Car Learner + Licence Course	2	Before test	\N	t	5250.00	0.00	PENDING
b46abb82-ea9c-4a2d-b062-2a1af3bbb6ba	2026-12-26 14:37:49.588537+05:30	2026-12-26 14:37:49.636286+05:30	\N	1	259add49-e7bf-483a-91a2-7205c7e262f0	FG/2026-27/0028	66d76045-d92a-4100-865c-07b5e03304be	Sahil More	9860000027	Car Learner + Licence Course	1	On joining	2026-12-26	f	5250.00	5250.00	PAID
1e64e87d-a09b-46c4-a5ac-33cb37cd4b46	2026-12-26 14:37:49.874076+05:30	2026-12-26 14:37:49.874076+05:30	\N	0	8f7bbeee-a135-45b4-be6f-7d346c110be4	FG/2026-27/0029	bce39c75-ba31-4f2d-8f7e-b6fae8bd4b3c	Sahil Kulkarni	9860000028	Car Learner + Licence Course	1	On joining	2026-12-26	f	5000.00	0.00	PENDING
5fe24e73-e7d4-4f5a-aca2-ebef6b0e5067	2026-12-26 14:37:49.874076+05:30	2026-12-26 14:37:49.874076+05:30	\N	0	8f7bbeee-a135-45b4-be6f-7d346c110be4	FG/2026-27/0029	bce39c75-ba31-4f2d-8f7e-b6fae8bd4b3c	Sahil Kulkarni	9860000028	Car Learner + Licence Course	2	Before test	\N	t	5000.00	0.00	PENDING
25fac819-1697-4fcf-b052-38e6587ee22c	2026-12-26 14:37:50.095814+05:30	2026-12-26 14:37:50.095814+05:30	\N	0	7c801c6b-7a9f-442a-b00a-fa3e8375e331	FG/2026-27/0030	caac6568-38c7-4b32-9715-53dbbc282e51	Saanvi Gaikwad	9860000029	Refresher Driving Lessons	1	On joining	2026-12-26	f	1750.00	0.00	PENDING
df2d94e4-7b99-465f-b504-125ca99c67c7	2026-12-26 14:37:50.095814+05:30	2026-12-26 14:37:50.095814+05:30	\N	0	7c801c6b-7a9f-442a-b00a-fa3e8375e331	FG/2026-27/0030	caac6568-38c7-4b32-9715-53dbbc282e51	Saanvi Gaikwad	9860000029	Refresher Driving Lessons	2	Before test	\N	t	1750.00	0.00	PENDING
9f777a0e-a948-4f16-938d-c1993807e9c1	2026-12-26 14:37:50.362099+05:30	2026-12-26 14:37:50.402745+05:30	\N	1	8ceda657-0d3b-4781-b91b-6efbde28698f	FG/2026-27/0031	9ae016f4-4538-48c2-8a04-3e34bfcc2856	Pranav Chavan	9860000030	Two Wheeler Course	1	On joining	2026-12-26	f	1750.00	1750.00	PAID
ea3849f3-156d-46e9-9871-0e16a2c3819c	2026-12-26 14:37:50.362099+05:30	2026-12-26 14:37:50.402745+05:30	\N	1	8ceda657-0d3b-4781-b91b-6efbde28698f	FG/2026-27/0031	9ae016f4-4538-48c2-8a04-3e34bfcc2856	Pranav Chavan	9860000030	Two Wheeler Course	2	Before test	\N	t	1750.00	1750.00	PAID
de790d5b-bef2-46b7-b3ba-8db3d590fc3d	2026-12-26 14:37:50.714215+05:30	2026-12-26 14:37:50.772242+05:30	\N	1	5a1bfcad-4f68-4b0d-8dbc-cb0bc207a31d	FG/2026-27/0032	ed0645ca-59be-4883-8c9c-5bff41bf3e15	Ananya Rane	9860000031	Two Wheeler Course	1	On joining	2026-12-26	f	1750.00	1750.00	PAID
85cfacda-08d8-4099-8a97-80f8f93098c2	2026-12-26 14:37:50.714215+05:30	2026-12-26 14:37:50.772242+05:30	\N	1	5a1bfcad-4f68-4b0d-8dbc-cb0bc207a31d	FG/2026-27/0032	ed0645ca-59be-4883-8c9c-5bff41bf3e15	Ananya Rane	9860000031	Two Wheeler Course	2	Before test	\N	t	1750.00	1750.00	PAID
e97a5671-7ee3-4063-b101-ed6d74245a0a	2026-12-26 14:37:51.020256+05:30	2026-12-26 14:37:51.05343+05:30	\N	1	f02ba279-1d50-4fa8-ae66-9fbbc9846a35	FG/2026-27/0033	19bc9c59-bb06-4554-9fd8-3239d1b060ec	Tejas Bhosale	9860000032	Car Learner Course	1	On joining	2026-12-26	f	3750.00	3750.00	PAID
fc0b3b77-824a-4837-ab94-b9d69b98fff4	2026-12-26 14:37:51.020256+05:30	2026-12-26 14:37:51.05343+05:30	\N	1	f02ba279-1d50-4fa8-ae66-9fbbc9846a35	FG/2026-27/0033	19bc9c59-bb06-4554-9fd8-3239d1b060ec	Tejas Bhosale	9860000032	Car Learner Course	2	Before test	\N	t	3750.00	3750.00	PAID
3a14200c-236a-48df-af28-b71a5a44f456	2026-12-26 14:37:51.127793+05:30	2026-12-26 14:37:51.177908+05:30	\N	1	4e112eaf-6f10-4bb9-8c1d-fd5d5ac1994b	FG/2026-27/0034	a27071b1-9699-4879-ac1a-d288f820800f	Shruti Sawant	9860000033	Car Learner Course	1	On joining	2026-12-26	f	3750.00	3750.00	PAID
753ae4b9-53fc-4160-ad20-76614b311917	2026-12-26 14:37:51.127793+05:30	2026-12-26 14:37:51.177908+05:30	\N	1	4e112eaf-6f10-4bb9-8c1d-fd5d5ac1994b	FG/2026-27/0034	a27071b1-9699-4879-ac1a-d288f820800f	Shruti Sawant	9860000033	Car Learner Course	2	Before test	\N	t	3750.00	3750.00	PAID
709559db-28bc-4b1b-b76d-774931f93f9c	2026-12-26 14:37:51.284566+05:30	2026-12-26 14:37:51.315887+05:30	\N	1	6561cbd8-82d7-4285-b51d-01f2d84539f4	FG/2026-27/0035	661272ce-16a8-4d27-b6d6-e1b5a8b06b7b	Nandini Rane	9860000034	Car Learner Course	1	On joining	2026-12-26	f	3750.00	3750.00	PAID
3b881891-8abd-4edf-9e91-0c812b9075f1	2026-12-26 14:37:51.284566+05:30	2026-12-26 14:37:51.315887+05:30	\N	1	6561cbd8-82d7-4285-b51d-01f2d84539f4	FG/2026-27/0035	661272ce-16a8-4d27-b6d6-e1b5a8b06b7b	Nandini Rane	9860000034	Car Learner Course	2	Before test	\N	t	3750.00	3750.00	PAID
d0d3cf27-9737-49af-846f-f05c9ef99ca6	2026-12-26 14:37:51.415071+05:30	2026-12-26 14:37:51.415071+05:30	\N	0	90056fcf-0d3c-4532-98dc-47ab9225f686	FG/2026-27/0036	027805bf-ed9e-41e0-8895-0931412e2d2c	Akshay Joshi	9860000035	Car Learner + Licence Course	2	Before test	\N	t	5000.00	0.00	PENDING
5939ec5e-74b9-4b25-b9f3-eb94035ab4a5	2026-12-26 14:37:51.415071+05:30	2026-12-26 14:37:51.445593+05:30	\N	1	90056fcf-0d3c-4532-98dc-47ab9225f686	FG/2026-27/0036	027805bf-ed9e-41e0-8895-0931412e2d2c	Akshay Joshi	9860000035	Car Learner + Licence Course	1	On joining	2026-12-26	f	5000.00	5000.00	PAID
33ab858f-0585-4d96-a306-299fee532176	2026-12-26 14:37:51.520991+05:30	2026-12-26 14:37:51.520991+05:30	\N	0	65cd975d-2605-4ebe-a54f-2b64e570d914	FG/2026-27/0037	65f1b5d3-77ba-4063-a41a-7b3bf5902a4b	Nandini More	9860000036	Car Learner + Licence Course	2	Before test	\N	t	5250.00	0.00	PENDING
8d33d7ab-e6c5-4442-b9f4-10459727e443	2026-12-26 14:37:51.520991+05:30	2026-12-26 14:37:51.570162+05:30	\N	1	65cd975d-2605-4ebe-a54f-2b64e570d914	FG/2026-27/0037	65f1b5d3-77ba-4063-a41a-7b3bf5902a4b	Nandini More	9860000036	Car Learner + Licence Course	1	On joining	2026-12-26	f	5250.00	5250.00	PAID
e4522a2b-f295-4763-a7f3-687f798176ba	2026-12-26 14:37:51.652904+05:30	2026-12-26 14:37:51.652904+05:30	\N	0	cb144492-5e8a-465f-a2c3-2d2e604e54c0	FG/2026-27/0038	00e36a75-7faa-409c-9ec1-270873b80cc8	Aarav Kadam	9860000037	Car Learner + Licence Course	2	Before test	\N	t	5250.00	0.00	PENDING
ac53995a-0670-45f9-8bfc-75a6c31a7c93	2026-12-26 14:37:51.652904+05:30	2026-12-26 14:37:51.695225+05:30	\N	1	cb144492-5e8a-465f-a2c3-2d2e604e54c0	FG/2026-27/0038	00e36a75-7faa-409c-9ec1-270873b80cc8	Aarav Kadam	9860000037	Car Learner + Licence Course	1	On joining	2026-12-26	f	5250.00	5250.00	PAID
5d549d1b-0064-4e1c-a264-37e9d9e5c0bb	2026-12-26 14:37:51.799217+05:30	2026-12-26 14:37:51.799217+05:30	\N	0	dedbb07c-2c17-444f-b8df-c12577c72873	FG/2026-27/0039	d6c6c5e7-e5e0-4aa6-bdbc-d9c6ce8d06b6	Pooja Pawar	9860000038	Car Learner + Licence Course	1	On joining	2026-12-26	f	5250.00	0.00	PENDING
32927c18-b566-4678-b3a8-52f080660f12	2026-12-26 14:37:51.799217+05:30	2026-12-26 14:37:51.799217+05:30	\N	0	dedbb07c-2c17-444f-b8df-c12577c72873	FG/2026-27/0039	d6c6c5e7-e5e0-4aa6-bdbc-d9c6ce8d06b6	Pooja Pawar	9860000038	Car Learner + Licence Course	2	Before test	\N	t	5250.00	0.00	PENDING
9c418b75-355f-47fc-aa8d-6d6d0a97770a	2026-12-26 14:37:52.008396+05:30	2026-12-26 14:37:52.008396+05:30	\N	0	d601142e-b5be-4bde-8557-d2ad0ee646d0	FG/2026-27/0040	8bed5975-9db8-419d-af17-e6f29767721e	Sakshi Kulkarni	9860000039	Refresher Driving Lessons	1	On joining	2026-12-26	f	1750.00	0.00	PENDING
83b3b9ad-342c-495f-a3c6-c9470213791e	2026-12-26 14:37:52.008396+05:30	2026-12-26 14:37:52.008396+05:30	\N	0	d601142e-b5be-4bde-8557-d2ad0ee646d0	FG/2026-27/0040	8bed5975-9db8-419d-af17-e6f29767721e	Sakshi Kulkarni	9860000039	Refresher Driving Lessons	2	Before test	\N	t	1750.00	0.00	PENDING
18ed3ca9-e425-415d-8854-ced3314fd143	2026-12-26 14:37:52.133481+05:30	2026-12-26 14:37:52.181617+05:30	\N	1	ef8b3dfa-feda-496a-a239-40f16463ff7f	FG/2026-27/0041	3784f7f8-5cb2-4d74-940b-f9768e5e7172	Atharva Sawant	9860000040	Two Wheeler Course	1	On joining	2026-12-26	f	1750.00	1750.00	PAID
46084162-e0ad-4a0c-b715-f7a59fa5120c	2026-12-26 14:37:52.134629+05:30	2026-12-26 14:37:52.181617+05:30	\N	1	ef8b3dfa-feda-496a-a239-40f16463ff7f	FG/2026-27/0041	3784f7f8-5cb2-4d74-940b-f9768e5e7172	Atharva Sawant	9860000040	Two Wheeler Course	2	Before test	\N	t	1750.00	1750.00	PAID
2ce15444-c008-4d2c-8c12-4e7b83d24ae2	2026-12-26 14:37:52.322793+05:30	2026-12-26 14:37:52.356646+05:30	\N	1	aab4127a-5493-4f8d-9126-bb0e3c0351f6	FG/2026-27/0042	082a4b00-7318-4626-b0dc-02cd8dfb2afd	Karan Sawant	9860000041	Two Wheeler Course	1	On joining	2026-12-26	f	1750.00	1750.00	PAID
0941cd91-b5fe-451d-9411-debb23ec78cb	2026-12-26 14:37:52.322793+05:30	2026-12-26 14:37:52.356646+05:30	\N	1	aab4127a-5493-4f8d-9126-bb0e3c0351f6	FG/2026-27/0042	082a4b00-7318-4626-b0dc-02cd8dfb2afd	Karan Sawant	9860000041	Two Wheeler Course	2	Before test	\N	t	1750.00	1750.00	PAID
4447d50e-2fb7-4d95-91bc-64a87432b25c	2026-12-26 14:37:53.312713+05:30	2026-12-26 14:37:53.312713+05:30	\N	0	e4feb080-2cfc-4406-bcba-5786694430f5	FG/2026-27/0049	94124aa8-8a77-4307-ac76-2037f91acca4	Yash Gokhale	9860000048	Car Learner + Licence Course	1	On joining	2026-12-26	f	5250.00	0.00	PENDING
e1474b8e-3ca3-4e19-a95b-020cb340413a	2026-12-26 14:37:52.430696+05:30	2026-12-26 14:37:52.480773+05:30	\N	1	4ad7a272-f478-480c-aa3a-096b8f743771	FG/2026-27/0043	11f7d9c8-44ee-45fd-8a36-a566266865dd	Yash Sawant	9860000042	Car Learner Course	1	On joining	2026-12-26	f	3500.00	3500.00	PAID
4220df4a-8f38-4c5e-8479-177d4ad288e5	2026-12-26 14:37:52.430696+05:30	2026-12-26 14:37:52.480773+05:30	\N	1	4ad7a272-f478-480c-aa3a-096b8f743771	FG/2026-27/0043	11f7d9c8-44ee-45fd-8a36-a566266865dd	Yash Sawant	9860000042	Car Learner Course	2	Before test	\N	t	3500.00	3500.00	PAID
7a3f7c2f-e07c-436c-8ef4-894216bd8783	2026-12-26 14:38:50.554547+05:30	2026-12-26 14:38:50.596231+05:30	\N	1	cecf7f2c-95f7-4e26-8a28-b20ca82b94b9	FG/2026-27/0054	b76ada6c-13be-41b7-a479-618ae5669367	Tanvi Deshmukh	9860000053	Car Learner Course	1	On joining	2026-12-26	f	3750.00	3750.00	PAID
6969e3b6-be0b-451e-a79d-114758c8c97b	2026-12-26 14:38:50.554547+05:30	2026-12-26 14:38:50.596231+05:30	\N	1	cecf7f2c-95f7-4e26-8a28-b20ca82b94b9	FG/2026-27/0054	b76ada6c-13be-41b7-a479-618ae5669367	Tanvi Deshmukh	9860000053	Car Learner Course	2	Before test	\N	t	3750.00	3750.00	PAID
2cd68f79-307e-4043-b4ae-5074f3d98b05	2026-12-26 14:37:52.5505+05:30	2026-12-26 14:37:52.599053+05:30	\N	1	9f6a2e28-037a-4468-9ad4-ea14240fe8f2	FG/2026-27/0044	425f1751-a1d1-4134-a6d1-6f6009f17766	Diya Kale	9860000043	Car Learner Course	1	On joining	2026-12-26	f	3750.00	3750.00	PAID
3840fb1b-c13c-41b3-b69d-7baa6c346086	2026-12-26 14:37:52.5505+05:30	2026-12-26 14:37:52.599053+05:30	\N	1	9f6a2e28-037a-4468-9ad4-ea14240fe8f2	FG/2026-27/0044	425f1751-a1d1-4134-a6d1-6f6009f17766	Diya Kale	9860000043	Car Learner Course	2	Before test	\N	t	3750.00	3750.00	PAID
9acce32b-1406-4a3e-8dc8-69fc9af4bb4c	2026-12-26 14:37:53.176001+05:30	2026-12-26 14:37:53.176001+05:30	\N	0	0bf0145b-04ab-4d7d-a0a2-a74a6b7e438b	FG/2026-27/0048	f5a8d68e-3a70-44e5-85a9-d9eddef4c85a	Ananya Gaikwad	9860000047	Car Learner + Licence Course	2	Before test	\N	t	5250.00	0.00	PENDING
4293a660-dd9c-4630-bdca-fca565989d30	2026-12-26 14:37:53.176001+05:30	2026-12-26 14:37:53.205556+05:30	\N	1	0bf0145b-04ab-4d7d-a0a2-a74a6b7e438b	FG/2026-27/0048	f5a8d68e-3a70-44e5-85a9-d9eddef4c85a	Ananya Gaikwad	9860000047	Car Learner + Licence Course	1	On joining	2026-12-26	f	5250.00	5250.00	PAID
5317e4e1-3422-41f5-91d1-962075e29089	2026-12-26 14:38:50.868037+05:30	2026-12-26 14:38:50.916915+05:30	\N	1	c88f4ffa-64a9-4eff-a5bd-ba82a4126af3	FG/2026-27/0055	b2305bdf-f8bc-4f6e-a438-a6b21b2de052	Karan Kadam	9860000054	Car Learner Course	1	On joining	2026-12-26	f	3750.00	3750.00	PAID
8a15ced4-357c-436f-8e6c-1585354d71ae	2026-12-26 14:38:50.868037+05:30	2026-12-26 14:38:50.916915+05:30	\N	1	c88f4ffa-64a9-4eff-a5bd-ba82a4126af3	FG/2026-27/0055	b2305bdf-f8bc-4f6e-a438-a6b21b2de052	Karan Kadam	9860000054	Car Learner Course	2	Before test	\N	t	3750.00	3750.00	PAID
51c23b20-2e07-4f0f-bf6d-16189cd76fd6	2026-12-26 14:37:52.709155+05:30	2026-12-26 14:37:52.732631+05:30	\N	1	aa108e6d-3f79-4f2d-bd25-04e6314f4cec	FG/2026-27/0045	ec5a2f1a-c4e2-4c52-b495-b39198bb1c1e	Pooja Patil	9860000044	Car Learner Course	1	On joining	2026-12-26	f	3750.00	3750.00	PAID
18d74dd9-c807-4d12-af32-87b00ba4448f	2026-12-26 14:37:52.709155+05:30	2026-12-26 14:37:52.732631+05:30	\N	1	aa108e6d-3f79-4f2d-bd25-04e6314f4cec	FG/2026-27/0045	ec5a2f1a-c4e2-4c52-b495-b39198bb1c1e	Pooja Patil	9860000044	Car Learner Course	2	Before test	\N	t	3750.00	3750.00	PAID
3f1bf3b8-fd06-4fcb-a14b-d04c0851858d	2026-12-26 14:37:52.877251+05:30	2026-12-26 14:37:52.877251+05:30	\N	0	7328f53d-bba4-435f-acb2-eb028cbb2a01	FG/2026-27/0046	fe801d30-ddb5-45e0-a748-2445a92496dc	Sakshi Patil	9860000045	Car Learner + Licence Course	2	Before test	\N	t	5250.00	0.00	PENDING
62954fba-b413-4627-82ec-55c80f108cd1	2026-12-26 14:37:52.877251+05:30	2026-12-26 14:37:52.907971+05:30	\N	1	7328f53d-bba4-435f-acb2-eb028cbb2a01	FG/2026-27/0046	fe801d30-ddb5-45e0-a748-2445a92496dc	Sakshi Patil	9860000045	Car Learner + Licence Course	1	On joining	2026-12-26	f	5250.00	5250.00	PAID
53b3efe1-81ce-4f31-9e99-69a4782a7898	2026-12-26 14:37:53.023267+05:30	2026-12-26 14:37:53.023267+05:30	\N	0	c7fd9174-ef97-45c8-80cf-845f841ed183	FG/2026-27/0047	1d9350b8-1736-43c6-9c4c-8c46c9929adc	Pranav Kale	9860000046	Car Learner + Licence Course	2	Before test	\N	t	5250.00	0.00	PENDING
b8102131-1920-4a21-9ba9-a4b475762c54	2026-12-26 14:37:53.023267+05:30	2026-12-26 14:37:53.074294+05:30	\N	1	c7fd9174-ef97-45c8-80cf-845f841ed183	FG/2026-27/0047	1d9350b8-1736-43c6-9c4c-8c46c9929adc	Pranav Kale	9860000046	Car Learner + Licence Course	1	On joining	2026-12-26	f	5250.00	5250.00	PAID
6a1bacaf-bdcf-4f23-96c1-251c4bc9ee9b	2026-12-26 14:37:53.312713+05:30	2026-12-26 14:37:53.312713+05:30	\N	0	e4feb080-2cfc-4406-bcba-5786694430f5	FG/2026-27/0049	94124aa8-8a77-4307-ac76-2037f91acca4	Yash Gokhale	9860000048	Car Learner + Licence Course	2	Before test	\N	t	5250.00	0.00	PENDING
\.


--
-- Data for Name: invoice; Type: TABLE DATA; Schema: finance; Owner: -
--

COPY finance.invoice (id, created_at, updated_at, created_by_email, version, invoice_no, learner_id, learner_name, learner_phone, learner_email, learner_address, enrolment_id, course_code, course_name, school_name, school_address, school_gstin, issued_on, taxable_amount, cgst_amount, sgst_amount, school_fee_total, government_fee_total, grand_total, paid_amount, due_amount, status, cancel_reason, source_ref, pdf_path, replaces_invoice_id, credited_amount) FROM stdin;
7d95d82d-f302-4a98-960e-18b0a1fc3629	2026-12-26 14:25:40.75662+05:30	2026-12-26 14:25:40.904461+05:30	system	1	FG/2026-27/0001	c1c031dc-1761-434e-b8bf-2d733ff64bc1	Aarohi Patil	9860000000	test.learner@firstgear.local	Paud Road, Kothrud, Pune 411038	39d28575-6c93-4d87-aee0-c6ad3b02416a	TWO_WHEELER	Two Wheeler Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	2542.37	228.82	228.81	3000.00	0.00	3000.00	3000.00	0.00	PAID	\N	ENROLMENT:39d28575-6c93-4d87-aee0-c6ad3b02416a	\N	\N	0.00
034ee0f7-2a58-4e1b-ab44-767028250ddb	2026-12-26 14:25:41.026369+05:30	2026-12-26 14:25:41.026369+05:30	test.staff@firstgear.local	0	FG/2026-27/0002	c1c031dc-1761-434e-b8bf-2d733ff64bc1	Aarohi Patil	9860000000	test.learner@firstgear.local	\N	\N	TWO_WHEELER	Two Wheeler Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	0.00	0.00	0.00	0.00	500.00	500.00	0.00	500.00	ISSUED	\N	GOV_FEE:b0b7f9af-781d-4328-aa21-753c9267277f:9283239f-5e35-4588-881c-d7d77e918eda	\N	\N	0.00
d9fd06e7-9909-4e20-ba45-2dea495cd49d	2026-12-26 14:25:41.446195+05:30	2026-12-26 14:25:41.535701+05:30	system	1	FG/2026-27/0003	d3423994-4904-424f-aeec-06b9c2e47414	Aditya Pawar	9860000001	learner.local.1@demo.firstgear.test	Baner-Pashan Link Road, Baner, Pune 411045	d07fce93-b84b-477d-882a-faf4df0780af	TWO_WHEELER	Two Wheeler Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	2966.10	266.95	266.95	3500.00	0.00	3500.00	3500.00	0.00	PAID	\N	ENROLMENT:d07fce93-b84b-477d-882a-faf4df0780af	\N	\N	0.00
1cac8f8d-0519-4c85-a724-60c2fe234389	2026-12-26 14:25:41.920587+05:30	2026-12-26 14:25:41.984317+05:30	system	1	FG/2026-27/0004	97e46b81-7b94-4abc-9f42-efa8aae78e30	Aditi Sawant	9860000002	learner.local.2@demo.firstgear.test	Datta Mandir Road, Wakad, Pune 411057	7bfefb55-4c82-4236-aeaa-4ca1acec1dd3	CAR_LEARNER	Car Learner Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	6355.93	572.04	572.03	7500.00	0.00	7500.00	7500.00	0.00	PAID	\N	ENROLMENT:7bfefb55-4c82-4236-aeaa-4ca1acec1dd3	\N	\N	0.00
ed24236e-462d-489a-9618-b788b20d4279	2026-12-26 14:25:42.045099+05:30	2026-12-26 14:25:42.045099+05:30	test.staff@firstgear.local	0	FG/2026-27/0005	97e46b81-7b94-4abc-9f42-efa8aae78e30	Aditi Sawant	9860000002	learner.local.2@demo.firstgear.test	\N	\N	CAR_LEARNER	Car Learner Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	0.00	0.00	0.00	0.00	500.00	500.00	0.00	500.00	ISSUED	\N	GOV_FEE:69025863-e40b-4e54-ad24-b4ecd4bbdfcd:f517dc23-e6b6-4f31-9644-7cc2e5ade235	\N	\N	0.00
e438b331-b102-4f44-ab68-5b61a3df2b62	2026-12-26 14:25:42.374509+05:30	2026-12-26 14:25:42.436982+05:30	system	1	FG/2026-27/0006	5984d517-ee21-4247-ade2-3c40d084880c	Ameya Bhosale	9860000003	learner.local.3@demo.firstgear.test	Symbiosis Road, Viman Nagar, Pune 411014	da4da793-6c99-4d0d-911c-df4a305c3e90	CAR_LEARNER	Car Learner Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	6355.93	572.04	572.03	7500.00	0.00	7500.00	7500.00	0.00	PAID	\N	ENROLMENT:da4da793-6c99-4d0d-911c-df4a305c3e90	\N	\N	0.00
501dc0ed-8506-4a2b-b631-029e787d13f0	2026-12-26 14:25:42.744994+05:30	2026-12-26 14:25:42.810717+05:30	system	1	FG/2026-27/0007	5273cc8b-2658-4f8c-a7f3-ec80a1476866	Isha Jadhav	9860000004	learner.local.4@demo.firstgear.test	Magarpatta City Road, Hadapsar, Pune 411028	cb58e87f-04b3-43e9-a293-039b57fd97ca	CAR_LEARNER	Car Learner Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	6355.93	572.04	572.03	7500.00	0.00	7500.00	7500.00	0.00	PAID	\N	ENROLMENT:cb58e87f-04b3-43e9-a293-039b57fd97ca	\N	\N	0.00
b653d149-972a-4653-891c-0bd306836e25	2026-12-26 14:25:42.937123+05:30	2026-12-26 14:25:42.937123+05:30	test.staff@firstgear.local	0	FG/2026-27/0008	5273cc8b-2658-4f8c-a7f3-ec80a1476866	Isha Jadhav	9860000004	learner.local.4@demo.firstgear.test	\N	\N	CAR_LEARNER	Car Learner Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	0.00	0.00	0.00	0.00	500.00	500.00	0.00	500.00	ISSUED	\N	GOV_FEE:dca16698-6515-458f-8e4a-ae56d593c430:17149153-4a29-44a1-a45d-e0dfac4d2791	\N	\N	0.00
fb9a982c-10c2-41ed-abd0-2df1b9995374	2026-12-26 14:25:43.25588+05:30	2026-12-26 14:25:43.316872+05:30	system	1	FG/2026-27/0009	c32189b3-8887-44f3-a66f-65ab68a79422	Arjun Thorat	9860000005	learner.local.5@demo.firstgear.test	FC Road, Deccan Gymkhana, Pune 411004	fd2c45a9-71e7-4db2-9267-a31b14720030	CAR_LICENCE	Car Learner + Licence Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	8898.31	800.85	800.84	10500.00	0.00	10500.00	5250.00	5250.00	PART_PAID	\N	ENROLMENT:fd2c45a9-71e7-4db2-9267-a31b14720030	\N	\N	0.00
96ab2050-d800-468f-951c-75ebdc27ac49	2026-12-26 14:25:43.728701+05:30	2026-12-26 14:25:43.777304+05:30	system	1	FG/2026-27/0010	22321a97-db3c-4f4b-b900-662a97353116	Meera Shinde	9860000006	learner.local.6@demo.firstgear.test	ITI Road, Aundh, Pune 411007	41b90c2a-a8bf-4bd6-9369-2ae1ef05060c	CAR_LICENCE	Car Learner + Licence Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	8898.31	800.85	800.84	10500.00	0.00	10500.00	5250.00	5250.00	PART_PAID	\N	ENROLMENT:41b90c2a-a8bf-4bd6-9369-2ae1ef05060c	\N	\N	0.00
6d622840-9ff2-4884-8d48-a525ce4e2f8a	2026-12-26 14:25:43.869038+05:30	2026-12-26 14:25:43.869038+05:30	test.staff@firstgear.local	0	FG/2026-27/0011	22321a97-db3c-4f4b-b900-662a97353116	Meera Shinde	9860000006	learner.local.6@demo.firstgear.test	\N	\N	CAR_LICENCE	Car Learner + Licence Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	0.00	0.00	0.00	0.00	500.00	500.00	0.00	500.00	ISSUED	\N	GOV_FEE:fc7920e9-2a4b-405c-bcbe-3ea446fcd141:5e265d3d-c6d7-4904-b609-3bd9d7d3518f	\N	\N	0.00
9aedda44-856f-47fc-9230-429844be98d6	2026-12-26 14:25:44.201385+05:30	2026-12-26 14:25:44.251962+05:30	system	1	FG/2026-27/0012	50f9c819-606d-4f8c-8614-631b8b808ec9	Dev Naik	9860000007	learner.local.7@demo.firstgear.test	North Main Road, Koregaon Park, Pune 411001	02b271b2-268a-4ab5-8999-3796c6b201cb	CAR_LICENCE	Car Learner + Licence Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	8474.58	762.71	762.71	10000.00	0.00	10000.00	5000.00	5000.00	PART_PAID	\N	ENROLMENT:02b271b2-268a-4ab5-8999-3796c6b201cb	\N	\N	0.00
1f7d902c-d59d-4eb6-882a-95c7b9e924b9	2026-12-26 14:25:44.581283+05:30	2026-12-26 14:25:44.581283+05:30	system	0	FG/2026-27/0013	4f9022cd-751f-41c4-a967-67a3ebc4dec8	Pooja Rane	9860000008	learner.local.8@demo.firstgear.test	JM Road, Shivajinagar, Pune 411005	56af2e05-8883-4551-aba1-94d38dc94022	CAR_LICENCE	Car Learner + Licence Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	8898.31	800.85	800.84	10500.00	0.00	10500.00	0.00	10500.00	ISSUED	\N	ENROLMENT:56af2e05-8883-4551-aba1-94d38dc94022	\N	\N	0.00
90d652d9-c8dd-42b4-b7b8-8964768240b3	2026-12-26 14:25:44.688616+05:30	2026-12-26 14:25:44.688616+05:30	test.staff@firstgear.local	0	FG/2026-27/0014	4f9022cd-751f-41c4-a967-67a3ebc4dec8	Pooja Rane	9860000008	learner.local.8@demo.firstgear.test	\N	\N	CAR_LICENCE	Car Learner + Licence Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	0.00	0.00	0.00	0.00	500.00	500.00	0.00	500.00	ISSUED	\N	GOV_FEE:e25d3ca4-e6d2-4d47-b88a-eb9e871e0e29:56060bc6-38ab-4837-b5f5-04b2e1448ce5	\N	\N	0.00
02a5d9c7-ff85-46ca-8c3b-7fc212077abd	2026-12-26 14:25:44.932467+05:30	2026-12-26 14:25:44.932467+05:30	system	0	FG/2026-27/0015	dd6a5a71-7315-4437-9e56-dba6d9ef0639	Karan Chavan	9860000009	learner.local.9@demo.firstgear.test	Satara Road, Swargate, Pune 411037	3606f0d2-427e-43c7-95a4-ce4b41448e7a	REFRESHER	Refresher Driving Lessons	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	2966.10	266.95	266.95	3500.00	0.00	3500.00	0.00	3500.00	ISSUED	\N	ENROLMENT:3606f0d2-427e-43c7-95a4-ce4b41448e7a	\N	\N	0.00
8389482e-c5bc-4f1a-9ead-a0584f205bae	2026-12-26 14:25:45.263092+05:30	2026-12-26 14:25:45.307614+05:30	system	1	FG/2026-27/0016	b409f85a-e268-4ce2-ba4b-4306ce97304a	Rhea More	9860000010	learner.local.10@demo.firstgear.test	Paud Road, Kothrud, Pune 411038	46c3ee70-5ac4-47b1-8c93-5a8d937fe1fc	TWO_WHEELER	Two Wheeler Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	2966.10	266.95	266.95	3500.00	0.00	3500.00	3500.00	0.00	PAID	\N	ENROLMENT:46c3ee70-5ac4-47b1-8c93-5a8d937fe1fc	\N	\N	0.00
35487275-0c7c-48fc-8e22-908d5d3986e6	2026-12-26 14:25:45.582049+05:30	2026-12-26 14:25:45.625319+05:30	system	1	FG/2026-27/0017	c31ddb77-15d4-46d9-9b50-e57fbf1a7e88	Nikhil Kulkarni	9860000011	learner.local.11@demo.firstgear.test	Baner-Pashan Link Road, Baner, Pune 411045	bf7357d4-ab1f-419a-b6f1-332071aca1ff	TWO_WHEELER	Two Wheeler Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	2966.10	266.95	266.95	3500.00	0.00	3500.00	3500.00	0.00	PAID	\N	ENROLMENT:bf7357d4-ab1f-419a-b6f1-332071aca1ff	\N	\N	0.00
4c80bfc9-df0a-47fc-bd9d-380d4efe2575	2026-12-26 14:35:39.003987+05:30	2026-12-26 14:35:39.003987+05:30	system	0	FG/2026-27/0018	5da934d3-dc08-4791-98e3-247822471643	Pranav Gaikwad	9860000013	learner.local.13@demo.firstgear.test	Symbiosis Road, Viman Nagar, Pune 411014	843c6daa-b10a-41b3-b4c1-c355ad4fa0fa	CAR_LEARNER	Car Learner Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	6355.93	572.04	572.03	7500.00	0.00	7500.00	0.00	7500.00	ISSUED	\N	ENROLMENT:843c6daa-b10a-41b3-b4c1-c355ad4fa0fa	\N	\N	0.00
6a6c0885-10ed-4074-832b-537943390457	2026-12-26 14:35:39.444524+05:30	2026-12-26 14:35:39.444524+05:30	system	0	FG/2026-27/0025	b68e3c67-869d-411f-a28b-5909ce60fff4	Aarohi Patil	9860000020	learner.local.20@demo.firstgear.test	Paud Road, Kothrud, Pune 411038	d5b5ef7a-e83b-42a0-8e6c-646604d8106a	TWO_WHEELER	Two Wheeler Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	2966.10	266.95	266.95	3500.00	0.00	3500.00	0.00	3500.00	ISSUED	\N	ENROLMENT:d5b5ef7a-e83b-42a0-8e6c-646604d8106a	\N	\N	0.00
5f4a079b-4063-49d9-9fe8-5963c757c312	2026-12-26 14:35:39.125388+05:30	2026-12-26 14:36:51.712693+05:30	system	1	FG/2026-27/0020	6b8b9a0d-9785-4981-9c74-da7b79e8676a	Rohan Apte	9860000015	learner.local.15@demo.firstgear.test	FC Road, Deccan Gymkhana, Pune 411004	26b71836-c48a-4bed-9fd5-30c3c4d8b398	CAR_LICENCE	Car Learner + Licence Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	8898.31	800.85	800.84	10500.00	0.00	10500.00	10500.00	0.00	PAID	\N	ENROLMENT:26b71836-c48a-4bed-9fd5-30c3c4d8b398	\N	\N	0.00
f02ba279-1d50-4fa8-ae66-9fbbc9846a35	2026-12-26 14:37:51.010829+05:30	2026-12-26 14:37:51.05343+05:30	system	1	FG/2026-27/0033	19bc9c59-bb06-4554-9fd8-3239d1b060ec	Tejas Bhosale	9860000032	learner.pune.32@demo.firstgear.test	Datta Mandir Road, Wakad, Pune 411057	34d2426a-6a78-406e-a7f2-20633bd0b13b	CAR_LEARNER	Car Learner Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	6355.93	572.04	572.03	7500.00	0.00	7500.00	7500.00	0.00	PAID	\N	ENROLMENT:34d2426a-6a78-406e-a7f2-20633bd0b13b	\N	\N	0.00
cb144492-5e8a-465f-a2c3-2d2e604e54c0	2026-12-26 14:37:51.643243+05:30	2026-12-26 14:37:51.695225+05:30	system	1	FG/2026-27/0038	00e36a75-7faa-409c-9ec1-270873b80cc8	Aarav Kadam	9860000037	learner.pune.37@demo.firstgear.test	North Main Road, Koregaon Park, Pune 411001	ec8cbb8d-694d-4f86-b718-3e4f31358659	CAR_LICENCE	Car Learner + Licence Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	8898.31	800.85	800.84	10500.00	0.00	10500.00	5250.00	5250.00	PART_PAID	\N	ENROLMENT:ec8cbb8d-694d-4f86-b718-3e4f31358659	\N	\N	0.00
4ad7a272-f478-480c-aa3a-096b8f743771	2026-12-26 14:37:52.419638+05:30	2026-12-26 14:37:52.480773+05:30	system	1	FG/2026-27/0043	11f7d9c8-44ee-45fd-8a36-a566266865dd	Yash Sawant	9860000042	learner.pune.42@demo.firstgear.test	Datta Mandir Road, Wakad, Pune 411057	fd5eac84-e72d-44f5-b84e-4e56c1e81b98	CAR_LEARNER	Car Learner Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	5932.20	533.90	533.90	7000.00	0.00	7000.00	7000.00	0.00	PAID	\N	ENROLMENT:fd5eac84-e72d-44f5-b84e-4e56c1e81b98	\N	\N	0.00
0bf0145b-04ab-4d7d-a0a2-a74a6b7e438b	2026-12-26 14:37:53.165775+05:30	2026-12-26 14:37:53.205556+05:30	system	1	FG/2026-27/0048	f5a8d68e-3a70-44e5-85a9-d9eddef4c85a	Ananya Gaikwad	9860000047	learner.pune.47@demo.firstgear.test	North Main Road, Koregaon Park, Pune 411001	9febe144-fd43-4c37-b5b5-3480947a4808	CAR_LICENCE	Car Learner + Licence Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	8898.31	800.85	800.84	10500.00	0.00	10500.00	5250.00	5250.00	PART_PAID	\N	ENROLMENT:9febe144-fd43-4c37-b5b5-3480947a4808	\N	\N	0.00
2fbfbb4a-0560-4729-aaab-a1e965cbf2b4	2026-12-26 14:35:39.207052+05:30	2026-12-26 14:36:51.683341+05:30	system	1	FG/2026-27/0021	739ee8b4-8a03-47ce-8128-a82123db8d9b	Vaishnavi Kadam	9860000016	learner.local.16@demo.firstgear.test	ITI Road, Aundh, Pune 411007	685a6fdc-8141-4586-a897-5b1e04624696	CAR_LICENCE	Car Learner + Licence Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	8898.31	800.85	800.84	10500.00	0.00	10500.00	5000.00	5500.00	PART_PAID	\N	ENROLMENT:685a6fdc-8141-4586-a897-5b1e04624696	\N	\N	0.00
ef1b7788-2ff6-4c8c-b1b1-eda0c7bbd62a	2026-12-26 14:37:49.153804+05:30	2026-12-26 14:37:49.242937+05:30	system	1	FG/2026-27/0027	68d1665c-b287-4a8a-a754-f66553372def	Yash More	9860000026	learner.pune.26@demo.firstgear.test	ITI Road, Aundh, Pune 411007	d7d9187c-a7b2-4275-bbd1-1595294d64ce	CAR_LICENCE	Car Learner + Licence Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	8898.31	800.85	800.84	10500.00	0.00	10500.00	5250.00	5250.00	PART_PAID	\N	ENROLMENT:d7d9187c-a7b2-4275-bbd1-1595294d64ce	\N	\N	0.00
4e112eaf-6f10-4bb9-8c1d-fd5d5ac1994b	2026-12-26 14:37:51.123009+05:30	2026-12-26 14:37:51.177908+05:30	system	1	FG/2026-27/0034	a27071b1-9699-4879-ac1a-d288f820800f	Shruti Sawant	9860000033	learner.pune.33@demo.firstgear.test	Symbiosis Road, Viman Nagar, Pune 411014	e7e3a426-3042-463b-921d-226bb07a36d8	CAR_LEARNER	Car Learner Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	6355.93	572.04	572.03	7500.00	0.00	7500.00	7500.00	0.00	PAID	\N	ENROLMENT:e7e3a426-3042-463b-921d-226bb07a36d8	\N	\N	0.00
dedbb07c-2c17-444f-b8df-c12577c72873	2026-12-26 14:37:51.786635+05:30	2026-12-26 14:37:51.786635+05:30	system	0	FG/2026-27/0039	d6c6c5e7-e5e0-4aa6-bdbc-d9c6ce8d06b6	Pooja Pawar	9860000038	learner.pune.38@demo.firstgear.test	JM Road, Shivajinagar, Pune 411005	0f2f543d-88b9-49bf-a7a6-be6f5eae6d94	CAR_LICENCE	Car Learner + Licence Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	8898.31	800.85	800.84	10500.00	0.00	10500.00	0.00	10500.00	ISSUED	\N	ENROLMENT:0f2f543d-88b9-49bf-a7a6-be6f5eae6d94	\N	\N	0.00
9f6a2e28-037a-4468-9ad4-ea14240fe8f2	2026-12-26 14:37:52.546742+05:30	2026-12-26 14:37:52.599053+05:30	system	1	FG/2026-27/0044	425f1751-a1d1-4134-a6d1-6f6009f17766	Diya Kale	9860000043	learner.pune.43@demo.firstgear.test	Symbiosis Road, Viman Nagar, Pune 411014	4dab93cb-9a76-4cb1-a526-3d526d64955e	CAR_LEARNER	Car Learner Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	6355.93	572.04	572.03	7500.00	0.00	7500.00	7500.00	0.00	PAID	\N	ENROLMENT:4dab93cb-9a76-4cb1-a526-3d526d64955e	\N	\N	0.00
e4feb080-2cfc-4406-bcba-5786694430f5	2026-12-26 14:37:53.30376+05:30	2026-12-26 14:37:53.30376+05:30	system	0	FG/2026-27/0049	94124aa8-8a77-4307-ac76-2037f91acca4	Yash Gokhale	9860000048	learner.pune.48@demo.firstgear.test	JM Road, Shivajinagar, Pune 411005	957a2031-eb10-49b6-bbb6-b69aab94976a	CAR_LICENCE	Car Learner + Licence Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	8898.31	800.85	800.84	10500.00	0.00	10500.00	0.00	10500.00	ISSUED	\N	ENROLMENT:957a2031-eb10-49b6-bbb6-b69aab94976a	\N	\N	0.00
3e8d791b-2b81-4689-ba22-e892539dbb1d	2026-12-26 14:35:39.319736+05:30	2026-12-26 14:36:51.628685+05:30	system	1	FG/2026-27/0023	a0b1c28e-55fb-4f80-a14a-a0c8cfed8cdf	Gauri Kale	9860000018	learner.local.18@demo.firstgear.test	JM Road, Shivajinagar, Pune 411005	6c70e9cb-13b1-4290-afd2-ff54159f5860	CAR_LICENCE	Car Learner + Licence Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	8898.31	800.85	800.84	10500.00	0.00	10500.00	10500.00	0.00	PAID	\N	ENROLMENT:6c70e9cb-13b1-4290-afd2-ff54159f5860	\N	\N	0.00
b80e7234-9f1f-40d7-82aa-c4bca90235ed	2026-12-26 14:35:39.267428+05:30	2026-12-26 14:36:51.648581+05:30	system	1	FG/2026-27/0022	eb01a985-386c-43ce-8179-9a4373887d89	Sahil Joshi	9860000017	learner.local.17@demo.firstgear.test	North Main Road, Koregaon Park, Pune 411001	9c0c365c-0768-4d9b-8557-13fc1335aac5	CAR_LICENCE	Car Learner + Licence Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	8898.31	800.85	800.84	10500.00	0.00	10500.00	8500.00	2000.00	PART_PAID	\N	ENROLMENT:9c0c365c-0768-4d9b-8557-13fc1335aac5	\N	\N	0.00
d601142e-b5be-4bde-8557-d2ad0ee646d0	2026-12-26 14:37:51.994372+05:30	2026-12-26 14:37:51.994372+05:30	system	0	FG/2026-27/0040	8bed5975-9db8-419d-af17-e6f29767721e	Sakshi Kulkarni	9860000039	learner.pune.39@demo.firstgear.test	Satara Road, Swargate, Pune 411037	7317ef65-6051-407d-8d2d-a5f0bd29bc76	REFRESHER	Refresher Driving Lessons	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	2966.10	266.95	266.95	3500.00	0.00	3500.00	0.00	3500.00	ISSUED	\N	ENROLMENT:7317ef65-6051-407d-8d2d-a5f0bd29bc76	\N	\N	0.00
f4e220d5-da57-42bb-bb5d-197bab0625cf	2026-12-26 14:35:39.381577+05:30	2026-12-26 14:36:51.604715+05:30	system	2	FG/2026-27/0024	ecf3166f-aef0-4d02-bcf9-04a610b1f0bf	Siddharth Salunkhe	9860000019	learner.local.19@demo.firstgear.test	Satara Road, Swargate, Pune 411037	0508b4f6-79f2-4279-81ba-2998e539b373	REFRESHER	Refresher Driving Lessons	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	2966.10	266.95	266.95	3500.00	0.00	3500.00	3000.00	500.00	PART_PAID	\N	ENROLMENT:0508b4f6-79f2-4279-81ba-2998e539b373	\N	\N	0.00
8b0ba712-3ff0-4372-91b6-06f49d0f7d8d	2026-12-26 14:37:48.767714+05:30	2026-12-26 14:37:48.850373+05:30	system	1	FG/2026-27/0026	ca060d8b-bb20-4ab9-a727-a51cd7d7bf29	Pooja Kadam	9860000025	learner.pune.25@demo.firstgear.test	FC Road, Deccan Gymkhana, Pune 411004	e8ffa24f-7a21-4d11-a9d0-3efb0803f039	CAR_LICENCE	Car Learner + Licence Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	8898.31	800.85	800.84	10500.00	0.00	10500.00	5250.00	5250.00	PART_PAID	\N	ENROLMENT:e8ffa24f-7a21-4d11-a9d0-3efb0803f039	\N	\N	0.00
e9d867d9-4f0c-459b-87b5-513ee9480917	2026-12-26 14:35:39.063657+05:30	2026-12-26 14:36:51.753131+05:30	system	1	FG/2026-27/0019	da671fe5-d37f-4786-a09a-b5b777ee5686	Sneha Deshmukh	9860000014	learner.local.14@demo.firstgear.test	Magarpatta City Road, Hadapsar, Pune 411028	f0733e95-032d-4d83-bcea-f0a5a58df08d	CAR_LEARNER	Car Learner Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	5932.20	533.90	533.90	7000.00	0.00	7000.00	7000.00	0.00	PAID	\N	ENROLMENT:f0733e95-032d-4d83-bcea-f0a5a58df08d	\N	\N	0.00
259add49-e7bf-483a-91a2-7205c7e262f0	2026-12-26 14:37:49.578438+05:30	2026-12-26 14:37:49.636286+05:30	system	1	FG/2026-27/0028	66d76045-d92a-4100-865c-07b5e03304be	Sahil More	9860000027	learner.pune.27@demo.firstgear.test	North Main Road, Koregaon Park, Pune 411001	d29af2b4-13cc-4fa4-90b8-fc320a0a4a95	CAR_LICENCE	Car Learner + Licence Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	8898.31	800.85	800.84	10500.00	0.00	10500.00	5250.00	5250.00	PART_PAID	\N	ENROLMENT:d29af2b4-13cc-4fa4-90b8-fc320a0a4a95	\N	\N	0.00
8f7bbeee-a135-45b4-be6f-7d346c110be4	2026-12-26 14:37:49.851805+05:30	2026-12-26 14:37:49.851805+05:30	system	0	FG/2026-27/0029	bce39c75-ba31-4f2d-8f7e-b6fae8bd4b3c	Sahil Kulkarni	9860000028	learner.pune.28@demo.firstgear.test	JM Road, Shivajinagar, Pune 411005	244e0a82-a663-4f45-ac53-b77643ff8187	CAR_LICENCE	Car Learner + Licence Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	8474.58	762.71	762.71	10000.00	0.00	10000.00	0.00	10000.00	ISSUED	\N	ENROLMENT:244e0a82-a663-4f45-ac53-b77643ff8187	\N	\N	0.00
5a1bfcad-4f68-4b0d-8dbc-cb0bc207a31d	2026-12-26 14:37:50.71167+05:30	2026-12-26 14:37:50.772242+05:30	system	1	FG/2026-27/0032	ed0645ca-59be-4883-8c9c-5bff41bf3e15	Ananya Rane	9860000031	learner.pune.31@demo.firstgear.test	Baner-Pashan Link Road, Baner, Pune 411045	1f826619-e4f5-4835-b0c1-055781377c0d	TWO_WHEELER	Two Wheeler Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	2966.10	266.95	266.95	3500.00	0.00	3500.00	3500.00	0.00	PAID	\N	ENROLMENT:1f826619-e4f5-4835-b0c1-055781377c0d	\N	\N	0.00
6561cbd8-82d7-4285-b51d-01f2d84539f4	2026-12-26 14:37:51.275005+05:30	2026-12-26 14:37:51.315887+05:30	system	1	FG/2026-27/0035	661272ce-16a8-4d27-b6d6-e1b5a8b06b7b	Nandini Rane	9860000034	learner.pune.34@demo.firstgear.test	Magarpatta City Road, Hadapsar, Pune 411028	46ba731c-7153-46fb-94b4-355622b59d57	CAR_LEARNER	Car Learner Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	6355.93	572.04	572.03	7500.00	0.00	7500.00	7500.00	0.00	PAID	\N	ENROLMENT:46ba731c-7153-46fb-94b4-355622b59d57	\N	\N	0.00
90056fcf-0d3c-4532-98dc-47ab9225f686	2026-12-26 14:37:51.398917+05:30	2026-12-26 14:37:51.445593+05:30	system	1	FG/2026-27/0036	027805bf-ed9e-41e0-8895-0931412e2d2c	Akshay Joshi	9860000035	learner.pune.35@demo.firstgear.test	FC Road, Deccan Gymkhana, Pune 411004	df551a8e-c83d-4e9a-8d4d-2ea0dea1e546	CAR_LICENCE	Car Learner + Licence Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	8474.58	762.71	762.71	10000.00	0.00	10000.00	5000.00	5000.00	PART_PAID	\N	ENROLMENT:df551a8e-c83d-4e9a-8d4d-2ea0dea1e546	\N	\N	0.00
ef8b3dfa-feda-496a-a239-40f16463ff7f	2026-12-26 14:37:52.12404+05:30	2026-12-26 14:37:52.181617+05:30	system	1	FG/2026-27/0041	3784f7f8-5cb2-4d74-940b-f9768e5e7172	Atharva Sawant	9860000040	learner.pune.40@demo.firstgear.test	Paud Road, Kothrud, Pune 411038	4e6f5630-b423-487b-ae4f-0c4bac70df23	TWO_WHEELER	Two Wheeler Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	2966.10	266.95	266.95	3500.00	0.00	3500.00	3500.00	0.00	PAID	\N	ENROLMENT:4e6f5630-b423-487b-ae4f-0c4bac70df23	\N	\N	0.00
aa108e6d-3f79-4f2d-bd25-04e6314f4cec	2026-12-26 14:37:52.696775+05:30	2026-12-26 14:37:52.732631+05:30	system	1	FG/2026-27/0045	ec5a2f1a-c4e2-4c52-b495-b39198bb1c1e	Pooja Patil	9860000044	learner.pune.44@demo.firstgear.test	Magarpatta City Road, Hadapsar, Pune 411028	822fd3d7-c79b-4b7d-ae90-a69e9f9fe60d	CAR_LEARNER	Car Learner Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	6355.93	572.04	572.03	7500.00	0.00	7500.00	7500.00	0.00	PAID	\N	ENROLMENT:822fd3d7-c79b-4b7d-ae90-a69e9f9fe60d	\N	\N	0.00
7328f53d-bba4-435f-acb2-eb028cbb2a01	2026-12-26 14:37:52.865556+05:30	2026-12-26 14:37:52.907971+05:30	system	1	FG/2026-27/0046	fe801d30-ddb5-45e0-a748-2445a92496dc	Sakshi Patil	9860000045	learner.pune.45@demo.firstgear.test	FC Road, Deccan Gymkhana, Pune 411004	7f8e8d3e-67bc-47fb-ac6d-22b70bf514e5	CAR_LICENCE	Car Learner + Licence Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	8898.31	800.85	800.84	10500.00	0.00	10500.00	5250.00	5250.00	PART_PAID	\N	ENROLMENT:7f8e8d3e-67bc-47fb-ac6d-22b70bf514e5	\N	\N	0.00
7c801c6b-7a9f-442a-b00a-fa3e8375e331	2026-12-26 14:37:50.086949+05:30	2026-12-26 14:37:50.086949+05:30	system	0	FG/2026-27/0030	caac6568-38c7-4b32-9715-53dbbc282e51	Saanvi Gaikwad	9860000029	learner.pune.29@demo.firstgear.test	Satara Road, Swargate, Pune 411037	abaf555e-d364-4e6a-ae72-de877b42e626	REFRESHER	Refresher Driving Lessons	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	2966.10	266.95	266.95	3500.00	0.00	3500.00	0.00	3500.00	ISSUED	\N	ENROLMENT:abaf555e-d364-4e6a-ae72-de877b42e626	\N	\N	0.00
8ceda657-0d3b-4781-b91b-6efbde28698f	2026-12-26 14:37:50.352591+05:30	2026-12-26 14:37:50.402745+05:30	system	1	FG/2026-27/0031	9ae016f4-4538-48c2-8a04-3e34bfcc2856	Pranav Chavan	9860000030	learner.pune.30@demo.firstgear.test	Paud Road, Kothrud, Pune 411038	07750562-16ee-4b7d-bc66-fcef6719e45f	TWO_WHEELER	Two Wheeler Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	2966.10	266.95	266.95	3500.00	0.00	3500.00	3500.00	0.00	PAID	\N	ENROLMENT:07750562-16ee-4b7d-bc66-fcef6719e45f	\N	\N	0.00
65cd975d-2605-4ebe-a54f-2b64e570d914	2026-12-26 14:37:51.507503+05:30	2026-12-26 14:37:51.570162+05:30	system	1	FG/2026-27/0037	65f1b5d3-77ba-4063-a41a-7b3bf5902a4b	Nandini More	9860000036	learner.pune.36@demo.firstgear.test	ITI Road, Aundh, Pune 411007	da62e760-7603-48d2-b420-79f061624a96	CAR_LICENCE	Car Learner + Licence Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	8898.31	800.85	800.84	10500.00	0.00	10500.00	5250.00	5250.00	PART_PAID	\N	ENROLMENT:da62e760-7603-48d2-b420-79f061624a96	\N	\N	0.00
aab4127a-5493-4f8d-9126-bb0e3c0351f6	2026-12-26 14:37:52.308923+05:30	2026-12-26 14:37:52.356646+05:30	system	1	FG/2026-27/0042	082a4b00-7318-4626-b0dc-02cd8dfb2afd	Karan Sawant	9860000041	learner.pune.41@demo.firstgear.test	Baner-Pashan Link Road, Baner, Pune 411045	5bc4b03f-4f4a-4f5e-a3ee-62a3042463b6	TWO_WHEELER	Two Wheeler Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	2966.10	266.95	266.95	3500.00	0.00	3500.00	3500.00	0.00	PAID	\N	ENROLMENT:5bc4b03f-4f4a-4f5e-a3ee-62a3042463b6	\N	\N	0.00
c7fd9174-ef97-45c8-80cf-845f841ed183	2026-12-26 14:37:53.014749+05:30	2026-12-26 14:37:53.074294+05:30	system	1	FG/2026-27/0047	1d9350b8-1736-43c6-9c4c-8c46c9929adc	Pranav Kale	9860000046	learner.pune.46@demo.firstgear.test	ITI Road, Aundh, Pune 411007	6303adf4-8b8c-4bcf-a990-27fffaece477	CAR_LICENCE	Car Learner + Licence Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	8898.31	800.85	800.84	10500.00	0.00	10500.00	5250.00	5250.00	PART_PAID	\N	ENROLMENT:6303adf4-8b8c-4bcf-a990-27fffaece477	\N	\N	0.00
8810542e-6155-4508-a1a8-e5eb06e63154	2026-12-26 14:38:49.230307+05:30	2026-12-26 14:38:49.230307+05:30	system	0	FG/2026-27/0050	40284968-4e4a-4648-bef9-f23f0f360234	Sneha Kale	9860000049	learner.pune.49@demo.firstgear.test	Satara Road, Swargate, Pune 411037	7b2acd3e-1ba3-455e-b1a7-32e3541c5094	REFRESHER	Refresher Driving Lessons	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	2966.10	266.95	266.95	3500.00	0.00	3500.00	0.00	3500.00	ISSUED	\N	ENROLMENT:7b2acd3e-1ba3-455e-b1a7-32e3541c5094	\N	\N	0.00
d63420f7-b56f-4a81-89d1-1bbfb6d5d9cf	2026-12-26 14:38:49.608056+05:30	2026-12-26 14:38:49.65093+05:30	system	1	FG/2026-27/0051	9a07d8fe-c563-4c9b-995c-9ee12e7dc091	Varun Naik	9860000050	learner.pune.50@demo.firstgear.test	Paud Road, Kothrud, Pune 411038	dc6af84a-34d7-4d29-b908-e9643803336b	TWO_WHEELER	Two Wheeler Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	2966.10	266.95	266.95	3500.00	0.00	3500.00	3500.00	0.00	PAID	\N	ENROLMENT:dc6af84a-34d7-4d29-b908-e9643803336b	\N	\N	0.00
ed3a2052-c440-4e53-85aa-36d20f892b53	2026-12-26 14:38:49.924614+05:30	2026-12-26 14:38:49.967746+05:30	system	1	FG/2026-27/0052	99882b7d-0b1c-4238-b302-772ef279ab85	Kavya Bhosale	9860000051	learner.pune.51@demo.firstgear.test	Baner-Pashan Link Road, Baner, Pune 411045	0864c3c6-2849-41c4-be65-26ec21895582	TWO_WHEELER	Two Wheeler Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	2966.10	266.95	266.95	3500.00	0.00	3500.00	3500.00	0.00	PAID	\N	ENROLMENT:0864c3c6-2849-41c4-be65-26ec21895582	\N	\N	0.00
86c9dd05-5b23-41f8-be90-cd2e5e80c3a3	2026-12-26 14:38:50.241626+05:30	2026-12-26 14:38:50.302351+05:30	system	1	FG/2026-27/0053	e114e8b0-a87f-4229-841d-f15c54b8d8ca	Tejas Salunkhe	9860000052	learner.pune.52@demo.firstgear.test	Datta Mandir Road, Wakad, Pune 411057	2760d8d4-0e7c-489b-9b25-1cba429cddb8	CAR_LEARNER	Car Learner Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	6355.93	572.04	572.03	7500.00	0.00	7500.00	7500.00	0.00	PAID	\N	ENROLMENT:2760d8d4-0e7c-489b-9b25-1cba429cddb8	\N	\N	0.00
cecf7f2c-95f7-4e26-8a28-b20ca82b94b9	2026-12-26 14:38:50.543381+05:30	2026-12-26 14:38:50.596231+05:30	system	1	FG/2026-27/0054	b76ada6c-13be-41b7-a479-618ae5669367	Tanvi Deshmukh	9860000053	learner.pune.53@demo.firstgear.test	Symbiosis Road, Viman Nagar, Pune 411014	f509a2e0-1168-4af6-aae8-605d0e31804f	CAR_LEARNER	Car Learner Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	6355.93	572.04	572.03	7500.00	0.00	7500.00	7500.00	0.00	PAID	\N	ENROLMENT:f509a2e0-1168-4af6-aae8-605d0e31804f	\N	\N	0.00
c88f4ffa-64a9-4eff-a5bd-ba82a4126af3	2026-12-26 14:38:50.857423+05:30	2026-12-26 14:38:50.916915+05:30	system	1	FG/2026-27/0055	b2305bdf-f8bc-4f6e-a438-a6b21b2de052	Karan Kadam	9860000054	learner.pune.54@demo.firstgear.test	Magarpatta City Road, Hadapsar, Pune 411028	d677a685-e49b-490c-8db7-f05fcd810f4a	CAR_LEARNER	Car Learner Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	6355.93	572.04	572.03	7500.00	0.00	7500.00	7500.00	0.00	PAID	\N	ENROLMENT:d677a685-e49b-490c-8db7-f05fcd810f4a	\N	\N	0.00
bc4e2034-4ade-4653-9084-db9233b87638	2026-12-26 14:38:51.244863+05:30	2026-12-26 14:38:51.291229+05:30	system	1	FG/2026-27/0056	8458e74b-b00c-48a5-99e1-c499b4f44837	Saanvi Thorat	9860000055	learner.pune.55@demo.firstgear.test	FC Road, Deccan Gymkhana, Pune 411004	9d8ff6a1-738c-4e08-93fd-f8884a887a40	CAR_LICENCE	Car Learner + Licence Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	8898.31	800.85	800.84	10500.00	0.00	10500.00	5250.00	5250.00	PART_PAID	\N	ENROLMENT:9d8ff6a1-738c-4e08-93fd-f8884a887a40	\N	\N	0.00
c06fcb75-025a-474e-8186-2af1e17e59e2	2026-12-26 14:38:51.662192+05:30	2026-12-26 14:38:51.728069+05:30	system	1	FG/2026-27/0057	eae1e5b5-04a9-4e46-853b-e707a9c7243c	Aniket Deshmukh	9860000056	learner.pune.56@demo.firstgear.test	ITI Road, Aundh, Pune 411007	cd5973ab-d32e-48e4-86a8-f49eac81500f	CAR_LICENCE	Car Learner + Licence Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	8474.58	762.71	762.71	10000.00	0.00	10000.00	5000.00	5000.00	PART_PAID	\N	ENROLMENT:cd5973ab-d32e-48e4-86a8-f49eac81500f	\N	\N	0.00
24482d09-e472-449c-85cb-90f3cca458cb	2026-12-26 14:38:52.01142+05:30	2026-12-26 14:38:52.064688+05:30	system	1	FG/2026-27/0058	fb737881-6ede-4096-a010-16a2b4a2d9b7	Aditi More	9860000057	learner.pune.57@demo.firstgear.test	North Main Road, Koregaon Park, Pune 411001	6b8d2f22-fd01-4740-96d3-fbb196aac69b	CAR_LICENCE	Car Learner + Licence Course	FirstGear Driving School	Pune, Maharashtra	\N	2026-12-26	8898.31	800.85	800.84	10500.00	0.00	10500.00	5250.00	5250.00	PART_PAID	\N	ENROLMENT:6b8d2f22-fd01-4740-96d3-fbb196aac69b	\N	\N	0.00
\.


--
-- Data for Name: invoice_line; Type: TABLE DATA; Schema: finance; Owner: -
--

COPY finance.invoice_line (id, created_at, updated_at, created_by_email, version, invoice_id, invoice_no, issued_on, invoice_status, learner_id, course_code, course_name, income_type, description, tax_code, quantity, unit_price, taxable_amount, gst_rate_percent, gst_amount, line_total, lesson_id, cgst_amount, sgst_amount) FROM stdin;
5ec51c82-7157-4980-a13c-1574773dafda	2026-12-26 14:25:40.758629+05:30	2026-12-26 14:25:40.886246+05:30	system	0	7d95d82d-f302-4a98-960e-18b0a1fc3629	FG/2026-27/0001	2026-12-26	PAID	c1c031dc-1761-434e-b8bf-2d733ff64bc1	TWO_WHEELER	Two Wheeler Course	COURSE_FEE	Two Wheeler Course (after discount of Rs. 500.00)	999293	1	3000.00	2542.37	18.00	457.63	3000.00	\N	228.82	228.81
657d24b1-a6c1-42b7-bc40-e2a92dd576c3	2026-12-26 14:25:41.027363+05:30	2026-12-26 14:25:41.027363+05:30	test.staff@firstgear.local	0	034ee0f7-2a58-4e1b-ab44-767028250ddb	FG/2026-27/0002	2026-12-26	ISSUED	c1c031dc-1761-434e-b8bf-2d733ff64bc1	TWO_WHEELER	Two Wheeler Course	GOVERNMENT_FEE	RTO Learner & Driving Test Fee (paid on 2026-11-21)	\N	1	500.00	500.00	0.00	0.00	500.00	\N	0.00	0.00
0d36ee69-6a7b-4596-b610-4bca7b258557	2026-12-26 14:25:41.447545+05:30	2026-12-26 14:25:41.52766+05:30	system	0	d9fd06e7-9909-4e20-ba45-2dea495cd49d	FG/2026-27/0003	2026-12-26	PAID	d3423994-4904-424f-aeec-06b9c2e47414	TWO_WHEELER	Two Wheeler Course	COURSE_FEE	Two Wheeler Course	999293	1	3500.00	2966.10	18.00	533.90	3500.00	\N	266.95	266.95
44893017-7110-46d7-9551-6e8786aaa598	2026-12-26 14:25:41.920587+05:30	2026-12-26 14:25:41.979542+05:30	system	0	1cac8f8d-0519-4c85-a724-60c2fe234389	FG/2026-27/0004	2026-12-26	PAID	97e46b81-7b94-4abc-9f42-efa8aae78e30	CAR_LEARNER	Car Learner Course	COURSE_FEE	Car Learner Course	999293	1	7500.00	6355.93	18.00	1144.07	7500.00	\N	572.04	572.03
5b4ec74e-0895-4016-a801-9c05a12088b2	2026-12-26 14:25:42.046093+05:30	2026-12-26 14:25:42.046093+05:30	test.staff@firstgear.local	0	ed24236e-462d-489a-9618-b788b20d4279	FG/2026-27/0005	2026-12-26	ISSUED	97e46b81-7b94-4abc-9f42-efa8aae78e30	CAR_LEARNER	Car Learner Course	GOVERNMENT_FEE	RTO Learner & Driving Test Fee (paid on 2026-11-19)	\N	1	500.00	500.00	0.00	0.00	500.00	\N	0.00	0.00
ecfdad68-9e0c-425a-9865-3a5fa5799aaa	2026-12-26 14:25:42.374509+05:30	2026-12-26 14:25:42.433028+05:30	system	0	e438b331-b102-4f44-ab68-5b61a3df2b62	FG/2026-27/0006	2026-12-26	PAID	5984d517-ee21-4247-ade2-3c40d084880c	CAR_LEARNER	Car Learner Course	COURSE_FEE	Car Learner Course	999293	1	7500.00	6355.93	18.00	1144.07	7500.00	\N	572.04	572.03
b14bf34b-025a-44d4-a452-443c416d8e9a	2026-12-26 14:25:42.745995+05:30	2026-12-26 14:25:42.807839+05:30	system	0	501dc0ed-8506-4a2b-b631-029e787d13f0	FG/2026-27/0007	2026-12-26	PAID	5273cc8b-2658-4f8c-a7f3-ec80a1476866	CAR_LEARNER	Car Learner Course	COURSE_FEE	Car Learner Course	999293	1	7500.00	6355.93	18.00	1144.07	7500.00	\N	572.04	572.03
1d7e6d07-06ea-492b-bab2-9cc7096f8b69	2026-12-26 14:25:42.939412+05:30	2026-12-26 14:25:42.939412+05:30	test.staff@firstgear.local	0	b653d149-972a-4653-891c-0bd306836e25	FG/2026-27/0008	2026-12-26	ISSUED	5273cc8b-2658-4f8c-a7f3-ec80a1476866	CAR_LEARNER	Car Learner Course	GOVERNMENT_FEE	RTO Learner & Driving Test Fee (paid on 2026-11-17)	\N	1	500.00	500.00	0.00	0.00	500.00	\N	0.00	0.00
ab583ab2-cc57-47af-96d6-5731d5762b80	2026-12-26 14:25:43.257542+05:30	2026-12-26 14:25:43.309532+05:30	system	0	fb9a982c-10c2-41ed-abd0-2df1b9995374	FG/2026-27/0009	2026-12-26	PART_PAID	c32189b3-8887-44f3-a66f-65ab68a79422	CAR_LICENCE	Car Learner + Licence Course	COURSE_FEE	Car Learner + Licence Course	999293	1	7500.00	6355.93	18.00	1144.07	7500.00	\N	572.04	572.03
d089910b-4444-496a-8099-4da828139d7b	2026-12-26 14:25:43.257542+05:30	2026-12-26 14:25:43.309532+05:30	system	0	fb9a982c-10c2-41ed-abd0-2df1b9995374	FG/2026-27/0009	2026-12-26	PART_PAID	c32189b3-8887-44f3-a66f-65ab68a79422	CAR_LICENCE	Car Learner + Licence Course	LICENCE_SERVICE	Licence Assistance Service - Car Learner + Licence Course	999293	1	3000.00	2542.38	18.00	457.62	3000.00	\N	228.81	228.81
07f3e17d-9c32-4065-8131-872350c415ac	2026-12-26 14:25:43.728701+05:30	2026-12-26 14:25:43.774871+05:30	system	0	96ab2050-d800-468f-951c-75ebdc27ac49	FG/2026-27/0010	2026-12-26	PART_PAID	22321a97-db3c-4f4b-b900-662a97353116	CAR_LICENCE	Car Learner + Licence Course	COURSE_FEE	Car Learner + Licence Course	999293	1	7500.00	6355.93	18.00	1144.07	7500.00	\N	572.04	572.03
bd53110c-0734-4aec-bd6f-b6cdaf49f02f	2026-12-26 14:25:43.728701+05:30	2026-12-26 14:25:43.774871+05:30	system	0	96ab2050-d800-468f-951c-75ebdc27ac49	FG/2026-27/0010	2026-12-26	PART_PAID	22321a97-db3c-4f4b-b900-662a97353116	CAR_LICENCE	Car Learner + Licence Course	LICENCE_SERVICE	Licence Assistance Service - Car Learner + Licence Course	999293	1	3000.00	2542.38	18.00	457.62	3000.00	\N	228.81	228.81
b5f34758-14e4-4854-ba96-e579a5ff612b	2026-12-26 14:25:43.870904+05:30	2026-12-26 14:25:43.870904+05:30	test.staff@firstgear.local	0	6d622840-9ff2-4884-8d48-a525ce4e2f8a	FG/2026-27/0011	2026-12-26	ISSUED	22321a97-db3c-4f4b-b900-662a97353116	CAR_LICENCE	Car Learner + Licence Course	GOVERNMENT_FEE	RTO Learner & Driving Test Fee (paid on 2026-11-15)	\N	1	500.00	500.00	0.00	0.00	500.00	\N	0.00	0.00
e6c1158e-4f7b-4b16-83ab-3d1701dd91e2	2026-12-26 14:25:44.203433+05:30	2026-12-26 14:25:44.248794+05:30	system	0	9aedda44-856f-47fc-9230-429844be98d6	FG/2026-27/0012	2026-12-26	PART_PAID	50f9c819-606d-4f8c-8614-631b8b808ec9	CAR_LICENCE	Car Learner + Licence Course	COURSE_FEE	Car Learner + Licence Course (after discount of Rs. 500.00)	999293	1	7000.00	5932.20	18.00	1067.80	7000.00	\N	533.90	533.90
c04391fd-ab99-47c2-aa0b-82dbed71a48f	2026-12-26 14:25:44.203433+05:30	2026-12-26 14:25:44.248794+05:30	system	0	9aedda44-856f-47fc-9230-429844be98d6	FG/2026-27/0012	2026-12-26	PART_PAID	50f9c819-606d-4f8c-8614-631b8b808ec9	CAR_LICENCE	Car Learner + Licence Course	LICENCE_SERVICE	Licence Assistance Service - Car Learner + Licence Course	999293	1	3000.00	2542.38	18.00	457.62	3000.00	\N	228.81	228.81
359d0e76-7dc2-4255-9b5b-aecff9f21f95	2026-12-26 14:25:44.583533+05:30	2026-12-26 14:25:44.583533+05:30	system	0	1f7d902c-d59d-4eb6-882a-95c7b9e924b9	FG/2026-27/0013	2026-12-26	ISSUED	4f9022cd-751f-41c4-a967-67a3ebc4dec8	CAR_LICENCE	Car Learner + Licence Course	COURSE_FEE	Car Learner + Licence Course	999293	1	7500.00	6355.93	18.00	1144.07	7500.00	\N	572.04	572.03
8f540c16-549c-4ca1-a755-29b564edf764	2026-12-26 14:25:44.583988+05:30	2026-12-26 14:25:44.583988+05:30	system	0	1f7d902c-d59d-4eb6-882a-95c7b9e924b9	FG/2026-27/0013	2026-12-26	ISSUED	4f9022cd-751f-41c4-a967-67a3ebc4dec8	CAR_LICENCE	Car Learner + Licence Course	LICENCE_SERVICE	Licence Assistance Service - Car Learner + Licence Course	999293	1	3000.00	2542.38	18.00	457.62	3000.00	\N	228.81	228.81
f22f8875-d2c3-4c5c-9318-3b41bd930108	2026-12-26 14:25:44.694823+05:30	2026-12-26 14:25:44.694823+05:30	test.staff@firstgear.local	0	90d652d9-c8dd-42b4-b7b8-8964768240b3	FG/2026-27/0014	2026-12-26	ISSUED	4f9022cd-751f-41c4-a967-67a3ebc4dec8	CAR_LICENCE	Car Learner + Licence Course	GOVERNMENT_FEE	RTO Learner & Driving Test Fee (paid on 2026-11-13)	\N	1	500.00	500.00	0.00	0.00	500.00	\N	0.00	0.00
2e4e5a9d-ae47-459b-949f-7088417528cb	2026-12-26 14:25:44.932467+05:30	2026-12-26 14:25:44.932467+05:30	system	0	02a5d9c7-ff85-46ca-8c3b-7fc212077abd	FG/2026-27/0015	2026-12-26	ISSUED	dd6a5a71-7315-4437-9e56-dba6d9ef0639	REFRESHER	Refresher Driving Lessons	REFRESHER	Refresher Driving Lessons	999293	1	3500.00	2966.10	18.00	533.90	3500.00	\N	266.95	266.95
23cfb838-154b-4501-9c45-8ef533e0faa9	2026-12-26 14:25:45.263092+05:30	2026-12-26 14:25:45.303321+05:30	system	0	8389482e-c5bc-4f1a-9ead-a0584f205bae	FG/2026-27/0016	2026-12-26	PAID	b409f85a-e268-4ce2-ba4b-4306ce97304a	TWO_WHEELER	Two Wheeler Course	COURSE_FEE	Two Wheeler Course	999293	1	3500.00	2966.10	18.00	533.90	3500.00	\N	266.95	266.95
c416e73c-38ab-4624-8d20-69d51aa10758	2026-12-26 14:25:45.583044+05:30	2026-12-26 14:25:45.6208+05:30	system	0	35487275-0c7c-48fc-8e22-908d5d3986e6	FG/2026-27/0017	2026-12-26	PAID	c31ddb77-15d4-46d9-9b50-e57fbf1a7e88	TWO_WHEELER	Two Wheeler Course	COURSE_FEE	Two Wheeler Course	999293	1	3500.00	2966.10	18.00	533.90	3500.00	\N	266.95	266.95
389698d7-d81f-4276-82df-15c60a5afd61	2026-12-26 14:35:39.005292+05:30	2026-12-26 14:35:39.005292+05:30	system	0	4c80bfc9-df0a-47fc-bd9d-380d4efe2575	FG/2026-27/0018	2026-12-26	ISSUED	5da934d3-dc08-4791-98e3-247822471643	CAR_LEARNER	Car Learner Course	COURSE_FEE	Car Learner Course	999293	1	7500.00	6355.93	18.00	1144.07	7500.00	\N	572.04	572.03
a01f5f7a-d31e-47d7-b0db-739a0d670d2e	2026-12-26 14:35:39.207052+05:30	2026-12-26 14:36:51.677146+05:30	system	0	2fbfbb4a-0560-4729-aaab-a1e965cbf2b4	FG/2026-27/0021	2026-12-26	PART_PAID	739ee8b4-8a03-47ce-8128-a82123db8d9b	CAR_LICENCE	Car Learner + Licence Course	COURSE_FEE	Car Learner + Licence Course	999293	1	7500.00	6355.93	18.00	1144.07	7500.00	\N	572.04	572.03
2a3ce072-4d6d-402a-a6d0-be0b043c83c8	2026-12-26 14:35:39.125388+05:30	2026-12-26 14:36:51.706997+05:30	system	0	5f4a079b-4063-49d9-9fe8-5963c757c312	FG/2026-27/0020	2026-12-26	PAID	6b8b9a0d-9785-4981-9c74-da7b79e8676a	CAR_LICENCE	Car Learner + Licence Course	COURSE_FEE	Car Learner + Licence Course	999293	1	7500.00	6355.93	18.00	1144.07	7500.00	\N	572.04	572.03
e5bef6b3-b89b-4fdf-9c21-3cbce5272fee	2026-12-26 14:35:39.064656+05:30	2026-12-26 14:36:51.747962+05:30	system	0	e9d867d9-4f0c-459b-87b5-513ee9480917	FG/2026-27/0019	2026-12-26	PAID	da671fe5-d37f-4786-a09a-b5b777ee5686	CAR_LEARNER	Car Learner Course	COURSE_FEE	Car Learner Course (after discount of Rs. 500.00)	999293	1	7000.00	5932.20	18.00	1067.80	7000.00	\N	533.90	533.90
a6c98eb1-8c65-468c-8235-43d6661a8eca	2026-12-26 14:37:52.419638+05:30	2026-12-26 14:37:52.474745+05:30	system	0	4ad7a272-f478-480c-aa3a-096b8f743771	FG/2026-27/0043	2026-12-26	PAID	11f7d9c8-44ee-45fd-8a36-a566266865dd	CAR_LEARNER	Car Learner Course	COURSE_FEE	Car Learner Course (after discount of Rs. 500.00)	999293	1	7000.00	5932.20	18.00	1067.80	7000.00	\N	533.90	533.90
fa735c95-21e7-4d7b-a510-96e367bf2504	2026-12-26 14:37:52.696775+05:30	2026-12-26 14:37:52.731102+05:30	system	0	aa108e6d-3f79-4f2d-bd25-04e6314f4cec	FG/2026-27/0045	2026-12-26	PAID	ec5a2f1a-c4e2-4c52-b495-b39198bb1c1e	CAR_LEARNER	Car Learner Course	COURSE_FEE	Car Learner Course	999293	1	7500.00	6355.93	18.00	1144.07	7500.00	\N	572.04	572.03
938aa9e3-d65d-40ab-bab0-5334efdeaf1f	2026-12-26 14:35:39.319736+05:30	2026-12-26 14:36:51.622778+05:30	system	0	3e8d791b-2b81-4689-ba22-e892539dbb1d	FG/2026-27/0023	2026-12-26	PAID	a0b1c28e-55fb-4f80-a14a-a0c8cfed8cdf	CAR_LICENCE	Car Learner + Licence Course	COURSE_FEE	Car Learner + Licence Course	999293	1	7500.00	6355.93	18.00	1144.07	7500.00	\N	572.04	572.03
8c33ad76-988d-4651-8b98-94cbbcb56ce1	2026-12-26 14:35:39.319736+05:30	2026-12-26 14:36:51.622778+05:30	system	0	3e8d791b-2b81-4689-ba22-e892539dbb1d	FG/2026-27/0023	2026-12-26	PAID	a0b1c28e-55fb-4f80-a14a-a0c8cfed8cdf	CAR_LICENCE	Car Learner + Licence Course	LICENCE_SERVICE	Licence Assistance Service - Car Learner + Licence Course	999293	1	3000.00	2542.38	18.00	457.62	3000.00	\N	228.81	228.81
b97ab69f-3dce-4fd3-835d-f525a3489a2a	2026-12-26 14:35:39.268431+05:30	2026-12-26 14:36:51.649248+05:30	system	0	b80e7234-9f1f-40d7-82aa-c4bca90235ed	FG/2026-27/0022	2026-12-26	PART_PAID	eb01a985-386c-43ce-8179-9a4373887d89	CAR_LICENCE	Car Learner + Licence Course	LICENCE_SERVICE	Licence Assistance Service - Car Learner + Licence Course	999293	1	3000.00	2542.38	18.00	457.62	3000.00	\N	228.81	228.81
a90bab53-0651-468b-bc92-4731093f2049	2026-12-26 14:35:39.381577+05:30	2026-12-26 14:36:51.595193+05:30	system	0	f4e220d5-da57-42bb-bb5d-197bab0625cf	FG/2026-27/0024	2026-12-26	PART_PAID	ecf3166f-aef0-4d02-bcf9-04a610b1f0bf	REFRESHER	Refresher Driving Lessons	REFRESHER	Refresher Driving Lessons	999293	1	3500.00	2966.10	18.00	533.90	3500.00	\N	266.95	266.95
0209e4d0-28a6-4d1b-8f08-4b354b2c406c	2026-12-26 14:35:39.444524+05:30	2026-12-26 14:35:39.444524+05:30	system	0	6a6c0885-10ed-4074-832b-537943390457	FG/2026-27/0025	2026-12-26	ISSUED	b68e3c67-869d-411f-a28b-5909ce60fff4	TWO_WHEELER	Two Wheeler Course	COURSE_FEE	Two Wheeler Course	999293	1	3500.00	2966.10	18.00	533.90	3500.00	\N	266.95	266.95
cb9679e4-c3f5-4866-a836-d02e56a5988b	2026-12-26 14:35:39.268431+05:30	2026-12-26 14:36:51.649248+05:30	system	0	b80e7234-9f1f-40d7-82aa-c4bca90235ed	FG/2026-27/0022	2026-12-26	PART_PAID	eb01a985-386c-43ce-8179-9a4373887d89	CAR_LICENCE	Car Learner + Licence Course	COURSE_FEE	Car Learner + Licence Course	999293	1	7500.00	6355.93	18.00	1144.07	7500.00	\N	572.04	572.03
11069583-19ba-4199-978c-06e2bb329b5e	2026-12-26 14:35:39.207052+05:30	2026-12-26 14:36:51.677146+05:30	system	0	2fbfbb4a-0560-4729-aaab-a1e965cbf2b4	FG/2026-27/0021	2026-12-26	PART_PAID	739ee8b4-8a03-47ce-8128-a82123db8d9b	CAR_LICENCE	Car Learner + Licence Course	LICENCE_SERVICE	Licence Assistance Service - Car Learner + Licence Course	999293	1	3000.00	2542.38	18.00	457.62	3000.00	\N	228.81	228.81
64f2bb27-5839-46d2-92ac-ff1096b38c01	2026-12-26 14:35:39.125388+05:30	2026-12-26 14:36:51.706997+05:30	system	0	5f4a079b-4063-49d9-9fe8-5963c757c312	FG/2026-27/0020	2026-12-26	PAID	6b8b9a0d-9785-4981-9c74-da7b79e8676a	CAR_LICENCE	Car Learner + Licence Course	LICENCE_SERVICE	Licence Assistance Service - Car Learner + Licence Course	999293	1	3000.00	2542.38	18.00	457.62	3000.00	\N	228.81	228.81
e6783add-efb8-400c-ac09-00a751c83d3f	2026-12-26 14:37:48.767714+05:30	2026-12-26 14:37:48.845924+05:30	system	0	8b0ba712-3ff0-4372-91b6-06f49d0f7d8d	FG/2026-27/0026	2026-12-26	PART_PAID	ca060d8b-bb20-4ab9-a727-a51cd7d7bf29	CAR_LICENCE	Car Learner + Licence Course	COURSE_FEE	Car Learner + Licence Course	999293	1	7500.00	6355.93	18.00	1144.07	7500.00	\N	572.04	572.03
6dcdc538-f5b3-44f3-88ac-7dffbebd3fad	2026-12-26 14:37:48.767714+05:30	2026-12-26 14:37:48.845924+05:30	system	0	8b0ba712-3ff0-4372-91b6-06f49d0f7d8d	FG/2026-27/0026	2026-12-26	PART_PAID	ca060d8b-bb20-4ab9-a727-a51cd7d7bf29	CAR_LICENCE	Car Learner + Licence Course	LICENCE_SERVICE	Licence Assistance Service - Car Learner + Licence Course	999293	1	3000.00	2542.38	18.00	457.62	3000.00	\N	228.81	228.81
379b6eac-5185-4b6e-8710-a475fd37455b	2026-12-26 14:37:49.153804+05:30	2026-12-26 14:37:49.235596+05:30	system	0	ef1b7788-2ff6-4c8c-b1b1-eda0c7bbd62a	FG/2026-27/0027	2026-12-26	PART_PAID	68d1665c-b287-4a8a-a754-f66553372def	CAR_LICENCE	Car Learner + Licence Course	COURSE_FEE	Car Learner + Licence Course	999293	1	7500.00	6355.93	18.00	1144.07	7500.00	\N	572.04	572.03
5be78a5c-488e-4453-ac05-c9213fbb587a	2026-12-26 14:37:49.153804+05:30	2026-12-26 14:37:49.235596+05:30	system	0	ef1b7788-2ff6-4c8c-b1b1-eda0c7bbd62a	FG/2026-27/0027	2026-12-26	PART_PAID	68d1665c-b287-4a8a-a754-f66553372def	CAR_LICENCE	Car Learner + Licence Course	LICENCE_SERVICE	Licence Assistance Service - Car Learner + Licence Course	999293	1	3000.00	2542.38	18.00	457.62	3000.00	\N	228.81	228.81
a2284e90-ad07-4dd5-aaf0-22f233e87512	2026-12-26 14:37:49.579438+05:30	2026-12-26 14:37:49.630688+05:30	system	0	259add49-e7bf-483a-91a2-7205c7e262f0	FG/2026-27/0028	2026-12-26	PART_PAID	66d76045-d92a-4100-865c-07b5e03304be	CAR_LICENCE	Car Learner + Licence Course	COURSE_FEE	Car Learner + Licence Course	999293	1	7500.00	6355.93	18.00	1144.07	7500.00	\N	572.04	572.03
d1f90153-af12-453d-8a59-e34a9e8ac84f	2026-12-26 14:37:49.579438+05:30	2026-12-26 14:37:49.630688+05:30	system	0	259add49-e7bf-483a-91a2-7205c7e262f0	FG/2026-27/0028	2026-12-26	PART_PAID	66d76045-d92a-4100-865c-07b5e03304be	CAR_LICENCE	Car Learner + Licence Course	LICENCE_SERVICE	Licence Assistance Service - Car Learner + Licence Course	999293	1	3000.00	2542.38	18.00	457.62	3000.00	\N	228.81	228.81
d77ee8c3-3004-4259-8f66-b1d00b85692d	2026-12-26 14:37:49.851805+05:30	2026-12-26 14:37:49.851805+05:30	system	0	8f7bbeee-a135-45b4-be6f-7d346c110be4	FG/2026-27/0029	2026-12-26	ISSUED	bce39c75-ba31-4f2d-8f7e-b6fae8bd4b3c	CAR_LICENCE	Car Learner + Licence Course	COURSE_FEE	Car Learner + Licence Course (after discount of Rs. 500.00)	999293	1	7000.00	5932.20	18.00	1067.80	7000.00	\N	533.90	533.90
7569eb53-1244-4227-bffb-218a6bf26b04	2026-12-26 14:37:49.851805+05:30	2026-12-26 14:37:49.851805+05:30	system	0	8f7bbeee-a135-45b4-be6f-7d346c110be4	FG/2026-27/0029	2026-12-26	ISSUED	bce39c75-ba31-4f2d-8f7e-b6fae8bd4b3c	CAR_LICENCE	Car Learner + Licence Course	LICENCE_SERVICE	Licence Assistance Service - Car Learner + Licence Course	999293	1	3000.00	2542.38	18.00	457.62	3000.00	\N	228.81	228.81
e8ac9b46-810d-4e09-8289-e5d164765fa4	2026-12-26 14:37:50.086949+05:30	2026-12-26 14:37:50.086949+05:30	system	0	7c801c6b-7a9f-442a-b00a-fa3e8375e331	FG/2026-27/0030	2026-12-26	ISSUED	caac6568-38c7-4b32-9715-53dbbc282e51	REFRESHER	Refresher Driving Lessons	REFRESHER	Refresher Driving Lessons	999293	1	3500.00	2966.10	18.00	533.90	3500.00	\N	266.95	266.95
c492bba2-6441-4e16-bdd4-ef18a46c38eb	2026-12-26 14:37:50.352591+05:30	2026-12-26 14:37:50.396437+05:30	system	0	8ceda657-0d3b-4781-b91b-6efbde28698f	FG/2026-27/0031	2026-12-26	PAID	9ae016f4-4538-48c2-8a04-3e34bfcc2856	TWO_WHEELER	Two Wheeler Course	COURSE_FEE	Two Wheeler Course	999293	1	3500.00	2966.10	18.00	533.90	3500.00	\N	266.95	266.95
8071c592-0060-4b26-92e7-cbfedc739fd3	2026-12-26 14:37:50.712673+05:30	2026-12-26 14:37:50.766752+05:30	system	0	5a1bfcad-4f68-4b0d-8dbc-cb0bc207a31d	FG/2026-27/0032	2026-12-26	PAID	ed0645ca-59be-4883-8c9c-5bff41bf3e15	TWO_WHEELER	Two Wheeler Course	COURSE_FEE	Two Wheeler Course	999293	1	3500.00	2966.10	18.00	533.90	3500.00	\N	266.95	266.95
f56db8bc-a9ba-4104-b661-9ca379963280	2026-12-26 14:37:51.01183+05:30	2026-12-26 14:37:51.047176+05:30	system	0	f02ba279-1d50-4fa8-ae66-9fbbc9846a35	FG/2026-27/0033	2026-12-26	PAID	19bc9c59-bb06-4554-9fd8-3239d1b060ec	CAR_LEARNER	Car Learner Course	COURSE_FEE	Car Learner Course	999293	1	7500.00	6355.93	18.00	1144.07	7500.00	\N	572.04	572.03
f50c9bbb-60fb-4529-a165-172f4762172c	2026-12-26 14:37:51.123009+05:30	2026-12-26 14:37:51.171911+05:30	system	0	4e112eaf-6f10-4bb9-8c1d-fd5d5ac1994b	FG/2026-27/0034	2026-12-26	PAID	a27071b1-9699-4879-ac1a-d288f820800f	CAR_LEARNER	Car Learner Course	COURSE_FEE	Car Learner Course	999293	1	7500.00	6355.93	18.00	1144.07	7500.00	\N	572.04	572.03
982276ba-281e-4ff6-b1d4-2a4ce5ad490f	2026-12-26 14:37:51.275005+05:30	2026-12-26 14:37:51.311088+05:30	system	0	6561cbd8-82d7-4285-b51d-01f2d84539f4	FG/2026-27/0035	2026-12-26	PAID	661272ce-16a8-4d27-b6d6-e1b5a8b06b7b	CAR_LEARNER	Car Learner Course	COURSE_FEE	Car Learner Course	999293	1	7500.00	6355.93	18.00	1144.07	7500.00	\N	572.04	572.03
55484a7f-69b7-4364-b55a-8e9916d8e742	2026-12-26 14:37:51.398917+05:30	2026-12-26 14:37:51.441289+05:30	system	0	90056fcf-0d3c-4532-98dc-47ab9225f686	FG/2026-27/0036	2026-12-26	PART_PAID	027805bf-ed9e-41e0-8895-0931412e2d2c	CAR_LICENCE	Car Learner + Licence Course	COURSE_FEE	Car Learner + Licence Course (after discount of Rs. 500.00)	999293	1	7000.00	5932.20	18.00	1067.80	7000.00	\N	533.90	533.90
c7795242-402a-464d-bb77-b785a85d3f16	2026-12-26 14:37:51.398917+05:30	2026-12-26 14:37:51.441289+05:30	system	0	90056fcf-0d3c-4532-98dc-47ab9225f686	FG/2026-27/0036	2026-12-26	PART_PAID	027805bf-ed9e-41e0-8895-0931412e2d2c	CAR_LICENCE	Car Learner + Licence Course	LICENCE_SERVICE	Licence Assistance Service - Car Learner + Licence Course	999293	1	3000.00	2542.38	18.00	457.62	3000.00	\N	228.81	228.81
42ecfab0-1e2e-4bd8-887f-e9a7d2334e71	2026-12-26 14:37:51.507503+05:30	2026-12-26 14:37:51.565719+05:30	system	0	65cd975d-2605-4ebe-a54f-2b64e570d914	FG/2026-27/0037	2026-12-26	PART_PAID	65f1b5d3-77ba-4063-a41a-7b3bf5902a4b	CAR_LICENCE	Car Learner + Licence Course	COURSE_FEE	Car Learner + Licence Course	999293	1	7500.00	6355.93	18.00	1144.07	7500.00	\N	572.04	572.03
ed6103b6-923b-46a2-835d-cb453e5c9211	2026-12-26 14:37:51.507503+05:30	2026-12-26 14:37:51.565719+05:30	system	0	65cd975d-2605-4ebe-a54f-2b64e570d914	FG/2026-27/0037	2026-12-26	PART_PAID	65f1b5d3-77ba-4063-a41a-7b3bf5902a4b	CAR_LICENCE	Car Learner + Licence Course	LICENCE_SERVICE	Licence Assistance Service - Car Learner + Licence Course	999293	1	3000.00	2542.38	18.00	457.62	3000.00	\N	228.81	228.81
e20794d7-8983-496a-9d9e-fec1815fdaca	2026-12-26 14:37:51.643243+05:30	2026-12-26 14:37:51.691281+05:30	system	0	cb144492-5e8a-465f-a2c3-2d2e604e54c0	FG/2026-27/0038	2026-12-26	PART_PAID	00e36a75-7faa-409c-9ec1-270873b80cc8	CAR_LICENCE	Car Learner + Licence Course	COURSE_FEE	Car Learner + Licence Course	999293	1	7500.00	6355.93	18.00	1144.07	7500.00	\N	572.04	572.03
3d909a69-35c8-4d36-a0a4-e55379ca4759	2026-12-26 14:37:51.643243+05:30	2026-12-26 14:37:51.691281+05:30	system	0	cb144492-5e8a-465f-a2c3-2d2e604e54c0	FG/2026-27/0038	2026-12-26	PART_PAID	00e36a75-7faa-409c-9ec1-270873b80cc8	CAR_LICENCE	Car Learner + Licence Course	LICENCE_SERVICE	Licence Assistance Service - Car Learner + Licence Course	999293	1	3000.00	2542.38	18.00	457.62	3000.00	\N	228.81	228.81
de79aa81-5220-4dbf-86d7-893ed83e5712	2026-12-26 14:37:51.787634+05:30	2026-12-26 14:37:51.787634+05:30	system	0	dedbb07c-2c17-444f-b8df-c12577c72873	FG/2026-27/0039	2026-12-26	ISSUED	d6c6c5e7-e5e0-4aa6-bdbc-d9c6ce8d06b6	CAR_LICENCE	Car Learner + Licence Course	COURSE_FEE	Car Learner + Licence Course	999293	1	7500.00	6355.93	18.00	1144.07	7500.00	\N	572.04	572.03
67176a57-528d-4f93-a992-949d17a635c3	2026-12-26 14:37:51.787634+05:30	2026-12-26 14:37:51.787634+05:30	system	0	dedbb07c-2c17-444f-b8df-c12577c72873	FG/2026-27/0039	2026-12-26	ISSUED	d6c6c5e7-e5e0-4aa6-bdbc-d9c6ce8d06b6	CAR_LICENCE	Car Learner + Licence Course	LICENCE_SERVICE	Licence Assistance Service - Car Learner + Licence Course	999293	1	3000.00	2542.38	18.00	457.62	3000.00	\N	228.81	228.81
767b621f-d1bb-445e-9f38-4eac29588792	2026-12-26 14:37:51.994372+05:30	2026-12-26 14:37:51.994372+05:30	system	0	d601142e-b5be-4bde-8557-d2ad0ee646d0	FG/2026-27/0040	2026-12-26	ISSUED	8bed5975-9db8-419d-af17-e6f29767721e	REFRESHER	Refresher Driving Lessons	REFRESHER	Refresher Driving Lessons	999293	1	3500.00	2966.10	18.00	533.90	3500.00	\N	266.95	266.95
5250a9d4-4ebe-4628-8af2-7e2ba319259f	2026-12-26 14:37:52.125129+05:30	2026-12-26 14:37:52.178393+05:30	system	0	ef8b3dfa-feda-496a-a239-40f16463ff7f	FG/2026-27/0041	2026-12-26	PAID	3784f7f8-5cb2-4d74-940b-f9768e5e7172	TWO_WHEELER	Two Wheeler Course	COURSE_FEE	Two Wheeler Course	999293	1	3500.00	2966.10	18.00	533.90	3500.00	\N	266.95	266.95
d43047e5-b6ec-4ae7-a44e-bc5eb7c1ce74	2026-12-26 14:37:52.314285+05:30	2026-12-26 14:37:52.351142+05:30	system	0	aab4127a-5493-4f8d-9126-bb0e3c0351f6	FG/2026-27/0042	2026-12-26	PAID	082a4b00-7318-4626-b0dc-02cd8dfb2afd	TWO_WHEELER	Two Wheeler Course	COURSE_FEE	Two Wheeler Course	999293	1	3500.00	2966.10	18.00	533.90	3500.00	\N	266.95	266.95
54856ede-d147-4e3a-ad0c-08119d22b8d4	2026-12-26 14:37:52.546742+05:30	2026-12-26 14:37:52.595257+05:30	system	0	9f6a2e28-037a-4468-9ad4-ea14240fe8f2	FG/2026-27/0044	2026-12-26	PAID	425f1751-a1d1-4134-a6d1-6f6009f17766	CAR_LEARNER	Car Learner Course	COURSE_FEE	Car Learner Course	999293	1	7500.00	6355.93	18.00	1144.07	7500.00	\N	572.04	572.03
de0830c8-f505-4b1f-b8e4-7095819bf7ce	2026-12-26 14:37:52.866971+05:30	2026-12-26 14:37:52.902974+05:30	system	0	7328f53d-bba4-435f-acb2-eb028cbb2a01	FG/2026-27/0046	2026-12-26	PART_PAID	fe801d30-ddb5-45e0-a748-2445a92496dc	CAR_LICENCE	Car Learner + Licence Course	COURSE_FEE	Car Learner + Licence Course	999293	1	7500.00	6355.93	18.00	1144.07	7500.00	\N	572.04	572.03
a7b24c6c-4581-477b-a072-459b2ce782c0	2026-12-26 14:37:52.866971+05:30	2026-12-26 14:37:52.902974+05:30	system	0	7328f53d-bba4-435f-acb2-eb028cbb2a01	FG/2026-27/0046	2026-12-26	PART_PAID	fe801d30-ddb5-45e0-a748-2445a92496dc	CAR_LICENCE	Car Learner + Licence Course	LICENCE_SERVICE	Licence Assistance Service - Car Learner + Licence Course	999293	1	3000.00	2542.38	18.00	457.62	3000.00	\N	228.81	228.81
0adcecd2-678f-428d-ad8c-dd7b7226db87	2026-12-26 14:37:53.016337+05:30	2026-12-26 14:37:53.069301+05:30	system	0	c7fd9174-ef97-45c8-80cf-845f841ed183	FG/2026-27/0047	2026-12-26	PART_PAID	1d9350b8-1736-43c6-9c4c-8c46c9929adc	CAR_LICENCE	Car Learner + Licence Course	COURSE_FEE	Car Learner + Licence Course	999293	1	7500.00	6355.93	18.00	1144.07	7500.00	\N	572.04	572.03
6a9ee93b-588f-4539-9332-666ee91f1a7c	2026-12-26 14:37:53.016337+05:30	2026-12-26 14:37:53.069301+05:30	system	0	c7fd9174-ef97-45c8-80cf-845f841ed183	FG/2026-27/0047	2026-12-26	PART_PAID	1d9350b8-1736-43c6-9c4c-8c46c9929adc	CAR_LICENCE	Car Learner + Licence Course	LICENCE_SERVICE	Licence Assistance Service - Car Learner + Licence Course	999293	1	3000.00	2542.38	18.00	457.62	3000.00	\N	228.81	228.81
d8bc4f9a-c446-4d61-a11f-8de45dac8f9c	2026-12-26 14:37:53.167284+05:30	2026-12-26 14:37:53.200901+05:30	system	0	0bf0145b-04ab-4d7d-a0a2-a74a6b7e438b	FG/2026-27/0048	2026-12-26	PART_PAID	f5a8d68e-3a70-44e5-85a9-d9eddef4c85a	CAR_LICENCE	Car Learner + Licence Course	LICENCE_SERVICE	Licence Assistance Service - Car Learner + Licence Course	999293	1	3000.00	2542.38	18.00	457.62	3000.00	\N	228.81	228.81
cfa2dc66-711b-4608-b515-61ce515cdd71	2026-12-26 14:37:53.167284+05:30	2026-12-26 14:37:53.200901+05:30	system	0	0bf0145b-04ab-4d7d-a0a2-a74a6b7e438b	FG/2026-27/0048	2026-12-26	PART_PAID	f5a8d68e-3a70-44e5-85a9-d9eddef4c85a	CAR_LICENCE	Car Learner + Licence Course	COURSE_FEE	Car Learner + Licence Course	999293	1	7500.00	6355.93	18.00	1144.07	7500.00	\N	572.04	572.03
0cf30026-bd8e-425a-84fe-002222ce421b	2026-12-26 14:37:53.304761+05:30	2026-12-26 14:37:53.304761+05:30	system	0	e4feb080-2cfc-4406-bcba-5786694430f5	FG/2026-27/0049	2026-12-26	ISSUED	94124aa8-8a77-4307-ac76-2037f91acca4	CAR_LICENCE	Car Learner + Licence Course	COURSE_FEE	Car Learner + Licence Course	999293	1	7500.00	6355.93	18.00	1144.07	7500.00	\N	572.04	572.03
25e8ccb9-a7dc-4b47-a2f3-69f15797f416	2026-12-26 14:37:53.304761+05:30	2026-12-26 14:37:53.304761+05:30	system	0	e4feb080-2cfc-4406-bcba-5786694430f5	FG/2026-27/0049	2026-12-26	ISSUED	94124aa8-8a77-4307-ac76-2037f91acca4	CAR_LICENCE	Car Learner + Licence Course	LICENCE_SERVICE	Licence Assistance Service - Car Learner + Licence Course	999293	1	3000.00	2542.38	18.00	457.62	3000.00	\N	228.81	228.81
f84d90f2-28d6-438a-b5bf-2a0535cfd858	2026-12-26 14:38:49.231491+05:30	2026-12-26 14:38:49.231491+05:30	system	0	8810542e-6155-4508-a1a8-e5eb06e63154	FG/2026-27/0050	2026-12-26	ISSUED	40284968-4e4a-4648-bef9-f23f0f360234	REFRESHER	Refresher Driving Lessons	REFRESHER	Refresher Driving Lessons	999293	1	3500.00	2966.10	18.00	533.90	3500.00	\N	266.95	266.95
3c3e6bab-0bbc-4bd3-9ca7-373f0891750c	2026-12-26 14:38:49.608056+05:30	2026-12-26 14:38:49.647065+05:30	system	0	d63420f7-b56f-4a81-89d1-1bbfb6d5d9cf	FG/2026-27/0051	2026-12-26	PAID	9a07d8fe-c563-4c9b-995c-9ee12e7dc091	TWO_WHEELER	Two Wheeler Course	COURSE_FEE	Two Wheeler Course	999293	1	3500.00	2966.10	18.00	533.90	3500.00	\N	266.95	266.95
5414296a-ee1b-478a-8808-936a9fb66c56	2026-12-26 14:38:49.924614+05:30	2026-12-26 14:38:49.961139+05:30	system	0	ed3a2052-c440-4e53-85aa-36d20f892b53	FG/2026-27/0052	2026-12-26	PAID	99882b7d-0b1c-4238-b302-772ef279ab85	TWO_WHEELER	Two Wheeler Course	COURSE_FEE	Two Wheeler Course	999293	1	3500.00	2966.10	18.00	533.90	3500.00	\N	266.95	266.95
0d7a8111-975a-4cb8-bedc-5905034f17bb	2026-12-26 14:38:50.241626+05:30	2026-12-26 14:38:50.291359+05:30	system	0	86c9dd05-5b23-41f8-be90-cd2e5e80c3a3	FG/2026-27/0053	2026-12-26	PAID	e114e8b0-a87f-4229-841d-f15c54b8d8ca	CAR_LEARNER	Car Learner Course	COURSE_FEE	Car Learner Course	999293	1	7500.00	6355.93	18.00	1144.07	7500.00	\N	572.04	572.03
68844102-d24a-49dd-aaac-630893312d3a	2026-12-26 14:38:50.545383+05:30	2026-12-26 14:38:50.588804+05:30	system	0	cecf7f2c-95f7-4e26-8a28-b20ca82b94b9	FG/2026-27/0054	2026-12-26	PAID	b76ada6c-13be-41b7-a479-618ae5669367	CAR_LEARNER	Car Learner Course	COURSE_FEE	Car Learner Course	999293	1	7500.00	6355.93	18.00	1144.07	7500.00	\N	572.04	572.03
35a79873-d26f-4e30-86ce-f313349111a3	2026-12-26 14:38:50.858423+05:30	2026-12-26 14:38:50.911071+05:30	system	0	c88f4ffa-64a9-4eff-a5bd-ba82a4126af3	FG/2026-27/0055	2026-12-26	PAID	b2305bdf-f8bc-4f6e-a438-a6b21b2de052	CAR_LEARNER	Car Learner Course	COURSE_FEE	Car Learner Course	999293	1	7500.00	6355.93	18.00	1144.07	7500.00	\N	572.04	572.03
1cca465f-971e-480b-9ff1-95e418db2048	2026-12-26 14:38:51.245863+05:30	2026-12-26 14:38:51.286759+05:30	system	0	bc4e2034-4ade-4653-9084-db9233b87638	FG/2026-27/0056	2026-12-26	PART_PAID	8458e74b-b00c-48a5-99e1-c499b4f44837	CAR_LICENCE	Car Learner + Licence Course	COURSE_FEE	Car Learner + Licence Course	999293	1	7500.00	6355.93	18.00	1144.07	7500.00	\N	572.04	572.03
7f96fa4d-16f3-4f8c-8a83-8e9e5e1e8478	2026-12-26 14:38:51.245863+05:30	2026-12-26 14:38:51.286759+05:30	system	0	bc4e2034-4ade-4653-9084-db9233b87638	FG/2026-27/0056	2026-12-26	PART_PAID	8458e74b-b00c-48a5-99e1-c499b4f44837	CAR_LICENCE	Car Learner + Licence Course	LICENCE_SERVICE	Licence Assistance Service - Car Learner + Licence Course	999293	1	3000.00	2542.38	18.00	457.62	3000.00	\N	228.81	228.81
ba5151a3-4382-435d-8c82-dee232441394	2026-12-26 14:38:51.662192+05:30	2026-12-26 14:38:51.724458+05:30	system	0	c06fcb75-025a-474e-8186-2af1e17e59e2	FG/2026-27/0057	2026-12-26	PART_PAID	eae1e5b5-04a9-4e46-853b-e707a9c7243c	CAR_LICENCE	Car Learner + Licence Course	COURSE_FEE	Car Learner + Licence Course (after discount of Rs. 500.00)	999293	1	7000.00	5932.20	18.00	1067.80	7000.00	\N	533.90	533.90
c2996caf-6055-40e4-9779-d2f7abe1add3	2026-12-26 14:38:51.662192+05:30	2026-12-26 14:38:51.724458+05:30	system	0	c06fcb75-025a-474e-8186-2af1e17e59e2	FG/2026-27/0057	2026-12-26	PART_PAID	eae1e5b5-04a9-4e46-853b-e707a9c7243c	CAR_LICENCE	Car Learner + Licence Course	LICENCE_SERVICE	Licence Assistance Service - Car Learner + Licence Course	999293	1	3000.00	2542.38	18.00	457.62	3000.00	\N	228.81	228.81
944e2908-8486-4d22-a4f0-676061b32bb3	2026-12-26 14:38:52.01142+05:30	2026-12-26 14:38:52.059392+05:30	system	0	24482d09-e472-449c-85cb-90f3cca458cb	FG/2026-27/0058	2026-12-26	PART_PAID	fb737881-6ede-4096-a010-16a2b4a2d9b7	CAR_LICENCE	Car Learner + Licence Course	COURSE_FEE	Car Learner + Licence Course	999293	1	7500.00	6355.93	18.00	1144.07	7500.00	\N	572.04	572.03
9e89f485-4db2-46ae-b5f3-fa6d5b4ceea0	2026-12-26 14:38:52.01142+05:30	2026-12-26 14:38:52.059392+05:30	system	0	24482d09-e472-449c-85cb-90f3cca458cb	FG/2026-27/0058	2026-12-26	PART_PAID	fb737881-6ede-4096-a010-16a2b4a2d9b7	CAR_LICENCE	Car Learner + Licence Course	LICENCE_SERVICE	Licence Assistance Service - Car Learner + Licence Course	999293	1	3000.00	2542.38	18.00	457.62	3000.00	\N	228.81	228.81
\.


--
-- Data for Name: learner_account; Type: TABLE DATA; Schema: finance; Owner: -
--

COPY finance.learner_account (id, created_at, updated_at, created_by_email, version, learner_id, learner_name, learner_phone, learner_email, parent_email, parent_can_view, course_name, total_billed, total_paid, total_due, overdue_amount, next_due_on, last_payment_at, needs_settlement) FROM stdin;
9b0e0541-4617-4193-bf0d-782a57c204a3	2026-12-26 14:38:49.235713+05:30	2026-12-26 14:38:49.239711+05:30	\N	1	40284968-4e4a-4648-bef9-f23f0f360234	Sneha Kale	9860000049	learner.pune.49@demo.firstgear.test	\N	f	Refresher Driving Lessons	3500.00	0.00	3500.00	0.00	\N	\N	f
8001181b-b7e2-4a89-ab05-afb446611651	2026-12-26 14:25:40.779144+05:30	2026-12-26 14:25:41.035364+05:30	\N	4	c1c031dc-1761-434e-b8bf-2d733ff64bc1	Aarohi Patil	9860000000	test.learner@firstgear.local	\N	t	Two Wheeler Course	3500.00	3000.00	500.00	0.00	\N	2026-12-26 14:25:40.892737+05:30	f
e2d58888-9161-4b92-bf9f-27c5dae03a38	2026-12-26 14:25:41.459151+05:30	2026-12-26 14:25:41.544654+05:30	\N	2	d3423994-4904-424f-aeec-06b9c2e47414	Aditya Pawar	9860000001	learner.local.1@demo.firstgear.test	parent.local.1@demo.firstgear.test	f	Two Wheeler Course	3500.00	3500.00	0.00	0.00	\N	2026-12-26 14:25:41.530355+05:30	f
2bd0b774-e7fc-4f69-a2e9-77d29daa4030	2026-12-26 14:25:41.933783+05:30	2026-12-26 14:25:42.05591+05:30	\N	4	97e46b81-7b94-4abc-9f42-efa8aae78e30	Aditi Sawant	9860000002	learner.local.2@demo.firstgear.test	\N	t	Car Learner Course	8000.00	7500.00	500.00	0.00	\N	2026-12-26 14:25:41.977828+05:30	f
c1346786-b95e-48a9-b2ac-76412d404834	2026-12-26 14:25:42.384625+05:30	2026-12-26 14:25:42.436982+05:30	\N	2	5984d517-ee21-4247-ade2-3c40d084880c	Ameya Bhosale	9860000003	learner.local.3@demo.firstgear.test	parent.local.3@demo.firstgear.test	f	Car Learner Course	7500.00	7500.00	0.00	0.00	\N	2026-12-26 14:25:42.433984+05:30	f
b2617a12-4ac0-46f3-aeb8-537754ac7414	2026-12-26 14:25:42.752675+05:30	2026-12-26 14:25:42.944724+05:30	\N	4	5273cc8b-2658-4f8c-a7f3-ec80a1476866	Isha Jadhav	9860000004	learner.local.4@demo.firstgear.test	\N	t	Car Learner Course	8000.00	7500.00	500.00	0.00	\N	2026-12-26 14:25:42.805281+05:30	f
9705ecc2-9a88-4427-b4bd-6ea7bbd2e29a	2026-12-26 14:25:43.264259+05:30	2026-12-26 14:25:43.324757+05:30	\N	2	c32189b3-8887-44f3-a66f-65ab68a79422	Arjun Thorat	9860000005	learner.local.5@demo.firstgear.test	parent.local.5@demo.firstgear.test	f	Car Learner + Licence Course	10500.00	5250.00	5250.00	0.00	\N	2026-12-26 14:25:43.311998+05:30	f
8c27b05b-fd0e-4ccd-8072-0fb88a6f02c3	2026-12-26 14:25:43.739343+05:30	2026-12-26 14:25:43.876614+05:30	\N	4	22321a97-db3c-4f4b-b900-662a97353116	Meera Shinde	9860000006	learner.local.6@demo.firstgear.test	\N	t	Car Learner + Licence Course	11000.00	5250.00	5750.00	0.00	\N	2026-12-26 14:25:43.776766+05:30	f
ff11f239-2f35-48f8-b2fe-7d676710e1a9	2026-12-26 14:25:44.211416+05:30	2026-12-26 14:25:44.26371+05:30	\N	2	50f9c819-606d-4f8c-8614-631b8b808ec9	Dev Naik	9860000007	learner.local.7@demo.firstgear.test	parent.local.7@demo.firstgear.test	f	Car Learner + Licence Course	10000.00	5000.00	5000.00	0.00	\N	2026-12-26 14:25:44.250325+05:30	f
80c1621d-75c7-4693-995b-e46485056b42	2026-12-26 14:25:44.939102+05:30	2026-12-26 14:25:44.939102+05:30	\N	1	dd6a5a71-7315-4437-9e56-dba6d9ef0639	Karan Chavan	9860000009	learner.local.9@demo.firstgear.test	parent.local.9@demo.firstgear.test	f	Refresher Driving Lessons	3500.00	0.00	3500.00	0.00	\N	\N	f
4e5edb82-a804-4a0d-a329-fd9c47e0b148	2026-12-26 14:25:45.266605+05:30	2026-12-26 14:25:45.3146+05:30	\N	2	b409f85a-e268-4ce2-ba4b-4306ce97304a	Rhea More	9860000010	learner.local.10@demo.firstgear.test	parent.local.10@demo.firstgear.test	t	Two Wheeler Course	3500.00	3500.00	0.00	0.00	\N	2026-12-26 14:25:45.304351+05:30	f
1d053a80-c838-4b55-bddb-0eff0168ad43	2026-12-26 14:25:45.587995+05:30	2026-12-26 14:25:45.632346+05:30	\N	2	c31ddb77-15d4-46d9-9b50-e57fbf1a7e88	Nikhil Kulkarni	9860000011	learner.local.11@demo.firstgear.test	parent.local.11@demo.firstgear.test	f	Two Wheeler Course	3500.00	3500.00	0.00	0.00	\N	2026-12-26 14:25:45.62232+05:30	f
ad17e3ef-f6d3-43eb-9d78-980b93fa4634	2026-12-26 14:35:39.444524+05:30	2026-12-26 14:35:39.45536+05:30	\N	1	b68e3c67-869d-411f-a28b-5909ce60fff4	Aarohi Patil	9860000020	learner.local.20@demo.firstgear.test	\N	f	Two Wheeler Course	3500.00	0.00	3500.00	0.00	\N	\N	f
713aaba7-11c6-4dbd-a588-018250b5cd6e	2026-12-26 14:25:44.59108+05:30	2026-12-26 14:25:44.697942+05:30	\N	3	4f9022cd-751f-41c4-a967-67a3ebc4dec8	Pooja Rane	9860000008	learner.local.8@demo.firstgear.test	\N	t	Car Learner + Licence Course	11000.00	0.00	11000.00	5250.00	2026-12-23	\N	f
c7481930-df1f-41b9-9102-fd61eff50781	2026-12-26 14:35:39.008461+05:30	2026-12-26 14:35:39.012437+05:30	\N	1	5da934d3-dc08-4791-98e3-247822471643	Pranav Gaikwad	9860000013	learner.local.13@demo.firstgear.test	\N	f	Car Learner Course	7500.00	0.00	7500.00	3750.00	2026-12-23	\N	f
d8962df6-e715-4d71-9d4e-5c354ae9cf20	2026-12-26 14:35:39.381577+05:30	2026-12-26 14:36:51.606169+05:30	\N	3	ecf3166f-aef0-4d02-bcf9-04a610b1f0bf	Siddharth Salunkhe	9860000019	learner.local.19@demo.firstgear.test	\N	f	Refresher Driving Lessons	3500.00	3000.00	500.00	0.00	\N	2026-12-26 14:36:04.953827+05:30	f
452abcf7-ed0f-445b-8bad-9fffc0e66d10	2026-12-26 14:35:39.319736+05:30	2026-12-26 14:36:51.639606+05:30	\N	2	a0b1c28e-55fb-4f80-a14a-a0c8cfed8cdf	Gauri Kale	9860000018	learner.local.18@demo.firstgear.test	\N	f	Car Learner + Licence Course	10500.00	10500.00	0.00	0.00	\N	2026-12-26 14:36:51.619429+05:30	f
08dd166e-6d26-4676-9560-d386c3bf4b7d	2026-12-26 14:35:39.273436+05:30	2026-12-26 14:36:51.664627+05:30	\N	2	eb01a985-386c-43ce-8179-9a4373887d89	Sahil Joshi	9860000017	learner.local.17@demo.firstgear.test	\N	f	Car Learner + Licence Course	10500.00	8500.00	2000.00	0.00	\N	2026-12-26 14:36:51.648581+05:30	f
dcfaa5c8-2f6f-46b4-8bdd-ceb12037ccb7	2026-12-26 14:35:39.207052+05:30	2026-12-26 14:36:51.688178+05:30	\N	2	739ee8b4-8a03-47ce-8128-a82123db8d9b	Vaishnavi Kadam	9860000016	learner.local.16@demo.firstgear.test	\N	f	Car Learner + Licence Course	10500.00	5000.00	5500.00	0.00	2026-12-26	2026-12-26 14:36:51.678399+05:30	f
7b899518-43ee-4060-a422-1fb04148ab08	2026-12-26 14:35:39.140602+05:30	2026-12-26 14:36:51.722152+05:30	\N	2	6b8b9a0d-9785-4981-9c74-da7b79e8676a	Rohan Apte	9860000015	learner.local.15@demo.firstgear.test	\N	f	Car Learner + Licence Course	10500.00	10500.00	0.00	0.00	\N	2026-12-26 14:36:51.703331+05:30	f
bf4fa096-4674-4827-9e08-2c3b4e94c88e	2026-12-26 14:35:39.069088+05:30	2026-12-26 14:36:51.763115+05:30	\N	2	da671fe5-d37f-4786-a09a-b5b777ee5686	Sneha Deshmukh	9860000014	learner.local.14@demo.firstgear.test	\N	f	Car Learner Course	7000.00	7000.00	0.00	0.00	\N	2026-12-26 14:36:51.747519+05:30	f
0f77cb24-4081-4e1a-a89c-d88aa268a817	2026-12-26 14:37:48.777247+05:30	2026-12-26 14:37:48.850373+05:30	\N	2	ca060d8b-bb20-4ab9-a727-a51cd7d7bf29	Pooja Kadam	9860000025	learner.pune.25@demo.firstgear.test	\N	f	Car Learner + Licence Course	10500.00	5250.00	5250.00	0.00	\N	2026-12-26 14:37:48.846876+05:30	f
5efafbf9-bfa8-45c8-bf0e-c9ee2de4dc7f	2026-12-26 14:37:49.159896+05:30	2026-12-26 14:37:49.246842+05:30	\N	2	68d1665c-b287-4a8a-a754-f66553372def	Yash More	9860000026	learner.pune.26@demo.firstgear.test	\N	f	Car Learner + Licence Course	10500.00	5250.00	5250.00	0.00	\N	2026-12-26 14:37:49.237252+05:30	f
38334561-dedb-454c-9c54-5ef7e7e17c76	2026-12-26 14:37:49.585026+05:30	2026-12-26 14:37:49.642554+05:30	\N	2	66d76045-d92a-4100-865c-07b5e03304be	Sahil More	9860000027	learner.pune.27@demo.firstgear.test	\N	f	Car Learner + Licence Course	10500.00	5250.00	5250.00	0.00	\N	2026-12-26 14:37:49.631034+05:30	f
e3f59e01-add1-460e-8695-2befa145f9bf	2026-12-26 14:37:49.867233+05:30	2026-12-26 14:37:49.8728+05:30	\N	1	bce39c75-ba31-4f2d-8f7e-b6fae8bd4b3c	Sahil Kulkarni	9860000028	learner.pune.28@demo.firstgear.test	\N	f	Car Learner + Licence Course	10000.00	0.00	10000.00	0.00	\N	\N	f
a6a0950b-2fdf-4f8a-b3e7-0f2a7c065a4c	2026-12-26 14:37:50.091501+05:30	2026-12-26 14:37:50.095814+05:30	\N	1	caac6568-38c7-4b32-9715-53dbbc282e51	Saanvi Gaikwad	9860000029	learner.pune.29@demo.firstgear.test	\N	f	Refresher Driving Lessons	3500.00	0.00	3500.00	0.00	\N	\N	f
6a98126a-877f-44d0-84b5-9b1879894e7c	2026-12-26 14:37:50.36024+05:30	2026-12-26 14:37:50.410151+05:30	\N	2	9ae016f4-4538-48c2-8a04-3e34bfcc2856	Pranav Chavan	9860000030	learner.pune.30@demo.firstgear.test	\N	f	Two Wheeler Course	3500.00	3500.00	0.00	0.00	\N	2026-12-26 14:37:50.395256+05:30	f
44f3eb90-bc41-479d-beb2-7cd036adf623	2026-12-26 14:37:50.714215+05:30	2026-12-26 14:37:50.777907+05:30	\N	2	ed0645ca-59be-4883-8c9c-5bff41bf3e15	Ananya Rane	9860000031	learner.pune.31@demo.firstgear.test	\N	f	Two Wheeler Course	3500.00	3500.00	0.00	0.00	\N	2026-12-26 14:37:50.768513+05:30	f
248c6ad0-f83b-433b-bc3c-d27e035d1099	2026-12-26 14:37:51.015656+05:30	2026-12-26 14:37:51.059987+05:30	\N	2	19bc9c59-bb06-4554-9fd8-3239d1b060ec	Tejas Bhosale	9860000032	learner.pune.32@demo.firstgear.test	\N	f	Car Learner Course	7500.00	7500.00	0.00	0.00	\N	2026-12-26 14:37:51.047899+05:30	f
5cc535f3-37fd-4149-9261-17385681f1ac	2026-12-26 14:37:51.127793+05:30	2026-12-26 14:37:51.183579+05:30	\N	2	a27071b1-9699-4879-ac1a-d288f820800f	Shruti Sawant	9860000033	learner.pune.33@demo.firstgear.test	\N	f	Car Learner Course	7500.00	7500.00	0.00	0.00	\N	2026-12-26 14:37:51.173831+05:30	f
e5a38e3e-069a-4653-91a6-9215481c8382	2026-12-26 14:37:51.279723+05:30	2026-12-26 14:37:51.31989+05:30	\N	2	661272ce-16a8-4d27-b6d6-e1b5a8b06b7b	Nandini Rane	9860000034	learner.pune.34@demo.firstgear.test	\N	f	Car Learner Course	7500.00	7500.00	0.00	0.00	\N	2026-12-26 14:37:51.312849+05:30	f
d5fff0d5-747d-43dc-ab22-39acbb9cb0f6	2026-12-26 14:37:51.405743+05:30	2026-12-26 14:37:51.451477+05:30	\N	2	027805bf-ed9e-41e0-8895-0931412e2d2c	Akshay Joshi	9860000035	learner.pune.35@demo.firstgear.test	\N	f	Car Learner + Licence Course	10000.00	5000.00	5000.00	0.00	\N	2026-12-26 14:37:51.44204+05:30	f
8254fe8e-19e6-4a05-8f4a-0447276edcab	2026-12-26 14:37:51.516388+05:30	2026-12-26 14:37:51.578507+05:30	\N	2	65f1b5d3-77ba-4063-a41a-7b3bf5902a4b	Nandini More	9860000036	learner.pune.36@demo.firstgear.test	\N	f	Car Learner + Licence Course	10500.00	5250.00	5250.00	0.00	\N	2026-12-26 14:37:51.563351+05:30	f
69de2f77-5ff4-4ae5-ac13-89dd7c57c7a9	2026-12-26 14:37:51.648571+05:30	2026-12-26 14:37:51.703095+05:30	\N	2	00e36a75-7faa-409c-9ec1-270873b80cc8	Aarav Kadam	9860000037	learner.pune.37@demo.firstgear.test	\N	f	Car Learner + Licence Course	10500.00	5250.00	5250.00	0.00	\N	2026-12-26 14:37:51.692321+05:30	f
45146cb0-debc-43a8-82c9-68071ef004a1	2026-12-26 14:37:51.793813+05:30	2026-12-26 14:37:51.797817+05:30	\N	1	d6c6c5e7-e5e0-4aa6-bdbc-d9c6ce8d06b6	Pooja Pawar	9860000038	learner.pune.38@demo.firstgear.test	\N	f	Car Learner + Licence Course	10500.00	0.00	10500.00	0.00	\N	\N	f
a7ff24af-f739-438b-bb86-1145305cc9b7	2026-12-26 14:37:52.00338+05:30	2026-12-26 14:37:52.00638+05:30	\N	1	8bed5975-9db8-419d-af17-e6f29767721e	Sakshi Kulkarni	9860000039	learner.pune.39@demo.firstgear.test	\N	f	Refresher Driving Lessons	3500.00	0.00	3500.00	0.00	\N	\N	f
d36beb71-b9be-4a72-a6f2-c0d16271c40b	2026-12-26 14:37:52.129238+05:30	2026-12-26 14:37:52.190014+05:30	\N	2	3784f7f8-5cb2-4d74-940b-f9768e5e7172	Atharva Sawant	9860000040	learner.pune.40@demo.firstgear.test	\N	f	Two Wheeler Course	3500.00	3500.00	0.00	0.00	\N	2026-12-26 14:37:52.179605+05:30	f
b3176e8d-fb6f-489a-9195-406f64855046	2026-12-26 14:38:49.61238+05:30	2026-12-26 14:38:49.65093+05:30	\N	2	9a07d8fe-c563-4c9b-995c-9ee12e7dc091	Varun Naik	9860000050	learner.pune.50@demo.firstgear.test	\N	f	Two Wheeler Course	3500.00	3500.00	0.00	0.00	\N	2026-12-26 14:38:49.649278+05:30	f
06eec1df-c4bf-43e2-ac27-7263e85b4296	2026-12-26 14:38:51.249426+05:30	2026-12-26 14:38:51.29624+05:30	\N	2	8458e74b-b00c-48a5-99e1-c499b4f44837	Saanvi Thorat	9860000055	learner.pune.55@demo.firstgear.test	\N	f	Car Learner + Licence Course	10500.00	5250.00	5250.00	0.00	\N	2026-12-26 14:38:51.286739+05:30	f
8639bb23-1e92-4b17-ba7f-a3ade339c01a	2026-12-26 14:37:52.318324+05:30	2026-12-26 14:37:52.363603+05:30	\N	2	082a4b00-7318-4626-b0dc-02cd8dfb2afd	Karan Sawant	9860000041	learner.pune.41@demo.firstgear.test	\N	f	Two Wheeler Course	3500.00	3500.00	0.00	0.00	\N	2026-12-26 14:37:52.352975+05:30	f
b2275edc-e7ae-4736-8421-6415b7a12c72	2026-12-26 14:38:49.928595+05:30	2026-12-26 14:38:49.979294+05:30	\N	2	99882b7d-0b1c-4238-b302-772ef279ab85	Kavya Bhosale	9860000051	learner.pune.51@demo.firstgear.test	\N	f	Two Wheeler Course	3500.00	3500.00	0.00	0.00	\N	2026-12-26 14:38:49.963382+05:30	f
3326cf57-0f00-40c2-92e7-d607eb48f9b2	2026-12-26 14:37:53.020637+05:30	2026-12-26 14:37:53.080302+05:30	\N	2	1d9350b8-1736-43c6-9c4c-8c46c9929adc	Pranav Kale	9860000046	learner.pune.46@demo.firstgear.test	\N	f	Car Learner + Licence Course	10500.00	5250.00	5250.00	0.00	\N	2026-12-26 14:37:53.066746+05:30	f
febf8fa3-faaa-4f49-bb3c-580167a873ef	2026-12-26 14:38:51.666968+05:30	2026-12-26 14:38:51.730988+05:30	\N	2	eae1e5b5-04a9-4e46-853b-e707a9c7243c	Aniket Deshmukh	9860000056	learner.pune.56@demo.firstgear.test	\N	f	Car Learner + Licence Course	10000.00	5000.00	5000.00	0.00	\N	2026-12-26 14:38:51.725725+05:30	f
0c973a7a-9210-45a3-b6fe-39f95061499e	2026-12-26 14:37:52.419638+05:30	2026-12-26 14:37:52.487827+05:30	\N	2	11f7d9c8-44ee-45fd-8a36-a566266865dd	Yash Sawant	9860000042	learner.pune.42@demo.firstgear.test	\N	f	Car Learner Course	7000.00	7000.00	0.00	0.00	\N	2026-12-26 14:37:52.476075+05:30	f
2882fc9d-1e28-4ae4-a287-e760c7b76ae5	2026-12-26 14:38:50.255312+05:30	2026-12-26 14:38:50.312035+05:30	\N	2	e114e8b0-a87f-4229-841d-f15c54b8d8ca	Tejas Salunkhe	9860000052	learner.pune.52@demo.firstgear.test	\N	f	Car Learner Course	7500.00	7500.00	0.00	0.00	\N	2026-12-26 14:38:50.293008+05:30	f
455d13bd-712b-47a9-b448-6bf1c435e127	2026-12-26 14:38:52.017086+05:30	2026-12-26 14:38:52.071682+05:30	\N	2	fb737881-6ede-4096-a010-16a2b4a2d9b7	Aditi More	9860000057	learner.pune.57@demo.firstgear.test	\N	f	Car Learner + Licence Course	10500.00	5250.00	5250.00	0.00	\N	2026-12-26 14:38:52.05995+05:30	f
0f08138c-d9e0-4090-994d-72bc7d0609e2	2026-12-26 14:37:52.5505+05:30	2026-12-26 14:37:52.606344+05:30	\N	2	425f1751-a1d1-4134-a6d1-6f6009f17766	Diya Kale	9860000043	learner.pune.43@demo.firstgear.test	\N	f	Car Learner Course	7500.00	7500.00	0.00	0.00	\N	2026-12-26 14:37:52.596429+05:30	f
fd4d725e-f052-4cbc-be8a-99cebba8aa47	2026-12-26 14:37:53.309714+05:30	2026-12-26 14:37:53.311713+05:30	\N	1	94124aa8-8a77-4307-ac76-2037f91acca4	Yash Gokhale	9860000048	learner.pune.48@demo.firstgear.test	\N	f	Car Learner + Licence Course	10500.00	0.00	10500.00	0.00	\N	\N	f
f1df2d2d-c9ba-4df5-a58b-600b68da9ea0	2026-12-26 14:38:50.550245+05:30	2026-12-26 14:38:50.604527+05:30	\N	2	b76ada6c-13be-41b7-a479-618ae5669367	Tanvi Deshmukh	9860000053	learner.pune.53@demo.firstgear.test	\N	f	Car Learner Course	7500.00	7500.00	0.00	0.00	\N	2026-12-26 14:38:50.59083+05:30	f
c43a8501-254d-4614-af5e-15080c8ebb8a	2026-12-26 14:37:52.704644+05:30	2026-12-26 14:37:52.741535+05:30	\N	2	ec5a2f1a-c4e2-4c52-b495-b39198bb1c1e	Pooja Patil	9860000044	learner.pune.44@demo.firstgear.test	\N	f	Car Learner Course	7500.00	7500.00	0.00	0.00	\N	2026-12-26 14:37:52.732631+05:30	f
4f066162-c234-4389-bc8e-bef61894267f	2026-12-26 14:38:50.863707+05:30	2026-12-26 14:38:50.922884+05:30	\N	2	b2305bdf-f8bc-4f6e-a438-a6b21b2de052	Karan Kadam	9860000054	learner.pune.54@demo.firstgear.test	\N	f	Car Learner Course	7500.00	7500.00	0.00	0.00	\N	2026-12-26 14:38:50.911299+05:30	f
30d13bee-1b93-4779-bc8b-a953b0261162	2026-12-26 14:37:52.872624+05:30	2026-12-26 14:37:52.912264+05:30	\N	2	fe801d30-ddb5-45e0-a748-2445a92496dc	Sakshi Patil	9860000045	learner.pune.45@demo.firstgear.test	\N	f	Car Learner + Licence Course	10500.00	5250.00	5250.00	0.00	\N	2026-12-26 14:37:52.902792+05:30	f
151602fa-ed96-4b3b-8d41-cddbccad1561	2026-12-26 14:37:53.172002+05:30	2026-12-26 14:37:53.211355+05:30	\N	2	f5a8d68e-3a70-44e5-85a9-d9eddef4c85a	Ananya Gaikwad	9860000047	learner.pune.47@demo.firstgear.test	\N	f	Car Learner + Licence Course	10500.00	5250.00	5250.00	0.00	\N	2026-12-26 14:37:53.200786+05:30	f
\.


--
-- Data for Name: number_series; Type: TABLE DATA; Schema: finance; Owner: -
--

COPY finance.number_series (id, created_at, updated_at, created_by_email, version, series_key, prefix, last_number) FROM stdin;
26aa914f-05dc-4da6-a8e1-2b4b3b7b7389	2026-12-26 14:13:52.117871+05:30	2026-12-26 14:13:52.117871+05:30	system	0	CREDIT_NOTE:2026-27	CN/2026-27/	0
b618e732-4489-4121-9907-4ad1588548db	2026-12-26 14:13:51.96497+05:30	2026-12-26 14:38:52.009163+05:30	system	58	INVOICE:2026-27	FG/2026-27/	58
c6b5b5ff-f49f-47c6-ae8f-1d331511f1f5	2026-12-26 14:13:51.96497+05:30	2026-12-26 14:38:52.061949+05:30	system	44	RECEIPT:2026-27	RCP/2026-27/	44
\.


--
-- Data for Name: payment; Type: TABLE DATA; Schema: finance; Owner: -
--

COPY finance.payment (id, created_at, updated_at, created_by_email, version, receipt_no, invoice_id, invoice_no, learner_id, learner_name, course_code, entry_type, amount, mode, reference_no, paid_at, received_by_email, reverses_payment_id, request_key, note, receipt_path) FROM stdin;
b6829e48-3651-4a9a-ad44-7bb4bb1accf4	2026-12-26 14:25:40.896125+05:30	2026-12-26 14:25:40.896125+05:30	test.staff@firstgear.local	0	RCP/2026-27/0001	7d95d82d-f302-4a98-960e-18b0a1fc3629	FG/2026-27/0001	c1c031dc-1761-434e-b8bf-2d733ff64bc1	Aarohi Patil	TWO_WHEELER	RECEIPT	3000.00	UPI	UPI-LOCAL-0000	2026-12-26 14:25:40.892737+05:30	test.staff@firstgear.local	\N	demo-local-pay-full-0	Full course fee	\N
af05142f-32c7-418e-9a25-dc89d53c641f	2026-12-26 14:25:41.533087+05:30	2026-12-26 14:25:41.533087+05:30	test.staff@firstgear.local	0	RCP/2026-27/0002	d9fd06e7-9909-4e20-ba45-2dea495cd49d	FG/2026-27/0003	d3423994-4904-424f-aeec-06b9c2e47414	Aditya Pawar	TWO_WHEELER	RECEIPT	3500.00	CASH	\N	2026-12-26 14:25:41.530355+05:30	test.staff@firstgear.local	\N	demo-local-pay-full-1	Full course fee	\N
dc070f9b-fa7d-4705-9796-79ea69e3bf91	2026-12-26 14:25:41.984317+05:30	2026-12-26 14:25:41.984317+05:30	test.staff@firstgear.local	0	RCP/2026-27/0003	1cac8f8d-0519-4c85-a724-60c2fe234389	FG/2026-27/0004	97e46b81-7b94-4abc-9f42-efa8aae78e30	Aditi Sawant	CAR_LEARNER	RECEIPT	7500.00	CARD	CARD-LOCAL-0002	2026-12-26 14:25:41.977828+05:30	test.staff@firstgear.local	\N	demo-local-pay-full-2	Full course fee	\N
2ac5281e-ab32-42d3-857d-ece87d8867b0	2026-12-26 14:25:42.436982+05:30	2026-12-26 14:25:42.436982+05:30	test.staff@firstgear.local	0	RCP/2026-27/0004	e438b331-b102-4f44-ab68-5b61a3df2b62	FG/2026-27/0006	5984d517-ee21-4247-ade2-3c40d084880c	Ameya Bhosale	CAR_LEARNER	RECEIPT	7500.00	UPI	UPI-LOCAL-0003	2026-12-26 14:25:42.433984+05:30	test.staff@firstgear.local	\N	demo-local-pay-full-3	Full course fee	\N
263f60f9-dec6-4025-ac27-1dad7888d3ae	2026-12-26 14:25:42.810717+05:30	2026-12-26 14:25:42.810717+05:30	test.staff@firstgear.local	0	RCP/2026-27/0005	501dc0ed-8506-4a2b-b631-029e787d13f0	FG/2026-27/0007	5273cc8b-2658-4f8c-a7f3-ec80a1476866	Isha Jadhav	CAR_LEARNER	RECEIPT	7500.00	CASH	\N	2026-12-26 14:25:42.805281+05:30	test.staff@firstgear.local	\N	demo-local-pay-full-4	Full course fee	\N
53bce0cc-911e-4d80-b191-6cb138bee888	2026-12-26 14:25:43.314725+05:30	2026-12-26 14:25:43.314725+05:30	test.staff@firstgear.local	0	RCP/2026-27/0006	fb9a982c-10c2-41ed-abd0-2df1b9995374	FG/2026-27/0009	c32189b3-8887-44f3-a66f-65ab68a79422	Arjun Thorat	CAR_LICENCE	RECEIPT	5250.00	CARD	CARD-LOCAL-0005	2026-12-26 14:25:43.311998+05:30	test.staff@firstgear.local	\N	demo-local-pay-part-5	Joining instalment	\N
e6060fdb-5d9e-4762-93ba-74025c93c383	2026-12-26 14:25:43.777304+05:30	2026-12-26 14:25:43.777304+05:30	test.staff@firstgear.local	0	RCP/2026-27/0007	96ab2050-d800-468f-951c-75ebdc27ac49	FG/2026-27/0010	22321a97-db3c-4f4b-b900-662a97353116	Meera Shinde	CAR_LICENCE	RECEIPT	5250.00	UPI	UPI-LOCAL-0006	2026-12-26 14:25:43.776766+05:30	test.staff@firstgear.local	\N	demo-local-pay-part-6	Joining instalment	\N
c29868b1-4b06-4cee-9538-df017edf82a5	2026-12-26 14:25:44.251962+05:30	2026-12-26 14:25:44.251962+05:30	test.staff@firstgear.local	0	RCP/2026-27/0008	9aedda44-856f-47fc-9230-429844be98d6	FG/2026-27/0012	50f9c819-606d-4f8c-8614-631b8b808ec9	Dev Naik	CAR_LICENCE	RECEIPT	5000.00	CASH	\N	2026-12-26 14:25:44.250325+05:30	test.staff@firstgear.local	\N	demo-local-pay-part-7	Joining instalment	\N
15d019fe-167a-4bf7-8ade-a4386bb58bd0	2026-12-26 14:25:45.307614+05:30	2026-12-26 14:25:45.307614+05:30	test.staff@firstgear.local	0	RCP/2026-27/0009	8389482e-c5bc-4f1a-9ead-a0584f205bae	FG/2026-27/0016	b409f85a-e268-4ce2-ba4b-4306ce97304a	Rhea More	TWO_WHEELER	RECEIPT	3500.00	CASH	\N	2026-12-26 14:25:45.304351+05:30	test.staff@firstgear.local	\N	demo-local-pay-full-10	Full course fee	\N
06c0f679-39a4-4a2e-b61e-598942ea5c42	2026-12-26 14:25:45.624319+05:30	2026-12-26 14:25:45.624319+05:30	test.staff@firstgear.local	0	RCP/2026-27/0010	35487275-0c7c-48fc-8e22-908d5d3986e6	FG/2026-27/0017	c31ddb77-15d4-46d9-9b50-e57fbf1a7e88	Nikhil Kulkarni	TWO_WHEELER	RECEIPT	3500.00	CARD	CARD-LOCAL-0011	2026-12-26 14:25:45.62232+05:30	test.staff@firstgear.local	\N	demo-local-pay-full-11	Full course fee	\N
fcaffa86-befe-4750-8bc8-4fd5827ccce9	2026-12-26 14:36:04.96023+05:30	2026-12-26 14:36:04.96023+05:30	test.staff@firstgear.local	0	RCP/2026-27/0011	f4e220d5-da57-42bb-bb5d-197bab0625cf	FG/2026-27/0024	ecf3166f-aef0-4d02-bcf9-04a610b1f0bf	Siddharth Salunkhe	REFRESHER	RECEIPT	3500.00	CASH	\N	2026-12-26 14:36:04.953827+05:30	test.staff@firstgear.local	\N	demo-extra-f4e220d5-da57-42bb-bb5d-197bab0625cf	Demo course receipt	\N
92b1d73f-e918-4a0e-8ef9-8b0f8f349162	2026-12-26 14:36:51.601694+05:30	2026-12-26 14:36:51.601694+05:30	test.owner@firstgear.local	0	RCP/2026-27/0012	f4e220d5-da57-42bb-bb5d-197bab0625cf	FG/2026-27/0024	ecf3166f-aef0-4d02-bcf9-04a610b1f0bf	Siddharth Salunkhe	REFRESHER	REFUND	500.00	CASH	\N	2026-12-26 14:36:51.600679+05:30	test.owner@firstgear.local	fcaffa86-befe-4750-8bc8-4fd5827ccce9	demo-return-extra	Demo payment correction	\N
f04230d2-02df-4532-833e-47572ae1f05a	2026-12-26 14:36:51.626957+05:30	2026-12-26 14:36:51.626957+05:30	test.owner@firstgear.local	0	RCP/2026-27/0013	3e8d791b-2b81-4689-ba22-e892539dbb1d	FG/2026-27/0023	a0b1c28e-55fb-4f80-a14a-a0c8cfed8cdf	Gauri Kale	CAR_LICENCE	RECEIPT	10500.00	CASH	\N	2026-12-26 14:36:51.619429+05:30	test.owner@firstgear.local	\N	demo-extra-3e8d791b-2b81-4689-ba22-e892539dbb1d	Demo course receipt	\N
5665e325-affd-47e0-9603-22aef3c3a594	2026-12-26 14:36:51.648581+05:30	2026-12-26 14:36:51.648581+05:30	test.owner@firstgear.local	0	RCP/2026-27/0014	b80e7234-9f1f-40d7-82aa-c4bca90235ed	FG/2026-27/0022	eb01a985-386c-43ce-8179-9a4373887d89	Sahil Joshi	CAR_LICENCE	RECEIPT	8500.00	CASH	\N	2026-12-26 14:36:51.648581+05:30	test.owner@firstgear.local	\N	demo-extra-b80e7234-9f1f-40d7-82aa-c4bca90235ed	Demo course receipt	\N
2c423059-4642-4c04-bbea-3b1af89a8552	2026-12-26 14:36:51.681269+05:30	2026-12-26 14:36:51.681269+05:30	test.owner@firstgear.local	0	RCP/2026-27/0015	2fbfbb4a-0560-4729-aaab-a1e965cbf2b4	FG/2026-27/0021	739ee8b4-8a03-47ce-8128-a82123db8d9b	Vaishnavi Kadam	CAR_LICENCE	RECEIPT	5000.00	CASH	\N	2026-12-26 14:36:51.678399+05:30	test.owner@firstgear.local	\N	demo-extra-2fbfbb4a-0560-4729-aaab-a1e965cbf2b4	Demo course receipt	\N
ffeae5b0-3c76-4ab7-8a76-d8d999d39755	2026-12-26 14:36:51.711498+05:30	2026-12-26 14:36:51.711498+05:30	test.owner@firstgear.local	0	RCP/2026-27/0016	5f4a079b-4063-49d9-9fe8-5963c757c312	FG/2026-27/0020	6b8b9a0d-9785-4981-9c74-da7b79e8676a	Rohan Apte	CAR_LICENCE	RECEIPT	10500.00	CASH	\N	2026-12-26 14:36:51.703331+05:30	test.owner@firstgear.local	\N	demo-extra-5f4a079b-4063-49d9-9fe8-5963c757c312	Demo course receipt	\N
e774fb2a-eff3-433e-acdb-a42c0f99dd30	2026-12-26 14:36:51.747519+05:30	2026-12-26 14:36:51.747519+05:30	test.owner@firstgear.local	0	RCP/2026-27/0017	e9d867d9-4f0c-459b-87b5-513ee9480917	FG/2026-27/0019	da671fe5-d37f-4786-a09a-b5b777ee5686	Sneha Deshmukh	CAR_LEARNER	RECEIPT	7000.00	CASH	\N	2026-12-26 14:36:51.747519+05:30	test.owner@firstgear.local	\N	demo-extra-e9d867d9-4f0c-459b-87b5-513ee9480917	Demo course receipt	\N
77450117-739e-41c2-8201-19a71fa70747	2026-12-26 14:37:48.848875+05:30	2026-12-26 14:37:48.848875+05:30	test.staff@firstgear.local	0	RCP/2026-27/0018	8b0ba712-3ff0-4372-91b6-06f49d0f7d8d	FG/2026-27/0026	ca060d8b-bb20-4ab9-a727-a51cd7d7bf29	Pooja Kadam	CAR_LICENCE	RECEIPT	5250.00	CASH	\N	2026-12-26 14:37:48.846876+05:30	test.staff@firstgear.local	\N	demo-pune-pay-part-25	Joining instalment	\N
206fc053-ae03-4769-830c-d165edfd2d32	2026-12-26 14:37:49.239934+05:30	2026-12-26 14:37:49.239934+05:30	test.staff@firstgear.local	0	RCP/2026-27/0019	ef1b7788-2ff6-4c8c-b1b1-eda0c7bbd62a	FG/2026-27/0027	68d1665c-b287-4a8a-a754-f66553372def	Yash More	CAR_LICENCE	RECEIPT	5250.00	CARD	CARD-PUNE-0026	2026-12-26 14:37:49.237252+05:30	test.staff@firstgear.local	\N	demo-pune-pay-part-26	Joining instalment	\N
e2a441e4-3fa3-4148-9f9c-87f5bb85ee58	2026-12-26 14:37:49.631034+05:30	2026-12-26 14:37:49.631034+05:30	test.staff@firstgear.local	0	RCP/2026-27/0020	259add49-e7bf-483a-91a2-7205c7e262f0	FG/2026-27/0028	66d76045-d92a-4100-865c-07b5e03304be	Sahil More	CAR_LICENCE	RECEIPT	5250.00	UPI	UPI-PUNE-0027	2026-12-26 14:37:49.631034+05:30	test.staff@firstgear.local	\N	demo-pune-pay-part-27	Joining instalment	\N
e9976a10-0225-4c99-ae50-ad6694df2b1f	2026-12-26 14:37:50.395256+05:30	2026-12-26 14:37:50.395256+05:30	test.staff@firstgear.local	0	RCP/2026-27/0021	8ceda657-0d3b-4781-b91b-6efbde28698f	FG/2026-27/0031	9ae016f4-4538-48c2-8a04-3e34bfcc2856	Pranav Chavan	TWO_WHEELER	RECEIPT	3500.00	UPI	UPI-PUNE-0030	2026-12-26 14:37:50.395256+05:30	test.staff@firstgear.local	\N	demo-pune-pay-full-30	Full course fee	\N
10e1c4ef-431b-4228-8332-dd83c276218a	2026-12-26 14:37:50.769909+05:30	2026-12-26 14:37:50.769909+05:30	test.staff@firstgear.local	0	RCP/2026-27/0022	5a1bfcad-4f68-4b0d-8dbc-cb0bc207a31d	FG/2026-27/0032	ed0645ca-59be-4883-8c9c-5bff41bf3e15	Ananya Rane	TWO_WHEELER	RECEIPT	3500.00	CASH	\N	2026-12-26 14:37:50.768513+05:30	test.staff@firstgear.local	\N	demo-pune-pay-full-31	Full course fee	\N
34a9ecde-e358-46d4-a46d-9cc6d455fb97	2026-12-26 14:37:51.050717+05:30	2026-12-26 14:37:51.050717+05:30	test.staff@firstgear.local	0	RCP/2026-27/0023	f02ba279-1d50-4fa8-ae66-9fbbc9846a35	FG/2026-27/0033	19bc9c59-bb06-4554-9fd8-3239d1b060ec	Tejas Bhosale	CAR_LEARNER	RECEIPT	7500.00	CARD	CARD-PUNE-0032	2026-12-26 14:37:51.047899+05:30	test.staff@firstgear.local	\N	demo-pune-pay-full-32	Full course fee	\N
50974689-fc8e-4b41-bc59-f79b7c0cd720	2026-12-26 14:37:51.175907+05:30	2026-12-26 14:37:51.175907+05:30	test.staff@firstgear.local	0	RCP/2026-27/0024	4e112eaf-6f10-4bb9-8c1d-fd5d5ac1994b	FG/2026-27/0034	a27071b1-9699-4879-ac1a-d288f820800f	Shruti Sawant	CAR_LEARNER	RECEIPT	7500.00	UPI	UPI-PUNE-0033	2026-12-26 14:37:51.173831+05:30	test.staff@firstgear.local	\N	demo-pune-pay-full-33	Full course fee	\N
eb7a99a0-b27e-45d6-9b1c-b5da847fe96f	2026-12-26 14:37:51.314888+05:30	2026-12-26 14:37:51.314888+05:30	test.staff@firstgear.local	0	RCP/2026-27/0025	6561cbd8-82d7-4285-b51d-01f2d84539f4	FG/2026-27/0035	661272ce-16a8-4d27-b6d6-e1b5a8b06b7b	Nandini Rane	CAR_LEARNER	RECEIPT	7500.00	CASH	\N	2026-12-26 14:37:51.312849+05:30	test.staff@firstgear.local	\N	demo-pune-pay-full-34	Full course fee	\N
8a8b942f-5ff9-4c2c-aecb-ef9f4e16d5c4	2026-12-26 14:37:51.444474+05:30	2026-12-26 14:37:51.444474+05:30	test.staff@firstgear.local	0	RCP/2026-27/0026	90056fcf-0d3c-4532-98dc-47ab9225f686	FG/2026-27/0036	027805bf-ed9e-41e0-8895-0931412e2d2c	Akshay Joshi	CAR_LICENCE	RECEIPT	5000.00	CARD	CARD-PUNE-0035	2026-12-26 14:37:51.44204+05:30	test.staff@firstgear.local	\N	demo-pune-pay-part-35	Joining instalment	\N
d07c6304-4160-43a9-8dc5-413dd8dbe84e	2026-12-26 14:37:51.570162+05:30	2026-12-26 14:37:51.570162+05:30	test.staff@firstgear.local	0	RCP/2026-27/0027	65cd975d-2605-4ebe-a54f-2b64e570d914	FG/2026-27/0037	65f1b5d3-77ba-4063-a41a-7b3bf5902a4b	Nandini More	CAR_LICENCE	RECEIPT	5250.00	UPI	UPI-PUNE-0036	2026-12-26 14:37:51.563351+05:30	test.staff@firstgear.local	\N	demo-pune-pay-part-36	Joining instalment	\N
10f9b54f-ea17-419b-b9a5-dfa4c0fbfdf6	2026-12-26 14:37:52.353515+05:30	2026-12-26 14:37:52.353515+05:30	test.staff@firstgear.local	0	RCP/2026-27/0030	aab4127a-5493-4f8d-9126-bb0e3c0351f6	FG/2026-27/0042	082a4b00-7318-4626-b0dc-02cd8dfb2afd	Karan Sawant	TWO_WHEELER	RECEIPT	3500.00	CARD	CARD-PUNE-0041	2026-12-26 14:37:52.352975+05:30	test.staff@firstgear.local	\N	demo-pune-pay-full-41	Full course fee	\N
f194f8ad-fe45-4d7b-840e-ca1eb52d860b	2026-12-26 14:37:53.073284+05:30	2026-12-26 14:37:53.073284+05:30	test.staff@firstgear.local	0	RCP/2026-27/0035	c7fd9174-ef97-45c8-80cf-845f841ed183	FG/2026-27/0047	1d9350b8-1736-43c6-9c4c-8c46c9929adc	Pranav Kale	CAR_LICENCE	RECEIPT	5250.00	CASH	\N	2026-12-26 14:37:53.066746+05:30	test.staff@firstgear.local	\N	demo-pune-pay-part-46	Joining instalment	\N
b253b0b9-e236-4990-a7e8-733ba853f046	2026-12-26 14:38:50.296283+05:30	2026-12-26 14:38:50.296283+05:30	test.staff@firstgear.local	0	RCP/2026-27/0039	86c9dd05-5b23-41f8-be90-cd2e5e80c3a3	FG/2026-27/0053	e114e8b0-a87f-4229-841d-f15c54b8d8ca	Tejas Salunkhe	CAR_LEARNER	RECEIPT	7500.00	CASH	\N	2026-12-26 14:38:50.293008+05:30	test.staff@firstgear.local	\N	demo-pune-pay-full-52	Full course fee	\N
da7fc584-7a7f-4dd2-ad00-49f9b4acfbbf	2026-12-26 14:38:52.061949+05:30	2026-12-26 14:38:52.061949+05:30	test.staff@firstgear.local	0	RCP/2026-27/0044	24482d09-e472-449c-85cb-90f3cca458cb	FG/2026-27/0058	fb737881-6ede-4096-a010-16a2b4a2d9b7	Aditi More	CAR_LICENCE	RECEIPT	5250.00	UPI	UPI-PUNE-0057	2026-12-26 14:38:52.05995+05:30	test.staff@firstgear.local	\N	demo-pune-pay-part-57	Joining instalment	\N
a81e3487-2bf6-4040-bf01-a34717d74e55	2026-12-26 14:37:51.69488+05:30	2026-12-26 14:37:51.69488+05:30	test.staff@firstgear.local	0	RCP/2026-27/0028	cb144492-5e8a-465f-a2c3-2d2e604e54c0	FG/2026-27/0038	00e36a75-7faa-409c-9ec1-270873b80cc8	Aarav Kadam	CAR_LICENCE	RECEIPT	5250.00	CASH	\N	2026-12-26 14:37:51.692321+05:30	test.staff@firstgear.local	\N	demo-pune-pay-part-37	Joining instalment	\N
90a4368e-ad83-447f-8033-d1461396aecb	2026-12-26 14:37:52.47822+05:30	2026-12-26 14:37:52.47822+05:30	test.staff@firstgear.local	0	RCP/2026-27/0031	4ad7a272-f478-480c-aa3a-096b8f743771	FG/2026-27/0043	11f7d9c8-44ee-45fd-8a36-a566266865dd	Yash Sawant	CAR_LEARNER	RECEIPT	7000.00	UPI	UPI-PUNE-0042	2026-12-26 14:37:52.476075+05:30	test.staff@firstgear.local	\N	demo-pune-pay-full-42	Full course fee	\N
dc7a445c-c2c4-4fa1-8fa5-4fc1ddddab4a	2026-12-26 14:37:53.204556+05:30	2026-12-26 14:37:53.204556+05:30	test.staff@firstgear.local	0	RCP/2026-27/0036	0bf0145b-04ab-4d7d-a0a2-a74a6b7e438b	FG/2026-27/0048	f5a8d68e-3a70-44e5-85a9-d9eddef4c85a	Ananya Gaikwad	CAR_LICENCE	RECEIPT	5250.00	CARD	CARD-PUNE-0047	2026-12-26 14:37:53.200786+05:30	test.staff@firstgear.local	\N	demo-pune-pay-part-47	Joining instalment	\N
2992b950-df46-46ad-9fb1-5f1735dabcaa	2026-12-26 14:38:50.914429+05:30	2026-12-26 14:38:50.914429+05:30	test.staff@firstgear.local	0	RCP/2026-27/0041	c88f4ffa-64a9-4eff-a5bd-ba82a4126af3	FG/2026-27/0055	b2305bdf-f8bc-4f6e-a438-a6b21b2de052	Karan Kadam	CAR_LEARNER	RECEIPT	7500.00	UPI	UPI-PUNE-0054	2026-12-26 14:38:50.911299+05:30	test.staff@firstgear.local	\N	demo-pune-pay-full-54	Full course fee	\N
3dd20fae-78d3-4ea8-b075-91f9313075c1	2026-12-26 14:37:52.181617+05:30	2026-12-26 14:37:52.181617+05:30	test.staff@firstgear.local	0	RCP/2026-27/0029	ef8b3dfa-feda-496a-a239-40f16463ff7f	FG/2026-27/0041	3784f7f8-5cb2-4d74-940b-f9768e5e7172	Atharva Sawant	TWO_WHEELER	RECEIPT	3500.00	CASH	\N	2026-12-26 14:37:52.179605+05:30	test.staff@firstgear.local	\N	demo-pune-pay-full-40	Full course fee	\N
8c001e34-5b7a-47e8-ba0f-36f2424e1299	2026-12-26 14:37:52.732631+05:30	2026-12-26 14:37:52.732631+05:30	test.staff@firstgear.local	0	RCP/2026-27/0033	aa108e6d-3f79-4f2d-bd25-04e6314f4cec	FG/2026-27/0045	ec5a2f1a-c4e2-4c52-b495-b39198bb1c1e	Pooja Patil	CAR_LEARNER	RECEIPT	7500.00	CARD	CARD-PUNE-0044	2026-12-26 14:37:52.732631+05:30	test.staff@firstgear.local	\N	demo-pune-pay-full-44	Full course fee	\N
256d96e9-5a6b-48bf-8a6e-7b0f01d133b5	2026-12-26 14:37:52.905854+05:30	2026-12-26 14:37:52.905854+05:30	test.staff@firstgear.local	0	RCP/2026-27/0034	7328f53d-bba4-435f-acb2-eb028cbb2a01	FG/2026-27/0046	fe801d30-ddb5-45e0-a748-2445a92496dc	Sakshi Patil	CAR_LICENCE	RECEIPT	5250.00	UPI	UPI-PUNE-0045	2026-12-26 14:37:52.902792+05:30	test.staff@firstgear.local	\N	demo-pune-pay-part-45	Joining instalment	\N
ae75f7f9-a163-4d90-99c6-867580635b6d	2026-12-26 14:38:49.965999+05:30	2026-12-26 14:38:49.965999+05:30	test.staff@firstgear.local	0	RCP/2026-27/0038	ed3a2052-c440-4e53-85aa-36d20f892b53	FG/2026-27/0052	99882b7d-0b1c-4238-b302-772ef279ab85	Kavya Bhosale	TWO_WHEELER	RECEIPT	3500.00	UPI	UPI-PUNE-0051	2026-12-26 14:38:49.963382+05:30	test.staff@firstgear.local	\N	demo-pune-pay-full-51	Full course fee	\N
5a518226-b603-4e25-bc0d-becd41b76fec	2026-12-26 14:38:51.727073+05:30	2026-12-26 14:38:51.727073+05:30	test.staff@firstgear.local	0	RCP/2026-27/0043	c06fcb75-025a-474e-8186-2af1e17e59e2	FG/2026-27/0057	eae1e5b5-04a9-4e46-853b-e707a9c7243c	Aniket Deshmukh	CAR_LICENCE	RECEIPT	5000.00	CARD	CARD-PUNE-0056	2026-12-26 14:38:51.725725+05:30	test.staff@firstgear.local	\N	demo-pune-pay-part-56	Joining instalment	\N
57030e29-19d7-4ec2-94ba-25961a4acd44	2026-12-26 14:37:52.598419+05:30	2026-12-26 14:37:52.598419+05:30	test.staff@firstgear.local	0	RCP/2026-27/0032	9f6a2e28-037a-4468-9ad4-ea14240fe8f2	FG/2026-27/0044	425f1751-a1d1-4134-a6d1-6f6009f17766	Diya Kale	CAR_LEARNER	RECEIPT	7500.00	CASH	\N	2026-12-26 14:37:52.596429+05:30	test.staff@firstgear.local	\N	demo-pune-pay-full-43	Full course fee	\N
5f11d7e9-43be-460d-a549-0590880bbabb	2026-12-26 14:38:49.65093+05:30	2026-12-26 14:38:49.65093+05:30	test.staff@firstgear.local	0	RCP/2026-27/0037	d63420f7-b56f-4a81-89d1-1bbfb6d5d9cf	FG/2026-27/0051	9a07d8fe-c563-4c9b-995c-9ee12e7dc091	Varun Naik	TWO_WHEELER	RECEIPT	3500.00	CARD	CARD-PUNE-0050	2026-12-26 14:38:49.649278+05:30	test.staff@firstgear.local	\N	demo-pune-pay-full-50	Full course fee	\N
b36d591c-a0d4-4fb1-8c9d-bb94afb65754	2026-12-26 14:38:51.286739+05:30	2026-12-26 14:38:51.286739+05:30	test.staff@firstgear.local	0	RCP/2026-27/0042	bc4e2034-4ade-4653-9084-db9233b87638	FG/2026-27/0056	8458e74b-b00c-48a5-99e1-c499b4f44837	Saanvi Thorat	CAR_LICENCE	RECEIPT	5250.00	CASH	\N	2026-12-26 14:38:51.286739+05:30	test.staff@firstgear.local	\N	demo-pune-pay-part-55	Joining instalment	\N
74f975d3-9053-4981-bed2-837953662561	2026-12-26 14:38:50.592868+05:30	2026-12-26 14:38:50.592868+05:30	test.staff@firstgear.local	0	RCP/2026-27/0040	cecf7f2c-95f7-4e26-8a28-b20ca82b94b9	FG/2026-27/0054	b76ada6c-13be-41b7-a479-618ae5669367	Tanvi Deshmukh	CAR_LEARNER	RECEIPT	7500.00	CARD	CARD-PUNE-0053	2026-12-26 14:38:50.59083+05:30	test.staff@firstgear.local	\N	demo-pune-pay-full-53	Full course fee	\N
\.


--
-- Data for Name: payroll; Type: TABLE DATA; Schema: finance; Owner: -
--

COPY finance.payroll (id, created_at, updated_at, created_by_email, version, instructor_id, instructor_name, month, lessons_count, total_minutes, gross_amount, addition_amount, deduction_amount, adjustment_note, net_amount, status, paid_on, payment_mode, payment_ref) FROM stdin;
e546e40f-ee22-4a11-af62-f63f34654d8f	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	38001887-90a2-4a62-ab55-fdaaf1efe32c	Sunita Deshmukh	2026-12-01	3	135	540.00	0.00	0.00	\N	540.00	DRAFT	\N	\N	\N
e1edd8ff-4eb8-4f67-9aea-346a69ed52d5	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	409bd335-3175-42e7-9805-4f0d5653d26d	Rajesh Kulkarni	2026-12-01	3	120	440.00	0.00	0.00	\N	440.00	DRAFT	\N	\N	\N
693e222c-41b6-4003-85b2-2c21ad037e14	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	7ee19bf6-1f19-413c-b7c0-ca9562bd1756	Meenakshi Joshi	2026-12-01	3	120	500.00	0.00	0.00	\N	500.00	DRAFT	\N	\N	\N
009bf36b-223d-47ce-8128-04eab9f0a8d9	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	a905d331-c5d2-46a2-8d38-acb465979f6d	Mahesh Pawar	2026-12-01	3	120	460.00	0.00	0.00	\N	460.00	DRAFT	\N	\N	\N
\.


--
-- Data for Name: processed_lesson; Type: TABLE DATA; Schema: finance; Owner: -
--

COPY finance.processed_lesson (lesson_id, outcome, taught_on, processed_at) FROM stdin;
\.


--
-- Data for Name: report_share; Type: TABLE DATA; Schema: finance; Owner: -
--

COPY finance.report_share (id, created_at, updated_at, created_by_email, version, title, report_type, period_from, period_to, token_hash, report_data, expires_at, revoked_at, view_count) FROM stdin;
\.


--
-- Data for Name: teaching_entry; Type: TABLE DATA; Schema: finance; Owner: -
--

COPY finance.teaching_entry (id, created_at, updated_at, created_by_email, version, lesson_id, lesson_no, instructor_id, instructor_name, instructor_email, taught_on, minutes, hourly_rate, amount, payroll_id) FROM stdin;
4b3a6016-a7e6-4011-935e-057688bbabf0	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	32bf0a8c-bde0-493e-9475-732775c20d87	DEMO-8-0	409bd335-3175-42e7-9805-4f0d5653d26d	Rajesh Kulkarni	test.instructor@firstgear.local	2026-12-26	45	220.00	165.00	e1edd8ff-4eb8-4f67-9aea-346a69ed52d5
b5d02372-9d58-451f-8f5b-da0710e8e5df	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	393801b3-637e-406a-9349-6b3b73ef619d	DEMO-4-0	409bd335-3175-42e7-9805-4f0d5653d26d	Rajesh Kulkarni	test.instructor@firstgear.local	2026-12-26	45	220.00	165.00	e1edd8ff-4eb8-4f67-9aea-346a69ed52d5
0f51e799-9872-4e55-87fb-8db6b0291e81	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	e4cc14b8-fee4-49b6-9011-e38f40d42c46	DEMO-9-0	38001887-90a2-4a62-ab55-fdaaf1efe32c	Sunita Deshmukh	sunita.instructor@demo.firstgear.test	2026-12-26	60	240.00	240.00	e546e40f-ee22-4a11-af62-f63f34654d8f
23c8b5de-cd0d-4e8b-a643-65d777412639	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	b61447d8-0d70-4b16-9117-87f88029493d	DEMO-5-0	38001887-90a2-4a62-ab55-fdaaf1efe32c	Sunita Deshmukh	sunita.instructor@demo.firstgear.test	2026-12-26	45	240.00	180.00	e546e40f-ee22-4a11-af62-f63f34654d8f
78368a4c-b3b9-49f1-b847-3f14458229fd	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	2a901242-43db-4a82-a08c-520e3408cd61	DEMO-6-0	7ee19bf6-1f19-413c-b7c0-ca9562bd1756	Meenakshi Joshi	meenakshi.instructor@demo.firstgear.test	2026-12-26	45	250.00	187.50	693e222c-41b6-4003-85b2-2c21ad037e14
71e44912-9665-4f66-9ae0-c2c3179ea49f	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	ecbdff86-c5ef-4489-ac33-c9280e849dbb	DEMO-2-0	7ee19bf6-1f19-413c-b7c0-ca9562bd1756	Meenakshi Joshi	meenakshi.instructor@demo.firstgear.test	2026-12-26	45	250.00	187.50	693e222c-41b6-4003-85b2-2c21ad037e14
1f504501-23bc-4e6d-a065-2d9eef2353e6	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	03c51110-3a5b-46e4-bbcf-13829f525bf3	DEMO-7-0	a905d331-c5d2-46a2-8d38-acb465979f6d	Mahesh Pawar	mahesh.instructor@demo.firstgear.test	2026-12-26	45	230.00	172.50	009bf36b-223d-47ce-8128-04eab9f0a8d9
28618879-db69-4a3c-9e14-11cc1651de82	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	6999496f-3699-43d0-ab90-a4432aed44e6	DEMO-3-0	a905d331-c5d2-46a2-8d38-acb465979f6d	Mahesh Pawar	mahesh.instructor@demo.firstgear.test	2026-12-26	45	230.00	172.50	009bf36b-223d-47ce-8128-04eab9f0a8d9
4cb1eb6b-85cd-4a3b-8f08-6aa3a9393183	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	7919226b-2c1c-4f2f-a97e-c5adcf9206d6	DEMO-0-0	409bd335-3175-42e7-9805-4f0d5653d26d	Rajesh Kulkarni	test.instructor@firstgear.local	2026-12-26	30	220.00	110.00	e1edd8ff-4eb8-4f67-9aea-346a69ed52d5
478d22d9-9739-4a79-874f-d9eeefc41ee0	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	f3277fb7-1b32-4006-81f2-f42ffe87a178	DEMO-1-0	38001887-90a2-4a62-ab55-fdaaf1efe32c	Sunita Deshmukh	sunita.instructor@demo.firstgear.test	2026-12-26	30	240.00	120.00	e546e40f-ee22-4a11-af62-f63f34654d8f
d00a4c10-13bf-4d99-8593-479a6d3e782a	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	6bfbd9d2-fe89-4dee-a3e9-b66f2caa32a6	DEMO-10-0	7ee19bf6-1f19-413c-b7c0-ca9562bd1756	Meenakshi Joshi	meenakshi.instructor@demo.firstgear.test	2026-12-26	30	250.00	125.00	693e222c-41b6-4003-85b2-2c21ad037e14
613d1378-ab1f-410a-a7e1-c15bc97d6620	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	ef58876e-da58-46dd-98a8-30fb65898cc9	DEMO-11-0	a905d331-c5d2-46a2-8d38-acb465979f6d	Mahesh Pawar	mahesh.instructor@demo.firstgear.test	2026-12-26	30	230.00	115.00	009bf36b-223d-47ce-8128-04eab9f0a8d9
\.


--
-- Data for Name: breakdown; Type: TABLE DATA; Schema: fleet; Owner: -
--

COPY fleet.breakdown (id, created_at, updated_at, created_by_email, version, breakdown_no, vehicle_id, vehicle_code, lesson_id, reported_at, reported_by_name, reported_by_phone, reported_by_email, location, problem, photo_path, blocked_until, status, acknowledged_by_email, acknowledged_at, lessons_affected, lessons_moved, lessons_pending, resolved_at, downtime_minutes, repair_cost, resolve_note) FROM stdin;
7ad17988-575e-4432-8b5b-20128f6e3190	2026-12-26 14:25:46.636736+05:30	2026-12-26 14:25:46.744792+05:30	test.staff@firstgear.local	3	BD-2026-0001	10000000-0000-0000-0000-000000000006	CAR-06	\N	2026-12-26 14:25:46.633737+05:30	Deepa Gokhale	9822010006	test.staff@firstgear.local	Baner Road	Battery weak near Baner signal	\N	2026-12-26 20:00:00+05:30	RESOLVED	test.staff@firstgear.local	2026-12-26 14:25:46.688796+05:30	0	0	0	2026-12-26 14:25:46.744792+05:30	0	2900.00	Repaired and road-tested
e1ec06ce-7ae0-4a22-83d5-bc1ef547ac8b	2026-12-26 14:25:46.761126+05:30	2026-12-26 14:25:46.800279+05:30	test.staff@firstgear.local	3	BD-2026-0002	10000000-0000-0000-0000-000000000011	CAR-11	\N	2026-12-26 14:25:46.760586+05:30	Rajesh Kulkarni	9822010001	test.staff@firstgear.local	Viman Nagar	Front tyre puncture during pickup	\N	2026-12-26 20:00:00+05:30	RESOLVED	test.staff@firstgear.local	2026-12-26 14:25:46.783715+05:30	0	0	0	2026-12-26 14:25:46.800279+05:30	0	650.00	Repaired and road-tested
21db8e5d-b30f-4430-842c-ed837238c446	2026-12-26 14:25:46.817589+05:30	2026-12-26 14:25:46.843426+05:30	test.staff@firstgear.local	1	BD-2026-0003	10000000-0000-0000-0000-000000000007	CAR-07	\N	2026-12-26 14:25:46.81703+05:30	Mahesh Pawar	9822010007	test.staff@firstgear.local	Kothrud Depot	Engine won't start at 7 AM pickup (starter motor issue)	\N	2026-12-26 20:00:00+05:30	ACKNOWLEDGED	test.staff@firstgear.local	2026-12-26 14:25:46.842428+05:30	0	0	0	\N	\N	\N	\N
\.


--
-- Data for Name: fuel_log; Type: TABLE DATA; Schema: fleet; Owner: -
--

COPY fleet.fuel_log (id, created_at, updated_at, created_by_email, version, vehicle_id, vehicle_code, filled_at, quantity, quantity_unit, amount, odometer_km, km_since_last, filled_by_name, filled_by_email, receipt_path) FROM stdin;
3ed63fac-8736-497a-89e8-16bc359f27a9	2026-12-26 14:25:45.759953+05:30	2026-12-26 14:25:45.759953+05:30	test.staff@firstgear.local	0	10000000-0000-0000-0000-000000000001	CAR-01	2026-12-16 14:25:45+05:30	25.00	LITRE	2550.00	42620	\N	Fleet Supervisor	test.staff@firstgear.local	\N
3505c6a7-e5d8-48c1-a1f4-ccb17c574cdc	2026-12-26 14:25:45.810394+05:30	2026-12-26 14:25:45.810394+05:30	test.staff@firstgear.local	0	10000000-0000-0000-0000-000000000001	CAR-01	2026-12-21 14:25:45+05:30	25.00	LITRE	2650.00	42860	240	Fleet Supervisor	test.staff@firstgear.local	\N
fd45ab7f-7a59-4e0b-8fdf-fc62c82a48cf	2026-12-26 14:25:45.826628+05:30	2026-12-26 14:25:45.826628+05:30	test.staff@firstgear.local	0	10000000-0000-0000-0000-000000000002	CAR-02	2026-12-16 13:25:45+05:30	25.00	LITRE	2600.00	39920	\N	Fleet Supervisor	test.staff@firstgear.local	\N
99c383ac-de4e-463b-b7b0-9a2670a92b65	2026-12-26 14:25:45.843532+05:30	2026-12-26 14:25:45.843532+05:30	test.staff@firstgear.local	0	10000000-0000-0000-0000-000000000002	CAR-02	2026-12-21 13:25:45+05:30	25.00	LITRE	2700.00	40160	240	Fleet Supervisor	test.staff@firstgear.local	\N
e734935f-bb84-4142-b246-13d488d977eb	2026-12-26 14:25:45.861348+05:30	2026-12-26 14:25:45.861348+05:30	test.staff@firstgear.local	0	10000000-0000-0000-0000-000000000003	CAR-03	2026-12-16 12:25:45+05:30	25.00	LITRE	2650.00	36320	\N	Fleet Supervisor	test.staff@firstgear.local	\N
f9771b4a-4f8b-49f6-9cf0-9db069718a35	2026-12-26 14:25:45.876448+05:30	2026-12-26 14:25:45.876448+05:30	test.staff@firstgear.local	0	10000000-0000-0000-0000-000000000003	CAR-03	2026-12-21 12:25:45+05:30	25.00	LITRE	2750.00	36560	240	Fleet Supervisor	test.staff@firstgear.local	\N
31c9407b-8856-4dcb-9cfe-ef286d36e75d	2026-12-26 14:25:45.907087+05:30	2026-12-26 14:25:45.907087+05:30	test.staff@firstgear.local	0	10000000-0000-0000-0000-000000000004	CAR-04	2026-12-16 11:25:45+05:30	10.50	KG	1040.00	48220	\N	Fleet Supervisor	test.staff@firstgear.local	\N
e6a39d2c-5d4b-4eec-adf3-acb1eaf3ab73	2026-12-26 14:25:45.936187+05:30	2026-12-26 14:25:45.936187+05:30	test.staff@firstgear.local	0	10000000-0000-0000-0000-000000000004	CAR-04	2026-12-21 11:25:45+05:30	10.50	KG	1140.00	48460	240	Fleet Supervisor	test.staff@firstgear.local	\N
98ef10a9-9a76-4457-a0d9-c278682a7397	2026-12-26 14:25:45.961345+05:30	2026-12-26 14:25:45.961345+05:30	test.staff@firstgear.local	0	10000000-0000-0000-0000-000000000005	CAR-05	2026-12-16 10:25:45+05:30	10.50	KG	1090.00	55520	\N	Fleet Supervisor	test.staff@firstgear.local	\N
6af491b8-8d81-4305-b680-fb9895cd7ab5	2026-12-26 14:25:45.977797+05:30	2026-12-26 14:25:45.977797+05:30	test.staff@firstgear.local	0	10000000-0000-0000-0000-000000000005	CAR-05	2026-12-21 10:25:45+05:30	10.50	KG	1190.00	55760	240	Fleet Supervisor	test.staff@firstgear.local	\N
8d18822b-4a82-4373-b051-aa2a0cb2266f	2026-12-26 14:25:45.99139+05:30	2026-12-26 14:25:45.99139+05:30	test.staff@firstgear.local	0	10000000-0000-0000-0000-000000000006	CAR-06	2026-12-16 09:25:45+05:30	10.50	KG	1140.00	53020	\N	Fleet Supervisor	test.staff@firstgear.local	\N
d2c74fad-addf-4c43-b33c-fd094a38f553	2026-12-26 14:25:46.006393+05:30	2026-12-26 14:25:46.006393+05:30	test.staff@firstgear.local	0	10000000-0000-0000-0000-000000000006	CAR-06	2026-12-21 09:25:45+05:30	10.50	KG	1240.00	53260	240	Fleet Supervisor	test.staff@firstgear.local	\N
eea7da23-de32-4fd6-9c92-7ff69d81c600	2026-12-26 14:25:46.022184+05:30	2026-12-26 14:25:46.022184+05:30	test.staff@firstgear.local	0	10000000-0000-0000-0000-000000000007	CAR-07	2026-12-16 14:25:45+05:30	25.00	LITRE	2850.00	22520	\N	Fleet Supervisor	test.staff@firstgear.local	\N
5346a625-58d9-4c75-861d-a809dcd33a30	2026-12-26 14:25:46.036004+05:30	2026-12-26 14:25:46.036004+05:30	test.staff@firstgear.local	0	10000000-0000-0000-0000-000000000007	CAR-07	2026-12-21 14:25:45+05:30	25.00	LITRE	2950.00	22760	240	Fleet Supervisor	test.staff@firstgear.local	\N
c56806c2-2e2b-4401-86ca-26ae09f96298	2026-12-26 14:25:46.061257+05:30	2026-12-26 14:25:46.061257+05:30	test.staff@firstgear.local	0	10000000-0000-0000-0000-000000000008	CAR-08	2026-12-16 13:25:45+05:30	25.00	LITRE	2900.00	21220	\N	Fleet Supervisor	test.staff@firstgear.local	\N
a2d49e2d-dbdf-4036-8160-ecb105935f5b	2026-12-26 14:25:46.078832+05:30	2026-12-26 14:25:46.078832+05:30	test.staff@firstgear.local	0	10000000-0000-0000-0000-000000000008	CAR-08	2026-12-21 13:25:45+05:30	25.00	LITRE	3000.00	21460	240	Fleet Supervisor	test.staff@firstgear.local	\N
f583ee9f-edcb-4f6f-8b69-734f5aa3d4c8	2026-12-26 14:25:46.096001+05:30	2026-12-26 14:25:46.096001+05:30	test.staff@firstgear.local	0	10000000-0000-0000-0000-000000000009	CAR-09	2026-12-16 12:25:45+05:30	25.00	LITRE	2950.00	18870	\N	Fleet Supervisor	test.staff@firstgear.local	\N
592e9a25-d72c-4a17-bfda-dfcf6657771e	2026-12-26 14:25:46.121732+05:30	2026-12-26 14:25:46.121732+05:30	test.staff@firstgear.local	0	10000000-0000-0000-0000-000000000009	CAR-09	2026-12-21 12:25:45+05:30	25.00	LITRE	3050.00	19110	240	Fleet Supervisor	test.staff@firstgear.local	\N
2565db41-049d-413a-b29f-720482cdbee7	2026-12-26 14:25:46.139371+05:30	2026-12-26 14:25:46.139371+05:30	test.staff@firstgear.local	0	10000000-0000-0000-0000-000000000010	CAR-10	2026-12-16 11:25:45+05:30	25.00	LITRE	3000.00	17020	\N	Fleet Supervisor	test.staff@firstgear.local	\N
9e1f3b84-5707-4dfe-ba16-86e3f39259eb	2026-12-26 14:25:46.154818+05:30	2026-12-26 14:25:46.154818+05:30	test.staff@firstgear.local	0	10000000-0000-0000-0000-000000000010	CAR-10	2026-12-21 11:25:45+05:30	25.00	LITRE	3100.00	17260	240	Fleet Supervisor	test.staff@firstgear.local	\N
5e01fe24-df9d-48fa-afeb-c40747a96855	2026-12-26 14:25:46.16981+05:30	2026-12-26 14:25:46.16981+05:30	test.staff@firstgear.local	0	10000000-0000-0000-0000-000000000011	CAR-11	2026-12-16 10:25:45+05:30	25.00	LITRE	3050.00	31320	\N	Fleet Supervisor	test.staff@firstgear.local	\N
8060a2db-35cd-4871-9ac1-e7a88ee0a81d	2026-12-26 14:25:46.183989+05:30	2026-12-26 14:25:46.183989+05:30	test.staff@firstgear.local	0	10000000-0000-0000-0000-000000000011	CAR-11	2026-12-21 10:25:45+05:30	25.00	LITRE	3150.00	31560	240	Fleet Supervisor	test.staff@firstgear.local	\N
563d8943-570e-4a82-a030-7c448513a289	2026-12-26 14:25:46.200655+05:30	2026-12-26 14:25:46.200655+05:30	test.staff@firstgear.local	0	10000000-0000-0000-0000-000000000012	CAR-12	2026-12-16 09:25:45+05:30	25.00	LITRE	3100.00	14420	\N	Fleet Supervisor	test.staff@firstgear.local	\N
4060e852-d47e-4a74-a2ae-282bd50a471a	2026-12-26 14:25:46.226316+05:30	2026-12-26 14:25:46.226316+05:30	test.staff@firstgear.local	0	10000000-0000-0000-0000-000000000012	CAR-12	2026-12-21 09:25:45+05:30	25.00	LITRE	3200.00	14660	240	Fleet Supervisor	test.staff@firstgear.local	\N
df53443d-e398-4440-8d65-9b6c52abe552	2026-12-26 14:25:46.244898+05:30	2026-12-26 14:25:46.244898+05:30	test.staff@firstgear.local	0	20000000-0000-0000-0000-000000000001	SCOOTER-01	2026-12-23 14:25:45+05:30	3.50	LITRE	365.00	18295	\N	Fleet Supervisor	test.staff@firstgear.local	\N
b90049aa-9190-4643-9400-f1bc0fe03a0b	2026-12-26 14:25:46.264238+05:30	2026-12-26 14:25:46.264238+05:30	test.staff@firstgear.local	0	20000000-0000-0000-0000-000000000002	SCOOTER-02	2026-12-23 13:25:45+05:30	3.50	LITRE	380.00	17595	\N	Fleet Supervisor	test.staff@firstgear.local	\N
8a4677fc-9fd8-4135-84e8-e7546c787810	2026-12-26 14:25:46.282516+05:30	2026-12-26 14:25:46.282516+05:30	test.staff@firstgear.local	0	20000000-0000-0000-0000-000000000003	SCOOTER-03	2026-12-23 12:25:45+05:30	3.50	LITRE	395.00	11495	\N	Fleet Supervisor	test.staff@firstgear.local	\N
7129bb55-4436-42dd-a59b-d0e212d651f8	2026-12-26 14:25:46.302265+05:30	2026-12-26 14:25:46.302265+05:30	test.staff@firstgear.local	0	20000000-0000-0000-0000-000000000004	SCOOTER-04	2026-12-23 11:25:45+05:30	3.50	LITRE	410.00	10995	\N	Fleet Supervisor	test.staff@firstgear.local	\N
\.


--
-- Data for Name: service_record; Type: TABLE DATA; Schema: fleet; Owner: -
--

COPY fleet.service_record (id, created_at, updated_at, created_by_email, version, vehicle_id, vehicle_code, service_type, breakdown_id, status, garage_name, garage_phone, planned_from, planned_to, actual_in_at, actual_out_at, odometer_km, work_done, cost, bill_path, next_service_on, next_service_km) FROM stdin;
6850049f-b3f4-4241-b744-7da6aa73c2bb	2026-12-26 14:25:46.331471+05:30	2026-12-26 14:25:46.402035+05:30	test.staff@firstgear.local	4	10000000-0000-0000-0000-000000000001	CAR-01	SCHEDULED	\N	DONE	Kothrud Auto Care	9822990011	2026-12-22 14:25:45+05:30	2026-12-23 14:25:45+05:30	2026-12-22 14:25:45+05:30	2026-12-23 14:25:45+05:30	42910	Oil change and dual-control pedal inspection	4200.00	\N	\N	\N
9063a53e-6ba6-4e75-ad62-225c24dad192	2026-12-26 14:25:46.428702+05:30	2026-12-26 14:25:46.468256+05:30	test.staff@firstgear.local	4	10000000-0000-0000-0000-000000000003	CAR-03	SCHEDULED	\N	DONE	Kothrud Auto Care	9822990011	2026-12-22 14:25:45+05:30	2026-12-23 14:25:45+05:30	2026-12-22 14:25:45+05:30	2026-12-23 14:25:45+05:30	36610	Brake pad replacement and wheel alignment	3850.00	\N	\N	\N
2675a249-e1f8-4a97-a1e8-673e05db91e1	2026-12-26 14:25:46.48973+05:30	2026-12-26 14:25:46.50999+05:30	test.staff@firstgear.local	2	10000000-0000-0000-0000-000000000005	CAR-05	REPAIR	\N	IN_GARAGE	Kothrud Auto Care	9822990011	2026-12-22 14:25:45+05:30	2026-12-23 14:25:45+05:30	2026-12-22 14:25:45+05:30	\N	55805	Clutch cable replacement in progress	\N	\N	\N	\N
6a442373-28d1-4624-8834-a80fcb18b8d7	2026-12-26 14:25:46.525568+05:30	2026-12-26 14:25:46.525568+05:30	test.staff@firstgear.local	0	10000000-0000-0000-0000-000000000009	CAR-09	SCHEDULED	\N	PLANNED	Kothrud Auto Care	9822990011	2026-12-28 14:25:45+05:30	2026-12-29 14:25:45+05:30	\N	\N	19150	\N	\N	\N	\N	\N
230c5807-ed78-4e40-a596-1eb14f5f7337	2026-12-26 14:25:46.539569+05:30	2026-12-26 14:25:46.539569+05:30	test.staff@firstgear.local	0	20000000-0000-0000-0000-000000000001	SCOOTER-01	SCHEDULED	\N	PLANNED	Deccan Moto Works	9822990011	2026-12-28 14:25:45+05:30	2026-12-29 14:25:45+05:30	\N	\N	18600	\N	\N	\N	\N	\N
\.


--
-- Data for Name: traffic_fine; Type: TABLE DATA; Schema: fleet; Owner: -
--

COPY fleet.traffic_fine (id, created_at, updated_at, created_by_email, version, challan_no, vehicle_id, vehicle_code, registration_no, offence, offence_at, location, amount, due_on, trace_status, usage_log_id, lesson_no, instructor_id, instructor_name, learner_id, learner_name, driver_name, confirmed_by_email, confirm_note, payment_status, paid_on, file_path) FROM stdin;
91733c46-d0b4-48c4-a2d6-a08fd6f6b1ce	2026-12-26 14:25:46.873342+05:30	2026-12-26 14:25:46.934832+05:30	test.staff@firstgear.local	2	MH12CH-LOCAL-0000	10000000-0000-0000-0000-000000000001	CAR-01	MH12FG1001	Signal jump	2026-12-22 09:10:45+05:30	Kothrud	500.00	2027-01-10	CONFIRMED	dbeca8a7-4118-4c95-821c-70de176dac77	\N	\N	\N	\N	\N	Rajesh Kulkarni	test.staff@firstgear.local	Confirmed from trip log | Payment: Paid on e-challan portal	PAID	2026-12-26	\N
cecf2a17-6786-4f35-ad53-436359ae0b5a	2026-12-26 14:25:46.955207+05:30	2026-12-26 14:25:46.955207+05:30	test.staff@firstgear.local	0	MH12CH-LOCAL-0001	10000000-0000-0000-0000-000000000002	CAR-02	MH12FG1002	No-entry violation	2026-12-21 09:10:45+05:30	Baner	1000.00	2027-01-10	MATCHED	f154dda3-f5ab-437a-ae05-3b4ff34069c1	\N	\N	\N	\N	\N	\N	\N	\N	UNPAID	\N	\N
bd6e1d51-da53-457e-be4f-f656d9d274b6	2026-12-26 14:25:46.976529+05:30	2026-12-26 14:25:46.976529+05:30	test.staff@firstgear.local	0	MH12CH-LOCAL-0002	10000000-0000-0000-0000-000000000012	CAR-12	MH12FG1012	Signal jump	2026-12-12 14:25:45+05:30	Wakad	500.00	2027-01-10	NOT_FOUND	\N	\N	\N	\N	\N	\N	\N	\N	\N	UNPAID	\N	\N
d6082aa7-23cf-4b38-935f-593165d9070b	2026-12-26 14:25:47.000742+05:30	2026-12-26 14:25:47.000742+05:30	test.staff@firstgear.local	0	MH12CH-LOCAL-0003	20000000-0000-0000-0000-000000000001	SCOOTER-01	MH12FG2001	No-entry violation	2026-12-11 14:25:45+05:30	Viman Nagar	1000.00	2027-01-10	NOT_FOUND	\N	\N	\N	\N	\N	\N	\N	\N	\N	UNPAID	\N	\N
\.


--
-- Data for Name: vehicle; Type: TABLE DATA; Schema: fleet; Owner: -
--

COPY fleet.vehicle (id, created_at, updated_at, created_by_email, version, code, registration_no, vehicle_type, make, model, manufacture_year, fuel_type, transmission, dual_control, chassis_no, engine_no, registered_on, odometer_km, status, status_note, insurance_expires_on, puc_expires_on, fitness_expires_on, next_paper_expiry_on, next_service_on, next_service_km, last_service_on, breakdown_count, photo_path) FROM stdin;
20000000-0000-0000-0000-000000000005	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:51.4799+05:30	seed@firstgear.local	0	SCOOTER-05	MH12FG2005	SCOOTER	Ather	450S	2024	ELECTRIC	AUTOMATIC	f	MYH450S24R0200005	ATEM2000005	2024-06-15	8600	AVAILABLE	\N	2027-06-14	\N	2029-06-14	2027-06-14	2027-06-01	12000	2026-12-01	0	\N
20000000-0000-0000-0000-000000000006	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:51.4799+05:30	seed@firstgear.local	0	SCOOTER-06	MH12FG2006	SCOOTER	Ola	S1 Air	2024	ELECTRIC	AUTOMATIC	f	P53OLSA24R0200006	OLEM2000006	2024-07-01	7900	AVAILABLE	\N	2027-06-30	\N	2029-06-30	2027-06-30	2027-06-15	12000	2026-12-05	0	\N
10000000-0000-0000-0000-000000000012	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:25:46.220922+05:30	seed@firstgear.local	2	CAR-12	MH12FG1012	CAR	Maruti Suzuki	Dzire	2024	PETROL	AUTOMATIC	t	MA3EJKD2S00100012	Z12E1000012	2024-08-18	14660	AVAILABLE	\N	2027-08-17	2027-08-17	2029-08-17	2027-08-17	2027-05-18	20000	2026-11-18	0	\N
10000000-0000-0000-0000-000000000003	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:25:46.605736+05:30	seed@firstgear.local	8	CAR-03	MH12FG1003	CAR	Hyundai	Grand i10 Nios	2023	PETROL	MANUAL	t	MALB351CLPM100003	G4LA1000003	2023-04-10	36652	AVAILABLE	\N	2027-04-09	2027-03-15	2028-04-09	2027-03-15	2027-02-05	40000	2026-12-23	0	\N
10000000-0000-0000-0000-000000000004	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:25:46.616919+05:30	seed@firstgear.local	3	CAR-04	MH12FG1004	CAR	Hyundai	Grand i10 Nios	2023	CNG	MANUAL	t	MALB351CLPM100004	G4LA1000004	2023-04-10	48552	AVAILABLE	\N	2027-04-09	2027-02-01	2028-04-09	2027-02-01	2027-01-10	50000	2026-07-10	0	\N
10000000-0000-0000-0000-000000000006	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:25:46.752982+05:30	seed@firstgear.local	4	CAR-06	MH12FG1006	CAR	Maruti Suzuki	WagonR	2022	CNG	MANUAL	t	MA3JMT81S00100006	K10C1000006	2022-09-01	53260	AVAILABLE	\N	2027-08-31	2027-03-01	2027-08-31	2027-03-01	2027-02-15	55000	2026-08-15	1	\N
10000000-0000-0000-0000-000000000008	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:25:46.075236+05:30	seed@firstgear.local	2	CAR-08	MH12FG1008	CAR	Tata	Tiago	2024	PETROL	MANUAL	t	MAT626261R1100008	REV1000008	2024-01-20	21460	AVAILABLE	\N	2027-01-19	2027-06-25	2029-01-19	2027-01-19	2027-03-05	25000	2026-09-05	0	\N
20000000-0000-0000-0000-000000000002	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:25:46.260855+05:30	seed@firstgear.local	1	SCOOTER-02	MH12FG2002	SCOOTER	Honda	Activa 6G	2023	PETROL	AUTOMATIC	f	ME4JF509BP0200002	JF50E2000002	2023-03-10	17595	AVAILABLE	\N	2027-03-09	2027-04-15	2028-03-09	2027-03-09	2027-02-10	20000	2026-08-10	0	\N
20000000-0000-0000-0000-000000000003	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:25:46.279563+05:30	seed@firstgear.local	1	SCOOTER-03	MH12FG2003	SCOOTER	TVS	Jupiter	2024	PETROL	AUTOMATIC	f	MD626BG43R0200003	BG4E2000003	2024-02-01	11495	AVAILABLE	\N	2027-01-31	2027-02-01	2029-01-31	2027-01-31	2027-03-15	14000	2026-09-15	0	\N
10000000-0000-0000-0000-000000000011	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:25:46.809302+05:30	seed@firstgear.local	4	CAR-11	MH12FG1011	CAR	Hyundai	Aura	2023	DIESEL	MANUAL	t	MALB541ULPM100011	D4FA1000011	2023-11-05	31560	AVAILABLE	\N	2027-11-04	2027-04-05	2028-11-04	2027-04-05	2027-02-20	35000	2026-08-20	1	\N
20000000-0000-0000-0000-000000000004	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:25:46.298284+05:30	seed@firstgear.local	1	SCOOTER-04	MH12FG2004	SCOOTER	TVS	Jupiter	2024	PETROL	AUTOMATIC	f	MD626BG43R0200004	BG4E2000004	2024-02-01	10995	AVAILABLE	\N	2027-01-31	2027-02-01	2029-01-31	2027-01-31	2027-03-20	14000	2026-09-20	0	\N
10000000-0000-0000-0000-000000000010	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:25:46.152097+05:30	seed@firstgear.local	2	CAR-10	MH12FG1010	CAR	Maruti Suzuki	Alto K10	2024	PETROL	AUTOMATIC	t	MA3EUA61S00100010	K10C1000010	2024-05-12	17260	AVAILABLE	\N	2027-05-11	2027-05-11	2029-05-11	2027-05-11	2027-04-12	20000	2026-10-12	0	\N
10000000-0000-0000-0000-000000000007	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:25:46.81868+05:30	seed@firstgear.local	3	CAR-07	MH12FG1007	CAR	Tata	Tiago	2024	PETROL	MANUAL	t	MAT626261R1100007	REV1000007	2024-01-20	22760	BREAKDOWN	Breakdown BD-2026-0003: Engine won't start at 7 AM pickup (starter motor issue)	2027-01-19	2027-06-20	2029-01-19	2027-01-19	2027-03-01	25000	2026-09-01	1	\N
10000000-0000-0000-0000-000000000005	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:25:46.515079+05:30	seed@firstgear.local	5	CAR-05	MH12FG1005	CAR	Maruti Suzuki	WagonR	2022	CNG	MANUAL	t	MA3JMT81S00100005	K10C1000005	2022-09-01	55805	IN_SERVICE	\N	2027-08-31	2027-01-18	2027-08-31	2027-01-18	2027-01-05	56000	2026-07-05	0	\N
10000000-0000-0000-0000-000000000009	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:25:46.523936+05:30	seed@firstgear.local	3	CAR-09	MH12FG1009	CAR	Maruti Suzuki	Alto K10	2024	PETROL	MANUAL	t	MA3EUA61S00100009	K10C1000009	2024-05-12	19150	AVAILABLE	\N	2027-05-11	2027-05-11	2029-05-11	2027-05-11	2027-04-10	22000	2026-10-10	0	\N
20000000-0000-0000-0000-000000000001	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:25:46.537418+05:30	seed@firstgear.local	2	SCOOTER-01	MH12FG2001	SCOOTER	Honda	Activa 6G	2023	PETROL	AUTOMATIC	f	ME4JF509BP0200001	JF50E2000001	2023-03-10	18600	AVAILABLE	\N	2027-03-09	2027-03-09	2028-03-09	2027-03-09	2027-01-30	20000	2026-07-30	0	\N
10000000-0000-0000-0000-000000000001	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:25:46.560215+05:30	seed@firstgear.local	8	CAR-01	MH12FG1001	CAR	Maruti Suzuki	Swift	2023	PETROL	MANUAL	t	MA3EJKD1S00100001	K12N1000001	2023-02-15	42952	AVAILABLE	\N	2027-02-14	2027-05-10	2028-02-14	2027-02-14	2027-01-20	45000	2026-12-23	0	\N
10000000-0000-0000-0000-000000000002	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:25:46.57963+05:30	seed@firstgear.local	3	CAR-02	MH12FG1002	CAR	Maruti Suzuki	Swift	2023	PETROL	MANUAL	t	MA3EJKD1S00100002	K12N1000002	2023-02-15	40252	AVAILABLE	\N	2027-02-14	2027-04-20	2028-02-14	2027-02-14	2027-01-25	42000	2026-07-25	0	\N
\.


--
-- Data for Name: vehicle_document; Type: TABLE DATA; Schema: fleet; Owner: -
--

COPY fleet.vehicle_document (id, created_at, updated_at, created_by_email, version, vehicle_id, vehicle_code, registration_no, doc_type, document_no, issuer, issued_on, expires_on, cost, file_path, is_current) FROM stdin;
aec21927-585c-40f8-9536-b4b5b24f8a46	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	10000000-0000-0000-0000-000000000001	CAR-01	MH12FG1001	INSURANCE	INS-MH12FG1001-2026	ICICI Lombard	2026-02-14	2027-02-14	\N	\N	t
1e2dc958-1398-45cb-a3ae-051f29da4b60	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	10000000-0000-0000-0000-000000000002	CAR-02	MH12FG1002	INSURANCE	INS-MH12FG1002-2026	ICICI Lombard	2026-02-14	2027-02-14	\N	\N	t
a01e910f-ed3b-4138-ad6c-776d6eb8bd6f	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	10000000-0000-0000-0000-000000000003	CAR-03	MH12FG1003	INSURANCE	INS-MH12FG1003-2026	ICICI Lombard	2026-04-09	2027-04-09	\N	\N	t
428b00ed-d369-4f05-9821-a74b169829a7	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	10000000-0000-0000-0000-000000000004	CAR-04	MH12FG1004	INSURANCE	INS-MH12FG1004-2026	ICICI Lombard	2026-04-09	2027-04-09	\N	\N	t
035631cd-6d3e-4761-9043-fae3ea7ffde1	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	10000000-0000-0000-0000-000000000005	CAR-05	MH12FG1005	INSURANCE	INS-MH12FG1005-2026	ICICI Lombard	2026-08-31	2027-08-31	\N	\N	t
ced87992-51f4-4e07-861b-4fe95d89f94b	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	10000000-0000-0000-0000-000000000006	CAR-06	MH12FG1006	INSURANCE	INS-MH12FG1006-2026	ICICI Lombard	2026-08-31	2027-08-31	\N	\N	t
1515cbad-6237-4424-9b52-87ff0c6f48df	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	10000000-0000-0000-0000-000000000007	CAR-07	MH12FG1007	INSURANCE	INS-MH12FG1007-2026	ICICI Lombard	2026-01-19	2027-01-19	\N	\N	t
286cdc60-f4e3-4b46-b378-990facd1c56d	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	10000000-0000-0000-0000-000000000008	CAR-08	MH12FG1008	INSURANCE	INS-MH12FG1008-2026	ICICI Lombard	2026-01-19	2027-01-19	\N	\N	t
0d431d7e-be43-4234-a6d5-f0e7829f6faf	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	10000000-0000-0000-0000-000000000009	CAR-09	MH12FG1009	INSURANCE	INS-MH12FG1009-2026	ICICI Lombard	2026-05-11	2027-05-11	\N	\N	t
ebd03a6c-bb15-4cb7-befc-15e00dd888c5	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	10000000-0000-0000-0000-000000000010	CAR-10	MH12FG1010	INSURANCE	INS-MH12FG1010-2026	ICICI Lombard	2026-05-11	2027-05-11	\N	\N	t
7399b6bd-9f24-4b0e-96e2-daa53ec6ae9e	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	10000000-0000-0000-0000-000000000011	CAR-11	MH12FG1011	INSURANCE	INS-MH12FG1011-2026	ICICI Lombard	2026-11-04	2027-11-04	\N	\N	t
1184ebe4-ec85-4d30-bb6f-4d54683585e6	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	10000000-0000-0000-0000-000000000012	CAR-12	MH12FG1012	INSURANCE	INS-MH12FG1012-2026	ICICI Lombard	2026-08-17	2027-08-17	\N	\N	t
73e8c40c-b2eb-4af1-b4f5-b3d886df8b8b	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	20000000-0000-0000-0000-000000000001	SCOOTER-01	MH12FG2001	INSURANCE	INS-MH12FG2001-2026	ICICI Lombard	2026-03-09	2027-03-09	\N	\N	t
4377e25f-2998-4fd5-92db-bb123e192c9f	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	20000000-0000-0000-0000-000000000002	SCOOTER-02	MH12FG2002	INSURANCE	INS-MH12FG2002-2026	ICICI Lombard	2026-03-09	2027-03-09	\N	\N	t
f7ed759b-1e3e-4b7f-b633-ccaa6ec86f03	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	20000000-0000-0000-0000-000000000003	SCOOTER-03	MH12FG2003	INSURANCE	INS-MH12FG2003-2026	ICICI Lombard	2026-01-31	2027-01-31	\N	\N	t
67853e12-dff1-42d7-bf1a-9d6b6410d9fc	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	20000000-0000-0000-0000-000000000004	SCOOTER-04	MH12FG2004	INSURANCE	INS-MH12FG2004-2026	ICICI Lombard	2026-01-31	2027-01-31	\N	\N	t
ee724571-068f-4da3-a7a9-c5ef79d7d240	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	20000000-0000-0000-0000-000000000005	SCOOTER-05	MH12FG2005	INSURANCE	INS-MH12FG2005-2026	ICICI Lombard	2026-06-14	2027-06-14	\N	\N	t
7e7b6a1f-9552-4a3f-869d-5b1c29bec16f	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	20000000-0000-0000-0000-000000000006	SCOOTER-06	MH12FG2006	INSURANCE	INS-MH12FG2006-2026	ICICI Lombard	2026-06-30	2027-06-30	\N	\N	t
5d779d4c-55ff-4092-8dbe-68744e2585c7	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	10000000-0000-0000-0000-000000000001	CAR-01	MH12FG1001	PUC	PUC-MH12FG1001-2026	Pune RTO Authorized PUC Centre	2026-11-10	2027-05-10	\N	\N	t
7af4f60a-e156-468f-bebc-50f8dad41c18	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	10000000-0000-0000-0000-000000000002	CAR-02	MH12FG1002	PUC	PUC-MH12FG1002-2026	Pune RTO Authorized PUC Centre	2026-10-20	2027-04-20	\N	\N	t
3f99d8a1-8eb9-441e-9fc6-17f72020a644	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	10000000-0000-0000-0000-000000000003	CAR-03	MH12FG1003	PUC	PUC-MH12FG1003-2026	Pune RTO Authorized PUC Centre	2026-09-15	2027-03-15	\N	\N	t
65fff003-ccac-4435-811f-ae3e74c852f4	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	10000000-0000-0000-0000-000000000004	CAR-04	MH12FG1004	PUC	PUC-MH12FG1004-2026	Pune RTO Authorized PUC Centre	2026-08-01	2027-02-01	\N	\N	t
6c1f00d5-aa71-4bb8-b043-1c4d527bbdd3	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	10000000-0000-0000-0000-000000000005	CAR-05	MH12FG1005	PUC	PUC-MH12FG1005-2026	Pune RTO Authorized PUC Centre	2026-07-18	2027-01-18	\N	\N	t
22fedafb-8559-48b3-b7c3-afce486a32b0	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	10000000-0000-0000-0000-000000000006	CAR-06	MH12FG1006	PUC	PUC-MH12FG1006-2026	Pune RTO Authorized PUC Centre	2026-09-01	2027-03-01	\N	\N	t
b19bf62c-4d40-490a-b2bf-05a4d013e3d3	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	10000000-0000-0000-0000-000000000007	CAR-07	MH12FG1007	PUC	PUC-MH12FG1007-2026	Pune RTO Authorized PUC Centre	2026-12-20	2027-06-20	\N	\N	t
a58cafd5-f30d-4a19-be50-258ace5b9e35	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	10000000-0000-0000-0000-000000000008	CAR-08	MH12FG1008	PUC	PUC-MH12FG1008-2026	Pune RTO Authorized PUC Centre	2026-12-25	2027-06-25	\N	\N	t
e6b503db-5596-478a-81c4-b065634b9fe9	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	10000000-0000-0000-0000-000000000009	CAR-09	MH12FG1009	PUC	PUC-MH12FG1009-2026	Pune RTO Authorized PUC Centre	2026-11-11	2027-05-11	\N	\N	t
92fe3a52-990e-4ebd-ad1c-8968227fcc0e	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	10000000-0000-0000-0000-000000000010	CAR-10	MH12FG1010	PUC	PUC-MH12FG1010-2026	Pune RTO Authorized PUC Centre	2026-11-11	2027-05-11	\N	\N	t
5c85f4f8-84d3-4590-8372-440b02e558ab	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	10000000-0000-0000-0000-000000000011	CAR-11	MH12FG1011	PUC	PUC-MH12FG1011-2026	Pune RTO Authorized PUC Centre	2026-10-05	2027-04-05	\N	\N	t
b8c97a6a-6273-4a6a-83e8-491996b5a3ef	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	10000000-0000-0000-0000-000000000012	CAR-12	MH12FG1012	PUC	PUC-MH12FG1012-2026	Pune RTO Authorized PUC Centre	2027-02-17	2027-08-17	\N	\N	t
68d2884f-ae82-4a34-bb80-384692751072	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	20000000-0000-0000-0000-000000000001	SCOOTER-01	MH12FG2001	PUC	PUC-MH12FG2001-2026	Pune RTO Authorized PUC Centre	2026-09-09	2027-03-09	\N	\N	t
51f088e0-acba-4509-b5c8-774ad5f3304f	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	20000000-0000-0000-0000-000000000002	SCOOTER-02	MH12FG2002	PUC	PUC-MH12FG2002-2026	Pune RTO Authorized PUC Centre	2026-10-15	2027-04-15	\N	\N	t
0c29e35f-86e6-4695-b3b6-77413e1dacad	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	20000000-0000-0000-0000-000000000003	SCOOTER-03	MH12FG2003	PUC	PUC-MH12FG2003-2026	Pune RTO Authorized PUC Centre	2026-08-01	2027-02-01	\N	\N	t
f79c1d89-6bd4-44ac-a53c-a046fbea6b01	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	20000000-0000-0000-0000-000000000004	SCOOTER-04	MH12FG2004	PUC	PUC-MH12FG2004-2026	Pune RTO Authorized PUC Centre	2026-08-01	2027-02-01	\N	\N	t
4fdd92b6-2cb8-44a3-a375-8f2fdfc73eda	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	10000000-0000-0000-0000-000000000001	CAR-01	MH12FG1001	FITNESS	FIT-MH12FG1001	RTO Pune (MH-12)	2023-02-15	2028-02-14	\N	\N	t
be1d6664-83b1-42a3-9630-050a9bada36a	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	10000000-0000-0000-0000-000000000002	CAR-02	MH12FG1002	FITNESS	FIT-MH12FG1002	RTO Pune (MH-12)	2023-02-15	2028-02-14	\N	\N	t
2167fd0c-f1ce-4614-a29c-ee755677334c	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	10000000-0000-0000-0000-000000000003	CAR-03	MH12FG1003	FITNESS	FIT-MH12FG1003	RTO Pune (MH-12)	2023-04-10	2028-04-09	\N	\N	t
8d055476-44c7-40dd-acee-ab393fbaaa16	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	10000000-0000-0000-0000-000000000004	CAR-04	MH12FG1004	FITNESS	FIT-MH12FG1004	RTO Pune (MH-12)	2023-04-10	2028-04-09	\N	\N	t
bdf19cd8-9709-48a0-91ad-c976b19c92c9	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	10000000-0000-0000-0000-000000000005	CAR-05	MH12FG1005	FITNESS	FIT-MH12FG1005	RTO Pune (MH-12)	2022-09-01	2027-08-31	\N	\N	t
d1acc58c-5fc0-4a09-8ad2-93a6bab8930f	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	10000000-0000-0000-0000-000000000006	CAR-06	MH12FG1006	FITNESS	FIT-MH12FG1006	RTO Pune (MH-12)	2022-09-01	2027-08-31	\N	\N	t
df4c40d1-06f5-400b-ae2d-9f2de01d263d	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	10000000-0000-0000-0000-000000000007	CAR-07	MH12FG1007	FITNESS	FIT-MH12FG1007	RTO Pune (MH-12)	2024-01-20	2029-01-19	\N	\N	t
ff508fef-5ca8-4d8e-9816-b4a39042c4b4	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	10000000-0000-0000-0000-000000000008	CAR-08	MH12FG1008	FITNESS	FIT-MH12FG1008	RTO Pune (MH-12)	2024-01-20	2029-01-19	\N	\N	t
53df0fa0-e5e8-4fd4-87e6-3b4402f1b36c	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	10000000-0000-0000-0000-000000000009	CAR-09	MH12FG1009	FITNESS	FIT-MH12FG1009	RTO Pune (MH-12)	2024-05-12	2029-05-11	\N	\N	t
b1c2e5d9-62fa-42f5-b9cb-d7280824f22c	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	10000000-0000-0000-0000-000000000010	CAR-10	MH12FG1010	FITNESS	FIT-MH12FG1010	RTO Pune (MH-12)	2024-05-12	2029-05-11	\N	\N	t
69d6a057-5493-45ca-9e41-f410aa3f8755	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	10000000-0000-0000-0000-000000000011	CAR-11	MH12FG1011	FITNESS	FIT-MH12FG1011	RTO Pune (MH-12)	2023-11-05	2028-11-04	\N	\N	t
c59707a5-ffa4-40f8-aa16-bb0c83f0b93e	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	10000000-0000-0000-0000-000000000012	CAR-12	MH12FG1012	FITNESS	FIT-MH12FG1012	RTO Pune (MH-12)	2024-08-18	2029-08-17	\N	\N	t
d2073020-f5eb-4632-9658-8eb6733e2b44	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	20000000-0000-0000-0000-000000000001	SCOOTER-01	MH12FG2001	FITNESS	FIT-MH12FG2001	RTO Pune (MH-12)	2023-03-10	2028-03-09	\N	\N	t
405d1aa4-5fbc-4eab-8cca-e1f342f03208	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	20000000-0000-0000-0000-000000000002	SCOOTER-02	MH12FG2002	FITNESS	FIT-MH12FG2002	RTO Pune (MH-12)	2023-03-10	2028-03-09	\N	\N	t
13782071-4b3d-4a16-ba25-61a4ee562c51	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	20000000-0000-0000-0000-000000000003	SCOOTER-03	MH12FG2003	FITNESS	FIT-MH12FG2003	RTO Pune (MH-12)	2024-02-01	2029-01-31	\N	\N	t
36120297-f1df-4fc1-9547-46e997469228	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	20000000-0000-0000-0000-000000000004	SCOOTER-04	MH12FG2004	FITNESS	FIT-MH12FG2004	RTO Pune (MH-12)	2024-02-01	2029-01-31	\N	\N	t
3faa2ca1-4a5c-4c1e-95e2-e2bbbb33f458	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	20000000-0000-0000-0000-000000000005	SCOOTER-05	MH12FG2005	FITNESS	FIT-MH12FG2005	RTO Pune (MH-12)	2024-06-15	2029-06-14	\N	\N	t
e4790049-7a37-481f-9cd2-3edf8685409c	2026-12-26 14:13:51.4799+05:30	2026-12-26 14:13:52.054244+05:30	seed@firstgear.local	0	20000000-0000-0000-0000-000000000006	SCOOTER-06	MH12FG2006	FITNESS	FIT-MH12FG2006	RTO Pune (MH-12)	2024-07-01	2029-06-30	\N	\N	t
\.


--
-- Data for Name: vehicle_monthly_cost; Type: TABLE DATA; Schema: fleet; Owner: -
--

COPY fleet.vehicle_monthly_cost (id, created_at, updated_at, created_by_email, version, vehicle_id, vehicle_code, vehicle_type, month, fuel_cost, service_cost, paper_cost, fine_cost, total_cost, km_run, lessons_count, breakdown_count, downtime_minutes) FROM stdin;
a5b67409-b153-4ddf-a1ff-f7d087acec6f	2026-12-26 14:25:46.018982+05:30	2026-12-26 14:25:46.815689+05:30	test.staff@firstgear.local	4	10000000-0000-0000-0000-000000000007	CAR-07	CAR	2026-12-01	5800.00	0.00	0.00	0.00	5800.00	360	0	1	0
099604c4-6fca-4d81-a057-a72e6ebb4ded	2026-12-26 14:25:45.746997+05:30	2026-12-26 14:25:46.865081+05:30	test.staff@firstgear.local	9	10000000-0000-0000-0000-000000000001	CAR-01	CAR	2026-12-01	5200.00	4200.00	0.00	500.00	9900.00	452	0	0	0
a9b00567-518c-4866-a9f7-75481066b67f	2026-12-26 14:25:45.822699+05:30	2026-12-26 14:25:46.952081+05:30	test.staff@firstgear.local	5	10000000-0000-0000-0000-000000000002	CAR-02	CAR	2026-12-01	5300.00	0.00	0.00	1000.00	6300.00	452	0	0	0
681e7bab-34d1-4f5d-8d37-2844709c8963	2026-12-26 14:25:46.197046+05:30	2026-12-26 14:25:46.969461+05:30	test.staff@firstgear.local	4	10000000-0000-0000-0000-000000000012	CAR-12	CAR	2026-12-01	6300.00	0.00	0.00	500.00	6800.00	360	0	0	0
f8547b95-8bcf-4105-a478-4334a35d0ffa	2026-12-26 14:25:46.240391+05:30	2026-12-26 14:25:46.994933+05:30	test.staff@firstgear.local	3	20000000-0000-0000-0000-000000000001	SCOOTER-01	SCOOTER	2026-12-01	365.00	0.00	0.00	1000.00	1365.00	400	0	0	0
2f5f964e-d02c-4d78-bfc1-35341aeb9127	2026-12-26 14:25:46.259794+05:30	2026-12-26 14:25:46.259794+05:30	test.staff@firstgear.local	1	20000000-0000-0000-0000-000000000002	SCOOTER-02	SCOOTER	2026-12-01	380.00	0.00	0.00	0.00	380.00	95	0	0	0
c2bc7e68-1764-40df-a9e2-847030773882	2026-12-26 14:25:46.278169+05:30	2026-12-26 14:25:46.278169+05:30	test.staff@firstgear.local	1	20000000-0000-0000-0000-000000000003	SCOOTER-03	SCOOTER	2026-12-01	395.00	0.00	0.00	0.00	395.00	95	0	0	0
e8a7377a-ff82-4a8f-aaae-8dbbcabc7c5a	2026-12-26 14:25:46.297479+05:30	2026-12-26 14:25:46.297479+05:30	test.staff@firstgear.local	1	20000000-0000-0000-0000-000000000004	SCOOTER-04	SCOOTER	2026-12-01	410.00	0.00	0.00	0.00	410.00	95	0	0	0
20066fa7-5d00-4c11-966d-2f217389a2b2	2026-12-26 14:25:46.059731+05:30	2026-12-26 14:25:46.074753+05:30	test.staff@firstgear.local	3	10000000-0000-0000-0000-000000000008	CAR-08	CAR	2026-12-01	5900.00	0.00	0.00	0.00	5900.00	360	0	0	0
2aee2b56-b002-420f-bd27-69818d722f8b	2026-12-26 14:25:46.135605+05:30	2026-12-26 14:25:46.15126+05:30	test.staff@firstgear.local	3	10000000-0000-0000-0000-000000000010	CAR-10	CAR	2026-12-01	6100.00	0.00	0.00	0.00	6100.00	360	0	0	0
013270dc-e54c-4342-93d3-cf6e9d692a13	2026-12-26 14:25:45.95711+05:30	2026-12-26 14:25:46.50666+05:30	test.staff@firstgear.local	5	10000000-0000-0000-0000-000000000005	CAR-05	CAR	2026-12-01	2280.00	0.00	0.00	0.00	2280.00	405	0	0	0
25a46d1b-ebf1-402d-a622-2dd8bad94c4f	2026-12-26 14:25:46.091911+05:30	2026-12-26 14:25:46.523669+05:30	test.staff@firstgear.local	4	10000000-0000-0000-0000-000000000009	CAR-09	CAR	2026-12-01	6000.00	0.00	0.00	0.00	6000.00	400	0	0	0
9c8d27c1-d0ee-46ab-b203-8829024e67f8	2026-12-26 14:25:45.857216+05:30	2026-12-26 14:25:46.603783+05:30	test.staff@firstgear.local	8	10000000-0000-0000-0000-000000000003	CAR-03	CAR	2026-12-01	5400.00	3850.00	0.00	0.00	9250.00	452	0	0	0
ef981092-1387-4aec-939a-78c7831a82ba	2026-12-26 14:25:45.907982+05:30	2026-12-26 14:25:46.614967+05:30	test.staff@firstgear.local	4	10000000-0000-0000-0000-000000000004	CAR-04	CAR	2026-12-01	2180.00	0.00	0.00	0.00	2180.00	452	0	0	0
20990fb6-e142-4b9f-a4ac-3a174e5f89e9	2026-12-26 14:25:45.988109+05:30	2026-12-26 14:25:46.742316+05:30	test.staff@firstgear.local	5	10000000-0000-0000-0000-000000000006	CAR-06	CAR	2026-12-01	2380.00	2900.00	0.00	0.00	5280.00	360	0	1	0
c8249331-76ae-4993-9a3a-912290126ad3	2026-12-26 14:25:46.166627+05:30	2026-12-26 14:25:46.800928+05:30	test.staff@firstgear.local	5	10000000-0000-0000-0000-000000000011	CAR-11	CAR	2026-12-01	6200.00	650.00	0.00	0.00	6850.00	360	0	1	0
\.


--
-- Data for Name: vehicle_usage_log; Type: TABLE DATA; Schema: fleet; Owner: -
--

COPY fleet.vehicle_usage_log (id, created_at, updated_at, created_by_email, version, vehicle_id, vehicle_code, registration_no, purpose, from_at, to_at, lesson_id, lesson_no, instructor_id, instructor_name, learner_id, learner_name, other_driver_name, start_km, end_km) FROM stdin;
dbeca8a7-4118-4c95-821c-70de176dac77	2026-12-26 14:25:46.560215+05:30	2026-12-26 14:25:46.560215+05:30	test.staff@firstgear.local	0	10000000-0000-0000-0000-000000000001	CAR-01	MH12FG1001	OTHER	2026-12-22 08:25:45+05:30	2026-12-22 10:25:45+05:30	\N	\N	\N	\N	\N	\N	Rajesh Kulkarni	42920	42952
f154dda3-f5ab-437a-ae05-3b4ff34069c1	2026-12-26 14:25:46.57963+05:30	2026-12-26 14:25:46.57963+05:30	test.staff@firstgear.local	0	10000000-0000-0000-0000-000000000002	CAR-02	MH12FG1002	OTHER	2026-12-21 08:25:45+05:30	2026-12-21 10:25:45+05:30	\N	\N	\N	\N	\N	\N	Sunita Deshmukh	40220	40252
7f02cccb-52a1-426e-8b8e-028057221fe2	2026-12-26 14:25:46.605736+05:30	2026-12-26 14:25:46.605736+05:30	test.staff@firstgear.local	0	10000000-0000-0000-0000-000000000003	CAR-03	MH12FG1003	OTHER	2026-12-20 08:25:45+05:30	2026-12-20 10:25:45+05:30	\N	\N	\N	\N	\N	\N	Vikram Shinde	36620	36652
c5cc3e99-3d81-46bd-b3c3-beb8695cd802	2026-12-26 14:25:46.616919+05:30	2026-12-26 14:25:46.616919+05:30	test.staff@firstgear.local	0	10000000-0000-0000-0000-000000000004	CAR-04	MH12FG1004	OTHER	2026-12-19 08:25:45+05:30	2026-12-19 10:25:45+05:30	\N	\N	\N	\N	\N	\N	Meenakshi Joshi	48520	48552
\.


--
-- Data for Name: course; Type: TABLE DATA; Schema: learner; Owner: -
--

COPY learner.course (id, code, name, vehicle_type, pricing_type, price, driving_lessons, lesson_minutes, simulator_sessions, includes_theory, includes_road_signs, includes_pickup, includes_licence_help, includes_test_car, licence_service_amount, extra_lesson_price, min_age, next_course_code, active, created_at, updated_at, created_by_email, version) FROM stdin;
d6d90787-5479-4533-b3d2-6940b6e67372	TWO_WHEELER	Two Wheeler Course	SCOOTER	PACKAGE	3500.00	10	30	0	f	t	f	f	f	0.00	450.00	18	CAR_LEARNER	t	2026-12-26 14:13:51.364878+05:30	2026-12-26 14:13:51.364878+05:30	\N	0
23088b86-b04b-49ef-a5d0-f12e2a5cee56	CAR_LEARNER	Car Learner Course	CAR	PACKAGE	7500.00	20	45	4	t	f	t	f	f	0.00	450.00	18	REFRESHER	t	2026-12-26 14:13:51.364878+05:30	2026-12-26 14:13:51.364878+05:30	\N	0
b7541497-8753-44f1-b48e-3e8f8eb9a402	CAR_LICENCE	Car Learner + Licence Course	CAR	PACKAGE	10500.00	20	45	4	t	f	t	t	t	3000.00	450.00	18	REFRESHER	t	2026-12-26 14:13:51.364878+05:30	2026-12-26 14:13:51.364878+05:30	\N	0
8b0c08dd-b3d5-4899-80bd-010f331dcb5a	REFRESHER	Refresher Driving Lessons	ANY	PER_LESSON	700.00	0	60	0	f	f	f	f	f	0.00	700.00	18	\N	t	2026-12-26 14:13:51.364878+05:30	2026-12-26 14:13:52.054244+05:30	\N	0
\.


--
-- Data for Name: enquiry; Type: TABLE DATA; Schema: learner; Owner: -
--

COPY learner.enquiry (id, enquiry_no, full_name, phone, email, date_of_birth, enquirer_name, enquirer_relation, enquirer_phone, source, vehicle_type, course_code, course_name, has_learner_licence, preferred_days, preferred_time_from, preferred_time_to, pickup_required, pickup_address, pickup_area, pickup_lat, pickup_lng, wants_woman_instructor, trial_requested, trial_lesson_id, trial_at, trial_instructor_name, trial_status, trial_feedback, status, lost_reason, next_follow_up_at, last_note, assigned_to_email, learner_id, converted_at, created_at, updated_at, created_by_email, version) FROM stdin;
c113506a-9b4b-4558-815e-d6a47165ed21	ENQ-2026-0001	Aarohi Patil	9823000000	enq.local.0@demo.firstgear.test	2007-12-31	\N	\N	\N	CALL	SCOOTER	TWO_WHEELER	Two Wheeler Course	t	{MON,WED,FRI}	07:00:00	09:00:00	f	\N	\N	\N	\N	t	t	\N	\N	\N	\N	\N	CONTACTED	\N	2026-12-27 14:25:39+05:30	Discussed TWO_WHEELER timings and fees with prospect in Kothrud.	staff@demo.firstgear.test	\N	\N	2026-12-26 14:25:39.244361+05:30	2026-12-26 14:25:39.315058+05:30	test.staff@firstgear.local	1
ecd8e09f-e2d9-429f-892b-7b54ec934ee1	ENQ-2026-0002	Sahil Pawar	9823000001	enq.local.1@demo.firstgear.test	2006-12-31	\N	\N	\N	WALK_IN	CAR	CAR_LEARNER	Car Learner Course	f	{TUE,THU,SAT}	17:00:00	19:00:00	t	Baner-Pashan Link Road, Baner, Pune 411045	Baner	\N	\N	f	f	\N	\N	\N	\N	\N	NEW	\N	2026-12-28 14:25:39+05:30	\N	staff@demo.firstgear.test	\N	\N	2026-12-26 14:25:39.346547+05:30	2026-12-26 14:25:39.346547+05:30	test.staff@firstgear.local	0
0a0475e2-c054-4aa9-973b-679c16fc2e7f	ENQ-2026-0003	Aditi Sawant	9823000002	enq.local.2@demo.firstgear.test	2005-12-31	\N	\N	\N	WHATSAPP	CAR	CAR_LEARNER	Car Learner Course	f	{MON,WED,FRI}	07:00:00	09:00:00	t	Datta Mandir Road, Wakad, Pune 411057	Wakad	\N	\N	f	f	\N	\N	\N	\N	\N	CONTACTED	\N	2026-12-29 14:25:39+05:30	Discussed CAR_LEARNER timings and fees with prospect in Wakad.	staff@demo.firstgear.test	\N	\N	2026-12-26 14:25:39.389828+05:30	2026-12-26 14:25:39.411843+05:30	test.staff@firstgear.local	1
9201488b-7006-4f4f-831e-b9ef43d2598b	ENQ-2026-0004	Siddharth Bhosale	9823000003	enq.local.3@demo.firstgear.test	2004-12-31	\N	\N	\N	WEBSITE	CAR	CAR_LICENCE	Car Learner + Licence Course	f	{TUE,THU,SAT}	17:00:00	19:00:00	t	Symbiosis Road, Viman Nagar, Pune 411014	Viman Nagar	\N	\N	f	t	\N	\N	\N	\N	\N	NEW	\N	2026-12-30 14:25:39+05:30	\N	staff@demo.firstgear.test	\N	\N	2026-12-26 14:25:39.439708+05:30	2026-12-26 14:25:39.439708+05:30	test.staff@firstgear.local	0
5b8d2132-97c2-4bd5-94f2-15302e51bf72	ENQ-2026-0005	Isha Jadhav	9823000004	enq.local.4@demo.firstgear.test	2004-01-01	\N	\N	\N	REFERRAL	SCOOTER	TWO_WHEELER	Two Wheeler Course	f	{MON,WED,FRI}	07:00:00	09:00:00	f	\N	\N	\N	\N	f	f	\N	\N	\N	\N	\N	CONTACTED	\N	2026-12-27 14:25:39+05:30	Discussed TWO_WHEELER timings and fees with prospect in Hadapsar.	staff@demo.firstgear.test	\N	\N	2026-12-26 14:25:39.48066+05:30	2026-12-26 14:25:39.49639+05:30	test.staff@firstgear.local	1
60e2aac2-0f5e-4b6e-86d2-9bf775b7e4f1	ENQ-2026-0006	Tejas Thorat	9823000005	enq.local.5@demo.firstgear.test	2003-01-01	\N	\N	\N	CALL	CAR	CAR_LEARNER	Car Learner Course	t	{TUE,THU,SAT}	17:00:00	19:00:00	t	FC Road, Deccan Gymkhana, Pune 411004	Deccan	\N	\N	f	f	\N	\N	\N	\N	\N	NEW	\N	2026-12-27 14:25:39+05:30	\N	staff@demo.firstgear.test	\N	\N	2026-12-26 14:25:39.509387+05:30	2026-12-26 14:25:39.509387+05:30	test.staff@firstgear.local	0
448355ca-59fc-4c1e-8b15-4b05592966a8	ENQ-2026-0007	Meera Shinde	9823000006	enq.local.6@demo.firstgear.test	2002-01-01	\N	\N	\N	WALK_IN	CAR	CAR_LICENCE	Car Learner + Licence Course	f	{MON,WED,FRI}	07:00:00	09:00:00	t	ITI Road, Aundh, Pune 411007	Aundh	\N	\N	t	t	\N	\N	\N	\N	\N	CONTACTED	\N	2026-12-29 14:25:39+05:30	Discussed CAR_LICENCE timings and fees with prospect in Aundh.	staff@demo.firstgear.test	\N	\N	2026-12-26 14:25:39.522411+05:30	2026-12-26 14:25:39.535398+05:30	test.staff@firstgear.local	1
3df1197c-fa3a-4058-9694-75a168edba0d	ENQ-2026-0008	Yash Naik	9823000007	enq.local.7@demo.firstgear.test	2001-01-01	\N	\N	\N	WHATSAPP	CAR	CAR_LEARNER	Car Learner Course	f	{TUE,THU,SAT}	17:00:00	19:00:00	t	North Main Road, Koregaon Park, Pune 411001	Koregaon Park	\N	\N	f	f	\N	\N	\N	\N	\N	NEW	\N	2026-12-29 14:25:39+05:30	\N	staff@demo.firstgear.test	\N	\N	2026-12-26 14:25:39.547185+05:30	2026-12-26 14:25:39.547185+05:30	test.staff@firstgear.local	0
f9beea7a-c68c-4325-a657-fc86d7e03d31	ENQ-2026-0009	Pooja Rane	9823000008	enq.local.8@demo.firstgear.test	2000-01-02	\N	\N	\N	WEBSITE	SCOOTER	TWO_WHEELER	Two Wheeler Course	f	{MON,WED,FRI}	07:00:00	09:00:00	f	\N	\N	\N	\N	f	f	\N	\N	\N	\N	\N	CONTACTED	\N	2026-12-27 14:25:39+05:30	Discussed TWO_WHEELER timings and fees with prospect in Shivajinagar.	staff@demo.firstgear.test	\N	\N	2026-12-26 14:25:39.55522+05:30	2026-12-26 14:25:39.571409+05:30	test.staff@firstgear.local	1
375c7d44-0a8b-4288-b958-095aba7bdd87	ENQ-2026-0010	Aditya Chavan	9823000009	enq.local.9@demo.firstgear.test	1999-01-02	\N	\N	\N	REFERRAL	CAR	CAR_LICENCE	Car Learner + Licence Course	f	{TUE,THU,SAT}	17:00:00	19:00:00	t	Satara Road, Swargate, Pune 411037	Swargate	\N	\N	f	t	\N	\N	\N	\N	\N	NEW	\N	2026-12-31 14:25:39+05:30	\N	staff@demo.firstgear.test	\N	\N	2026-12-26 14:25:39.606954+05:30	2026-12-26 14:25:39.606954+05:30	test.staff@firstgear.local	0
1d77184a-69d2-402c-9736-b7e7278d218a	ENQ-2026-0011	Rhea More	9823000010	enq.local.10@demo.firstgear.test	1998-01-02	\N	\N	\N	CALL	CAR	CAR_LEARNER	Car Learner Course	t	{MON,WED,FRI}	07:00:00	09:00:00	t	Paud Road, Kothrud, Pune 411038	Kothrud	\N	\N	f	f	\N	\N	\N	\N	\N	CONTACTED	\N	2026-12-29 14:25:39+05:30	Discussed CAR_LEARNER timings and fees with prospect in Kothrud.	staff@demo.firstgear.test	\N	\N	2026-12-26 14:25:39.610901+05:30	2026-12-26 14:25:39.641715+05:30	test.staff@firstgear.local	1
8c97630c-7640-4f5e-85af-e4971b36cc2f	ENQ-2026-0012	Ameya Kulkarni	9823000011	enq.local.11@demo.firstgear.test	1997-01-02	\N	\N	\N	WALK_IN	CAR	CAR_LEARNER	Car Learner Course	f	{TUE,THU,SAT}	17:00:00	19:00:00	t	Baner-Pashan Link Road, Baner, Pune 411045	Baner	\N	\N	f	f	\N	\N	\N	\N	\N	NEW	\N	2026-12-28 14:25:39+05:30	\N	staff@demo.firstgear.test	\N	\N	2026-12-26 14:25:39.658845+05:30	2026-12-26 14:25:39.658845+05:30	test.staff@firstgear.local	0
a8381c7b-7b7a-4fe2-b851-b593769b44c5	ENQ-2026-0013	Sakshi Gokhale	9823000012	enq.local.12@demo.firstgear.test	1996-01-03	\N	\N	\N	WHATSAPP	SCOOTER	TWO_WHEELER	Two Wheeler Course	f	{MON,WED,FRI}	07:00:00	09:00:00	f	\N	\N	\N	\N	t	t	\N	\N	\N	\N	\N	CONTACTED	\N	2026-12-27 14:25:39+05:30	Discussed TWO_WHEELER timings and fees with prospect in Wakad.	staff@demo.firstgear.test	\N	\N	2026-12-26 14:25:39.673592+05:30	2026-12-26 14:25:39.692199+05:30	test.staff@firstgear.local	1
944859ab-954e-4b6e-af45-992f0ed725f7	ENQ-2026-0014	Arjun Gaikwad	9823000013	enq.local.13@demo.firstgear.test	1995-01-03	\N	\N	\N	WEBSITE	CAR	CAR_LEARNER	Car Learner Course	f	{TUE,THU,SAT}	17:00:00	19:00:00	t	Symbiosis Road, Viman Nagar, Pune 411014	Viman Nagar	\N	\N	f	f	\N	\N	\N	\N	\N	NEW	\N	2026-12-30 14:25:39+05:30	\N	staff@demo.firstgear.test	\N	\N	2026-12-26 14:25:39.716741+05:30	2026-12-26 14:25:39.716741+05:30	test.staff@firstgear.local	0
629ba934-c5e7-42a9-8dad-1cefee9fb500	ENQ-2026-0015	Sneha Deshmukh	9823000014	enq.local.14@demo.firstgear.test	1994-01-03	\N	\N	\N	REFERRAL	CAR	CAR_LEARNER	Car Learner Course	f	{MON,WED,FRI}	07:00:00	09:00:00	t	Magarpatta City Road, Hadapsar, Pune 411028	Hadapsar	\N	\N	f	f	\N	\N	\N	\N	\N	LOST	Joined later / timing mismatch	\N	Discussed CAR_LEARNER timings and fees with prospect in Hadapsar.	staff@demo.firstgear.test	\N	\N	2026-12-26 14:25:39.742976+05:30	2026-12-26 14:25:39.784694+05:30	test.staff@firstgear.local	2
9d5c2a2e-d28e-4d4b-b425-2cf90ea645f0	ENQ-2026-0016	Dev Apte	9823000015	enq.local.15@demo.firstgear.test	1993-01-03	\N	\N	\N	CALL	CAR	CAR_LICENCE	Car Learner + Licence Course	t	{TUE,THU,SAT}	17:00:00	19:00:00	t	FC Road, Deccan Gymkhana, Pune 411004	Deccan	\N	\N	f	t	\N	\N	\N	\N	\N	LOST	Relocated outside Pune	\N	\N	staff@demo.firstgear.test	\N	\N	2026-12-26 14:25:39.793811+05:30	2026-12-26 14:25:39.807807+05:30	test.staff@firstgear.local	1
8c08d404-2a53-47f1-b938-5699de754371	ENQ-2026-0017	Vaishnavi Kadam	9823000016	enq.local.16@demo.firstgear.test	1992-01-04	\N	\N	\N	WALK_IN	SCOOTER	TWO_WHEELER	Two Wheeler Course	f	{MON,WED,FRI}	07:00:00	09:00:00	f	\N	\N	\N	\N	f	f	\N	\N	\N	\N	\N	LOST	Joined later / timing mismatch	\N	Discussed TWO_WHEELER timings and fees with prospect in Aundh.	staff@demo.firstgear.test	\N	\N	2026-12-26 14:25:39.820646+05:30	2026-12-26 14:25:39.854478+05:30	test.staff@firstgear.local	2
72fffa5b-43e9-4c81-bc4d-1ac6ab0ad24e	ENQ-2026-0018	Karan Joshi	9823000017	enq.local.17@demo.firstgear.test	1991-01-04	\N	\N	\N	WHATSAPP	CAR	CAR_LEARNER	Car Learner Course	f	{TUE,THU,SAT}	17:00:00	19:00:00	t	North Main Road, Koregaon Park, Pune 411001	Koregaon Park	\N	\N	f	f	\N	\N	\N	\N	\N	LOST	Relocated outside Pune	\N	\N	staff@demo.firstgear.test	\N	\N	2026-12-26 14:25:39.861616+05:30	2026-12-26 14:25:39.889033+05:30	test.staff@firstgear.local	1
7eeddae9-aa68-49f6-beff-34ebfba8910d	ENQ-2026-0126	Varun Naik	9860000050	learner.pune.50@demo.firstgear.test	2000-04-26	\N	\N	\N	CALL	SCOOTER	TWO_WHEELER	Two Wheeler Course	f	{MON,WED,FRI}	09:00:00	11:00:00	f	\N	\N	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	test.staff@firstgear.local	9a07d8fe-c563-4c9b-995c-9ee12e7dc091	2026-12-26 14:38:49.298383+05:30	2026-12-26 14:38:49.285568+05:30	2026-12-26 14:38:49.298383+05:30	test.staff@firstgear.local	1
6272a024-5f28-4f83-ae86-b922064725e9	ENQ-2026-0131	Saanvi Thorat	9860000055	learner.pune.55@demo.firstgear.test	1995-12-29	\N	\N	\N	CALL	CAR	CAR_LICENCE	Car Learner + Licence Course	f	{TUE,THU,SAT}	09:00:00	11:00:00	t	FC Road, Deccan Gymkhana, Pune 411004	Deccan	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	test.staff@firstgear.local	8458e74b-b00c-48a5-99e1-c499b4f44837	2026-12-26 14:38:50.953972+05:30	2026-12-26 14:38:50.945737+05:30	2026-12-26 14:38:50.957418+05:30	test.staff@firstgear.local	1
eefeafdd-f91c-4131-9097-d566fb544b1b	ENQ-2026-0019	Gauri Kale	9823000018	enq.local.18@demo.firstgear.test	1990-01-04	\N	\N	\N	WEBSITE	CAR	CAR_LICENCE	Car Learner + Licence Course	f	{MON,WED,FRI}	07:00:00	09:00:00	t	JM Road, Shivajinagar, Pune 411005	Shivajinagar	\N	\N	t	t	\N	\N	\N	\N	\N	LOST	Joined later / timing mismatch	\N	Discussed CAR_LICENCE timings and fees with prospect in Shivajinagar.	staff@demo.firstgear.test	\N	\N	2026-12-26 14:25:39.907441+05:30	2026-12-26 14:25:39.937716+05:30	test.staff@firstgear.local	2
e316c109-1e43-4916-aa85-396bbbd23b1a	ENQ-2026-0022	Aditya Pawar	9860000001	learner.local.1@demo.firstgear.test	2005-12-20	Parent of Aditya Pawar	FATHER	9850000001	WALK_IN	SCOOTER	TWO_WHEELER	Two Wheeler Course	f	{TUE,THU,SAT}	09:00:00	11:00:00	f	\N	\N	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	staff@demo.firstgear.test	d3423994-4904-424f-aeec-06b9c2e47414	2026-12-26 14:25:41.112877+05:30	2026-12-26 14:25:41.098915+05:30	2026-12-26 14:25:41.114177+05:30	test.staff@firstgear.local	1
db0b6426-c06d-46ae-8bb2-781f4a5eb9e1	ENQ-2026-0026	Arjun Thorat	9860000005	learner.local.5@demo.firstgear.test	2001-11-07	Parent of Arjun Thorat	FATHER	9850000005	CALL	CAR	CAR_LICENCE	Car Learner + Licence Course	f	{TUE,THU,SAT}	09:00:00	11:00:00	t	FC Road, Deccan Gymkhana, Pune 411004	Deccan	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	staff@demo.firstgear.test	c32189b3-8887-44f3-a66f-65ab68a79422	2026-12-26 14:25:42.990146+05:30	2026-12-26 14:25:42.970429+05:30	2026-12-26 14:25:42.991045+05:30	test.staff@firstgear.local	1
80db7c66-c1d4-4406-a7c3-4dbb371d8c5b	ENQ-2026-0032	Nikhil Kulkarni	9860000011	learner.local.11@demo.firstgear.test	1995-09-04	Parent of Nikhil Kulkarni	FATHER	9850000011	WALK_IN	SCOOTER	TWO_WHEELER	Two Wheeler Course	f	{TUE,THU,SAT}	09:00:00	11:00:00	f	\N	\N	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	staff@demo.firstgear.test	c31ddb77-15d4-46d9-9b50-e57fbf1a7e88	2026-12-26 14:25:45.363266+05:30	2026-12-26 14:25:45.356348+05:30	2026-12-26 14:25:45.363266+05:30	test.staff@firstgear.local	1
51e12392-0520-425f-bccc-b35f1c2a78fc	ENQ-2026-0020	Nikhil Salunkhe	9823000019	enq.local.19@demo.firstgear.test	1989-01-04	\N	\N	\N	REFERRAL	CAR	CAR_LEARNER	Car Learner Course	f	{TUE,THU,SAT}	17:00:00	19:00:00	t	Satara Road, Swargate, Pune 411037	Swargate	\N	\N	f	f	\N	\N	\N	\N	\N	LOST	Relocated outside Pune	\N	\N	staff@demo.firstgear.test	\N	\N	2026-12-26 14:25:39.947104+05:30	2026-12-26 14:25:39.958575+05:30	test.staff@firstgear.local	1
477f987d-504e-4ff7-a1f4-2559c9fda69f	ENQ-2026-0127	Kavya Bhosale	9860000051	learner.pune.51@demo.firstgear.test	1999-04-16	\N	\N	\N	WALK_IN	SCOOTER	TWO_WHEELER	Two Wheeler Course	f	{TUE,THU,SAT}	06:30:00	08:30:00	f	\N	\N	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	test.staff@firstgear.local	99882b7d-0b1c-4238-b302-772ef279ab85	2026-12-26 14:38:49.680895+05:30	2026-12-26 14:38:49.667458+05:30	2026-12-26 14:38:49.680895+05:30	test.staff@firstgear.local	1
8d740bd9-f70d-44bc-bbbd-50c6db7aafed	ENQ-2026-0021	Aarohi Patil	9860000000	test.learner@firstgear.local	2006-12-31	Parent of Aarohi Patil	FATHER	9850000000	CALL	SCOOTER	TWO_WHEELER	Two Wheeler Course	t	{MON,WED,FRI}	06:30:00	08:30:00	f	\N	\N	\N	\N	t	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	staff@demo.firstgear.test	c1c031dc-1761-434e-b8bf-2d733ff64bc1	2026-12-26 14:25:40.014214+05:30	2026-12-26 14:25:39.974708+05:30	2026-12-26 14:25:40.014214+05:30	test.staff@firstgear.local	1
1561adf6-7f3e-4529-aab6-687322bfc01e	ENQ-2026-0024	Ameya Bhosale	9860000003	learner.local.3@demo.firstgear.test	2003-11-29	Parent of Ameya Bhosale	FATHER	9850000003	WEBSITE	CAR	CAR_LEARNER	Car Learner Course	f	{TUE,THU,SAT}	06:30:00	08:30:00	t	Symbiosis Road, Viman Nagar, Pune 411014	Viman Nagar	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	staff@demo.firstgear.test	5984d517-ee21-4247-ade2-3c40d084880c	2026-12-26 14:25:42.08268+05:30	2026-12-26 14:25:42.066894+05:30	2026-12-26 14:25:42.08268+05:30	test.staff@firstgear.local	1
dd37fe02-0ae7-49fc-b9f3-4ae6d26998a1	ENQ-2026-0132	Aniket Deshmukh	9860000056	learner.pune.56@demo.firstgear.test	1994-12-18	\N	\N	\N	WALK_IN	CAR	CAR_LICENCE	Car Learner + Licence Course	f	{MON,WED,FRI}	09:00:00	11:00:00	t	ITI Road, Aundh, Pune 411007	Aundh	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	test.staff@firstgear.local	eae1e5b5-04a9-4e46-853b-e707a9c7243c	2026-12-26 14:38:51.322452+05:30	2026-12-26 14:38:51.303613+05:30	2026-12-26 14:38:51.322452+05:30	test.staff@firstgear.local	1
49efdc07-68cc-40de-83eb-8f862c061a96	ENQ-2026-0030	Karan Chavan	9860000009	learner.local.9@demo.firstgear.test	1997-09-25	Parent of Karan Chavan	FATHER	9850000009	REFERRAL	CAR	REFRESHER	Refresher Driving Lessons	t	{TUE,THU,SAT}	06:30:00	08:30:00	f	\N	\N	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	staff@demo.firstgear.test	dd6a5a71-7315-4437-9e56-dba6d9ef0639	2026-12-26 14:25:44.749388+05:30	2026-12-26 14:25:44.737581+05:30	2026-12-26 14:25:44.749388+05:30	test.staff@firstgear.local	1
b8d53928-173b-44ef-bc2b-67386adad5c6	ENQ-2026-0023	Aditi Sawant	9860000002	learner.local.2@demo.firstgear.test	2004-12-09	Parent of Aditi Sawant	FATHER	9850000002	WHATSAPP	CAR	CAR_LEARNER	Car Learner Course	f	{MON,WED,FRI}	09:00:00	11:00:00	t	Datta Mandir Road, Wakad, Pune 411057	Wakad	\N	\N	t	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	staff@demo.firstgear.test	97e46b81-7b94-4abc-9f42-efa8aae78e30	2026-12-26 14:25:41.663334+05:30	2026-12-26 14:25:41.653+05:30	2026-12-26 14:25:41.669746+05:30	test.staff@firstgear.local	1
8198763f-9ad9-4110-8cc2-66e4019889e6	ENQ-2026-0128	Tejas Salunkhe	9860000052	learner.pune.52@demo.firstgear.test	1998-04-05	\N	\N	\N	WHATSAPP	CAR	CAR_LEARNER	Car Learner Course	f	{MON,WED,FRI}	09:00:00	11:00:00	t	Datta Mandir Road, Wakad, Pune 411057	Wakad	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	test.staff@firstgear.local	e114e8b0-a87f-4229-841d-f15c54b8d8ca	2026-12-26 14:38:50.005591+05:30	2026-12-26 14:38:49.99029+05:30	2026-12-26 14:38:50.005591+05:30	test.staff@firstgear.local	1
6c78d017-3304-4816-8b5e-561b5859d14d	ENQ-2026-0031	Rhea More	9860000010	learner.local.10@demo.firstgear.test	1996-09-14	Parent of Rhea More	FATHER	9850000010	CALL	SCOOTER	TWO_WHEELER	Two Wheeler Course	f	{MON,WED,FRI}	09:00:00	11:00:00	f	\N	\N	\N	\N	t	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	staff@demo.firstgear.test	b409f85a-e268-4ce2-ba4b-4306ce97304a	2026-12-26 14:25:45.002046+05:30	2026-12-26 14:25:44.974374+05:30	2026-12-26 14:25:45.002046+05:30	test.staff@firstgear.local	1
d57d16a1-06ea-4c9e-8a97-21d0bf9c0640	ENQ-2026-0033	Sakshi Gokhale	9860000012	learner.local.12@demo.firstgear.test	1994-08-24	\N	\N	\N	WHATSAPP	CAR	CAR_LEARNER	Car Learner Course	t	{MON,WED,FRI}	06:30:00	08:30:00	t	Datta Mandir Road, Wakad, Pune 411057	Wakad	\N	\N	t	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	staff@demo.firstgear.test	3e4637da-29fc-49f2-9e4f-09a855481c96	2026-12-26 14:25:45.68242+05:30	2026-12-26 14:25:45.669955+05:30	2026-12-26 14:25:45.682816+05:30	test.staff@firstgear.local	1
494f146b-5e2b-4f62-b733-4dd5afdd2ba1	ENQ-2026-0133	Aditi More	9860000057	learner.pune.57@demo.firstgear.test	1993-12-07	\N	\N	\N	WHATSAPP	CAR	CAR_LICENCE	Car Learner + Licence Course	f	{TUE,THU,SAT}	06:30:00	08:30:00	t	North Main Road, Koregaon Park, Pune 411001	Koregaon Park	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	test.staff@firstgear.local	fb737881-6ede-4096-a010-16a2b4a2d9b7	2026-12-26 14:38:51.764917+05:30	2026-12-26 14:38:51.752963+05:30	2026-12-26 14:38:51.764917+05:30	test.staff@firstgear.local	1
119f2fc5-3124-4e13-be68-e13d2cb71b4f	ENQ-2026-0025	Isha Jadhav	9860000004	learner.local.4@demo.firstgear.test	2002-11-18	Parent of Isha Jadhav	FATHER	9850000004	REFERRAL	CAR	CAR_LEARNER	Car Learner Course	f	{MON,WED,FRI}	09:00:00	11:00:00	t	Magarpatta City Road, Hadapsar, Pune 411028	Hadapsar	\N	\N	t	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	staff@demo.firstgear.test	5273cc8b-2658-4f8c-a7f3-ec80a1476866	2026-12-26 14:25:42.522787+05:30	2026-12-26 14:25:42.48751+05:30	2026-12-26 14:25:42.522787+05:30	test.staff@firstgear.local	1
8b87dd63-23fa-476b-aedc-962e442349c1	ENQ-2026-0129	Tanvi Deshmukh	9860000053	learner.pune.53@demo.firstgear.test	1997-03-25	\N	\N	\N	WEBSITE	CAR	CAR_LEARNER	Car Learner Course	f	{TUE,THU,SAT}	09:00:00	11:00:00	t	Symbiosis Road, Viman Nagar, Pune 411014	Viman Nagar	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	test.staff@firstgear.local	b76ada6c-13be-41b7-a479-618ae5669367	2026-12-26 14:38:50.331874+05:30	2026-12-26 14:38:50.320934+05:30	2026-12-26 14:38:50.331874+05:30	test.staff@firstgear.local	1
6a417244-434c-4e5a-88ef-9cc4139a8e26	ENQ-2026-0028	Dev Naik	9860000007	learner.local.7@demo.firstgear.test	1999-10-17	Parent of Dev Naik	FATHER	9850000007	WHATSAPP	CAR	CAR_LICENCE	Car Learner + Licence Course	f	{TUE,THU,SAT}	09:00:00	11:00:00	t	North Main Road, Koregaon Park, Pune 411001	Koregaon Park	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	staff@demo.firstgear.test	50f9c819-606d-4f8c-8614-631b8b808ec9	2026-12-26 14:25:43.950671+05:30	2026-12-26 14:25:43.931915+05:30	2026-12-26 14:25:43.950671+05:30	test.staff@firstgear.local	1
d84afb86-dad0-4e17-89b7-f5d614c75ebf	ENQ-2026-0134	Rohan Pawar	9860000058	learner.pune.58@demo.firstgear.test	1992-11-26	\N	\N	\N	WEBSITE	CAR	CAR_LICENCE	Car Learner + Licence Course	f	{MON,WED,FRI}	09:00:00	11:00:00	t	JM Road, Shivajinagar, Pune 411005	Shivajinagar	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	test.staff@firstgear.local	8945997f-971e-40c1-8537-d6789a964fab	2026-12-26 14:38:52.105958+05:30	2026-12-26 14:38:52.095511+05:30	2026-12-26 14:38:52.105958+05:30	test.staff@firstgear.local	1
dd8801ba-9541-4c29-8e25-e85b2677aff5	ENQ-2026-0136	Aarav Jadhav	9860000060	learner.pune.60@demo.firstgear.test	1990-11-05	\N	\N	\N	CALL	SCOOTER	TWO_WHEELER	Two Wheeler Course	t	{MON,WED,FRI}	06:30:00	08:30:00	f	\N	\N	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	test.staff@firstgear.local	8b56b516-8015-42a5-b3e5-4aa81adee615	2026-12-26 14:38:52.357959+05:30	2026-12-26 14:38:52.325358+05:30	2026-12-26 14:38:52.357959+05:30	test.staff@firstgear.local	1
c70d677d-ec68-4e76-a5bf-f2d48c9ddb50	ENQ-2026-0027	Meera Shinde	9860000006	learner.local.6@demo.firstgear.test	2000-10-27	Parent of Meera Shinde	FATHER	9850000006	WALK_IN	CAR	CAR_LICENCE	Car Learner + Licence Course	t	{MON,WED,FRI}	06:30:00	08:30:00	t	ITI Road, Aundh, Pune 411007	Aundh	\N	\N	t	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	staff@demo.firstgear.test	22321a97-db3c-4f4b-b900-662a97353116	2026-12-26 14:25:43.442998+05:30	2026-12-26 14:25:43.438157+05:30	2026-12-26 14:25:43.442998+05:30	test.staff@firstgear.local	1
df8ce916-1384-438c-b40b-6bc43a1c1b89	ENQ-2026-0029	Pooja Rane	9860000008	learner.local.8@demo.firstgear.test	1998-10-06	Parent of Pooja Rane	FATHER	9850000008	WEBSITE	CAR	CAR_LICENCE	Car Learner + Licence Course	f	{MON,WED,FRI}	09:00:00	11:00:00	t	JM Road, Shivajinagar, Pune 411005	Shivajinagar	\N	\N	t	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	staff@demo.firstgear.test	4f9022cd-751f-41c4-a967-67a3ebc4dec8	2026-12-26 14:25:44.375913+05:30	2026-12-26 14:25:44.358313+05:30	2026-12-26 14:25:44.377007+05:30	test.staff@firstgear.local	1
194e9f9e-4974-47ff-8969-07f60f8fab53	ENQ-2026-0034	Pranav Gaikwad	9860000013	learner.local.13@demo.firstgear.test	1993-08-13	\N	\N	\N	WEBSITE	CAR	CAR_LEARNER	Car Learner Course	f	{TUE,THU,SAT}	09:00:00	11:00:00	t	Symbiosis Road, Viman Nagar, Pune 411014	Viman Nagar	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	staff@demo.firstgear.test	5da934d3-dc08-4791-98e3-247822471643	2026-12-26 14:34:01.949733+05:30	2026-12-26 14:34:01.933626+05:30	2026-12-26 14:34:01.949733+05:30	test.staff@firstgear.local	1
3f83ca10-013f-4802-af27-e93c00da9d13	ENQ-2026-0035	Sneha Deshmukh	9860000014	learner.local.14@demo.firstgear.test	1992-08-02	\N	\N	\N	REFERRAL	CAR	CAR_LEARNER	Car Learner Course	f	{MON,WED,FRI}	09:00:00	11:00:00	t	Magarpatta City Road, Hadapsar, Pune 411028	Hadapsar	\N	\N	t	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	staff@demo.firstgear.test	da671fe5-d37f-4786-a09a-b5b777ee5686	2026-12-26 14:34:02.218338+05:30	2026-12-26 14:34:02.208691+05:30	2026-12-26 14:34:02.219608+05:30	test.staff@firstgear.local	1
888d6598-dbbc-4956-9125-3c3e58c4bab3	ENQ-2026-0036	Rohan Apte	9860000015	learner.local.15@demo.firstgear.test	1991-07-23	\N	\N	\N	CALL	CAR	CAR_LICENCE	Car Learner + Licence Course	f	{TUE,THU,SAT}	06:30:00	08:30:00	t	FC Road, Deccan Gymkhana, Pune 411004	Deccan	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	staff@demo.firstgear.test	6b8b9a0d-9785-4981-9c74-da7b79e8676a	2026-12-26 14:34:02.44124+05:30	2026-12-26 14:34:02.436238+05:30	2026-12-26 14:34:02.44124+05:30	test.staff@firstgear.local	1
3ecb2d5e-9957-4408-9af4-74c0b6c5c341	ENQ-2026-0037	Vaishnavi Kadam	9860000016	learner.local.16@demo.firstgear.test	1990-07-12	\N	\N	\N	WALK_IN	CAR	CAR_LICENCE	Car Learner + Licence Course	f	{MON,WED,FRI}	09:00:00	11:00:00	t	ITI Road, Aundh, Pune 411007	Aundh	\N	\N	t	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	staff@demo.firstgear.test	739ee8b4-8a03-47ce-8128-a82123db8d9b	2026-12-26 14:34:02.724351+05:30	2026-12-26 14:34:02.701175+05:30	2026-12-26 14:34:02.724351+05:30	test.staff@firstgear.local	1
1d571911-41ad-4686-ab09-e03599e6b5f4	ENQ-2026-0038	Sahil Joshi	9860000017	learner.local.17@demo.firstgear.test	1989-07-01	\N	\N	\N	WHATSAPP	CAR	CAR_LICENCE	Car Learner + Licence Course	f	{TUE,THU,SAT}	09:00:00	11:00:00	t	North Main Road, Koregaon Park, Pune 411001	Koregaon Park	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	staff@demo.firstgear.test	eb01a985-386c-43ce-8179-9a4373887d89	2026-12-26 14:34:02.921291+05:30	2026-12-26 14:34:02.915205+05:30	2026-12-26 14:34:02.921291+05:30	test.staff@firstgear.local	1
1edde284-4435-45ed-b6c1-82fd82c73e72	ENQ-2026-0039	Gauri Kale	9860000018	learner.local.18@demo.firstgear.test	1988-06-20	\N	\N	\N	WEBSITE	CAR	CAR_LICENCE	Car Learner + Licence Course	t	{MON,WED,FRI}	06:30:00	08:30:00	t	JM Road, Shivajinagar, Pune 411005	Shivajinagar	\N	\N	t	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	staff@demo.firstgear.test	a0b1c28e-55fb-4f80-a14a-a0c8cfed8cdf	2026-12-26 14:34:03.136413+05:30	2026-12-26 14:34:03.118008+05:30	2026-12-26 14:34:03.137458+05:30	test.staff@firstgear.local	1
55406d7e-3cf4-4318-bf7d-3ec509ac372b	ENQ-2026-0040	Siddharth Salunkhe	9860000019	learner.local.19@demo.firstgear.test	1987-06-10	\N	\N	\N	REFERRAL	CAR	REFRESHER	Refresher Driving Lessons	t	{TUE,THU,SAT}	09:00:00	11:00:00	f	\N	\N	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	staff@demo.firstgear.test	ecf3166f-aef0-4d02-bcf9-04a610b1f0bf	2026-12-26 14:34:03.380735+05:30	2026-12-26 14:34:03.365839+05:30	2026-12-26 14:34:03.380735+05:30	test.staff@firstgear.local	1
edf3d57e-7588-4559-9e90-3b7a7b978657	ENQ-2026-0041	Aarohi Patil	9860000020	learner.local.20@demo.firstgear.test	1986-05-30	\N	\N	\N	CALL	SCOOTER	TWO_WHEELER	Two Wheeler Course	f	{MON,WED,FRI}	09:00:00	11:00:00	f	\N	\N	\N	\N	t	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	staff@demo.firstgear.test	b68e3c67-869d-411f-a28b-5909ce60fff4	2026-12-26 14:34:03.558637+05:30	2026-12-26 14:34:03.533989+05:30	2026-12-26 14:34:03.558637+05:30	test.staff@firstgear.local	1
83b99ab7-d30c-46a6-a3cb-6c547984a5a2	ENQ-2026-0042	Tejas Pawar	9860000021	learner.local.21@demo.firstgear.test	1985-05-19	\N	\N	\N	WALK_IN	SCOOTER	TWO_WHEELER	Two Wheeler Course	f	{TUE,THU,SAT}	06:30:00	08:30:00	f	\N	\N	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	staff@demo.firstgear.test	add2e817-2288-4cf4-9c5b-81554be9c398	2026-12-26 14:34:03.648642+05:30	2026-12-26 14:34:03.640342+05:30	2026-12-26 14:34:03.649642+05:30	test.staff@firstgear.local	1
81ea2df4-f52c-46bc-ad13-cce3d5cebe30	ENQ-2026-0043	Aditi Sawant	9860000022	learner.local.22@demo.firstgear.test	2006-05-03	\N	\N	\N	WHATSAPP	CAR	CAR_LEARNER	Car Learner Course	f	{MON,WED,FRI}	09:00:00	11:00:00	t	Datta Mandir Road, Wakad, Pune 411057	Wakad	\N	\N	t	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	staff@demo.firstgear.test	2a7d1c09-fe78-45ac-b6ed-b7a940f30461	2026-12-26 14:34:03.700166+05:30	2026-12-26 14:34:03.688637+05:30	2026-12-26 14:34:03.700166+05:30	test.staff@firstgear.local	1
505a94b1-6084-44df-b506-4a09bc68d0cf	ENQ-2026-0044	Yash Bhosale	9860000023	learner.local.23@demo.firstgear.test	2005-04-22	\N	\N	\N	WEBSITE	CAR	CAR_LEARNER	Car Learner Course	f	{TUE,THU,SAT}	09:00:00	11:00:00	t	Symbiosis Road, Viman Nagar, Pune 411014	Viman Nagar	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	staff@demo.firstgear.test	230bf71d-21d6-4889-89c6-7a2338ccb7be	2026-12-26 14:34:03.768282+05:30	2026-12-26 14:34:03.741984+05:30	2026-12-26 14:34:03.768282+05:30	test.staff@firstgear.local	1
cc2c0298-6807-4004-a2fa-db7ff8f7aef8	ENQ-2026-0045	Isha Jadhav	9860000024	learner.local.24@demo.firstgear.test	2004-04-11	\N	\N	\N	REFERRAL	CAR	CAR_LEARNER	Car Learner Course	t	{MON,WED,FRI}	06:30:00	08:30:00	t	Magarpatta City Road, Hadapsar, Pune 411028	Hadapsar	\N	\N	t	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	staff@demo.firstgear.test	07ed7c59-05d1-42eb-9625-e7c25b647bf2	2026-12-26 14:34:03.810805+05:30	2026-12-26 14:34:03.801948+05:30	2026-12-26 14:34:03.810805+05:30	test.staff@firstgear.local	1
c307e89c-26b8-446c-9f4a-59032d293cef	ENQ-2026-0046	Vaishnavi Deshmukh	9823000020	enq.pune.20@demo.firstgear.test	2007-12-31	\N	\N	\N	CALL	SCOOTER	TWO_WHEELER	Two Wheeler Course	t	{MON,WED,FRI}	07:00:00	09:00:00	f	\N	\N	\N	\N	f	f	\N	\N	\N	\N	\N	CONTACTED	\N	2026-12-26 19:37:47+05:30	Discussed TWO_WHEELER timings and fees with prospect in Kothrud.	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:47.067213+05:30	2026-12-26 14:37:47.087123+05:30	test.staff@firstgear.local	1
fbec1039-6c19-42e3-ae0e-7ae676bbada3	ENQ-2026-0047	Sahil Kale	9823000021	enq.pune.21@demo.firstgear.test	2006-12-31	\N	\N	\N	WALK_IN	CAR	CAR_LICENCE	Car Learner + Licence Course	f	{TUE,THU,SAT}	17:00:00	19:00:00	t	Baner-Pashan Link Road, Baner, Pune 411045	Baner	\N	\N	f	t	\N	\N	\N	\N	\N	NEW	\N	2026-12-27 14:37:47+05:30	\N	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:47.10912+05:30	2026-12-26 14:37:47.10912+05:30	test.staff@firstgear.local	0
5b662a30-ae2d-49c7-8a6e-53103dfa77dd	ENQ-2026-0048	Vaishnavi Kale	9823000022	enq.pune.22@demo.firstgear.test	2005-12-31	\N	\N	\N	WHATSAPP	CAR	CAR_LEARNER	Car Learner Course	f	{MON,WED,FRI}	07:00:00	09:00:00	t	Datta Mandir Road, Wakad, Pune 411057	Wakad	\N	\N	f	f	\N	\N	\N	\N	\N	CONTACTED	\N	2026-12-26 21:37:47+05:30	Discussed CAR_LEARNER timings and fees with prospect in Wakad.	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:47.11748+05:30	2026-12-26 14:37:47.134438+05:30	test.staff@firstgear.local	1
8483a773-5191-428a-8996-2e12963ff1aa	ENQ-2026-0049	Aditi Joshi	9823000023	enq.pune.23@demo.firstgear.test	2004-12-31	\N	\N	\N	WEBSITE	CAR	CAR_LEARNER	Car Learner Course	f	{TUE,THU,SAT}	17:00:00	19:00:00	t	Symbiosis Road, Viman Nagar, Pune 411014	Viman Nagar	\N	\N	f	f	\N	\N	\N	\N	\N	NEW	\N	2026-12-29 14:37:47+05:30	\N	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:47.153332+05:30	2026-12-26 14:37:47.153332+05:30	test.staff@firstgear.local	0
885eab10-cf06-45be-8f4e-f5a23a142e16	ENQ-2026-0051	Omkar Gokhale	9823000025	enq.pune.25@demo.firstgear.test	2003-01-01	\N	\N	\N	CALL	CAR	CAR_LEARNER	Car Learner Course	t	{TUE,THU,SAT}	17:00:00	19:00:00	t	FC Road, Deccan Gymkhana, Pune 411004	Deccan	\N	\N	f	f	\N	\N	\N	\N	\N	NEW	\N	2026-12-26 14:37:47+05:30	\N	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:47.20068+05:30	2026-12-26 14:37:47.20068+05:30	test.staff@firstgear.local	0
1928346a-77bc-4bd2-8d9a-e9c2f34c35d0	ENQ-2026-0050	Akshay Shinde	9823000024	enq.pune.24@demo.firstgear.test	2004-01-01	\N	\N	\N	REFERRAL	SCOOTER	TWO_WHEELER	Two Wheeler Course	f	{MON,WED,FRI}	07:00:00	09:00:00	f	\N	\N	\N	\N	f	t	\N	\N	\N	\N	\N	CONTACTED	\N	2026-12-26 15:37:47+05:30	Discussed TWO_WHEELER timings and fees with prospect in Hadapsar.	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:47.171936+05:30	2026-12-26 14:37:47.180587+05:30	test.staff@firstgear.local	1
fbb1676f-3439-4af7-bca1-3bd3156ecc46	ENQ-2026-0063	Yash Apte	9823000037	enq.pune.37@demo.firstgear.test	1991-01-04	\N	\N	\N	WHATSAPP	CAR	CAR_LEARNER	Car Learner Course	f	{TUE,THU,SAT}	17:00:00	19:00:00	t	North Main Road, Koregaon Park, Pune 411001	Koregaon Park	\N	\N	f	f	\N	\N	\N	\N	\N	NEW	\N	2026-12-28 14:37:47+05:30	\N	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:47.492771+05:30	2026-12-26 14:37:47.492771+05:30	test.staff@firstgear.local	0
9996c5d7-abfa-459c-ade5-aa91402d1235	ENQ-2026-0130	Karan Kadam	9860000054	learner.pune.54@demo.firstgear.test	1996-03-14	\N	\N	\N	REFERRAL	CAR	CAR_LEARNER	Car Learner Course	t	{MON,WED,FRI}	06:30:00	08:30:00	t	Magarpatta City Road, Hadapsar, Pune 411028	Hadapsar	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	test.staff@firstgear.local	b2305bdf-f8bc-4f6e-a438-a6b21b2de052	2026-12-26 14:38:50.627315+05:30	2026-12-26 14:38:50.614065+05:30	2026-12-26 14:38:50.627315+05:30	test.staff@firstgear.local	1
683a02ae-0ded-49c7-9471-d6c25fc0231e	ENQ-2026-0070	Pooja Jadhav	9823000044	enq.pune.44@demo.firstgear.test	2004-01-01	\N	\N	\N	REFERRAL	SCOOTER	TWO_WHEELER	Two Wheeler Course	f	{MON,WED,FRI}	07:00:00	09:00:00	f	\N	\N	\N	\N	f	f	\N	\N	\N	\N	\N	CONTACTED	\N	2026-12-26 19:37:47+05:30	Discussed TWO_WHEELER timings and fees with prospect in Hadapsar.	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:47.643633+05:30	2026-12-26 14:37:47.662826+05:30	test.staff@firstgear.local	1
c1b19669-28c2-4184-ab04-ac0a029b7776	ENQ-2026-0083	Kavya More	9823000057	enq.pune.57@demo.firstgear.test	1991-01-04	\N	\N	\N	WHATSAPP	CAR	CAR_LICENCE	Car Learner + Licence Course	f	{TUE,THU,SAT}	17:00:00	19:00:00	t	North Main Road, Koregaon Park, Pune 411001	Koregaon Park	\N	\N	t	t	\N	\N	\N	\N	\N	NEW	\N	2026-12-28 14:37:47+05:30	\N	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:47.942847+05:30	2026-12-26 14:37:47.942847+05:30	test.staff@firstgear.local	0
ea4de8bc-32cd-4159-8aee-9317ae81100e	ENQ-2026-0090	Arjun Sawant	9823000064	enq.pune.64@demo.firstgear.test	2004-01-01	\N	\N	\N	REFERRAL	SCOOTER	TWO_WHEELER	Two Wheeler Course	f	{MON,WED,FRI}	07:00:00	09:00:00	f	\N	\N	\N	\N	f	f	\N	\N	\N	\N	\N	CONTACTED	\N	2026-12-26 15:37:47+05:30	Discussed TWO_WHEELER timings and fees with prospect in Hadapsar.	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:48.087574+05:30	2026-12-26 14:37:48.099639+05:30	test.staff@firstgear.local	1
9c6355e0-48d5-4ae8-bd2d-835bc5a12de4	ENQ-2026-0135	Kavya Salunkhe	9860000059	learner.pune.59@demo.firstgear.test	1991-11-16	\N	\N	\N	REFERRAL	CAR	REFRESHER	Refresher Driving Lessons	t	{TUE,THU,SAT}	09:00:00	11:00:00	f	\N	\N	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	test.staff@firstgear.local	fd969c07-c8a3-48ae-8d97-dd9467ce7910	2026-12-26 14:38:52.16513+05:30	2026-12-26 14:38:52.151915+05:30	2026-12-26 14:38:52.16513+05:30	test.staff@firstgear.local	1
d77139a3-6af4-445f-93fd-0c9eba242aa1	ENQ-2026-0096	Isha Deshmukh	9823000070	enq.pune.70@demo.firstgear.test	1998-01-02	\N	\N	\N	CALL	CAR	CAR_LEARNER	Car Learner Course	t	{MON,WED,FRI}	07:00:00	09:00:00	t	Paud Road, Kothrud, Pune 411038	Kothrud	\N	\N	f	f	\N	\N	\N	\N	\N	LOST	Joined later / timing mismatch	\N	Discussed CAR_LEARNER timings and fees with prospect in Kothrud.	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:48.252255+05:30	2026-12-26 14:37:48.294427+05:30	test.staff@firstgear.local	2
58b411d5-ad4e-40d7-999a-765ca6ee1ea3	ENQ-2026-0100	Aarohi Jadhav	9823000074	enq.pune.74@demo.firstgear.test	1994-01-03	\N	\N	\N	REFERRAL	CAR	CAR_LEARNER	Car Learner Course	f	{MON,WED,FRI}	07:00:00	09:00:00	t	Magarpatta City Road, Hadapsar, Pune 411028	Hadapsar	\N	\N	f	f	\N	\N	\N	\N	\N	LOST	Joined later / timing mismatch	\N	Discussed CAR_LEARNER timings and fees with prospect in Hadapsar.	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:48.40936+05:30	2026-12-26 14:37:48.450739+05:30	test.staff@firstgear.local	2
a24681dc-0072-40f0-81de-f0ffeefe477b	ENQ-2026-0119	Diya Kale	9860000043	learner.pune.43@demo.firstgear.test	1985-07-16	\N	\N	\N	WEBSITE	CAR	CAR_LEARNER	Car Learner Course	f	{TUE,THU,SAT}	09:00:00	11:00:00	t	Symbiosis Road, Viman Nagar, Pune 411014	Viman Nagar	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	test.staff@firstgear.local	425f1751-a1d1-4134-a6d1-6f6009f17766	2026-12-26 14:37:52.506482+05:30	2026-12-26 14:37:52.495017+05:30	2026-12-26 14:37:52.506482+05:30	test.staff@firstgear.local	1
9b609fc7-6e76-4856-8668-0f45fdc768e8	ENQ-2026-0052	Diya Joshi	9823000026	enq.pune.26@demo.firstgear.test	2002-01-01	\N	\N	\N	WALK_IN	CAR	CAR_LEARNER	Car Learner Course	f	{MON,WED,FRI}	07:00:00	09:00:00	t	ITI Road, Aundh, Pune 411007	Aundh	\N	\N	f	f	\N	\N	\N	\N	\N	CONTACTED	\N	2026-12-26 17:37:47+05:30	Discussed CAR_LEARNER timings and fees with prospect in Aundh.	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:47.219745+05:30	2026-12-26 14:37:47.240148+05:30	test.staff@firstgear.local	1
6847922e-3e8c-44fb-9287-7ca1ad1f0b1f	ENQ-2026-0053	Rhea Thorat	9823000027	enq.pune.27@demo.firstgear.test	2001-01-01	\N	\N	\N	WHATSAPP	CAR	CAR_LICENCE	Car Learner + Licence Course	f	{TUE,THU,SAT}	17:00:00	19:00:00	t	North Main Road, Koregaon Park, Pune 411001	Koregaon Park	\N	\N	t	t	\N	\N	\N	\N	\N	NEW	\N	2026-12-28 14:37:47+05:30	\N	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:47.247423+05:30	2026-12-26 14:37:47.247423+05:30	test.staff@firstgear.local	0
a388c320-99b4-4124-b862-1dae32645916	ENQ-2026-0060	Ananya Naik	9823000034	enq.pune.34@demo.firstgear.test	1994-01-03	\N	\N	\N	REFERRAL	CAR	CAR_LEARNER	Car Learner Course	f	{MON,WED,FRI}	07:00:00	09:00:00	t	Magarpatta City Road, Hadapsar, Pune 411028	Hadapsar	\N	\N	f	f	\N	\N	\N	\N	\N	CONTACTED	\N	2026-12-26 17:37:47+05:30	Discussed CAR_LEARNER timings and fees with prospect in Hadapsar.	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:47.407566+05:30	2026-12-26 14:37:47.433271+05:30	test.staff@firstgear.local	1
0670e15c-503c-4a51-bc94-b750c01c41e2	ENQ-2026-0065	Aarav Apte	9823000039	enq.pune.39@demo.firstgear.test	1989-01-04	\N	\N	\N	REFERRAL	CAR	CAR_LICENCE	Car Learner + Licence Course	f	{TUE,THU,SAT}	17:00:00	19:00:00	t	Satara Road, Swargate, Pune 411037	Swargate	\N	\N	f	t	\N	\N	\N	\N	\N	NEW	\N	2026-12-30 14:37:47+05:30	\N	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:47.529358+05:30	2026-12-26 14:37:47.529358+05:30	test.staff@firstgear.local	0
188796ea-c71f-42ca-a83c-36bbabb7c5a4	ENQ-2026-0072	Shruti Joshi	9823000046	enq.pune.46@demo.firstgear.test	2002-01-01	\N	\N	\N	WALK_IN	CAR	CAR_LEARNER	Car Learner Course	f	{MON,WED,FRI}	07:00:00	09:00:00	t	ITI Road, Aundh, Pune 411007	Aundh	\N	\N	f	f	\N	\N	\N	\N	\N	CONTACTED	\N	2026-12-26 21:37:47+05:30	Discussed CAR_LEARNER timings and fees with prospect in Aundh.	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:47.706072+05:30	2026-12-26 14:37:47.727161+05:30	test.staff@firstgear.local	1
ec47b6e9-eec8-429f-bac8-a21266feb2f2	ENQ-2026-0073	Siddharth Kadam	9823000047	enq.pune.47@demo.firstgear.test	2001-01-01	\N	\N	\N	WHATSAPP	CAR	CAR_LEARNER	Car Learner Course	f	{TUE,THU,SAT}	17:00:00	19:00:00	t	North Main Road, Koregaon Park, Pune 411001	Koregaon Park	\N	\N	f	f	\N	\N	\N	\N	\N	NEW	\N	2026-12-28 14:37:47+05:30	\N	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:47.734627+05:30	2026-12-26 14:37:47.734627+05:30	test.staff@firstgear.local	0
f268d861-e26d-451f-9130-ca03dc63db20	ENQ-2026-0080	Vaishnavi Jadhav	9823000054	enq.pune.54@demo.firstgear.test	1994-01-03	\N	\N	\N	REFERRAL	CAR	CAR_LICENCE	Car Learner + Licence Course	f	{MON,WED,FRI}	07:00:00	09:00:00	t	Magarpatta City Road, Hadapsar, Pune 411028	Hadapsar	\N	\N	t	t	\N	\N	\N	\N	\N	CONTACTED	\N	2026-12-26 21:37:47+05:30	Discussed CAR_LICENCE timings and fees with prospect in Hadapsar.	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:47.880666+05:30	2026-12-26 14:37:47.883708+05:30	test.staff@firstgear.local	1
72f70a5e-d980-4618-aab2-0a9f5825b40a	ENQ-2026-0085	Tanvi Shinde	9823000059	enq.pune.59@demo.firstgear.test	1989-01-04	\N	\N	\N	REFERRAL	CAR	CAR_LEARNER	Car Learner Course	f	{TUE,THU,SAT}	17:00:00	19:00:00	t	Satara Road, Swargate, Pune 411037	Swargate	\N	\N	f	f	\N	\N	\N	\N	\N	NEW	\N	2026-12-30 14:37:47+05:30	\N	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:47.991127+05:30	2026-12-26 14:37:47.991127+05:30	test.staff@firstgear.local	0
e0b08944-ae7f-4f53-9d6c-5a8a0c41bd83	ENQ-2026-0092	Atharva Gokhale	9823000066	enq.pune.66@demo.firstgear.test	2002-01-01	\N	\N	\N	WALK_IN	CAR	CAR_LICENCE	Car Learner + Licence Course	f	{MON,WED,FRI}	07:00:00	09:00:00	t	ITI Road, Aundh, Pune 411007	Aundh	\N	\N	f	t	\N	\N	\N	\N	\N	CONTACTED	\N	2026-12-26 17:37:47+05:30	Discussed CAR_LICENCE timings and fees with prospect in Aundh.	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:48.13056+05:30	2026-12-26 14:37:48.137099+05:30	test.staff@firstgear.local	1
d785ea9c-8572-4951-bf31-23554b60b5cb	ENQ-2026-0093	Tanvi Chavan	9823000067	enq.pune.67@demo.firstgear.test	2001-01-01	\N	\N	\N	WHATSAPP	CAR	CAR_LEARNER	Car Learner Course	f	{TUE,THU,SAT}	17:00:00	19:00:00	t	North Main Road, Koregaon Park, Pune 411001	Koregaon Park	\N	\N	f	f	\N	\N	\N	\N	\N	NEW	\N	2026-12-28 14:37:47+05:30	\N	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:48.155203+05:30	2026-12-26 14:37:48.155203+05:30	test.staff@firstgear.local	0
84a6f4a3-f3cf-4978-840c-521ba7047f61	ENQ-2026-0097	Varun Shinde	9823000071	enq.pune.71@demo.firstgear.test	1997-01-02	\N	\N	\N	WALK_IN	CAR	CAR_LEARNER	Car Learner Course	f	{TUE,THU,SAT}	17:00:00	19:00:00	t	Baner-Pashan Link Road, Baner, Pune 411045	Baner	\N	\N	f	f	\N	\N	\N	\N	\N	LOST	Relocated outside Pune	\N	\N	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:48.303198+05:30	2026-12-26 14:37:48.326331+05:30	test.staff@firstgear.local	1
6b8a257d-15a9-4aa2-a00f-ff1df8cdca92	ENQ-2026-0098	Ananya Jadhav	9823000072	enq.pune.72@demo.firstgear.test	1996-01-03	\N	\N	\N	WHATSAPP	SCOOTER	TWO_WHEELER	Two Wheeler Course	f	{MON,WED,FRI}	07:00:00	09:00:00	f	\N	\N	\N	\N	t	t	\N	\N	\N	\N	\N	LOST	Joined later / timing mismatch	\N	Discussed TWO_WHEELER timings and fees with prospect in Wakad.	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:48.328944+05:30	2026-12-26 14:37:48.371901+05:30	test.staff@firstgear.local	2
51bf141f-d7ee-4f9b-98fb-ac2fb57abcfe	ENQ-2026-0101	Pooja Kadam	9860000025	learner.pune.25@demo.firstgear.test	2003-04-01	\N	\N	\N	CALL	CAR	CAR_LICENCE	Car Learner + Licence Course	f	{TUE,THU,SAT}	09:00:00	11:00:00	t	FC Road, Deccan Gymkhana, Pune 411004	Deccan	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	test.staff@firstgear.local	ca060d8b-bb20-4ab9-a727-a51cd7d7bf29	2026-12-26 14:37:48.493973+05:30	2026-12-26 14:37:48.471188+05:30	2026-12-26 14:37:48.494974+05:30	test.staff@firstgear.local	1
6ad3b8c3-d33f-468f-b5ec-a4397370af54	ENQ-2026-0104	Sahil Kulkarni	9860000028	learner.pune.28@demo.firstgear.test	2000-12-24	\N	\N	\N	WEBSITE	CAR	CAR_LICENCE	Car Learner + Licence Course	f	{MON,WED,FRI}	09:00:00	11:00:00	t	JM Road, Shivajinagar, Pune 411005	Shivajinagar	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	test.staff@firstgear.local	bce39c75-ba31-4f2d-8f7e-b6fae8bd4b3c	2026-12-26 14:37:49.682236+05:30	2026-12-26 14:37:49.665667+05:30	2026-12-26 14:37:49.682236+05:30	test.staff@firstgear.local	1
30ba5ff8-e5fb-4de8-b205-7b2a77cdec33	ENQ-2026-0107	Ananya Rane	9860000031	learner.pune.31@demo.firstgear.test	1997-11-22	\N	\N	\N	WALK_IN	SCOOTER	TWO_WHEELER	Two Wheeler Course	f	{TUE,THU,SAT}	09:00:00	11:00:00	f	\N	\N	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	test.staff@firstgear.local	ed0645ca-59be-4883-8c9c-5bff41bf3e15	2026-12-26 14:37:50.441497+05:30	2026-12-26 14:37:50.419148+05:30	2026-12-26 14:37:50.441497+05:30	test.staff@firstgear.local	1
03396768-14c6-479d-affb-02206a17f034	ENQ-2026-0113	Aarav Kadam	9860000037	learner.pune.37@demo.firstgear.test	1991-09-19	\N	\N	\N	WHATSAPP	CAR	CAR_LICENCE	Car Learner + Licence Course	f	{TUE,THU,SAT}	09:00:00	11:00:00	t	North Main Road, Koregaon Park, Pune 411001	Koregaon Park	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	test.staff@firstgear.local	00e36a75-7faa-409c-9ec1-270873b80cc8	2026-12-26 14:37:51.59801+05:30	2026-12-26 14:37:51.587953+05:30	2026-12-26 14:37:51.59801+05:30	test.staff@firstgear.local	1
e75d48a2-ad8b-406a-b85c-3a18bae77d2a	ENQ-2026-0118	Yash Sawant	9860000042	learner.pune.42@demo.firstgear.test	1986-07-27	\N	\N	\N	WHATSAPP	CAR	CAR_LEARNER	Car Learner Course	t	{MON,WED,FRI}	06:30:00	08:30:00	t	Datta Mandir Road, Wakad, Pune 411057	Wakad	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	test.staff@firstgear.local	11f7d9c8-44ee-45fd-8a36-a566266865dd	2026-12-26 14:37:52.383483+05:30	2026-12-26 14:37:52.37309+05:30	2026-12-26 14:37:52.383483+05:30	test.staff@firstgear.local	1
f6db0a2d-5782-4484-9767-5690ff690c73	ENQ-2026-0123	Ananya Gaikwad	9860000047	learner.pune.47@demo.firstgear.test	2003-05-29	\N	\N	\N	WHATSAPP	CAR	CAR_LICENCE	Car Learner + Licence Course	f	{TUE,THU,SAT}	09:00:00	11:00:00	t	North Main Road, Koregaon Park, Pune 411001	Koregaon Park	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	test.staff@firstgear.local	f5a8d68e-3a70-44e5-85a9-d9eddef4c85a	2026-12-26 14:37:53.113608+05:30	2026-12-26 14:37:53.100284+05:30	2026-12-26 14:37:53.113608+05:30	test.staff@firstgear.local	1
8a2c8374-fa72-4082-9182-9c8803630572	ENQ-2026-0054	Sanket Patil	9823000028	enq.pune.28@demo.firstgear.test	2000-01-02	\N	\N	\N	WEBSITE	SCOOTER	TWO_WHEELER	Two Wheeler Course	f	{MON,WED,FRI}	07:00:00	09:00:00	f	\N	\N	\N	\N	f	f	\N	\N	\N	\N	\N	CONTACTED	\N	2026-12-26 19:37:47+05:30	Discussed TWO_WHEELER timings and fees with prospect in Shivajinagar.	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:47.266498+05:30	2026-12-26 14:37:47.288421+05:30	test.staff@firstgear.local	1
8aabeb3a-5d42-4000-8971-4d0f048ab960	ENQ-2026-0055	Aarav Pawar	9823000029	enq.pune.29@demo.firstgear.test	1999-01-02	\N	\N	\N	REFERRAL	CAR	CAR_LEARNER	Car Learner Course	f	{TUE,THU,SAT}	17:00:00	19:00:00	t	Satara Road, Swargate, Pune 411037	Swargate	\N	\N	f	f	\N	\N	\N	\N	\N	NEW	\N	2026-12-30 14:37:47+05:30	\N	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:47.295947+05:30	2026-12-26 14:37:47.295947+05:30	test.staff@firstgear.local	0
de23c586-5bad-425b-8f2a-91bc5ac919eb	ENQ-2026-0062	Meera Naik	9823000036	enq.pune.36@demo.firstgear.test	1992-01-04	\N	\N	\N	WALK_IN	SCOOTER	TWO_WHEELER	Two Wheeler Course	f	{MON,WED,FRI}	07:00:00	09:00:00	f	\N	\N	\N	\N	t	t	\N	\N	\N	\N	\N	CONTACTED	\N	2026-12-26 19:37:47+05:30	Discussed TWO_WHEELER timings and fees with prospect in Aundh.	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:47.453823+05:30	2026-12-26 14:37:47.484668+05:30	test.staff@firstgear.local	1
383a22e7-9ae1-4014-8654-3b11a45b4046	ENQ-2026-0067	Ananya Joshi	9823000041	enq.pune.41@demo.firstgear.test	2006-12-31	\N	\N	\N	WALK_IN	CAR	CAR_LEARNER	Car Learner Course	f	{TUE,THU,SAT}	17:00:00	19:00:00	t	Baner-Pashan Link Road, Baner, Pune 411045	Baner	\N	\N	f	f	\N	\N	\N	\N	\N	NEW	\N	2026-12-27 14:37:47+05:30	\N	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:47.569009+05:30	2026-12-26 14:37:47.569009+05:30	test.staff@firstgear.local	0
8ea2dbc7-b69b-48f9-93a8-e0ad56487a44	ENQ-2026-0074	Diya Thorat	9823000048	enq.pune.48@demo.firstgear.test	2000-01-02	\N	\N	\N	WEBSITE	SCOOTER	TWO_WHEELER	Two Wheeler Course	f	{MON,WED,FRI}	07:00:00	09:00:00	f	\N	\N	\N	\N	t	t	\N	\N	\N	\N	\N	CONTACTED	\N	2026-12-26 15:37:47+05:30	Discussed TWO_WHEELER timings and fees with prospect in Shivajinagar.	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:47.761955+05:30	2026-12-26 14:37:47.782513+05:30	test.staff@firstgear.local	1
cd2cf82c-287a-45e5-9c8f-7cbbde2f4072	ENQ-2026-0075	Sakshi Chavan	9823000049	enq.pune.49@demo.firstgear.test	1999-01-02	\N	\N	\N	REFERRAL	CAR	CAR_LEARNER	Car Learner Course	f	{TUE,THU,SAT}	17:00:00	19:00:00	t	Satara Road, Swargate, Pune 411037	Swargate	\N	\N	f	f	\N	\N	\N	\N	\N	NEW	\N	2026-12-30 14:37:47+05:30	\N	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:47.787605+05:30	2026-12-26 14:37:47.787605+05:30	test.staff@firstgear.local	0
bf649932-56c3-4082-8291-1d06e166ca00	ENQ-2026-0082	Rahul Kale	9823000056	enq.pune.56@demo.firstgear.test	1992-01-04	\N	\N	\N	WALK_IN	SCOOTER	TWO_WHEELER	Two Wheeler Course	f	{MON,WED,FRI}	07:00:00	09:00:00	f	\N	\N	\N	\N	f	f	\N	\N	\N	\N	\N	CONTACTED	\N	2026-12-26 15:37:47+05:30	Discussed TWO_WHEELER timings and fees with prospect in Aundh.	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:47.914791+05:30	2026-12-26 14:37:47.933019+05:30	test.staff@firstgear.local	1
3baf1641-ebba-4982-a712-eb02c4571d8a	ENQ-2026-0087	Pranav Kadam	9823000061	enq.pune.61@demo.firstgear.test	2006-12-31	\N	\N	\N	WALK_IN	CAR	CAR_LEARNER	Car Learner Course	f	{TUE,THU,SAT}	17:00:00	19:00:00	t	Baner-Pashan Link Road, Baner, Pune 411045	Baner	\N	\N	f	f	\N	\N	\N	\N	\N	NEW	\N	2026-12-27 14:37:47+05:30	\N	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:48.02252+05:30	2026-12-26 14:37:48.02252+05:30	test.staff@firstgear.local	0
08c5f2cc-0e05-4e69-a362-da41596d224e	ENQ-2026-0094	Meera Rane	9823000068	enq.pune.68@demo.firstgear.test	2000-01-02	\N	\N	\N	WEBSITE	SCOOTER	TWO_WHEELER	Two Wheeler Course	f	{MON,WED,FRI}	07:00:00	09:00:00	f	\N	\N	\N	\N	f	f	\N	\N	\N	\N	\N	CONTACTED	\N	2026-12-26 19:37:47+05:30	Discussed TWO_WHEELER timings and fees with prospect in Shivajinagar.	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:48.178779+05:30	2026-12-26 14:37:48.196687+05:30	test.staff@firstgear.local	1
f940cbd4-8b9e-4d94-a5ad-9145b0f8ceb2	ENQ-2026-0095	Sanket Joshi	9823000069	enq.pune.69@demo.firstgear.test	1999-01-02	\N	\N	\N	REFERRAL	CAR	CAR_LICENCE	Car Learner + Licence Course	f	{TUE,THU,SAT}	17:00:00	19:00:00	t	Satara Road, Swargate, Pune 411037	Swargate	\N	\N	f	t	\N	\N	\N	\N	\N	LOST	Relocated outside Pune	\N	\N	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:48.207755+05:30	2026-12-26 14:37:48.224714+05:30	test.staff@firstgear.local	1
4f063578-0ca8-4e3a-9c35-063dd2104362	ENQ-2026-0099	Rhea Rane	9823000073	enq.pune.73@demo.firstgear.test	1995-01-03	\N	\N	\N	WEBSITE	CAR	CAR_LEARNER	Car Learner Course	f	{TUE,THU,SAT}	17:00:00	19:00:00	t	Symbiosis Road, Viman Nagar, Pune 411014	Viman Nagar	\N	\N	f	f	\N	\N	\N	\N	\N	LOST	Relocated outside Pune	\N	\N	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:48.378782+05:30	2026-12-26 14:37:48.389411+05:30	test.staff@firstgear.local	1
358bd542-a996-4541-ba55-e69d0d893db0	ENQ-2026-0105	Saanvi Gaikwad	9860000029	learner.pune.29@demo.firstgear.test	1999-12-14	\N	\N	\N	REFERRAL	CAR	REFRESHER	Refresher Driving Lessons	t	{TUE,THU,SAT}	09:00:00	11:00:00	f	\N	\N	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	test.staff@firstgear.local	caac6568-38c7-4b32-9715-53dbbc282e51	2026-12-26 14:37:49.936843+05:30	2026-12-26 14:37:49.910932+05:30	2026-12-26 14:37:49.936843+05:30	test.staff@firstgear.local	1
cba0537a-2195-4e54-96a8-af79db56d50a	ENQ-2026-0056	Mrunal Shinde	9823000030	enq.pune.30@demo.firstgear.test	1998-01-02	\N	\N	\N	CALL	CAR	CAR_LICENCE	Car Learner + Licence Course	t	{MON,WED,FRI}	07:00:00	09:00:00	t	Paud Road, Kothrud, Pune 411038	Kothrud	\N	\N	t	t	\N	\N	\N	\N	\N	CONTACTED	\N	2026-12-26 21:37:47+05:30	Discussed CAR_LICENCE timings and fees with prospect in Kothrud.	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:47.316615+05:30	2026-12-26 14:37:47.32384+05:30	test.staff@firstgear.local	1
27c79f9d-2d6c-4d1b-9e65-993a0d74ff94	ENQ-2026-0057	Akshay Deshmukh	9823000031	enq.pune.31@demo.firstgear.test	1997-01-02	\N	\N	\N	WALK_IN	CAR	CAR_LEARNER	Car Learner Course	f	{TUE,THU,SAT}	17:00:00	19:00:00	t	Baner-Pashan Link Road, Baner, Pune 411045	Baner	\N	\N	f	f	\N	\N	\N	\N	\N	NEW	\N	2026-12-27 14:37:47+05:30	\N	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:47.33863+05:30	2026-12-26 14:37:47.33863+05:30	test.staff@firstgear.local	0
64b20443-41b6-4443-9043-f1cc55e97a58	ENQ-2026-0058	Karan Naik	9823000032	enq.pune.32@demo.firstgear.test	1996-01-03	\N	\N	\N	WHATSAPP	SCOOTER	TWO_WHEELER	Two Wheeler Course	f	{MON,WED,FRI}	07:00:00	09:00:00	f	\N	\N	\N	\N	f	f	\N	\N	\N	\N	\N	CONTACTED	\N	2026-12-26 15:37:47+05:30	Discussed TWO_WHEELER timings and fees with prospect in Wakad.	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:47.34659+05:30	2026-12-26 14:37:47.367108+05:30	test.staff@firstgear.local	1
424f4ce3-7dfc-4a7e-9425-65e5254bdcdf	ENQ-2026-0064	Saanvi More	9823000038	enq.pune.38@demo.firstgear.test	1990-01-04	\N	\N	\N	WEBSITE	CAR	CAR_LEARNER	Car Learner Course	f	{MON,WED,FRI}	07:00:00	09:00:00	t	JM Road, Shivajinagar, Pune 411005	Shivajinagar	\N	\N	f	f	\N	\N	\N	\N	\N	CONTACTED	\N	2026-12-26 21:37:47+05:30	Discussed CAR_LEARNER timings and fees with prospect in Shivajinagar.	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:47.503947+05:30	2026-12-26 14:37:47.524906+05:30	test.staff@firstgear.local	1
83b1763e-735e-4c46-af02-bb07bad99a24	ENQ-2026-0069	Omkar Jadhav	9823000043	enq.pune.43@demo.firstgear.test	2004-12-31	\N	\N	\N	WEBSITE	CAR	CAR_LEARNER	Car Learner Course	f	{TUE,THU,SAT}	17:00:00	19:00:00	t	Symbiosis Road, Viman Nagar, Pune 411014	Viman Nagar	\N	\N	f	f	\N	\N	\N	\N	\N	NEW	\N	2026-12-29 14:37:47+05:30	\N	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:47.622916+05:30	2026-12-26 14:37:47.622916+05:30	test.staff@firstgear.local	0
b5535b62-fa08-4568-960e-8e17a43aaac4	ENQ-2026-0071	Varun Salunkhe	9823000045	enq.pune.45@demo.firstgear.test	2003-01-01	\N	\N	\N	CALL	CAR	CAR_LICENCE	Car Learner + Licence Course	t	{TUE,THU,SAT}	17:00:00	19:00:00	t	FC Road, Deccan Gymkhana, Pune 411004	Deccan	\N	\N	f	t	\N	\N	\N	\N	\N	NEW	\N	2026-12-26 14:37:47+05:30	\N	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:47.685271+05:30	2026-12-26 14:37:47.685271+05:30	test.staff@firstgear.local	0
68851593-9dc0-4c97-b6b1-2d38b80d6b26	ENQ-2026-0076	Rahul Gaikwad	9823000050	enq.pune.50@demo.firstgear.test	1998-01-02	\N	\N	\N	CALL	CAR	CAR_LEARNER	Car Learner Course	t	{MON,WED,FRI}	07:00:00	09:00:00	t	Paud Road, Kothrud, Pune 411038	Kothrud	\N	\N	f	f	\N	\N	\N	\N	\N	CONTACTED	\N	2026-12-26 17:37:47+05:30	Discussed CAR_LEARNER timings and fees with prospect in Kothrud.	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:47.796007+05:30	2026-12-26 14:37:47.805881+05:30	test.staff@firstgear.local	1
5bcb369a-a9c6-431e-94f3-01cddbdd7edf	ENQ-2026-0077	Sakshi Apte	9823000051	enq.pune.51@demo.firstgear.test	1997-01-02	\N	\N	\N	WALK_IN	CAR	CAR_LICENCE	Car Learner + Licence Course	f	{TUE,THU,SAT}	17:00:00	19:00:00	t	Baner-Pashan Link Road, Baner, Pune 411045	Baner	\N	\N	t	t	\N	\N	\N	\N	\N	NEW	\N	2026-12-27 14:37:47+05:30	\N	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:47.825278+05:30	2026-12-26 14:37:47.825278+05:30	test.staff@firstgear.local	0
0d8d98ed-39a2-4958-be0c-2f409d58a59a	ENQ-2026-0078	Sahil Naik	9823000052	enq.pune.52@demo.firstgear.test	1996-01-03	\N	\N	\N	WHATSAPP	SCOOTER	TWO_WHEELER	Two Wheeler Course	f	{MON,WED,FRI}	07:00:00	09:00:00	f	\N	\N	\N	\N	f	f	\N	\N	\N	\N	\N	CONTACTED	\N	2026-12-26 19:37:47+05:30	Discussed TWO_WHEELER timings and fees with prospect in Wakad.	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:47.845101+05:30	2026-12-26 14:37:47.853301+05:30	test.staff@firstgear.local	1
fe6bc812-496b-4d23-9542-0b4b2616c00f	ENQ-2026-0084	Aditi Salunkhe	9823000058	enq.pune.58@demo.firstgear.test	1990-01-04	\N	\N	\N	WEBSITE	CAR	CAR_LEARNER	Car Learner Course	f	{MON,WED,FRI}	07:00:00	09:00:00	t	JM Road, Shivajinagar, Pune 411005	Shivajinagar	\N	\N	f	f	\N	\N	\N	\N	\N	CONTACTED	\N	2026-12-26 17:37:47+05:30	Discussed CAR_LEARNER timings and fees with prospect in Shivajinagar.	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:47.951637+05:30	2026-12-26 14:37:47.970406+05:30	test.staff@firstgear.local	1
b1f087a0-890b-42fe-9679-6a83631e5e8d	ENQ-2026-0089	Diya Salunkhe	9823000063	enq.pune.63@demo.firstgear.test	2004-12-31	\N	\N	\N	WEBSITE	CAR	CAR_LICENCE	Car Learner + Licence Course	f	{TUE,THU,SAT}	17:00:00	19:00:00	t	Symbiosis Road, Viman Nagar, Pune 411014	Viman Nagar	\N	\N	t	t	\N	\N	\N	\N	\N	NEW	\N	2026-12-29 14:37:47+05:30	\N	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:48.080266+05:30	2026-12-26 14:37:48.080266+05:30	test.staff@firstgear.local	0
c56333b1-207a-4b3b-9990-da1afbfe947e	ENQ-2026-0091	Arjun Rane	9823000065	enq.pune.65@demo.firstgear.test	2003-01-01	\N	\N	\N	CALL	CAR	CAR_LEARNER	Car Learner Course	t	{TUE,THU,SAT}	17:00:00	19:00:00	t	FC Road, Deccan Gymkhana, Pune 411004	Deccan	\N	\N	f	f	\N	\N	\N	\N	\N	NEW	\N	2026-12-26 14:37:47+05:30	\N	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:48.10685+05:30	2026-12-26 14:37:48.10685+05:30	test.staff@firstgear.local	0
6febbebe-3bfd-4bf9-b8dd-97e3633316cc	ENQ-2026-0103	Sahil More	9860000027	learner.pune.27@demo.firstgear.test	2001-03-10	\N	\N	\N	WHATSAPP	CAR	CAR_LICENCE	Car Learner + Licence Course	f	{TUE,THU,SAT}	06:30:00	08:30:00	t	North Main Road, Koregaon Park, Pune 411001	Koregaon Park	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	test.staff@firstgear.local	66d76045-d92a-4100-865c-07b5e03304be	2026-12-26 14:37:49.270703+05:30	2026-12-26 14:37:49.246842+05:30	2026-12-26 14:37:49.270703+05:30	test.staff@firstgear.local	1
d98d6a62-5efd-4580-aa7b-cd460cd724da	ENQ-2026-0108	Tejas Bhosale	9860000032	learner.pune.32@demo.firstgear.test	1996-11-11	\N	\N	\N	WHATSAPP	CAR	CAR_LEARNER	Car Learner Course	f	{MON,WED,FRI}	09:00:00	11:00:00	t	Datta Mandir Road, Wakad, Pune 411057	Wakad	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	test.staff@firstgear.local	19bc9c59-bb06-4554-9fd8-3239d1b060ec	2026-12-26 14:37:50.811583+05:30	2026-12-26 14:37:50.785925+05:30	2026-12-26 14:37:50.811583+05:30	test.staff@firstgear.local	1
a6c3b0da-f9ba-42a4-b0ed-1c0300329776	ENQ-2026-0109	Shruti Sawant	9860000033	learner.pune.33@demo.firstgear.test	1995-11-01	\N	\N	\N	WEBSITE	CAR	CAR_LEARNER	Car Learner Course	f	{TUE,THU,SAT}	06:30:00	08:30:00	t	Symbiosis Road, Viman Nagar, Pune 411014	Viman Nagar	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	test.staff@firstgear.local	a27071b1-9699-4879-ac1a-d288f820800f	2026-12-26 14:37:51.079284+05:30	2026-12-26 14:37:51.069016+05:30	2026-12-26 14:37:51.079284+05:30	test.staff@firstgear.local	1
444ae56f-e102-49d6-ba50-eec6547c33a2	ENQ-2026-0111	Akshay Joshi	9860000035	learner.pune.35@demo.firstgear.test	1993-10-10	\N	\N	\N	CALL	CAR	CAR_LICENCE	Car Learner + Licence Course	f	{TUE,THU,SAT}	09:00:00	11:00:00	t	FC Road, Deccan Gymkhana, Pune 411004	Deccan	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	test.staff@firstgear.local	027805bf-ed9e-41e0-8895-0931412e2d2c	2026-12-26 14:37:51.354426+05:30	2026-12-26 14:37:51.329759+05:30	2026-12-26 14:37:51.354426+05:30	test.staff@firstgear.local	1
a4fb5714-3d6a-4b8e-8a73-6cb24fd2ce5c	ENQ-2026-0114	Pooja Pawar	9860000038	learner.pune.38@demo.firstgear.test	1990-09-08	\N	\N	\N	WEBSITE	CAR	CAR_LICENCE	Car Learner + Licence Course	f	{MON,WED,FRI}	09:00:00	11:00:00	t	JM Road, Shivajinagar, Pune 411005	Shivajinagar	\N	\N	t	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	test.staff@firstgear.local	d6c6c5e7-e5e0-4aa6-bdbc-d9c6ce8d06b6	2026-12-26 14:37:51.720835+05:30	2026-12-26 14:37:51.711203+05:30	2026-12-26 14:37:51.720835+05:30	test.staff@firstgear.local	1
aa0a0c29-589d-4934-b601-dc088bc7abe6	ENQ-2026-0115	Sakshi Kulkarni	9860000039	learner.pune.39@demo.firstgear.test	1989-08-28	\N	\N	\N	REFERRAL	CAR	REFRESHER	Refresher Driving Lessons	t	{TUE,THU,SAT}	06:30:00	08:30:00	f	\N	\N	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	test.staff@firstgear.local	8bed5975-9db8-419d-af17-e6f29767721e	2026-12-26 14:37:51.848518+05:30	2026-12-26 14:37:51.836884+05:30	2026-12-26 14:37:51.848518+05:30	test.staff@firstgear.local	1
f0da3115-031e-40da-8f4a-ae679d46d51f	ENQ-2026-0059	Gauri Deshmukh	9823000033	enq.pune.33@demo.firstgear.test	1995-01-03	\N	\N	\N	WEBSITE	CAR	CAR_LICENCE	Car Learner + Licence Course	f	{TUE,THU,SAT}	17:00:00	19:00:00	t	Symbiosis Road, Viman Nagar, Pune 411014	Viman Nagar	\N	\N	t	t	\N	\N	\N	\N	\N	NEW	\N	2026-12-29 14:37:47+05:30	\N	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:47.38433+05:30	2026-12-26 14:37:47.38433+05:30	test.staff@firstgear.local	0
ae501ff3-dc3d-4fdd-8471-2deff592f063	ENQ-2026-0066	Rahul Bhosale	9823000040	enq.pune.40@demo.firstgear.test	2007-12-31	\N	\N	\N	CALL	SCOOTER	TWO_WHEELER	Two Wheeler Course	t	{MON,WED,FRI}	07:00:00	09:00:00	f	\N	\N	\N	\N	f	f	\N	\N	\N	\N	\N	CONTACTED	\N	2026-12-26 15:37:47+05:30	Discussed TWO_WHEELER timings and fees with prospect in Kothrud.	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:47.541248+05:30	2026-12-26 14:37:47.561+05:30	test.staff@firstgear.local	1
73c6f6ad-ac0e-4bbf-98d7-4c08406a26f4	ENQ-2026-0079	Rohan Jadhav	9823000053	enq.pune.53@demo.firstgear.test	1995-01-03	\N	\N	\N	WEBSITE	CAR	CAR_LEARNER	Car Learner Course	f	{TUE,THU,SAT}	17:00:00	19:00:00	t	Symbiosis Road, Viman Nagar, Pune 411014	Viman Nagar	\N	\N	f	f	\N	\N	\N	\N	\N	NEW	\N	2026-12-29 14:37:47+05:30	\N	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:47.855927+05:30	2026-12-26 14:37:47.855927+05:30	test.staff@firstgear.local	0
cdbf5e33-4a44-44f2-bf67-1444724bfa84	ENQ-2026-0086	Yash Kale	9823000060	enq.pune.60@demo.firstgear.test	2007-12-31	\N	\N	\N	CALL	SCOOTER	TWO_WHEELER	Two Wheeler Course	t	{MON,WED,FRI}	07:00:00	09:00:00	f	\N	\N	\N	\N	f	t	\N	\N	\N	\N	\N	CONTACTED	\N	2026-12-26 19:37:47+05:30	Discussed TWO_WHEELER timings and fees with prospect in Kothrud.	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:47.995591+05:30	2026-12-26 14:37:48.002292+05:30	test.staff@firstgear.local	1
e9d6eb4d-bd25-4dab-ba46-fe4b6822c055	ENQ-2026-0110	Nandini Rane	9860000034	learner.pune.34@demo.firstgear.test	1994-10-21	\N	\N	\N	REFERRAL	CAR	CAR_LEARNER	Car Learner Course	f	{MON,WED,FRI}	09:00:00	11:00:00	t	Magarpatta City Road, Hadapsar, Pune 411028	Hadapsar	\N	\N	t	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	test.staff@firstgear.local	661272ce-16a8-4d27-b6d6-e1b5a8b06b7b	2026-12-26 14:37:51.214992+05:30	2026-12-26 14:37:51.204371+05:30	2026-12-26 14:37:51.214992+05:30	test.staff@firstgear.local	1
98ff1af4-8e5c-4d9e-b293-930671b0602d	ENQ-2026-0120	Pooja Patil	9860000044	learner.pune.44@demo.firstgear.test	2006-06-30	\N	\N	\N	REFERRAL	CAR	CAR_LEARNER	Car Learner Course	f	{MON,WED,FRI}	09:00:00	11:00:00	t	Magarpatta City Road, Hadapsar, Pune 411028	Hadapsar	\N	\N	t	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	test.staff@firstgear.local	ec5a2f1a-c4e2-4c52-b495-b39198bb1c1e	2026-12-26 14:37:52.64774+05:30	2026-12-26 14:37:52.638662+05:30	2026-12-26 14:37:52.64774+05:30	test.staff@firstgear.local	1
baa32ab3-55f9-4104-b2a9-dea17484ebc4	ENQ-2026-0061	Meera Bhosale	9823000035	enq.pune.35@demo.firstgear.test	1993-01-03	\N	\N	\N	CALL	CAR	CAR_LEARNER	Car Learner Course	t	{TUE,THU,SAT}	17:00:00	19:00:00	t	FC Road, Deccan Gymkhana, Pune 411004	Deccan	\N	\N	f	f	\N	\N	\N	\N	\N	NEW	\N	2026-12-26 14:37:47+05:30	\N	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:47.453823+05:30	2026-12-26 14:37:47.453823+05:30	test.staff@firstgear.local	0
942bf3fb-6321-4eb3-97fc-c3e4bd658d1c	ENQ-2026-0068	Dev Patil	9823000042	enq.pune.42@demo.firstgear.test	2005-12-31	\N	\N	\N	WHATSAPP	CAR	CAR_LICENCE	Car Learner + Licence Course	f	{MON,WED,FRI}	07:00:00	09:00:00	t	Datta Mandir Road, Wakad, Pune 411057	Wakad	\N	\N	f	t	\N	\N	\N	\N	\N	CONTACTED	\N	2026-12-26 17:37:47+05:30	Discussed CAR_LICENCE timings and fees with prospect in Wakad.	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:47.595115+05:30	2026-12-26 14:37:47.615617+05:30	test.staff@firstgear.local	1
eadd6f5c-0ff4-4aa2-9b66-ec7f6a3ec004	ENQ-2026-0081	Shruti Pawar	9823000055	enq.pune.55@demo.firstgear.test	1993-01-03	\N	\N	\N	CALL	CAR	CAR_LEARNER	Car Learner Course	t	{TUE,THU,SAT}	17:00:00	19:00:00	t	FC Road, Deccan Gymkhana, Pune 411004	Deccan	\N	\N	f	f	\N	\N	\N	\N	\N	NEW	\N	2026-12-26 14:37:47+05:30	\N	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:47.895479+05:30	2026-12-26 14:37:47.895479+05:30	test.staff@firstgear.local	0
f14c90af-25a9-45d9-acff-315d665a2a56	ENQ-2026-0088	Nikhil Gaikwad	9823000062	enq.pune.62@demo.firstgear.test	2005-12-31	\N	\N	\N	WHATSAPP	CAR	CAR_LEARNER	Car Learner Course	f	{MON,WED,FRI}	07:00:00	09:00:00	t	Datta Mandir Road, Wakad, Pune 411057	Wakad	\N	\N	f	f	\N	\N	\N	\N	\N	CONTACTED	\N	2026-12-26 21:37:47+05:30	Discussed CAR_LEARNER timings and fees with prospect in Wakad.	test.staff@firstgear.local	\N	\N	2026-12-26 14:37:48.030309+05:30	2026-12-26 14:37:48.058938+05:30	test.staff@firstgear.local	1
91a9e645-72b1-41c9-a95a-171f9dc11c00	ENQ-2026-0102	Yash More	9860000026	learner.pune.26@demo.firstgear.test	2002-03-21	\N	\N	\N	WALK_IN	CAR	CAR_LICENCE	Car Learner + Licence Course	f	{MON,WED,FRI}	09:00:00	11:00:00	t	ITI Road, Aundh, Pune 411007	Aundh	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	test.staff@firstgear.local	68d1665c-b287-4a8a-a754-f66553372def	2026-12-26 14:37:48.879973+05:30	2026-12-26 14:37:48.865413+05:30	2026-12-26 14:37:48.885203+05:30	test.staff@firstgear.local	1
bd2dcfd7-0377-471c-98e7-9bf16cddb6b5	ENQ-2026-0106	Pranav Chavan	9860000030	learner.pune.30@demo.firstgear.test	1998-12-03	\N	\N	\N	CALL	SCOOTER	TWO_WHEELER	Two Wheeler Course	t	{MON,WED,FRI}	06:30:00	08:30:00	f	\N	\N	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	test.staff@firstgear.local	9ae016f4-4538-48c2-8a04-3e34bfcc2856	2026-12-26 14:37:50.152436+05:30	2026-12-26 14:37:50.138406+05:30	2026-12-26 14:37:50.152436+05:30	test.staff@firstgear.local	1
f1300962-9353-4c8b-a7d8-3027e3244d85	ENQ-2026-0112	Nandini More	9860000036	learner.pune.36@demo.firstgear.test	1992-09-29	\N	\N	\N	WALK_IN	CAR	CAR_LICENCE	Car Learner + Licence Course	t	{MON,WED,FRI}	06:30:00	08:30:00	t	ITI Road, Aundh, Pune 411007	Aundh	\N	\N	t	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	test.staff@firstgear.local	65f1b5d3-77ba-4063-a41a-7b3bf5902a4b	2026-12-26 14:37:51.465709+05:30	2026-12-26 14:37:51.458375+05:30	2026-12-26 14:37:51.465709+05:30	test.staff@firstgear.local	1
38a227f9-9aaa-4eb5-b228-033f62325948	ENQ-2026-0117	Karan Sawant	9860000041	learner.pune.41@demo.firstgear.test	1987-08-07	\N	\N	\N	WALK_IN	SCOOTER	TWO_WHEELER	Two Wheeler Course	f	{TUE,THU,SAT}	09:00:00	11:00:00	f	\N	\N	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	test.staff@firstgear.local	082a4b00-7318-4626-b0dc-02cd8dfb2afd	2026-12-26 14:37:52.237882+05:30	2026-12-26 14:37:52.213501+05:30	2026-12-26 14:37:52.238885+05:30	test.staff@firstgear.local	1
8ea81326-5a62-4a87-8f44-55e567cd842f	ENQ-2026-0122	Pranav Kale	9860000046	learner.pune.46@demo.firstgear.test	2004-06-08	\N	\N	\N	WALK_IN	CAR	CAR_LICENCE	Car Learner + Licence Course	f	{MON,WED,FRI}	09:00:00	11:00:00	t	ITI Road, Aundh, Pune 411007	Aundh	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	test.staff@firstgear.local	1d9350b8-1736-43c6-9c4c-8c46c9929adc	2026-12-26 14:37:52.934816+05:30	2026-12-26 14:37:52.919322+05:30	2026-12-26 14:37:52.934816+05:30	test.staff@firstgear.local	1
4fc77cc8-038d-4a87-81a2-53737ecd81c0	ENQ-2026-0116	Atharva Sawant	9860000040	learner.pune.40@demo.firstgear.test	1988-08-17	\N	\N	\N	CALL	SCOOTER	TWO_WHEELER	Two Wheeler Course	f	{MON,WED,FRI}	09:00:00	11:00:00	f	\N	\N	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	test.staff@firstgear.local	3784f7f8-5cb2-4d74-940b-f9768e5e7172	2026-12-26 14:37:52.064079+05:30	2026-12-26 14:37:52.046419+05:30	2026-12-26 14:37:52.064079+05:30	test.staff@firstgear.local	1
54680e7c-4fa9-4e9b-a54d-50c765356ca1	ENQ-2026-0121	Sakshi Patil	9860000045	learner.pune.45@demo.firstgear.test	2005-06-19	\N	\N	\N	CALL	CAR	CAR_LICENCE	Car Learner + Licence Course	f	{TUE,THU,SAT}	06:30:00	08:30:00	t	FC Road, Deccan Gymkhana, Pune 411004	Deccan	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	test.staff@firstgear.local	fe801d30-ddb5-45e0-a748-2445a92496dc	2026-12-26 14:37:52.773028+05:30	2026-12-26 14:37:52.749489+05:30	2026-12-26 14:37:52.773028+05:30	test.staff@firstgear.local	1
629169e2-bc28-4981-bd90-8d0f04898c1b	ENQ-2026-0125	Sneha Kale	9860000049	learner.pune.49@demo.firstgear.test	2001-05-07	\N	\N	\N	REFERRAL	CAR	REFRESHER	Refresher Driving Lessons	t	{TUE,THU,SAT}	09:00:00	11:00:00	f	\N	\N	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	test.staff@firstgear.local	40284968-4e4a-4648-bef9-f23f0f360234	2026-12-26 14:37:53.350187+05:30	2026-12-26 14:37:53.339933+05:30	2026-12-26 14:37:53.350187+05:30	test.staff@firstgear.local	1
4f123531-60a5-4c8c-bb06-34e4831f8dd9	ENQ-2026-0124	Yash Gokhale	9860000048	learner.pune.48@demo.firstgear.test	2002-05-18	\N	\N	\N	WEBSITE	CAR	CAR_LICENCE	Car Learner + Licence Course	t	{MON,WED,FRI}	06:30:00	08:30:00	t	JM Road, Shivajinagar, Pune 411005	Shivajinagar	\N	\N	f	f	\N	\N	\N	\N	\N	CONVERTED	\N	\N	\N	test.staff@firstgear.local	94124aa8-8a77-4307-ac76-2037f91acca4	2026-12-26 14:37:53.218023+05:30	2026-12-26 14:37:53.218023+05:30	2026-12-26 14:37:53.218023+05:30	test.staff@firstgear.local	1
\.


--
-- Data for Name: enquiry_follow_up; Type: TABLE DATA; Schema: learner; Owner: -
--

COPY learner.enquiry_follow_up (id, enquiry_id, channel, note, done_by_email, done_at, next_follow_up_at, created_at, updated_at, created_by_email, version) FROM stdin;
21544358-dba6-4dd4-9cff-1af6409ab809	c113506a-9b4b-4558-815e-d6a47165ed21	CALL	Discussed TWO_WHEELER timings and fees with prospect in Kothrud.	test.staff@firstgear.local	2026-12-26 14:25:39.314047+05:30	2026-12-27 14:25:39+05:30	2026-12-26 14:25:39.314047+05:30	2026-12-26 14:25:39.314047+05:30	test.staff@firstgear.local	0
178a064f-86e7-472d-8b93-69d22f9b4bfa	0a0475e2-c054-4aa9-973b-679c16fc2e7f	WHATSAPP	Discussed CAR_LEARNER timings and fees with prospect in Wakad.	test.staff@firstgear.local	2026-12-26 14:25:39.411843+05:30	2026-12-29 14:25:39+05:30	2026-12-26 14:25:39.411843+05:30	2026-12-26 14:25:39.411843+05:30	test.staff@firstgear.local	0
ae30ef56-b593-4b47-993a-f973b4f5989b	5b8d2132-97c2-4bd5-94f2-15302e51bf72	CALL	Discussed TWO_WHEELER timings and fees with prospect in Hadapsar.	test.staff@firstgear.local	2026-12-26 14:25:39.495854+05:30	2026-12-27 14:25:39+05:30	2026-12-26 14:25:39.495854+05:30	2026-12-26 14:25:39.495854+05:30	test.staff@firstgear.local	0
fdb07c03-249a-4b13-bd6f-caa934f4aedf	448355ca-59fc-4c1e-8b15-4b05592966a8	WHATSAPP	Discussed CAR_LICENCE timings and fees with prospect in Aundh.	test.staff@firstgear.local	2026-12-26 14:25:39.534399+05:30	2026-12-29 14:25:39+05:30	2026-12-26 14:25:39.535398+05:30	2026-12-26 14:25:39.535398+05:30	test.staff@firstgear.local	0
4c2bb63e-7b11-4828-a2d6-ab10f0f7551d	f9beea7a-c68c-4325-a657-fc86d7e03d31	CALL	Discussed TWO_WHEELER timings and fees with prospect in Shivajinagar.	test.staff@firstgear.local	2026-12-26 14:25:39.571409+05:30	2026-12-27 14:25:39+05:30	2026-12-26 14:25:39.571409+05:30	2026-12-26 14:25:39.571409+05:30	test.staff@firstgear.local	0
9fe8b348-b256-4c0f-84af-35c0c8f9bb1d	1d77184a-69d2-402c-9736-b7e7278d218a	WHATSAPP	Discussed CAR_LEARNER timings and fees with prospect in Kothrud.	test.staff@firstgear.local	2026-12-26 14:25:39.641715+05:30	2026-12-29 14:25:39+05:30	2026-12-26 14:25:39.641715+05:30	2026-12-26 14:25:39.641715+05:30	test.staff@firstgear.local	0
0b6fde99-238f-4368-a05d-2955857eddc5	a8381c7b-7b7a-4fe2-b851-b593769b44c5	CALL	Discussed TWO_WHEELER timings and fees with prospect in Wakad.	test.staff@firstgear.local	2026-12-26 14:25:39.691182+05:30	2026-12-27 14:25:39+05:30	2026-12-26 14:25:39.691182+05:30	2026-12-26 14:25:39.691182+05:30	test.staff@firstgear.local	0
2f973463-0c32-4886-a404-5644ce96b25c	629ba934-c5e7-42a9-8dad-1cefee9fb500	WHATSAPP	Discussed CAR_LEARNER timings and fees with prospect in Hadapsar.	test.staff@firstgear.local	2026-12-26 14:25:39.756869+05:30	2026-12-29 14:25:39+05:30	2026-12-26 14:25:39.756869+05:30	2026-12-26 14:25:39.756869+05:30	test.staff@firstgear.local	0
354214a3-93a3-4358-bb5f-d9a16a828bde	8c08d404-2a53-47f1-b938-5699de754371	CALL	Discussed TWO_WHEELER timings and fees with prospect in Aundh.	test.staff@firstgear.local	2026-12-26 14:25:39.826435+05:30	2026-12-27 14:25:39+05:30	2026-12-26 14:25:39.826435+05:30	2026-12-26 14:25:39.826435+05:30	test.staff@firstgear.local	0
681dbf4b-67db-440b-b10e-b35354e2f0a1	eefeafdd-f91c-4131-9097-d566fb544b1b	WHATSAPP	Discussed CAR_LICENCE timings and fees with prospect in Shivajinagar.	test.staff@firstgear.local	2026-12-26 14:25:39.926122+05:30	2026-12-29 14:25:39+05:30	2026-12-26 14:25:39.926122+05:30	2026-12-26 14:25:39.926122+05:30	test.staff@firstgear.local	0
0820c7a0-3344-43ef-9830-fe3d38821c48	c307e89c-26b8-446c-9f4a-59032d293cef	CALL	Discussed TWO_WHEELER timings and fees with prospect in Kothrud.	test.staff@firstgear.local	2026-12-26 14:37:47.087123+05:30	2026-12-26 19:37:47+05:30	2026-12-26 14:37:47.087123+05:30	2026-12-26 14:37:47.087123+05:30	test.staff@firstgear.local	0
27d6761c-8843-4fc9-8403-4078c719e3bc	5b662a30-ae2d-49c7-8a6e-53103dfa77dd	WHATSAPP	Discussed CAR_LEARNER timings and fees with prospect in Wakad.	test.staff@firstgear.local	2026-12-26 14:37:47.134438+05:30	2026-12-26 21:37:47+05:30	2026-12-26 14:37:47.134438+05:30	2026-12-26 14:37:47.134438+05:30	test.staff@firstgear.local	0
943c68eb-cf98-4b40-bcb4-4792c6d7e626	1928346a-77bc-4bd2-8d9a-e9c2f34c35d0	CALL	Discussed TWO_WHEELER timings and fees with prospect in Hadapsar.	test.staff@firstgear.local	2026-12-26 14:37:47.180587+05:30	2026-12-26 15:37:47+05:30	2026-12-26 14:37:47.180587+05:30	2026-12-26 14:37:47.180587+05:30	test.staff@firstgear.local	0
7d557cf8-7114-4f5d-bb3b-b7e69855c5e6	9b609fc7-6e76-4856-8668-0f45fdc768e8	WHATSAPP	Discussed CAR_LEARNER timings and fees with prospect in Aundh.	test.staff@firstgear.local	2026-12-26 14:37:47.240148+05:30	2026-12-26 17:37:47+05:30	2026-12-26 14:37:47.240148+05:30	2026-12-26 14:37:47.240148+05:30	test.staff@firstgear.local	0
015596d3-4264-4966-9e68-64a76778d479	8a2c8374-fa72-4082-9182-9c8803630572	CALL	Discussed TWO_WHEELER timings and fees with prospect in Shivajinagar.	test.staff@firstgear.local	2026-12-26 14:37:47.288421+05:30	2026-12-26 19:37:47+05:30	2026-12-26 14:37:47.288421+05:30	2026-12-26 14:37:47.288421+05:30	test.staff@firstgear.local	0
8361c3d8-7143-4c83-b0b7-cee334bc4a01	cba0537a-2195-4e54-96a8-af79db56d50a	WHATSAPP	Discussed CAR_LICENCE timings and fees with prospect in Kothrud.	test.staff@firstgear.local	2026-12-26 14:37:47.32384+05:30	2026-12-26 21:37:47+05:30	2026-12-26 14:37:47.32384+05:30	2026-12-26 14:37:47.32384+05:30	test.staff@firstgear.local	0
1dd0a2e6-e676-4e4b-a6df-80291e39e532	64b20443-41b6-4443-9043-f1cc55e97a58	CALL	Discussed TWO_WHEELER timings and fees with prospect in Wakad.	test.staff@firstgear.local	2026-12-26 14:37:47.367108+05:30	2026-12-26 15:37:47+05:30	2026-12-26 14:37:47.367108+05:30	2026-12-26 14:37:47.367108+05:30	test.staff@firstgear.local	0
374fe856-aba9-42a5-af15-aa2a692bcd3c	a388c320-99b4-4124-b862-1dae32645916	WHATSAPP	Discussed CAR_LEARNER timings and fees with prospect in Hadapsar.	test.staff@firstgear.local	2026-12-26 14:37:47.433271+05:30	2026-12-26 17:37:47+05:30	2026-12-26 14:37:47.433271+05:30	2026-12-26 14:37:47.433271+05:30	test.staff@firstgear.local	0
aad8aac0-8f17-4f91-a424-afcea68f7296	de23c586-5bad-425b-8f2a-91bc5ac919eb	CALL	Discussed TWO_WHEELER timings and fees with prospect in Aundh.	test.staff@firstgear.local	2026-12-26 14:37:47.483668+05:30	2026-12-26 19:37:47+05:30	2026-12-26 14:37:47.484668+05:30	2026-12-26 14:37:47.484668+05:30	test.staff@firstgear.local	0
5f193042-b936-4b21-b990-f56a6410a743	424f4ce3-7dfc-4a7e-9425-65e5254bdcdf	WHATSAPP	Discussed CAR_LEARNER timings and fees with prospect in Shivajinagar.	test.staff@firstgear.local	2026-12-26 14:37:47.524906+05:30	2026-12-26 21:37:47+05:30	2026-12-26 14:37:47.524906+05:30	2026-12-26 14:37:47.524906+05:30	test.staff@firstgear.local	0
4ff1a395-90eb-4dc6-b148-8287d70897d5	ae501ff3-dc3d-4fdd-8471-2deff592f063	CALL	Discussed TWO_WHEELER timings and fees with prospect in Kothrud.	test.staff@firstgear.local	2026-12-26 14:37:47.56+05:30	2026-12-26 15:37:47+05:30	2026-12-26 14:37:47.561+05:30	2026-12-26 14:37:47.561+05:30	test.staff@firstgear.local	0
06dd80af-86f0-430e-9b3b-de9f76e2520c	942bf3fb-6321-4eb3-97fc-c3e4bd658d1c	WHATSAPP	Discussed CAR_LICENCE timings and fees with prospect in Wakad.	test.staff@firstgear.local	2026-12-26 14:37:47.615617+05:30	2026-12-26 17:37:47+05:30	2026-12-26 14:37:47.615617+05:30	2026-12-26 14:37:47.615617+05:30	test.staff@firstgear.local	0
3d43bbdb-8d88-4803-8bb4-ef2ddddcc7af	683a02ae-0ded-49c7-9471-d6c25fc0231e	CALL	Discussed TWO_WHEELER timings and fees with prospect in Hadapsar.	test.staff@firstgear.local	2026-12-26 14:37:47.662826+05:30	2026-12-26 19:37:47+05:30	2026-12-26 14:37:47.662826+05:30	2026-12-26 14:37:47.662826+05:30	test.staff@firstgear.local	0
406a2f0f-8709-4ce1-a97c-8c4491347c16	188796ea-c71f-42ca-a83c-36bbabb7c5a4	WHATSAPP	Discussed CAR_LEARNER timings and fees with prospect in Aundh.	test.staff@firstgear.local	2026-12-26 14:37:47.726163+05:30	2026-12-26 21:37:47+05:30	2026-12-26 14:37:47.727161+05:30	2026-12-26 14:37:47.727161+05:30	test.staff@firstgear.local	0
23c29d7a-6f7c-4dd2-99c8-4671b13dd8c8	8ea2dbc7-b69b-48f9-93a8-e0ad56487a44	CALL	Discussed TWO_WHEELER timings and fees with prospect in Shivajinagar.	test.staff@firstgear.local	2026-12-26 14:37:47.782513+05:30	2026-12-26 15:37:47+05:30	2026-12-26 14:37:47.782513+05:30	2026-12-26 14:37:47.782513+05:30	test.staff@firstgear.local	0
6aa4b59f-c1b0-4221-82e2-a615819e8016	68851593-9dc0-4c97-b6b1-2d38b80d6b26	WHATSAPP	Discussed CAR_LEARNER timings and fees with prospect in Kothrud.	test.staff@firstgear.local	2026-12-26 14:37:47.805881+05:30	2026-12-26 17:37:47+05:30	2026-12-26 14:37:47.805881+05:30	2026-12-26 14:37:47.805881+05:30	test.staff@firstgear.local	0
47a0f261-44fc-4fa5-a3f9-b7e26621551b	0d8d98ed-39a2-4958-be0c-2f409d58a59a	CALL	Discussed TWO_WHEELER timings and fees with prospect in Wakad.	test.staff@firstgear.local	2026-12-26 14:37:47.852301+05:30	2026-12-26 19:37:47+05:30	2026-12-26 14:37:47.853301+05:30	2026-12-26 14:37:47.853301+05:30	test.staff@firstgear.local	0
5ca3c4b8-3bab-4ee0-bfac-22c46c1ad25f	f268d861-e26d-451f-9130-ca03dc63db20	WHATSAPP	Discussed CAR_LICENCE timings and fees with prospect in Hadapsar.	test.staff@firstgear.local	2026-12-26 14:37:47.883708+05:30	2026-12-26 21:37:47+05:30	2026-12-26 14:37:47.883708+05:30	2026-12-26 14:37:47.883708+05:30	test.staff@firstgear.local	0
d1a5a42a-c2cb-4fb4-aa59-8ffcb3fc495e	bf649932-56c3-4082-8291-1d06e166ca00	CALL	Discussed TWO_WHEELER timings and fees with prospect in Aundh.	test.staff@firstgear.local	2026-12-26 14:37:47.933019+05:30	2026-12-26 15:37:47+05:30	2026-12-26 14:37:47.933019+05:30	2026-12-26 14:37:47.933019+05:30	test.staff@firstgear.local	0
4f207b4d-e597-4083-a081-4e6c93c12298	fe6bc812-496b-4d23-9542-0b4b2616c00f	WHATSAPP	Discussed CAR_LEARNER timings and fees with prospect in Shivajinagar.	test.staff@firstgear.local	2026-12-26 14:37:47.970406+05:30	2026-12-26 17:37:47+05:30	2026-12-26 14:37:47.970406+05:30	2026-12-26 14:37:47.970406+05:30	test.staff@firstgear.local	0
896e8431-62e3-487f-8b77-94d984a5360b	cdbf5e33-4a44-44f2-bf67-1444724bfa84	CALL	Discussed TWO_WHEELER timings and fees with prospect in Kothrud.	test.staff@firstgear.local	2026-12-26 14:37:48.002292+05:30	2026-12-26 19:37:47+05:30	2026-12-26 14:37:48.002292+05:30	2026-12-26 14:37:48.002292+05:30	test.staff@firstgear.local	0
4490e27f-43dd-4418-84d8-2afe95d06c98	f14c90af-25a9-45d9-acff-315d665a2a56	WHATSAPP	Discussed CAR_LEARNER timings and fees with prospect in Wakad.	test.staff@firstgear.local	2026-12-26 14:37:48.058938+05:30	2026-12-26 21:37:47+05:30	2026-12-26 14:37:48.058938+05:30	2026-12-26 14:37:48.058938+05:30	test.staff@firstgear.local	0
7a59fd91-cbb2-4e31-b3c1-36348c183ed9	ea4de8bc-32cd-4159-8aee-9317ae81100e	CALL	Discussed TWO_WHEELER timings and fees with prospect in Hadapsar.	test.staff@firstgear.local	2026-12-26 14:37:48.099639+05:30	2026-12-26 15:37:47+05:30	2026-12-26 14:37:48.099639+05:30	2026-12-26 14:37:48.099639+05:30	test.staff@firstgear.local	0
c7bd7288-bb59-4304-8435-ae16abb00433	e0b08944-ae7f-4f53-9d6c-5a8a0c41bd83	WHATSAPP	Discussed CAR_LICENCE timings and fees with prospect in Aundh.	test.staff@firstgear.local	2026-12-26 14:37:48.137099+05:30	2026-12-26 17:37:47+05:30	2026-12-26 14:37:48.137099+05:30	2026-12-26 14:37:48.137099+05:30	test.staff@firstgear.local	0
17425d71-efc0-4b6c-89cd-46002ffb39a8	08c5f2cc-0e05-4e69-a362-da41596d224e	CALL	Discussed TWO_WHEELER timings and fees with prospect in Shivajinagar.	test.staff@firstgear.local	2026-12-26 14:37:48.196687+05:30	2026-12-26 19:37:47+05:30	2026-12-26 14:37:48.196687+05:30	2026-12-26 14:37:48.196687+05:30	test.staff@firstgear.local	0
3bf3bb9e-e84c-420a-9370-ce362ab75b6b	d77139a3-6af4-445f-93fd-0c9eba242aa1	WHATSAPP	Discussed CAR_LEARNER timings and fees with prospect in Kothrud.	test.staff@firstgear.local	2026-12-26 14:37:48.275525+05:30	2026-12-26 21:37:47+05:30	2026-12-26 14:37:48.275525+05:30	2026-12-26 14:37:48.275525+05:30	test.staff@firstgear.local	0
e362d8a0-5677-4c23-a806-4666d5d54b49	58b411d5-ad4e-40d7-999a-765ca6ee1ea3	WHATSAPP	Discussed CAR_LEARNER timings and fees with prospect in Hadapsar.	test.staff@firstgear.local	2026-12-26 14:37:48.429362+05:30	2026-12-26 17:37:47+05:30	2026-12-26 14:37:48.429362+05:30	2026-12-26 14:37:48.429362+05:30	test.staff@firstgear.local	0
2554d3e7-debc-4619-a552-5da5ca60c566	6b8a257d-15a9-4aa2-a00f-ff1df8cdca92	CALL	Discussed TWO_WHEELER timings and fees with prospect in Wakad.	test.staff@firstgear.local	2026-12-26 14:37:48.349402+05:30	2026-12-26 15:37:47+05:30	2026-12-26 14:37:48.349402+05:30	2026-12-26 14:37:48.349402+05:30	test.staff@firstgear.local	0
\.


--
-- Data for Name: enrolment; Type: TABLE DATA; Schema: learner; Owner: -
--

COPY learner.enrolment (id, enrolment_no, learner_id, learner_name, learner_phone, course_code, course_name, vehicle_type, lessons_count, lesson_minutes, simulator_sessions, includes_licence_help, includes_test_car, licence_service_amount, extra_lesson_price, list_price, discount_amount, agreed_price, form_version, form_pdf_path, signature_path, signed_by_name, signed_at, signed_ip, form_token_hash, form_token_expires_at, form_token_used_at, status, activated_at, cancelled_at, cancel_reason, created_at, updated_at, created_by_email, version) FROM stdin;
2078d9b8-4461-402c-a531-3213d11cd45f	ENR-2026-0059	fd969c07-c8a3-48ae-8d97-dd9467ce7910	Kavya Salunkhe	9860000059	REFRESHER	Refresher Driving Lessons	CAR	5	60	0	f	f	0.00	700.00	3500.00	0.00	3500.00	2026.1	\N	\N	\N	\N	\N	\N	\N	\N	AWAITING_SIGNATURE	\N	\N	\N	2026-12-26 14:38:52.29843+05:30	2026-12-26 14:38:52.308155+05:30	test.staff@firstgear.local	1
39d28575-6c93-4d87-aee0-c6ad3b02416a	ENR-2026-0001	c1c031dc-1761-434e-b8bf-2d733ff64bc1	Aarohi Patil	9860000000	TWO_WHEELER	Two Wheeler Course	SCOOTER	10	30	0	f	f	0.00	450.00	3500.00	500.00	3000.00	2026.1	enrolment-pdfs/674f6914-284b-4ffd-b91d-6d09aa30d056.pdf	signatures/c1d40c02-79a3-4e55-931e-776a70bc5b55.png	Aarohi Patil	2026-12-26 14:25:40.469999+05:30	127.0.0.1	\N	\N	2026-12-26 14:25:40.469999+05:30	ACTIVE	2026-12-26 14:25:40.469999+05:30	\N	\N	2026-12-26 14:25:40.388255+05:30	2026-12-26 14:25:40.739569+05:30	test.staff@firstgear.local	2
d07fce93-b84b-477d-882a-faf4df0780af	ENR-2026-0002	d3423994-4904-424f-aeec-06b9c2e47414	Aditya Pawar	9860000001	TWO_WHEELER	Two Wheeler Course	SCOOTER	10	30	0	f	f	0.00	450.00	3500.00	0.00	3500.00	2026.1	enrolment-pdfs/f35d7e56-fa6b-4b09-b06c-5cea76694557.pdf	signatures/be0aea17-e8b8-483d-8610-4d2e8c06dfbc.png	Aditya Pawar	2026-12-26 14:25:41.412877+05:30	127.0.0.1	\N	\N	2026-12-26 14:25:41.412877+05:30	ACTIVE	2026-12-26 14:25:41.412877+05:30	\N	\N	2026-12-26 14:25:41.383271+05:30	2026-12-26 14:25:41.435518+05:30	test.staff@firstgear.local	2
7bfefb55-4c82-4236-aeaa-4ca1acec1dd3	ENR-2026-0003	97e46b81-7b94-4abc-9f42-efa8aae78e30	Aditi Sawant	9860000002	CAR_LEARNER	Car Learner Course	CAR	20	45	4	f	f	0.00	450.00	7500.00	0.00	7500.00	2026.1	enrolment-pdfs/88832ec6-d21b-485d-b387-9ea1e4de7eb3.pdf	signatures/9c9431ce-6b54-4bf3-b36d-f032687b3aa6.png	Aditi Sawant	2026-12-26 14:25:41.903634+05:30	127.0.0.1	\N	\N	2026-12-26 14:25:41.903634+05:30	ACTIVE	2026-12-26 14:25:41.903634+05:30	\N	\N	2026-12-26 14:25:41.872079+05:30	2026-12-26 14:25:41.918128+05:30	test.staff@firstgear.local	2
da4da793-6c99-4d0d-911c-df4a305c3e90	ENR-2026-0004	5984d517-ee21-4247-ade2-3c40d084880c	Ameya Bhosale	9860000003	CAR_LEARNER	Car Learner Course	CAR	20	45	4	f	f	0.00	450.00	7500.00	0.00	7500.00	2026.1	enrolment-pdfs/9bd53917-fad2-4a8f-88ec-304abbc260e9.pdf	signatures/b8e328c7-8566-4f49-b2ef-57b5320e211f.png	Ameya Bhosale	2026-12-26 14:25:42.356062+05:30	127.0.0.1	\N	\N	2026-12-26 14:25:42.356062+05:30	ACTIVE	2026-12-26 14:25:42.356062+05:30	\N	\N	2026-12-26 14:25:42.307392+05:30	2026-12-26 14:25:42.371593+05:30	test.staff@firstgear.local	2
cb58e87f-04b3-43e9-a293-039b57fd97ca	ENR-2026-0005	5273cc8b-2658-4f8c-a7f3-ec80a1476866	Isha Jadhav	9860000004	CAR_LEARNER	Car Learner Course	CAR	20	45	4	f	f	0.00	450.00	7500.00	0.00	7500.00	2026.1	enrolment-pdfs/21b752af-3445-4110-9cd0-3100ecb5a744.pdf	signatures/589832e3-2940-4bbb-bf26-9828fc2ff6f7.png	Isha Jadhav	2026-12-26 14:25:42.726117+05:30	127.0.0.1	\N	\N	2026-12-26 14:25:42.726117+05:30	ACTIVE	2026-12-26 14:25:42.726117+05:30	\N	\N	2026-12-26 14:25:42.705768+05:30	2026-12-26 14:25:42.738989+05:30	test.staff@firstgear.local	2
fd2c45a9-71e7-4db2-9267-a31b14720030	ENR-2026-0006	c32189b3-8887-44f3-a66f-65ab68a79422	Arjun Thorat	9860000005	CAR_LICENCE	Car Learner + Licence Course	CAR	20	45	4	t	t	3000.00	450.00	10500.00	0.00	10500.00	2026.1	enrolment-pdfs/6add1674-6bf3-4207-aef2-31a21b429bf7.pdf	signatures/0b969764-c274-4db9-804b-20c74e6e8e23.png	Arjun Thorat	2026-12-26 14:25:43.235335+05:30	127.0.0.1	\N	\N	2026-12-26 14:25:43.235335+05:30	ACTIVE	2026-12-26 14:25:43.235335+05:30	\N	\N	2026-12-26 14:25:43.202115+05:30	2026-12-26 14:25:43.249525+05:30	test.staff@firstgear.local	2
41b90c2a-a8bf-4bd6-9369-2ae1ef05060c	ENR-2026-0007	22321a97-db3c-4f4b-b900-662a97353116	Meera Shinde	9860000006	CAR_LICENCE	Car Learner + Licence Course	CAR	20	45	4	t	t	3000.00	450.00	10500.00	0.00	10500.00	2026.1	enrolment-pdfs/f31b3a2b-cbe8-4a44-858c-68458506c6bd.pdf	signatures/b9d90c77-895b-483e-8d3e-387a35c5595b.png	Meera Shinde	2026-12-26 14:25:43.716071+05:30	127.0.0.1	\N	\N	2026-12-26 14:25:43.716071+05:30	ACTIVE	2026-12-26 14:25:43.716071+05:30	\N	\N	2026-12-26 14:25:43.690666+05:30	2026-12-26 14:25:43.728701+05:30	test.staff@firstgear.local	2
02b271b2-268a-4ab5-8999-3796c6b201cb	ENR-2026-0008	50f9c819-606d-4f8c-8614-631b8b808ec9	Dev Naik	9860000007	CAR_LICENCE	Car Learner + Licence Course	CAR	20	45	4	t	t	3000.00	450.00	10500.00	500.00	10000.00	2026.1	enrolment-pdfs/13a9e611-8eb8-43c7-a4a5-bcfd34bfc100.pdf	signatures/66b4f2ec-74ef-4257-8d6a-99a3e205c47b.png	Dev Naik	2026-12-26 14:25:44.182592+05:30	127.0.0.1	\N	\N	2026-12-26 14:25:44.182592+05:30	ACTIVE	2026-12-26 14:25:44.182592+05:30	\N	\N	2026-12-26 14:25:44.159645+05:30	2026-12-26 14:25:44.196101+05:30	test.staff@firstgear.local	2
56af2e05-8883-4551-aba1-94d38dc94022	ENR-2026-0009	4f9022cd-751f-41c4-a967-67a3ebc4dec8	Pooja Rane	9860000008	CAR_LICENCE	Car Learner + Licence Course	CAR	20	45	4	t	t	3000.00	450.00	10500.00	0.00	10500.00	2026.1	enrolment-pdfs/92bc6f26-4175-4557-b60b-1872059c1ccd.pdf	signatures/700891e1-9c30-4126-9fff-8fb7ad659420.png	Pooja Rane	2026-12-26 14:25:44.560799+05:30	127.0.0.1	\N	\N	2026-12-26 14:25:44.560799+05:30	ACTIVE	2026-12-26 14:25:44.560799+05:30	\N	\N	2026-12-26 14:25:44.526671+05:30	2026-12-26 14:25:44.577119+05:30	test.staff@firstgear.local	2
3606f0d2-427e-43c7-95a4-ce4b41448e7a	ENR-2026-0010	dd6a5a71-7315-4437-9e56-dba6d9ef0639	Karan Chavan	9860000009	REFRESHER	Refresher Driving Lessons	CAR	5	60	0	f	f	0.00	700.00	3500.00	0.00	3500.00	2026.1	enrolment-pdfs/27680744-f3d2-469f-82e5-68570bf436c1.pdf	signatures/7b790a3a-9c66-4eca-90de-3763eed344bf.png	Karan Chavan	2026-12-26 14:25:44.914119+05:30	127.0.0.1	\N	\N	2026-12-26 14:25:44.914119+05:30	ACTIVE	2026-12-26 14:25:44.914119+05:30	\N	\N	2026-12-26 14:25:44.890651+05:30	2026-12-26 14:25:44.927852+05:30	test.staff@firstgear.local	2
46c3ee70-5ac4-47b1-8c93-5a8d937fe1fc	ENR-2026-0011	b409f85a-e268-4ce2-ba4b-4306ce97304a	Rhea More	9860000010	TWO_WHEELER	Two Wheeler Course	SCOOTER	10	30	0	f	f	0.00	450.00	3500.00	0.00	3500.00	2026.1	enrolment-pdfs/60836945-fc6e-48af-a5c9-53a5893fd3ad.pdf	signatures/d45dcf4b-095d-427c-b7e4-a697b5153d58.png	Rhea More	2026-12-26 14:25:45.247382+05:30	127.0.0.1	\N	\N	2026-12-26 14:25:45.247382+05:30	ACTIVE	2026-12-26 14:25:45.247382+05:30	\N	\N	2026-12-26 14:25:45.21653+05:30	2026-12-26 14:25:45.260004+05:30	test.staff@firstgear.local	2
bf7357d4-ab1f-419a-b6f1-332071aca1ff	ENR-2026-0012	c31ddb77-15d4-46d9-9b50-e57fbf1a7e88	Nikhil Kulkarni	9860000011	TWO_WHEELER	Two Wheeler Course	SCOOTER	10	30	0	f	f	0.00	450.00	3500.00	0.00	3500.00	2026.1	enrolment-pdfs/0e759d8b-00f4-43ce-b5b7-d24eafb22667.pdf	signatures/d7c5dc0b-e536-4328-812f-b496070d61f8.png	Nikhil Kulkarni	2026-12-26 14:25:45.566539+05:30	127.0.0.1	\N	\N	2026-12-26 14:25:45.566539+05:30	ACTIVE	2026-12-26 14:25:45.566539+05:30	\N	\N	2026-12-26 14:25:45.545875+05:30	2026-12-26 14:25:45.578239+05:30	test.staff@firstgear.local	2
f0733e95-032d-4d83-bcea-f0a5a58df08d	ENR-2026-0014	da671fe5-d37f-4786-a09a-b5b777ee5686	Sneha Deshmukh	9860000014	CAR_LEARNER	Car Learner Course	CAR	20	45	4	f	f	0.00	450.00	7500.00	500.00	7000.00	2026.1	enrolment-pdfs/7e0a8b7f-3b44-4c03-a991-c57056c8c421.pdf	signatures/366d45bb-d3ae-4967-b350-37d8b227899f.png	Sneha Deshmukh	2026-12-26 14:35:39.047408+05:30	127.0.0.1	\N	\N	2026-12-26 14:35:39.047408+05:30	ACTIVE	2026-12-26 14:35:39.047408+05:30	\N	\N	2026-12-26 14:34:02.417344+05:30	2026-12-26 14:35:39.058451+05:30	test.staff@firstgear.local	3
26b71836-c48a-4bed-9fd5-30c3c4d8b398	ENR-2026-0015	6b8b9a0d-9785-4981-9c74-da7b79e8676a	Rohan Apte	9860000015	CAR_LICENCE	Car Learner + Licence Course	CAR	20	45	4	t	t	3000.00	450.00	10500.00	0.00	10500.00	2026.1	enrolment-pdfs/6ed72752-6f6a-4729-95f4-a99786a7a864.pdf	signatures/981963f1-69d2-479a-a86e-18bdfc0f70a6.png	Rohan Apte	2026-12-26 14:35:39.11776+05:30	127.0.0.1	\N	\N	2026-12-26 14:35:39.11776+05:30	ACTIVE	2026-12-26 14:35:39.11776+05:30	\N	\N	2026-12-26 14:34:02.689253+05:30	2026-12-26 14:35:39.125388+05:30	test.staff@firstgear.local	3
9c0c365c-0768-4d9b-8557-13fc1335aac5	ENR-2026-0017	eb01a985-386c-43ce-8179-9a4373887d89	Sahil Joshi	9860000017	CAR_LICENCE	Car Learner + Licence Course	CAR	20	45	4	t	t	3000.00	450.00	10500.00	0.00	10500.00	2026.1	enrolment-pdfs/bd854bf4-be51-47c2-9de9-f73b27e6e6bc.pdf	signatures/d1d9425e-3259-4e81-aa80-e36382c88ed3.png	Sahil Joshi	2026-12-26 14:35:39.2539+05:30	127.0.0.1	\N	\N	2026-12-26 14:35:39.2539+05:30	ACTIVE	2026-12-26 14:35:39.2539+05:30	\N	\N	2026-12-26 14:34:03.083329+05:30	2026-12-26 14:35:39.26343+05:30	test.staff@firstgear.local	3
7b2acd3e-1ba3-455e-b1a7-32e3541c5094	ENR-2026-0049	40284968-4e4a-4648-bef9-f23f0f360234	Sneha Kale	9860000049	REFRESHER	Refresher Driving Lessons	CAR	5	60	0	f	f	0.00	700.00	3500.00	0.00	3500.00	2026.1	enrolment-pdfs/c492fe22-1be7-445b-8ab5-cf57f8aa7c0f.pdf	signatures/764a5d70-9b68-4def-a1cd-6577af025e2a.png	Sneha Kale	2026-12-26 14:38:49.212492+05:30	127.0.0.1	\N	\N	2026-12-26 14:38:49.212492+05:30	ACTIVE	2026-12-26 14:38:49.212492+05:30	\N	\N	2026-12-26 14:38:49.193143+05:30	2026-12-26 14:38:49.226047+05:30	test.staff@firstgear.local	2
0864c3c6-2849-41c4-be65-26ec21895582	ENR-2026-0051	99882b7d-0b1c-4238-b302-772ef279ab85	Kavya Bhosale	9860000051	TWO_WHEELER	Two Wheeler Course	SCOOTER	10	30	0	f	f	0.00	450.00	3500.00	0.00	3500.00	2026.1	enrolment-pdfs/bdd177a8-8bd6-4e45-8d99-d9fc99f52844.pdf	signatures/942b6850-0629-4549-9668-010cc561adfc.png	Kavya Bhosale	2026-12-26 14:38:49.911863+05:30	127.0.0.1	\N	\N	2026-12-26 14:38:49.911863+05:30	ACTIVE	2026-12-26 14:38:49.911863+05:30	\N	\N	2026-12-26 14:38:49.889585+05:30	2026-12-26 14:38:49.921493+05:30	test.staff@firstgear.local	2
2760d8d4-0e7c-489b-9b25-1cba429cddb8	ENR-2026-0052	e114e8b0-a87f-4229-841d-f15c54b8d8ca	Tejas Salunkhe	9860000052	CAR_LEARNER	Car Learner Course	CAR	20	45	4	f	f	0.00	450.00	7500.00	0.00	7500.00	2026.1	enrolment-pdfs/66677f81-ec80-4b38-8f2d-117f82eded49.pdf	signatures/eb02f0c9-b7cf-454a-b797-2dd3cb2e7c4d.png	Tejas Salunkhe	2026-12-26 14:38:50.229339+05:30	127.0.0.1	\N	\N	2026-12-26 14:38:50.229339+05:30	ACTIVE	2026-12-26 14:38:50.229339+05:30	\N	\N	2026-12-26 14:38:50.197988+05:30	2026-12-26 14:38:50.240961+05:30	test.staff@firstgear.local	2
86c4efb4-09e7-44a0-855c-2927abe8dedf	ENR-2026-0022	2a7d1c09-fe78-45ac-b6ed-b7a940f30461	Aditi Sawant	9860000022	CAR_LEARNER	Car Learner Course	CAR	20	45	4	f	f	0.00	450.00	7500.00	0.00	7500.00	2026.1	\N	\N	\N	\N	\N	\N	\N	\N	AWAITING_SIGNATURE	\N	\N	\N	2026-12-26 14:34:03.716625+05:30	2026-12-26 14:34:03.737885+05:30	test.staff@firstgear.local	1
268c1ff1-863a-4349-a30c-c5680a6664f3	ENR-2026-0024	07ed7c59-05d1-42eb-9625-e7c25b647bf2	Isha Jadhav	9860000024	CAR_LEARNER	Car Learner Course	CAR	20	45	4	f	f	0.00	450.00	7500.00	0.00	7500.00	2026.1	\N	\N	\N	\N	\N	\N	\N	\N	AWAITING_SIGNATURE	\N	\N	\N	2026-12-26 14:34:03.832177+05:30	2026-12-26 14:34:03.848044+05:30	test.staff@firstgear.local	1
d677a685-e49b-490c-8db7-f05fcd810f4a	ENR-2026-0054	b2305bdf-f8bc-4f6e-a438-a6b21b2de052	Karan Kadam	9860000054	CAR_LEARNER	Car Learner Course	CAR	20	45	4	f	f	0.00	450.00	7500.00	0.00	7500.00	2026.1	enrolment-pdfs/a4adf0a8-cec7-4baf-86e3-cc64ca97f749.pdf	signatures/22a716a5-af33-41da-8734-01e4e6d1bc14.png	Karan Kadam	2026-12-26 14:38:50.842628+05:30	127.0.0.1	\N	\N	2026-12-26 14:38:50.842628+05:30	ACTIVE	2026-12-26 14:38:50.842628+05:30	\N	\N	2026-12-26 14:38:50.822973+05:30	2026-12-26 14:38:50.853061+05:30	test.staff@firstgear.local	2
6c70e9cb-13b1-4290-afd2-ff54159f5860	ENR-2026-0018	a0b1c28e-55fb-4f80-a14a-a0c8cfed8cdf	Gauri Kale	9860000018	CAR_LICENCE	Car Learner + Licence Course	CAR	20	45	4	t	t	3000.00	450.00	10500.00	0.00	10500.00	2026.1	enrolment-pdfs/e51f158d-9531-4d9e-b36a-b76f13a5f6b6.pdf	signatures/037536dc-ba70-490e-a7ae-69a2863b6140.png	Gauri Kale	2026-12-26 14:35:39.304031+05:30	127.0.0.1	\N	\N	2026-12-26 14:35:39.304031+05:30	ACTIVE	2026-12-26 14:35:39.304031+05:30	\N	\N	2026-12-26 14:34:03.353228+05:30	2026-12-26 14:35:39.319736+05:30	test.staff@firstgear.local	3
0508b4f6-79f2-4279-81ba-2998e539b373	ENR-2026-0019	ecf3166f-aef0-4d02-bcf9-04a610b1f0bf	Siddharth Salunkhe	9860000019	REFRESHER	Refresher Driving Lessons	CAR	5	60	0	f	f	0.00	700.00	3500.00	0.00	3500.00	2026.1	enrolment-pdfs/67215a89-8056-4aae-b233-f8f729406fe4.pdf	signatures/bb876b0c-76c9-4d17-868d-d28adbf01980.png	Siddharth Salunkhe	2026-12-26 14:35:39.367107+05:30	127.0.0.1	\N	\N	2026-12-26 14:35:39.367107+05:30	ACTIVE	2026-12-26 14:35:39.367107+05:30	\N	\N	2026-12-26 14:34:03.487686+05:30	2026-12-26 14:35:39.376871+05:30	test.staff@firstgear.local	3
6b8d2f22-fd01-4740-96d3-fbb196aac69b	ENR-2026-0057	fb737881-6ede-4096-a010-16a2b4a2d9b7	Aditi More	9860000057	CAR_LICENCE	Car Learner + Licence Course	CAR	20	45	4	t	t	3000.00	450.00	10500.00	0.00	10500.00	2026.1	enrolment-pdfs/84a17c69-b5a4-4730-bbe4-cf9635874a99.pdf	signatures/7cced972-687f-4f94-9578-0381f657b3f3.png	Aditi More	2026-12-26 14:38:51.99594+05:30	127.0.0.1	\N	\N	2026-12-26 14:38:51.99594+05:30	ACTIVE	2026-12-26 14:38:51.99594+05:30	\N	\N	2026-12-26 14:38:51.959626+05:30	2026-12-26 14:38:52.007604+05:30	test.staff@firstgear.local	2
e8c18055-fdcd-4428-8cd4-9f1f4a015420	ENR-2026-0058	8945997f-971e-40c1-8537-d6789a964fab	Rohan Pawar	9860000058	CAR_LICENCE	Car Learner + Licence Course	CAR	20	45	4	t	t	3000.00	450.00	10500.00	0.00	10500.00	2026.1	\N	\N	\N	\N	\N	\N	\N	\N	AWAITING_SIGNATURE	\N	\N	\N	2026-12-26 14:38:52.130777+05:30	2026-12-26 14:38:52.14437+05:30	test.staff@firstgear.local	1
a8d28cce-73b3-417c-bcfb-059e1225f3b7	ENR-2026-0060	8b56b516-8015-42a5-b3e5-4aa81adee615	Aarav Jadhav	9860000060	TWO_WHEELER	Two Wheeler Course	SCOOTER	10	30	0	f	f	0.00	450.00	3500.00	0.00	3500.00	2026.1	\N	\N	\N	\N	\N	\N	\N	\N	AWAITING_SIGNATURE	\N	\N	\N	2026-12-26 14:38:52.370039+05:30	2026-12-26 14:38:52.384249+05:30	test.staff@firstgear.local	1
dc6af84a-34d7-4d29-b908-e9643803336b	ENR-2026-0050	9a07d8fe-c563-4c9b-995c-9ee12e7dc091	Varun Naik	9860000050	TWO_WHEELER	Two Wheeler Course	SCOOTER	10	30	0	f	f	0.00	450.00	3500.00	0.00	3500.00	2026.1	enrolment-pdfs/112509be-8b56-4087-a6c2-7a28d9d03d95.pdf	signatures/c566235e-9d55-4459-80b8-b1656f51378c.png	Varun Naik	2026-12-26 14:38:49.591857+05:30	127.0.0.1	\N	\N	2026-12-26 14:38:49.591857+05:30	ACTIVE	2026-12-26 14:38:49.591857+05:30	\N	\N	2026-12-26 14:38:49.541992+05:30	2026-12-26 14:38:49.602995+05:30	test.staff@firstgear.local	2
d5b5ef7a-e83b-42a0-8e6c-646604d8106a	ENR-2026-0020	b68e3c67-869d-411f-a28b-5909ce60fff4	Aarohi Patil	9860000020	TWO_WHEELER	Two Wheeler Course	SCOOTER	10	30	0	f	f	0.00	450.00	3500.00	0.00	3500.00	2026.1	enrolment-pdfs/1790981d-5978-4b46-8584-1bf097515502.pdf	signatures/42acbc99-8309-4f19-a89c-44c6db48e7d6.png	Aarohi Patil	2026-12-26 14:35:39.429488+05:30	127.0.0.1	\N	\N	2026-12-26 14:35:39.429488+05:30	ACTIVE	2026-12-26 14:35:39.429488+05:30	\N	\N	2026-12-26 14:34:03.593584+05:30	2026-12-26 14:35:39.429488+05:30	test.staff@firstgear.local	3
9d8ff6a1-738c-4e08-93fd-f8884a887a40	ENR-2026-0055	8458e74b-b00c-48a5-99e1-c499b4f44837	Saanvi Thorat	9860000055	CAR_LICENCE	Car Learner + Licence Course	CAR	20	45	4	t	t	3000.00	450.00	10500.00	0.00	10500.00	2026.1	enrolment-pdfs/f89dc828-8b1e-4d7b-8e3b-427d7b71a7bc.pdf	signatures/e149b7b4-0973-448e-a361-24a23f398a84.png	Saanvi Thorat	2026-12-26 14:38:51.229338+05:30	127.0.0.1	\N	\N	2026-12-26 14:38:51.229338+05:30	ACTIVE	2026-12-26 14:38:51.229338+05:30	\N	\N	2026-12-26 14:38:51.179278+05:30	2026-12-26 14:38:51.241806+05:30	test.staff@firstgear.local	2
03a6b023-1acb-4d98-b134-ca28d41b25ce	ENR-2026-0021	add2e817-2288-4cf4-9c5b-81554be9c398	Tejas Pawar	9860000021	TWO_WHEELER	Two Wheeler Course	SCOOTER	10	30	0	f	f	0.00	450.00	3500.00	500.00	3000.00	2026.1	\N	\N	\N	\N	\N	\N	\N	\N	AWAITING_SIGNATURE	\N	\N	\N	2026-12-26 14:34:03.657692+05:30	2026-12-26 14:34:03.683331+05:30	test.staff@firstgear.local	1
ac7b1ad1-f324-4608-9e63-f1f1cf02d95b	ENR-2026-0023	230bf71d-21d6-4889-89c6-7a2338ccb7be	Yash Bhosale	9860000023	CAR_LEARNER	Car Learner Course	CAR	20	45	4	f	f	0.00	450.00	7500.00	0.00	7500.00	2026.1	\N	\N	\N	\N	\N	\N	\N	\N	AWAITING_SIGNATURE	\N	\N	\N	2026-12-26 14:34:03.777556+05:30	2026-12-26 14:34:03.783971+05:30	test.staff@firstgear.local	1
843c6daa-b10a-41b3-b4c1-c355ad4fa0fa	ENR-2026-0013	5da934d3-dc08-4791-98e3-247822471643	Pranav Gaikwad	9860000013	CAR_LEARNER	Car Learner Course	CAR	20	45	4	f	f	0.00	450.00	7500.00	0.00	7500.00	2026.1	enrolment-pdfs/eea508df-a928-4386-862e-597b56e4f952.pdf	signatures/a98d1e62-42ff-4b99-b838-59c0386c7a2a.png	Pranav Gaikwad	2026-12-26 14:35:38.987295+05:30	127.0.0.1	\N	\N	2026-12-26 14:35:38.987295+05:30	ACTIVE	2026-12-26 14:35:38.987295+05:30	\N	\N	2026-12-26 14:34:02.173363+05:30	2026-12-26 14:35:38.999503+05:30	test.staff@firstgear.local	3
685a6fdc-8141-4586-a897-5b1e04624696	ENR-2026-0016	739ee8b4-8a03-47ce-8128-a82123db8d9b	Vaishnavi Kadam	9860000016	CAR_LICENCE	Car Learner + Licence Course	CAR	20	45	4	t	t	3000.00	450.00	10500.00	0.00	10500.00	2026.1	enrolment-pdfs/1ddb52a8-1e5b-4d1a-81b2-b6af36be9b83.pdf	signatures/0349a341-de10-421e-8411-e49ae490bbc0.png	Vaishnavi Kadam	2026-12-26 14:35:39.188389+05:30	127.0.0.1	\N	\N	2026-12-26 14:35:39.188389+05:30	ACTIVE	2026-12-26 14:35:39.188389+05:30	\N	\N	2026-12-26 14:34:02.898197+05:30	2026-12-26 14:35:39.188389+05:30	test.staff@firstgear.local	3
e8ffa24f-7a21-4d11-a9d0-3efb0803f039	ENR-2026-0025	ca060d8b-bb20-4ab9-a727-a51cd7d7bf29	Pooja Kadam	9860000025	CAR_LICENCE	Car Learner + Licence Course	CAR	20	45	4	t	t	3000.00	450.00	10500.00	0.00	10500.00	2026.1	enrolment-pdfs/ff102835-bd11-49e0-8f65-e47188e5c54c.pdf	signatures/dc49241a-93af-46f7-ae67-4d1bcdbf361e.png	Pooja Kadam	2026-12-26 14:37:48.755743+05:30	127.0.0.1	\N	\N	2026-12-26 14:37:48.755743+05:30	ACTIVE	2026-12-26 14:37:48.755743+05:30	\N	\N	2026-12-26 14:37:48.723449+05:30	2026-12-26 14:37:48.766919+05:30	test.staff@firstgear.local	2
d7d9187c-a7b2-4275-bbd1-1595294d64ce	ENR-2026-0026	68d1665c-b287-4a8a-a754-f66553372def	Yash More	9860000026	CAR_LICENCE	Car Learner + Licence Course	CAR	20	45	4	t	t	3000.00	450.00	10500.00	0.00	10500.00	2026.1	enrolment-pdfs/a28adcfc-899f-4a4c-9a1a-82c894a805ce.pdf	signatures/e1adebaa-bb64-4144-8f16-2b9cf11f71f7.png	Yash More	2026-12-26 14:37:49.138888+05:30	127.0.0.1	\N	\N	2026-12-26 14:37:49.138888+05:30	ACTIVE	2026-12-26 14:37:49.138888+05:30	\N	\N	2026-12-26 14:37:49.110093+05:30	2026-12-26 14:37:49.142995+05:30	test.staff@firstgear.local	2
d29af2b4-13cc-4fa4-90b8-fc320a0a4a95	ENR-2026-0027	66d76045-d92a-4100-865c-07b5e03304be	Sahil More	9860000027	CAR_LICENCE	Car Learner + Licence Course	CAR	20	45	4	t	t	3000.00	450.00	10500.00	0.00	10500.00	2026.1	enrolment-pdfs/27dcb287-f626-440b-a1d1-85c28f8269ec.pdf	signatures/ae7b7a41-4ea9-46c1-9056-212773071baa.png	Sahil More	2026-12-26 14:37:49.56148+05:30	127.0.0.1	\N	\N	2026-12-26 14:37:49.56148+05:30	ACTIVE	2026-12-26 14:37:49.56148+05:30	\N	\N	2026-12-26 14:37:49.524945+05:30	2026-12-26 14:37:49.57082+05:30	test.staff@firstgear.local	2
244e0a82-a663-4f45-ac53-b77643ff8187	ENR-2026-0028	bce39c75-ba31-4f2d-8f7e-b6fae8bd4b3c	Sahil Kulkarni	9860000028	CAR_LICENCE	Car Learner + Licence Course	CAR	20	45	4	t	t	3000.00	450.00	10500.00	500.00	10000.00	2026.1	enrolment-pdfs/736b9d32-68a6-440e-93f1-48f53fd718fa.pdf	signatures/25e13ebb-df4c-40e0-8a1d-78b64761742f.png	Sahil Kulkarni	2026-12-26 14:37:49.847267+05:30	127.0.0.1	\N	\N	2026-12-26 14:37:49.847267+05:30	ACTIVE	2026-12-26 14:37:49.847267+05:30	\N	\N	2026-12-26 14:37:49.822737+05:30	2026-12-26 14:37:49.851805+05:30	test.staff@firstgear.local	2
abaf555e-d364-4e6a-ae72-de877b42e626	ENR-2026-0029	caac6568-38c7-4b32-9715-53dbbc282e51	Saanvi Gaikwad	9860000029	REFRESHER	Refresher Driving Lessons	CAR	5	60	0	f	f	0.00	700.00	3500.00	0.00	3500.00	2026.1	enrolment-pdfs/db47e6ef-2869-406a-b1c1-0f6b43723059.pdf	signatures/c95aeca0-89fc-4027-91cd-c4b4e196715d.png	Saanvi Gaikwad	2026-12-26 14:37:50.071624+05:30	127.0.0.1	\N	\N	2026-12-26 14:37:50.071624+05:30	ACTIVE	2026-12-26 14:37:50.071624+05:30	\N	\N	2026-12-26 14:37:50.033602+05:30	2026-12-26 14:37:50.081241+05:30	test.staff@firstgear.local	2
07750562-16ee-4b7d-bc66-fcef6719e45f	ENR-2026-0030	9ae016f4-4538-48c2-8a04-3e34bfcc2856	Pranav Chavan	9860000030	TWO_WHEELER	Two Wheeler Course	SCOOTER	10	30	0	f	f	0.00	450.00	3500.00	0.00	3500.00	2026.1	enrolment-pdfs/7ddb4635-261e-47d0-84d6-27af8984fc05.pdf	signatures/df503cea-fb2c-4c01-a8ec-cc688d3101f0.png	Pranav Chavan	2026-12-26 14:37:50.337749+05:30	127.0.0.1	\N	\N	2026-12-26 14:37:50.337749+05:30	ACTIVE	2026-12-26 14:37:50.337749+05:30	\N	\N	2026-12-26 14:37:50.314195+05:30	2026-12-26 14:37:50.350594+05:30	test.staff@firstgear.local	2
1f826619-e4f5-4835-b0c1-055781377c0d	ENR-2026-0031	ed0645ca-59be-4883-8c9c-5bff41bf3e15	Ananya Rane	9860000031	TWO_WHEELER	Two Wheeler Course	SCOOTER	10	30	0	f	f	0.00	450.00	3500.00	0.00	3500.00	2026.1	enrolment-pdfs/2e3099c3-b69b-4c95-a712-8cf7919062c5.pdf	signatures/f8d351d1-2e10-40f4-9027-087bc70e83d3.png	Ananya Rane	2026-12-26 14:37:50.69388+05:30	127.0.0.1	\N	\N	2026-12-26 14:37:50.69388+05:30	ACTIVE	2026-12-26 14:37:50.69388+05:30	\N	\N	2026-12-26 14:37:50.669572+05:30	2026-12-26 14:37:50.707151+05:30	test.staff@firstgear.local	2
34d2426a-6a78-406e-a7f2-20633bd0b13b	ENR-2026-0032	19bc9c59-bb06-4554-9fd8-3239d1b060ec	Tejas Bhosale	9860000032	CAR_LEARNER	Car Learner Course	CAR	20	45	4	f	f	0.00	450.00	7500.00	0.00	7500.00	2026.1	enrolment-pdfs/4183e697-6283-4902-bb0e-7ebe84928b95.pdf	signatures/1ca04df5-e22f-4e2b-afc9-d6d8c1f4de12.png	Tejas Bhosale	2026-12-26 14:37:50.996762+05:30	127.0.0.1	\N	\N	2026-12-26 14:37:50.996762+05:30	ACTIVE	2026-12-26 14:37:50.996762+05:30	\N	\N	2026-12-26 14:37:50.975813+05:30	2026-12-26 14:37:51.007585+05:30	test.staff@firstgear.local	2
e7e3a426-3042-463b-921d-226bb07a36d8	ENR-2026-0033	a27071b1-9699-4879-ac1a-d288f820800f	Shruti Sawant	9860000033	CAR_LEARNER	Car Learner Course	CAR	20	45	4	f	f	0.00	450.00	7500.00	0.00	7500.00	2026.1	enrolment-pdfs/08ff7430-6cc4-487b-a574-3087c7252400.pdf	signatures/d30a9758-49bf-4f9b-81fc-405fba3b8932.png	Shruti Sawant	2026-12-26 14:37:51.10942+05:30	127.0.0.1	\N	\N	2026-12-26 14:37:51.10942+05:30	ACTIVE	2026-12-26 14:37:51.10942+05:30	\N	\N	2026-12-26 14:37:51.089919+05:30	2026-12-26 14:37:51.117606+05:30	test.staff@firstgear.local	2
46ba731c-7153-46fb-94b4-355622b59d57	ENR-2026-0034	661272ce-16a8-4d27-b6d6-e1b5a8b06b7b	Nandini Rane	9860000034	CAR_LEARNER	Car Learner Course	CAR	20	45	4	f	f	0.00	450.00	7500.00	0.00	7500.00	2026.1	enrolment-pdfs/20dfcc9b-d164-4e6e-8a9b-ab4e17208d1e.pdf	signatures/e7a80481-9853-4707-af4b-0e4daa1395b9.png	Nandini Rane	2026-12-26 14:37:51.249772+05:30	127.0.0.1	\N	\N	2026-12-26 14:37:51.249772+05:30	ACTIVE	2026-12-26 14:37:51.249772+05:30	\N	\N	2026-12-26 14:37:51.222555+05:30	2026-12-26 14:37:51.271007+05:30	test.staff@firstgear.local	2
df551a8e-c83d-4e9a-8d4d-2ea0dea1e546	ENR-2026-0035	027805bf-ed9e-41e0-8895-0931412e2d2c	Akshay Joshi	9860000035	CAR_LICENCE	Car Learner + Licence Course	CAR	20	45	4	t	t	3000.00	450.00	10500.00	500.00	10000.00	2026.1	enrolment-pdfs/d872bc61-3176-41f6-8d7b-d95f3dca18f2.pdf	signatures/dfd3b404-1132-42ed-92fa-32ac3050f000.png	Akshay Joshi	2026-12-26 14:37:51.384321+05:30	127.0.0.1	\N	\N	2026-12-26 14:37:51.384321+05:30	ACTIVE	2026-12-26 14:37:51.384321+05:30	\N	\N	2026-12-26 14:37:51.365801+05:30	2026-12-26 14:37:51.395167+05:30	test.staff@firstgear.local	2
da62e760-7603-48d2-b420-79f061624a96	ENR-2026-0036	65f1b5d3-77ba-4063-a41a-7b3bf5902a4b	Nandini More	9860000036	CAR_LICENCE	Car Learner + Licence Course	CAR	20	45	4	t	t	3000.00	450.00	10500.00	0.00	10500.00	2026.1	enrolment-pdfs/c08d4fc6-155a-41d6-b6be-458248890ce9.pdf	signatures/6eea23b6-e34e-4772-874a-404bd2dc8131.png	Nandini More	2026-12-26 14:37:51.496415+05:30	127.0.0.1	\N	\N	2026-12-26 14:37:51.496415+05:30	ACTIVE	2026-12-26 14:37:51.496415+05:30	\N	\N	2026-12-26 14:37:51.477794+05:30	2026-12-26 14:37:51.507503+05:30	test.staff@firstgear.local	2
ec8cbb8d-694d-4f86-b718-3e4f31358659	ENR-2026-0037	00e36a75-7faa-409c-9ec1-270873b80cc8	Aarav Kadam	9860000037	CAR_LICENCE	Car Learner + Licence Course	CAR	20	45	4	t	t	3000.00	450.00	10500.00	0.00	10500.00	2026.1	enrolment-pdfs/96c0f932-97b1-4ed0-807f-c24b30515a7a.pdf	signatures/55ea8f47-3a76-42f1-a99d-37d46926920f.png	Aarav Kadam	2026-12-26 14:37:51.627884+05:30	127.0.0.1	\N	\N	2026-12-26 14:37:51.627884+05:30	ACTIVE	2026-12-26 14:37:51.627884+05:30	\N	\N	2026-12-26 14:37:51.608877+05:30	2026-12-26 14:37:51.639297+05:30	test.staff@firstgear.local	2
0f2f543d-88b9-49bf-a7a6-be6f5eae6d94	ENR-2026-0038	d6c6c5e7-e5e0-4aa6-bdbc-d9c6ce8d06b6	Pooja Pawar	9860000038	CAR_LICENCE	Car Learner + Licence Course	CAR	20	45	4	t	t	3000.00	450.00	10500.00	0.00	10500.00	2026.1	enrolment-pdfs/bc6a9002-08f7-429b-b91d-770f7dc3ef64.pdf	signatures/a8b26423-959a-4e34-b20f-e39b3850dac0.png	Pooja Pawar	2026-12-26 14:37:51.768231+05:30	127.0.0.1	\N	\N	2026-12-26 14:37:51.768231+05:30	ACTIVE	2026-12-26 14:37:51.768231+05:30	\N	\N	2026-12-26 14:37:51.73014+05:30	2026-12-26 14:37:51.78012+05:30	test.staff@firstgear.local	2
f509a2e0-1168-4af6-aae8-605d0e31804f	ENR-2026-0053	b76ada6c-13be-41b7-a479-618ae5669367	Tanvi Deshmukh	9860000053	CAR_LEARNER	Car Learner Course	CAR	20	45	4	f	f	0.00	450.00	7500.00	0.00	7500.00	2026.1	enrolment-pdfs/7ec2ff9b-7831-4747-a12b-3c4655b32e04.pdf	signatures/3c88fb53-a5cf-493d-819e-83a73a2812ac.png	Tanvi Deshmukh	2026-12-26 14:38:50.524833+05:30	127.0.0.1	\N	\N	2026-12-26 14:38:50.524833+05:30	ACTIVE	2026-12-26 14:38:50.524833+05:30	\N	\N	2026-12-26 14:38:50.502055+05:30	2026-12-26 14:38:50.537313+05:30	test.staff@firstgear.local	2
7317ef65-6051-407d-8d2d-a5f0bd29bc76	ENR-2026-0039	8bed5975-9db8-419d-af17-e6f29767721e	Sakshi Kulkarni	9860000039	REFRESHER	Refresher Driving Lessons	CAR	5	60	0	f	f	0.00	700.00	3500.00	0.00	3500.00	2026.1	enrolment-pdfs/41ea3652-ecd9-442f-8521-a9a9f80c8780.pdf	signatures/c5245fe0-0ad1-425b-8221-5f1237985472.png	Sakshi Kulkarni	2026-12-26 14:37:51.981118+05:30	127.0.0.1	\N	\N	2026-12-26 14:37:51.981118+05:30	ACTIVE	2026-12-26 14:37:51.981118+05:30	\N	\N	2026-12-26 14:37:51.966077+05:30	2026-12-26 14:37:51.994372+05:30	test.staff@firstgear.local	2
fd5eac84-e72d-44f5-b84e-4e56c1e81b98	ENR-2026-0042	11f7d9c8-44ee-45fd-8a36-a566266865dd	Yash Sawant	9860000042	CAR_LEARNER	Car Learner Course	CAR	20	45	4	f	f	0.00	450.00	7500.00	500.00	7000.00	2026.1	enrolment-pdfs/6a0eb043-f4a6-4995-81f3-63591ebaac74.pdf	signatures/7ab1e766-4365-4e90-b9a3-f67166d31ca9.png	Yash Sawant	2026-12-26 14:37:52.411592+05:30	127.0.0.1	\N	\N	2026-12-26 14:37:52.411592+05:30	ACTIVE	2026-12-26 14:37:52.411592+05:30	\N	\N	2026-12-26 14:37:52.393704+05:30	2026-12-26 14:37:52.419638+05:30	test.staff@firstgear.local	2
4dab93cb-9a76-4cb1-a526-3d526d64955e	ENR-2026-0043	425f1751-a1d1-4134-a6d1-6f6009f17766	Diya Kale	9860000043	CAR_LEARNER	Car Learner Course	CAR	20	45	4	f	f	0.00	450.00	7500.00	0.00	7500.00	2026.1	enrolment-pdfs/3e530614-5552-4d21-9008-3dd47d94bd23.pdf	signatures/8135492f-f14d-49e5-ad2c-898ca4758296.png	Diya Kale	2026-12-26 14:37:52.530762+05:30	127.0.0.1	\N	\N	2026-12-26 14:37:52.530762+05:30	ACTIVE	2026-12-26 14:37:52.530762+05:30	\N	\N	2026-12-26 14:37:52.515572+05:30	2026-12-26 14:37:52.543709+05:30	test.staff@firstgear.local	2
822fd3d7-c79b-4b7d-ae90-a69e9f9fe60d	ENR-2026-0044	ec5a2f1a-c4e2-4c52-b495-b39198bb1c1e	Pooja Patil	9860000044	CAR_LEARNER	Car Learner Course	CAR	20	45	4	f	f	0.00	450.00	7500.00	0.00	7500.00	2026.1	enrolment-pdfs/d7bca94d-f1af-4221-84cd-14d4f1e33ffc.pdf	signatures/d07529f2-7675-4598-acb9-10963c6dbd77.png	Pooja Patil	2026-12-26 14:37:52.684161+05:30	127.0.0.1	\N	\N	2026-12-26 14:37:52.684161+05:30	ACTIVE	2026-12-26 14:37:52.684161+05:30	\N	\N	2026-12-26 14:37:52.669013+05:30	2026-12-26 14:37:52.696775+05:30	test.staff@firstgear.local	2
9febe144-fd43-4c37-b5b5-3480947a4808	ENR-2026-0047	f5a8d68e-3a70-44e5-85a9-d9eddef4c85a	Ananya Gaikwad	9860000047	CAR_LICENCE	Car Learner + Licence Course	CAR	20	45	4	t	t	3000.00	450.00	10500.00	0.00	10500.00	2026.1	enrolment-pdfs/b6a2b531-79af-4725-aabe-5544bcd79417.pdf	signatures/182e6ad5-4481-45d5-8635-cfc72a410c81.png	Ananya Gaikwad	2026-12-26 14:37:53.152921+05:30	127.0.0.1	\N	\N	2026-12-26 14:37:53.152921+05:30	ACTIVE	2026-12-26 14:37:53.152921+05:30	\N	\N	2026-12-26 14:37:53.121176+05:30	2026-12-26 14:37:53.152921+05:30	test.staff@firstgear.local	2
957a2031-eb10-49b6-bbb6-b69aab94976a	ENR-2026-0048	94124aa8-8a77-4307-ac76-2037f91acca4	Yash Gokhale	9860000048	CAR_LICENCE	Car Learner + Licence Course	CAR	20	45	4	t	t	3000.00	450.00	10500.00	0.00	10500.00	2026.1	enrolment-pdfs/17a09984-06f2-4a32-86dd-11acae7d097b.pdf	signatures/37ffe655-36cc-404b-9ac1-31c181f66f5c.png	Yash Gokhale	2026-12-26 14:37:53.2907+05:30	127.0.0.1	\N	\N	2026-12-26 14:37:53.2907+05:30	ACTIVE	2026-12-26 14:37:53.2907+05:30	\N	\N	2026-12-26 14:37:53.251238+05:30	2026-12-26 14:37:53.299061+05:30	test.staff@firstgear.local	2
4e6f5630-b423-487b-ae4f-0c4bac70df23	ENR-2026-0040	3784f7f8-5cb2-4d74-940b-f9768e5e7172	Atharva Sawant	9860000040	TWO_WHEELER	Two Wheeler Course	SCOOTER	10	30	0	f	f	0.00	450.00	3500.00	0.00	3500.00	2026.1	enrolment-pdfs/5a4eaae7-f745-4bd4-abcd-f30cd74c9753.pdf	signatures/56a543d8-b885-4492-b0c7-0f70777f43fb.png	Atharva Sawant	2026-12-26 14:37:52.108133+05:30	127.0.0.1	\N	\N	2026-12-26 14:37:52.108133+05:30	ACTIVE	2026-12-26 14:37:52.108133+05:30	\N	\N	2026-12-26 14:37:52.076558+05:30	2026-12-26 14:37:52.119508+05:30	test.staff@firstgear.local	2
cd5973ab-d32e-48e4-86a8-f49eac81500f	ENR-2026-0056	eae1e5b5-04a9-4e46-853b-e707a9c7243c	Aniket Deshmukh	9860000056	CAR_LICENCE	Car Learner + Licence Course	CAR	20	45	4	t	t	3000.00	450.00	10500.00	500.00	10000.00	2026.1	enrolment-pdfs/073a8a38-ba37-49e8-84db-712957d4f6e0.pdf	signatures/09d7d82d-df7b-44cb-8c4e-d14942493fc3.png	Aniket Deshmukh	2026-12-26 14:38:51.648624+05:30	127.0.0.1	\N	\N	2026-12-26 14:38:51.648624+05:30	ACTIVE	2026-12-26 14:38:51.648624+05:30	\N	\N	2026-12-26 14:38:51.619423+05:30	2026-12-26 14:38:51.658136+05:30	test.staff@firstgear.local	2
7f8e8d3e-67bc-47fb-ac6d-22b70bf514e5	ENR-2026-0045	fe801d30-ddb5-45e0-a748-2445a92496dc	Sakshi Patil	9860000045	CAR_LICENCE	Car Learner + Licence Course	CAR	20	45	4	t	t	3000.00	450.00	10500.00	0.00	10500.00	2026.1	enrolment-pdfs/b71a4088-09b5-40f1-94dd-87fa19a56298.pdf	signatures/ebd0a131-1163-40a9-b645-c304e8eef323.png	Sakshi Patil	2026-12-26 14:37:52.849905+05:30	127.0.0.1	\N	\N	2026-12-26 14:37:52.849905+05:30	ACTIVE	2026-12-26 14:37:52.849905+05:30	\N	\N	2026-12-26 14:37:52.794849+05:30	2026-12-26 14:37:52.849905+05:30	test.staff@firstgear.local	2
5bc4b03f-4f4a-4f5e-a3ee-62a3042463b6	ENR-2026-0041	082a4b00-7318-4626-b0dc-02cd8dfb2afd	Karan Sawant	9860000041	TWO_WHEELER	Two Wheeler Course	SCOOTER	10	30	0	f	f	0.00	450.00	3500.00	0.00	3500.00	2026.1	enrolment-pdfs/b6deebaf-3126-4f88-9cc4-5a0ea4cc056f.pdf	signatures/5659ecd7-f6ce-4f45-8112-82523d3fb1b1.png	Karan Sawant	2026-12-26 14:37:52.293864+05:30	127.0.0.1	\N	\N	2026-12-26 14:37:52.293864+05:30	ACTIVE	2026-12-26 14:37:52.293864+05:30	\N	\N	2026-12-26 14:37:52.272281+05:30	2026-12-26 14:37:52.30442+05:30	test.staff@firstgear.local	2
6303adf4-8b8c-4bcf-a990-27fffaece477	ENR-2026-0046	1d9350b8-1736-43c6-9c4c-8c46c9929adc	Pranav Kale	9860000046	CAR_LICENCE	Car Learner + Licence Course	CAR	20	45	4	t	t	3000.00	450.00	10500.00	0.00	10500.00	2026.1	enrolment-pdfs/19641d90-46d9-4f25-a249-2974dc09f017.pdf	signatures/967bd553-e38e-40ef-8a4c-6c14d32883ec.png	Pranav Kale	2026-12-26 14:37:52.998749+05:30	127.0.0.1	\N	\N	2026-12-26 14:37:52.998749+05:30	ACTIVE	2026-12-26 14:37:52.998749+05:30	\N	\N	2026-12-26 14:37:52.94826+05:30	2026-12-26 14:37:53.01175+05:30	test.staff@firstgear.local	2
\.


--
-- Data for Name: government_fee; Type: TABLE DATA; Schema: learner; Owner: -
--

COPY learner.government_fee (id, licence_case_id, learner_id, description, amount, paid_on, request_key, source_ref, created_at, updated_at, created_by_email, version) FROM stdin;
9a7d3efb-a7e3-4b0f-bd50-3c9fad93c308	b0b7f9af-781d-4328-aa21-753c9267277f	c1c031dc-1761-434e-b8bf-2d733ff64bc1	RTO Learner & Driving Test Fee	500.00	2026-11-21	demo-local-govfee-0	GOV_FEE:b0b7f9af-781d-4328-aa21-753c9267277f:9283239f-5e35-4588-881c-d7d77e918eda	2026-12-26 14:25:41.019371+05:30	2026-12-26 14:25:41.019371+05:30	test.staff@firstgear.local	0
775346f9-125b-4079-a802-4f65e86edf25	69025863-e40b-4e54-ad24-b4ecd4bbdfcd	97e46b81-7b94-4abc-9f42-efa8aae78e30	RTO Learner & Driving Test Fee	500.00	2026-11-19	demo-local-govfee-2	GOV_FEE:69025863-e40b-4e54-ad24-b4ecd4bbdfcd:f517dc23-e6b6-4f31-9644-7cc2e5ade235	2026-12-26 14:25:42.040075+05:30	2026-12-26 14:25:42.040075+05:30	test.staff@firstgear.local	0
2261d0dd-86b6-4b20-8900-dc948efc9797	dca16698-6515-458f-8e4a-ae56d593c430	5273cc8b-2658-4f8c-a7f3-ec80a1476866	RTO Learner & Driving Test Fee	500.00	2026-11-17	demo-local-govfee-4	GOV_FEE:dca16698-6515-458f-8e4a-ae56d593c430:17149153-4a29-44a1-a45d-e0dfac4d2791	2026-12-26 14:25:42.928559+05:30	2026-12-26 14:25:42.928559+05:30	test.staff@firstgear.local	0
6d259a54-d9a2-41b4-9ede-2560f9d622d0	fc7920e9-2a4b-405c-bcbe-3ea446fcd141	22321a97-db3c-4f4b-b900-662a97353116	RTO Learner & Driving Test Fee	500.00	2026-11-15	demo-local-govfee-6	GOV_FEE:fc7920e9-2a4b-405c-bcbe-3ea446fcd141:5e265d3d-c6d7-4904-b609-3bd9d7d3518f	2026-12-26 14:25:43.86169+05:30	2026-12-26 14:25:43.86169+05:30	test.staff@firstgear.local	0
f3aa5e87-daa6-42e5-af98-348a1def2d35	e25d3ca4-e6d2-4d47-b88a-eb9e871e0e29	4f9022cd-751f-41c4-a967-67a3ebc4dec8	RTO Learner & Driving Test Fee	500.00	2026-11-13	demo-local-govfee-8	GOV_FEE:e25d3ca4-e6d2-4d47-b88a-eb9e871e0e29:56060bc6-38ab-4837-b5f5-04b2e1448ce5	2026-12-26 14:25:44.688616+05:30	2026-12-26 14:25:44.688616+05:30	test.staff@firstgear.local	0
\.


--
-- Data for Name: learner; Type: TABLE DATA; Schema: learner; Owner: -
--

COPY learner.learner (id, learner_no, enquiry_id, auth_user_id, full_name, phone, email, date_of_birth, gender, address, pickup_required, pickup_address, pickup_area, pickup_lat, pickup_lng, wants_woman_instructor, parent_name, parent_phone, parent_email, parent_can_view, photo_path, status, current_enrolment_id, current_course_code, current_course_name, lessons_total, lessons_used, lessons_remaining, fee_due, licence_stage, ll_expires_on, documents_complete, created_at, updated_at, created_by_email, version, has_learner_licence, preferred_days, preferred_time_from, preferred_time_to) FROM stdin;
22321a97-db3c-4f4b-b900-662a97353116	LRN-2026-0007	c70d677d-ec68-4e76-a5bf-f2d48c9ddb50	\N	Meera Shinde	9860000006	learner.local.6@demo.firstgear.test	2000-10-27	FEMALE	ITI Road, Aundh, Pune 411007	t	ITI Road, Aundh, Pune 411007	Aundh	\N	\N	t	Parent of Meera Shinde	9850000006	parent.local.6@demo.firstgear.test	t	learner-docs/3bee58d4-74c7-438f-acc4-35802bab7a22.png	ACTIVE	41b90c2a-a8bf-4bd6-9369-2ae1ef05060c	CAR_LICENCE	Car Learner + Licence Course	20	0	20	5750.00	DL_TEST_BOOKED	2027-05-15	t	2026-12-26 14:25:43.442998+05:30	2026-12-26 14:25:43.911186+05:30	test.staff@firstgear.local	10	t	{MON,WED,FRI}	06:30:00	08:30:00
50f9c819-606d-4f8c-8614-631b8b808ec9	LRN-2026-0008	6a417244-434c-4e5a-88ef-9cc4139a8e26	\N	Dev Naik	9860000007	learner.local.7@demo.firstgear.test	1999-10-17	MALE	North Main Road, Koregaon Park, Pune 411001	t	North Main Road, Koregaon Park, Pune 411001	Koregaon Park	\N	\N	f	Parent of Dev Naik	9850000007	parent.local.7@demo.firstgear.test	f	learner-docs/75d3bb18-3fce-4c96-af49-11a963648fda.png	ACTIVE	02b271b2-268a-4ab5-8999-3796c6b201cb	CAR_LICENCE	Car Learner + Licence Course	20	0	20	5000.00	DL_TEST_BOOKED	2027-05-14	t	2026-12-26 14:25:43.950671+05:30	2026-12-26 14:25:44.340668+05:30	test.staff@firstgear.local	9	f	{TUE,THU,SAT}	09:00:00	11:00:00
b409f85a-e268-4ce2-ba4b-4306ce97304a	LRN-2026-0011	6c78d017-3304-4816-8b5e-561b5859d14d	\N	Rhea More	9860000010	learner.local.10@demo.firstgear.test	1996-09-14	FEMALE	Paud Road, Kothrud, Pune 411038	f	\N	\N	\N	\N	t	Parent of Rhea More	9850000010	parent.local.10@demo.firstgear.test	t	learner-docs/ff785080-6c4f-4cbf-8040-152c732957fa.png	ACTIVE	46c3ee70-5ac4-47b1-8c93-5a8d937fe1fc	TWO_WHEELER	Two Wheeler Course	10	0	10	0.00	LL_TEST_BOOKED	\N	t	2026-12-26 14:25:45.002046+05:30	2026-12-26 14:25:45.342428+05:30	test.staff@firstgear.local	8	f	{MON,WED,FRI}	09:00:00	11:00:00
4f9022cd-751f-41c4-a967-67a3ebc4dec8	LRN-2026-0009	df8ce916-1384-438c-b40b-6bc43a1c1b89	\N	Pooja Rane	9860000008	learner.local.8@demo.firstgear.test	1998-10-06	FEMALE	JM Road, Shivajinagar, Pune 411005	t	JM Road, Shivajinagar, Pune 411005	Shivajinagar	\N	\N	t	Parent of Pooja Rane	9850000008	parent.local.8@demo.firstgear.test	t	learner-docs/f1736fb2-65c7-4233-b088-02e1031a528c.png	ACTIVE	56af2e05-8883-4551-aba1-94d38dc94022	CAR_LICENCE	Car Learner + Licence Course	20	0	20	11000.00	DL_TEST_BOOKED	2027-05-13	t	2026-12-26 14:25:44.375913+05:30	2026-12-26 14:25:44.726731+05:30	test.staff@firstgear.local	9	f	{MON,WED,FRI}	09:00:00	11:00:00
dd6a5a71-7315-4437-9e56-dba6d9ef0639	LRN-2026-0010	49efdc07-68cc-40de-83eb-8f862c061a96	\N	Karan Chavan	9860000009	learner.local.9@demo.firstgear.test	1997-09-25	MALE	Satara Road, Swargate, Pune 411037	f	\N	\N	\N	\N	f	Parent of Karan Chavan	9850000009	parent.local.9@demo.firstgear.test	f	learner-docs/0bea14dd-d480-4bcf-8b8f-e31505c266d4.png	ACTIVE	3606f0d2-427e-43c7-95a4-ce4b41448e7a	REFRESHER	Refresher Driving Lessons	5	0	5	3500.00	\N	\N	f	2026-12-26 14:25:44.749388+05:30	2026-12-26 14:25:44.946072+05:30	test.staff@firstgear.local	3	t	{TUE,THU,SAT}	06:30:00	08:30:00
c31ddb77-15d4-46d9-9b50-e57fbf1a7e88	LRN-2026-0012	80db7c66-c1d4-4406-a7c3-4dbb371d8c5b	\N	Nikhil Kulkarni	9860000011	learner.local.11@demo.firstgear.test	1995-09-04	MALE	Baner-Pashan Link Road, Baner, Pune 411045	f	\N	\N	\N	\N	f	Parent of Nikhil Kulkarni	9850000011	parent.local.11@demo.firstgear.test	f	learner-docs/4524b522-cff3-43c1-ba0d-a32286167b5e.png	ACTIVE	bf7357d4-ab1f-419a-b6f1-332071aca1ff	TWO_WHEELER	Two Wheeler Course	10	0	10	0.00	LL_TEST_BOOKED	\N	t	2026-12-26 14:25:45.363266+05:30	2026-12-26 14:25:45.660851+05:30	test.staff@firstgear.local	8	f	{TUE,THU,SAT}	09:00:00	11:00:00
3e4637da-29fc-49f2-9e4f-09a855481c96	LRN-2026-0013	d57d16a1-06ea-4c9e-8a97-21d0bf9c0640	\N	Sakshi Gokhale	9860000012	learner.local.12@demo.firstgear.test	1994-08-24	FEMALE	Datta Mandir Road, Wakad, Pune 411057	t	Datta Mandir Road, Wakad, Pune 411057	Wakad	\N	\N	t	\N	\N	\N	f	\N	ACTIVE	\N	CAR_LEARNER	Car Learner Course	0	0	0	0.00	\N	\N	f	2026-12-26 14:25:45.680687+05:30	2026-12-26 14:25:45.680687+05:30	test.staff@firstgear.local	0	t	{MON,WED,FRI}	06:30:00	08:30:00
c1c031dc-1761-434e-b8bf-2d733ff64bc1	LRN-2026-0001	8d740bd9-f70d-44bc-bbbd-50c6db7aafed	e7eb4ba2-b864-4014-abe8-7285aff45e21	Aarohi Patil	9860000000	test.learner@firstgear.local	2006-12-31	FEMALE	Paud Road, Kothrud, Pune 411038	f	\N	\N	\N	\N	t	Parent of Aarohi Patil	9850000000	parent.local.0@demo.firstgear.test	t	learner-docs/02eb60ff-a20b-4e65-ab9d-f4c57d2af881.png	ACTIVE	39d28575-6c93-4d87-aee0-c6ad3b02416a	TWO_WHEELER	Two Wheeler Course	10	0	10	500.00	PASSED	2027-05-21	t	2026-12-26 14:25:40.014214+05:30	2026-12-26 14:26:55.172201+05:30	test.staff@firstgear.local	12	t	{MON,WED,FRI}	06:30:00	08:30:00
5984d517-ee21-4247-ade2-3c40d084880c	LRN-2026-0004	1561adf6-7f3e-4529-aab6-687322bfc01e	\N	Ameya Bhosale	9860000003	learner.local.3@demo.firstgear.test	2003-11-29	MALE	Symbiosis Road, Viman Nagar, Pune 411014	t	Symbiosis Road, Viman Nagar, Pune 411014	Viman Nagar	\N	\N	f	Parent of Ameya Bhosale	9850000003	parent.local.3@demo.firstgear.test	f	learner-docs/e0a4ace6-2368-4115-b253-9cec57934521.png	ACTIVE	da4da793-6c99-4d0d-911c-df4a305c3e90	CAR_LEARNER	Car Learner Course	20	0	20	0.00	PASSED	2027-05-18	t	2026-12-26 14:25:42.08268+05:30	2026-12-26 14:26:55.261081+05:30	test.staff@firstgear.local	10	f	{TUE,THU,SAT}	06:30:00	08:30:00
5273cc8b-2658-4f8c-a7f3-ec80a1476866	LRN-2026-0005	119f2fc5-3124-4e13-be68-e13d2cb71b4f	\N	Isha Jadhav	9860000004	learner.local.4@demo.firstgear.test	2002-11-18	FEMALE	Magarpatta City Road, Hadapsar, Pune 411028	t	Magarpatta City Road, Hadapsar, Pune 411028	Hadapsar	\N	\N	t	Parent of Isha Jadhav	9850000004	parent.local.4@demo.firstgear.test	t	learner-docs/91a176ca-7dba-4f66-ad1a-5307d56e7c27.png	ACTIVE	cb58e87f-04b3-43e9-a293-039b57fd97ca	CAR_LEARNER	Car Learner Course	20	0	20	500.00	RETEST_NEEDED	2027-05-17	t	2026-12-26 14:25:42.522787+05:30	2026-12-26 14:26:55.271136+05:30	test.staff@firstgear.local	11	f	{MON,WED,FRI}	09:00:00	11:00:00
c32189b3-8887-44f3-a66f-65ab68a79422	LRN-2026-0006	db0b6426-c06d-46ae-8bb2-781f4a5eb9e1	\N	Arjun Thorat	9860000005	learner.local.5@demo.firstgear.test	2001-11-07	MALE	FC Road, Deccan Gymkhana, Pune 411004	t	FC Road, Deccan Gymkhana, Pune 411004	Deccan	\N	\N	f	Parent of Arjun Thorat	9850000005	parent.local.5@demo.firstgear.test	f	learner-docs/32249625-deac-4785-8442-b1a03fb77730.png	ACTIVE	fd2c45a9-71e7-4db2-9267-a31b14720030	CAR_LICENCE	Car Learner + Licence Course	20	0	20	5250.00	PASSED	2027-05-16	t	2026-12-26 14:25:42.990146+05:30	2026-12-26 14:26:55.291741+05:30	test.staff@firstgear.local	10	f	{TUE,THU,SAT}	09:00:00	11:00:00
97e46b81-7b94-4abc-9f42-efa8aae78e30	LRN-2026-0003	b8d53928-173b-44ef-bc2b-67386adad5c6	\N	Aditi Sawant	9860000002	learner.local.2@demo.firstgear.test	2004-12-09	FEMALE	Datta Mandir Road, Wakad, Pune 411057	t	Datta Mandir Road, Wakad, Pune 411057	Wakad	\N	\N	t	Parent of Aditi Sawant	9850000002	parent.local.2@demo.firstgear.test	t	learner-docs/a3636feb-d68f-411b-a24c-55b9ebd6aaf4.png	ACTIVE	7bfefb55-4c82-4236-aeaa-4ca1acec1dd3	CAR_LEARNER	Car Learner Course	20	0	20	500.00	DL_ISSUED	2027-05-19	t	2026-12-26 14:25:41.663334+05:30	2026-12-26 14:34:51.723072+05:30	test.staff@firstgear.local	12	f	{MON,WED,FRI}	09:00:00	11:00:00
d3423994-4904-424f-aeec-06b9c2e47414	LRN-2026-0002	e316c109-1e43-4916-aa85-396bbbd23b1a	\N	Aditya Pawar	9860000001	learner.local.1@demo.firstgear.test	2005-12-20	MALE	Baner-Pashan Link Road, Baner, Pune 411045	f	\N	\N	\N	\N	f	Parent of Aditya Pawar	9850000001	parent.local.1@demo.firstgear.test	f	learner-docs/4cf65c15-7c6a-4ca5-9b91-aa5aa62a9e6d.png	ACTIVE	d07fce93-b84b-477d-882a-faf4df0780af	TWO_WHEELER	Two Wheeler Course	10	0	10	0.00	DL_ISSUED	2027-05-20	t	2026-12-26 14:25:41.112877+05:30	2026-12-26 14:34:51.74215+05:30	test.staff@firstgear.local	11	f	{TUE,THU,SAT}	09:00:00	11:00:00
a0b1c28e-55fb-4f80-a14a-a0c8cfed8cdf	LRN-2026-0019	1edde284-4435-45ed-b6c1-82fd82c73e72	\N	Gauri Kale	9860000018	learner.local.18@demo.firstgear.test	1988-06-20	FEMALE	JM Road, Shivajinagar, Pune 411005	t	JM Road, Shivajinagar, Pune 411005	Shivajinagar	\N	\N	t	\N	\N	\N	f	learner-docs/22b8b200-dea9-449d-8771-336c14a203a1.png	ACTIVE	6c70e9cb-13b1-4290-afd2-ff54159f5860	CAR_LICENCE	Car Learner + Licence Course	20	0	20	0.00	LL_EXPIRED	2026-11-10	t	2026-12-26 14:34:03.136413+05:30	2026-12-26 14:36:51.642693+05:30	test.staff@firstgear.local	10	t	{MON,WED,FRI}	06:30:00	08:30:00
add2e817-2288-4cf4-9c5b-81554be9c398	LRN-2026-0022	83b99ab7-d30c-46a6-a3cb-6c547984a5a2	\N	Tejas Pawar	9860000021	learner.local.21@demo.firstgear.test	1985-05-19	MALE	Baner-Pashan Link Road, Baner, Pune 411045	f	\N	\N	\N	\N	f	\N	\N	\N	f	\N	ACTIVE	\N	TWO_WHEELER	Two Wheeler Course	0	0	0	0.00	DOCS_PENDING	\N	f	2026-12-26 14:34:03.648642+05:30	2026-12-26 14:34:03.658318+05:30	test.staff@firstgear.local	1	f	{TUE,THU,SAT}	06:30:00	08:30:00
5da934d3-dc08-4791-98e3-247822471643	LRN-2026-0014	194e9f9e-4974-47ff-8969-07f60f8fab53	\N	Pranav Gaikwad	9860000013	learner.local.13@demo.firstgear.test	1993-08-13	MALE	Symbiosis Road, Viman Nagar, Pune 411014	t	Symbiosis Road, Viman Nagar, Pune 411014	Viman Nagar	\N	\N	f	\N	\N	\N	f	learner-docs/922585ce-7252-4b74-8140-29264ca54afa.png	ACTIVE	843c6daa-b10a-41b3-b4c1-c355ad4fa0fa	CAR_LEARNER	Car Learner Course	20	0	20	7500.00	DOCS_COLLECTED	\N	t	2026-12-26 14:34:01.949733+05:30	2026-12-26 14:35:39.01786+05:30	test.staff@firstgear.local	5	f	{TUE,THU,SAT}	09:00:00	11:00:00
da671fe5-d37f-4786-a09a-b5b777ee5686	LRN-2026-0015	3f83ca10-013f-4802-af27-e93c00da9d13	\N	Sneha Deshmukh	9860000014	learner.local.14@demo.firstgear.test	1992-08-02	FEMALE	Magarpatta City Road, Hadapsar, Pune 411028	t	Magarpatta City Road, Hadapsar, Pune 411028	Hadapsar	\N	\N	t	\N	\N	\N	f	learner-docs/7f50103b-180e-4d3b-bb05-f969e6667cc2.png	ACTIVE	f0733e95-032d-4d83-bcea-f0a5a58df08d	CAR_LEARNER	Car Learner Course	20	0	20	0.00	DOCS_COLLECTED	\N	t	2026-12-26 14:34:02.218338+05:30	2026-12-26 14:36:51.765746+05:30	test.staff@firstgear.local	6	f	{MON,WED,FRI}	09:00:00	11:00:00
2a7d1c09-fe78-45ac-b6ed-b7a940f30461	LRN-2026-0023	81ea2df4-f52c-46bc-ad13-cce3d5cebe30	\N	Aditi Sawant	9860000022	learner.local.22@demo.firstgear.test	2006-05-03	FEMALE	Datta Mandir Road, Wakad, Pune 411057	t	Datta Mandir Road, Wakad, Pune 411057	Wakad	\N	\N	t	\N	\N	\N	f	\N	ACTIVE	\N	CAR_LEARNER	Car Learner Course	0	0	0	0.00	DOCS_PENDING	\N	f	2026-12-26 14:34:03.700166+05:30	2026-12-26 14:34:03.719623+05:30	test.staff@firstgear.local	1	f	{MON,WED,FRI}	09:00:00	11:00:00
b68e3c67-869d-411f-a28b-5909ce60fff4	LRN-2026-0021	edf3d57e-7588-4559-9e90-3b7a7b978657	\N	Aarohi Patil	9860000020	learner.local.20@demo.firstgear.test	1986-05-30	FEMALE	Paud Road, Kothrud, Pune 411038	f	\N	\N	\N	\N	t	\N	\N	\N	f	\N	ACTIVE	d5b5ef7a-e83b-42a0-8e6c-646604d8106a	TWO_WHEELER	Two Wheeler Course	10	0	10	3500.00	DOCS_PENDING	\N	f	2026-12-26 14:34:03.558637+05:30	2026-12-26 14:35:39.460336+05:30	test.staff@firstgear.local	3	f	{MON,WED,FRI}	09:00:00	11:00:00
eb01a985-386c-43ce-8179-9a4373887d89	LRN-2026-0018	1d571911-41ad-4686-ab09-e03599e6b5f4	\N	Sahil Joshi	9860000017	learner.local.17@demo.firstgear.test	1989-07-01	MALE	North Main Road, Koregaon Park, Pune 411001	t	North Main Road, Koregaon Park, Pune 411001	Koregaon Park	\N	\N	f	\N	\N	\N	f	learner-docs/bb29d646-5f95-4651-9fa7-c14dfaf18baf.png	ACTIVE	9c0c365c-0768-4d9b-8557-13fc1335aac5	CAR_LICENCE	Car Learner + Licence Course	20	0	20	2000.00	LL_ISSUED	2027-06-14	t	2026-12-26 14:34:02.921291+05:30	2026-12-26 14:36:51.670201+05:30	test.staff@firstgear.local	8	f	{TUE,THU,SAT}	09:00:00	11:00:00
739ee8b4-8a03-47ce-8128-a82123db8d9b	LRN-2026-0017	3ecb2d5e-9957-4408-9af4-74c0b6c5c341	\N	Vaishnavi Kadam	9860000016	learner.local.16@demo.firstgear.test	1990-07-12	FEMALE	ITI Road, Aundh, Pune 411007	t	ITI Road, Aundh, Pune 411007	Aundh	\N	\N	t	\N	\N	\N	f	learner-docs/6efbc210-2b54-4b98-9981-c99122029b5f.png	ACTIVE	685a6fdc-8141-4586-a897-5b1e04624696	CAR_LICENCE	Car Learner + Licence Course	20	0	20	5500.00	LL_APPLIED	\N	t	2026-12-26 14:34:02.724351+05:30	2026-12-26 14:36:51.688178+05:30	test.staff@firstgear.local	7	f	{MON,WED,FRI}	09:00:00	11:00:00
ecf3166f-aef0-4d02-bcf9-04a610b1f0bf	LRN-2026-0020	55406d7e-3cf4-4318-bf7d-3ec509ac372b	\N	Siddharth Salunkhe	9860000019	learner.local.19@demo.firstgear.test	1987-06-10	MALE	Satara Road, Swargate, Pune 411037	f	\N	\N	\N	\N	f	\N	\N	\N	f	learner-docs/0bb4c0ce-ad6d-44d1-b053-e8ab8d13c780.png	ACTIVE	0508b4f6-79f2-4279-81ba-2998e539b373	REFRESHER	Refresher Driving Lessons	5	0	5	500.00	\N	\N	f	2026-12-26 14:34:03.380735+05:30	2026-12-26 14:36:51.606169+05:30	test.staff@firstgear.local	5	t	{TUE,THU,SAT}	09:00:00	11:00:00
6b8b9a0d-9785-4981-9c74-da7b79e8676a	LRN-2026-0016	888d6598-dbbc-4956-9125-3c3e58c4bab3	\N	Rohan Apte	9860000015	learner.local.15@demo.firstgear.test	1991-07-23	MALE	FC Road, Deccan Gymkhana, Pune 411004	t	FC Road, Deccan Gymkhana, Pune 411004	Deccan	\N	\N	f	\N	\N	\N	f	learner-docs/443acb8e-2a9d-43e8-b2cf-e0a17a69417b.png	ACTIVE	26b71836-c48a-4bed-9fd5-30c3c4d8b398	CAR_LICENCE	Car Learner + Licence Course	20	0	20	0.00	LL_APPLIED	\N	t	2026-12-26 14:34:02.44124+05:30	2026-12-26 14:36:51.725045+05:30	test.staff@firstgear.local	7	f	{TUE,THU,SAT}	06:30:00	08:30:00
ca060d8b-bb20-4ab9-a727-a51cd7d7bf29	LRN-2026-0026	51bf141f-d7ee-4f9b-98fb-ac2fb57abcfe	\N	Pooja Kadam	9860000025	learner.pune.25@demo.firstgear.test	2003-04-01	FEMALE	FC Road, Deccan Gymkhana, Pune 411004	t	FC Road, Deccan Gymkhana, Pune 411004	Deccan	\N	\N	f	\N	\N	\N	f	learner-docs/866c5703-2c4f-43c2-a6d9-8e70210ee7e5.png	ACTIVE	e8ffa24f-7a21-4d11-a9d0-3efb0803f039	CAR_LICENCE	Car Learner + Licence Course	20	0	20	5250.00	DOCS_COLLECTED	\N	t	2026-12-26 14:37:48.493973+05:30	2026-12-26 14:37:48.85869+05:30	test.staff@firstgear.local	6	f	{TUE,THU,SAT}	09:00:00	11:00:00
230bf71d-21d6-4889-89c6-7a2338ccb7be	LRN-2026-0024	505a94b1-6084-44df-b506-4a09bc68d0cf	\N	Yash Bhosale	9860000023	learner.local.23@demo.firstgear.test	2005-04-22	MALE	Symbiosis Road, Viman Nagar, Pune 411014	t	Symbiosis Road, Viman Nagar, Pune 411014	Viman Nagar	\N	\N	f	\N	\N	\N	f	\N	ACTIVE	\N	CAR_LEARNER	Car Learner Course	0	0	0	0.00	DOCS_PENDING	\N	f	2026-12-26 14:34:03.768282+05:30	2026-12-26 14:34:03.779566+05:30	test.staff@firstgear.local	1	f	{TUE,THU,SAT}	09:00:00	11:00:00
68d1665c-b287-4a8a-a754-f66553372def	LRN-2026-0027	91a9e645-72b1-41c9-a95a-171f9dc11c00	\N	Yash More	9860000026	learner.pune.26@demo.firstgear.test	2002-03-21	MALE	ITI Road, Aundh, Pune 411007	t	ITI Road, Aundh, Pune 411007	Aundh	\N	\N	f	\N	\N	\N	f	learner-docs/54ddda06-8d89-470c-a330-943311f4dc12.png	ACTIVE	d7d9187c-a7b2-4275-bbd1-1595294d64ce	CAR_LICENCE	Car Learner + Licence Course	20	0	20	5250.00	DOCS_COLLECTED	\N	t	2026-12-26 14:37:48.879973+05:30	2026-12-26 14:37:49.246842+05:30	test.staff@firstgear.local	6	f	{MON,WED,FRI}	09:00:00	11:00:00
07ed7c59-05d1-42eb-9625-e7c25b647bf2	LRN-2026-0025	cc2c0298-6807-4004-a2fa-db7ff8f7aef8	\N	Isha Jadhav	9860000024	learner.local.24@demo.firstgear.test	2004-04-11	FEMALE	Magarpatta City Road, Hadapsar, Pune 411028	t	Magarpatta City Road, Hadapsar, Pune 411028	Hadapsar	\N	\N	t	\N	\N	\N	f	\N	ACTIVE	\N	CAR_LEARNER	Car Learner Course	0	0	0	0.00	CLOSED	\N	f	2026-12-26 14:34:03.810805+05:30	2026-12-26 14:34:51.644377+05:30	test.staff@firstgear.local	2	t	{MON,WED,FRI}	06:30:00	08:30:00
caac6568-38c7-4b32-9715-53dbbc282e51	LRN-2026-0030	358bd542-a996-4541-ba55-e69d0d893db0	\N	Saanvi Gaikwad	9860000029	learner.pune.29@demo.firstgear.test	1999-12-14	FEMALE	Satara Road, Swargate, Pune 411037	f	\N	\N	\N	\N	f	\N	\N	\N	f	learner-docs/9693d1d6-b941-4223-b617-d77447b5c069.png	ACTIVE	abaf555e-d364-4e6a-ae72-de877b42e626	REFRESHER	Refresher Driving Lessons	5	0	5	3500.00	\N	\N	f	2026-12-26 14:37:49.936843+05:30	2026-12-26 14:37:50.106813+05:30	test.staff@firstgear.local	3	t	{TUE,THU,SAT}	09:00:00	11:00:00
66d76045-d92a-4100-865c-07b5e03304be	LRN-2026-0028	6febbebe-3bfd-4bf9-b8dd-97e3633316cc	\N	Sahil More	9860000027	learner.pune.27@demo.firstgear.test	2001-03-10	MALE	North Main Road, Koregaon Park, Pune 411001	t	North Main Road, Koregaon Park, Pune 411001	Koregaon Park	\N	\N	f	\N	\N	\N	f	learner-docs/0d23f89d-9d41-4ed5-8a3c-d7fab9d80ffe.png	ACTIVE	d29af2b4-13cc-4fa4-90b8-fc320a0a4a95	CAR_LICENCE	Car Learner + Licence Course	20	0	20	5250.00	DOCS_COLLECTED	\N	t	2026-12-26 14:37:49.270703+05:30	2026-12-26 14:37:49.643556+05:30	test.staff@firstgear.local	6	f	{TUE,THU,SAT}	06:30:00	08:30:00
bce39c75-ba31-4f2d-8f7e-b6fae8bd4b3c	LRN-2026-0029	6ad3b8c3-d33f-468f-b5ec-a4397370af54	\N	Sahil Kulkarni	9860000028	learner.pune.28@demo.firstgear.test	2000-12-24	MALE	JM Road, Shivajinagar, Pune 411005	t	JM Road, Shivajinagar, Pune 411005	Shivajinagar	\N	\N	f	\N	\N	\N	f	learner-docs/5dd3602f-e835-4a9d-be4e-b7c1f69da80d.png	ACTIVE	244e0a82-a663-4f45-ac53-b77643ff8187	CAR_LICENCE	Car Learner + Licence Course	20	0	20	10000.00	DOCS_COLLECTED	\N	t	2026-12-26 14:37:49.682236+05:30	2026-12-26 14:37:49.879072+05:30	test.staff@firstgear.local	5	f	{MON,WED,FRI}	09:00:00	11:00:00
027805bf-ed9e-41e0-8895-0931412e2d2c	LRN-2026-0036	444ae56f-e102-49d6-ba50-eec6547c33a2	\N	Akshay Joshi	9860000035	learner.pune.35@demo.firstgear.test	1993-10-10	MALE	FC Road, Deccan Gymkhana, Pune 411004	t	FC Road, Deccan Gymkhana, Pune 411004	Deccan	\N	\N	f	\N	\N	\N	f	\N	ACTIVE	df551a8e-c83d-4e9a-8d4d-2ea0dea1e546	CAR_LICENCE	Car Learner + Licence Course	20	0	20	5000.00	DOCS_PENDING	\N	f	2026-12-26 14:37:51.354426+05:30	2026-12-26 14:37:51.452724+05:30	test.staff@firstgear.local	4	f	{TUE,THU,SAT}	09:00:00	11:00:00
ed0645ca-59be-4883-8c9c-5bff41bf3e15	LRN-2026-0032	30ba5ff8-e5fb-4de8-b205-7b2a77cdec33	\N	Ananya Rane	9860000031	learner.pune.31@demo.firstgear.test	1997-11-22	FEMALE	Baner-Pashan Link Road, Baner, Pune 411045	f	\N	\N	\N	\N	f	\N	\N	\N	f	learner-docs/89a05ca7-1e44-48b8-b5a4-235a4fd48219.png	ACTIVE	1f826619-e4f5-4835-b0c1-055781377c0d	TWO_WHEELER	Two Wheeler Course	10	0	10	0.00	LL_APPLIED	\N	t	2026-12-26 14:37:50.441497+05:30	2026-12-26 14:39:02.013162+05:30	test.staff@firstgear.local	7	f	{TUE,THU,SAT}	09:00:00	11:00:00
9ae016f4-4538-48c2-8a04-3e34bfcc2856	LRN-2026-0031	bd2dcfd7-0377-471c-98e7-9bf16cddb6b5	\N	Pranav Chavan	9860000030	learner.pune.30@demo.firstgear.test	1998-12-03	MALE	Paud Road, Kothrud, Pune 411038	f	\N	\N	\N	\N	f	\N	\N	\N	f	learner-docs/ce01c1ed-7049-4470-9ec3-6fe92bc020ba.png	ACTIVE	07750562-16ee-4b7d-bc66-fcef6719e45f	TWO_WHEELER	Two Wheeler Course	10	0	10	0.00	DOCS_COLLECTED	\N	t	2026-12-26 14:37:50.152436+05:30	2026-12-26 14:37:50.411151+05:30	test.staff@firstgear.local	6	t	{MON,WED,FRI}	06:30:00	08:30:00
65f1b5d3-77ba-4063-a41a-7b3bf5902a4b	LRN-2026-0037	f1300962-9353-4c8b-a7d8-3027e3244d85	\N	Nandini More	9860000036	learner.pune.36@demo.firstgear.test	1992-09-29	FEMALE	ITI Road, Aundh, Pune 411007	t	ITI Road, Aundh, Pune 411007	Aundh	\N	\N	t	\N	\N	\N	f	\N	ACTIVE	da62e760-7603-48d2-b420-79f061624a96	CAR_LICENCE	Car Learner + Licence Course	20	0	20	5250.00	DOCS_PENDING	\N	f	2026-12-26 14:37:51.465709+05:30	2026-12-26 14:37:51.578507+05:30	test.staff@firstgear.local	4	t	{MON,WED,FRI}	06:30:00	08:30:00
a27071b1-9699-4879-ac1a-d288f820800f	LRN-2026-0034	a6c3b0da-f9ba-42a4-b0ed-1c0300329776	\N	Shruti Sawant	9860000033	learner.pune.33@demo.firstgear.test	1995-11-01	FEMALE	Symbiosis Road, Viman Nagar, Pune 411014	t	Symbiosis Road, Viman Nagar, Pune 411014	Viman Nagar	\N	\N	f	\N	\N	\N	f	\N	ACTIVE	e7e3a426-3042-463b-921d-226bb07a36d8	CAR_LEARNER	Car Learner Course	20	0	20	0.00	DOCS_PENDING	\N	f	2026-12-26 14:37:51.079284+05:30	2026-12-26 14:37:51.184579+05:30	test.staff@firstgear.local	4	f	{TUE,THU,SAT}	06:30:00	08:30:00
d6c6c5e7-e5e0-4aa6-bdbc-d9c6ce8d06b6	LRN-2026-0039	a4fb5714-3d6a-4b8e-8a73-6cb24fd2ce5c	\N	Pooja Pawar	9860000038	learner.pune.38@demo.firstgear.test	1990-09-08	FEMALE	JM Road, Shivajinagar, Pune 411005	t	JM Road, Shivajinagar, Pune 411005	Shivajinagar	\N	\N	t	\N	\N	\N	f	\N	ACTIVE	0f2f543d-88b9-49bf-a7a6-be6f5eae6d94	CAR_LICENCE	Car Learner + Licence Course	20	0	20	10500.00	DOCS_PENDING	\N	f	2026-12-26 14:37:51.720835+05:30	2026-12-26 14:37:51.807541+05:30	test.staff@firstgear.local	3	f	{MON,WED,FRI}	09:00:00	11:00:00
661272ce-16a8-4d27-b6d6-e1b5a8b06b7b	LRN-2026-0035	e9d6eb4d-bd25-4dab-ba46-fe4b6822c055	\N	Nandini Rane	9860000034	learner.pune.34@demo.firstgear.test	1994-10-21	FEMALE	Magarpatta City Road, Hadapsar, Pune 411028	t	Magarpatta City Road, Hadapsar, Pune 411028	Hadapsar	\N	\N	t	\N	\N	\N	f	\N	ACTIVE	46ba731c-7153-46fb-94b4-355622b59d57	CAR_LEARNER	Car Learner Course	20	0	20	0.00	DOCS_PENDING	\N	f	2026-12-26 14:37:51.214992+05:30	2026-12-26 14:37:51.31989+05:30	test.staff@firstgear.local	4	f	{MON,WED,FRI}	09:00:00	11:00:00
ec5a2f1a-c4e2-4c52-b495-b39198bb1c1e	LRN-2026-0045	98ff1af4-8e5c-4d9e-b293-930671b0602d	\N	Pooja Patil	9860000044	learner.pune.44@demo.firstgear.test	2006-06-30	FEMALE	Magarpatta City Road, Hadapsar, Pune 411028	t	Magarpatta City Road, Hadapsar, Pune 411028	Hadapsar	\N	\N	t	\N	\N	\N	f	\N	ACTIVE	822fd3d7-c79b-4b7d-ae90-a69e9f9fe60d	CAR_LEARNER	Car Learner Course	20	0	20	0.00	DOCS_PENDING	\N	f	2026-12-26 14:37:52.64774+05:30	2026-12-26 14:37:52.742534+05:30	test.staff@firstgear.local	4	f	{MON,WED,FRI}	09:00:00	11:00:00
8bed5975-9db8-419d-af17-e6f29767721e	LRN-2026-0040	aa0a0c29-589d-4934-b601-dc088bc7abe6	\N	Sakshi Kulkarni	9860000039	learner.pune.39@demo.firstgear.test	1989-08-28	FEMALE	Satara Road, Swargate, Pune 411037	f	\N	\N	\N	\N	f	\N	\N	\N	f	learner-docs/82880c6a-9d6f-450b-9bd7-b3e81ea71ac1.png	ACTIVE	7317ef65-6051-407d-8d2d-a5f0bd29bc76	REFRESHER	Refresher Driving Lessons	5	0	5	3500.00	\N	\N	f	2026-12-26 14:37:51.848518+05:30	2026-12-26 14:37:52.008396+05:30	test.staff@firstgear.local	3	t	{TUE,THU,SAT}	06:30:00	08:30:00
082a4b00-7318-4626-b0dc-02cd8dfb2afd	LRN-2026-0042	38a227f9-9aaa-4eb5-b228-033f62325948	\N	Karan Sawant	9860000041	learner.pune.41@demo.firstgear.test	1987-08-07	MALE	Baner-Pashan Link Road, Baner, Pune 411045	f	\N	\N	\N	\N	f	\N	\N	\N	f	\N	ACTIVE	5bc4b03f-4f4a-4f5e-a3ee-62a3042463b6	TWO_WHEELER	Two Wheeler Course	10	0	10	0.00	DOCS_PENDING	\N	f	2026-12-26 14:37:52.237882+05:30	2026-12-26 14:37:52.363603+05:30	test.staff@firstgear.local	4	f	{TUE,THU,SAT}	09:00:00	11:00:00
425f1751-a1d1-4134-a6d1-6f6009f17766	LRN-2026-0044	a24681dc-0072-40f0-81de-f0ffeefe477b	\N	Diya Kale	9860000043	learner.pune.43@demo.firstgear.test	1985-07-16	FEMALE	Symbiosis Road, Viman Nagar, Pune 411014	t	Symbiosis Road, Viman Nagar, Pune 411014	Viman Nagar	\N	\N	f	\N	\N	\N	f	\N	ACTIVE	4dab93cb-9a76-4cb1-a526-3d526d64955e	CAR_LEARNER	Car Learner Course	20	0	20	0.00	DOCS_PENDING	\N	f	2026-12-26 14:37:52.506482+05:30	2026-12-26 14:37:52.607585+05:30	test.staff@firstgear.local	4	f	{TUE,THU,SAT}	09:00:00	11:00:00
1d9350b8-1736-43c6-9c4c-8c46c9929adc	LRN-2026-0047	8ea81326-5a62-4a87-8f44-55e567cd842f	\N	Pranav Kale	9860000046	learner.pune.46@demo.firstgear.test	2004-06-08	MALE	ITI Road, Aundh, Pune 411007	t	ITI Road, Aundh, Pune 411007	Aundh	\N	\N	f	\N	\N	\N	f	\N	ACTIVE	6303adf4-8b8c-4bcf-a990-27fffaece477	CAR_LICENCE	Car Learner + Licence Course	20	0	20	5250.00	DOCS_PENDING	\N	f	2026-12-26 14:37:52.934816+05:30	2026-12-26 14:37:53.0823+05:30	test.staff@firstgear.local	4	f	{MON,WED,FRI}	09:00:00	11:00:00
f5a8d68e-3a70-44e5-85a9-d9eddef4c85a	LRN-2026-0048	f6db0a2d-5782-4484-9767-5690ff690c73	\N	Ananya Gaikwad	9860000047	learner.pune.47@demo.firstgear.test	2003-05-29	FEMALE	North Main Road, Koregaon Park, Pune 411001	t	North Main Road, Koregaon Park, Pune 411001	Koregaon Park	\N	\N	f	\N	\N	\N	f	\N	ACTIVE	9febe144-fd43-4c37-b5b5-3480947a4808	CAR_LICENCE	Car Learner + Licence Course	20	0	20	5250.00	DOCS_PENDING	\N	f	2026-12-26 14:37:53.112608+05:30	2026-12-26 14:37:53.21341+05:30	test.staff@firstgear.local	4	f	{TUE,THU,SAT}	09:00:00	11:00:00
94124aa8-8a77-4307-ac76-2037f91acca4	LRN-2026-0049	4f123531-60a5-4c8c-bb06-34e4831f8dd9	\N	Yash Gokhale	9860000048	learner.pune.48@demo.firstgear.test	2002-05-18	MALE	JM Road, Shivajinagar, Pune 411005	t	JM Road, Shivajinagar, Pune 411005	Shivajinagar	\N	\N	f	\N	\N	\N	f	\N	ACTIVE	957a2031-eb10-49b6-bbb6-b69aab94976a	CAR_LICENCE	Car Learner + Licence Course	20	0	20	10500.00	DOCS_PENDING	\N	f	2026-12-26 14:37:53.218023+05:30	2026-12-26 14:37:53.315297+05:30	test.staff@firstgear.local	3	t	{MON,WED,FRI}	06:30:00	08:30:00
19bc9c59-bb06-4554-9fd8-3239d1b060ec	LRN-2026-0033	d98d6a62-5efd-4580-aa7b-cd460cd724da	\N	Tejas Bhosale	9860000032	learner.pune.32@demo.firstgear.test	1996-11-11	MALE	Datta Mandir Road, Wakad, Pune 411057	t	Datta Mandir Road, Wakad, Pune 411057	Wakad	\N	\N	f	\N	\N	\N	f	learner-docs/088ca688-e694-4ebe-8861-0c4816bf10a7.png	ACTIVE	34d2426a-6a78-406e-a7f2-20633bd0b13b	CAR_LEARNER	Car Learner Course	20	0	20	0.00	LL_APPLIED	\N	t	2026-12-26 14:37:50.81118+05:30	2026-12-26 14:39:01.999414+05:30	test.staff@firstgear.local	7	f	{MON,WED,FRI}	09:00:00	11:00:00
40284968-4e4a-4648-bef9-f23f0f360234	LRN-2026-0050	629169e2-bc28-4981-bd90-8d0f04898c1b	\N	Sneha Kale	9860000049	learner.pune.49@demo.firstgear.test	2001-05-07	FEMALE	Satara Road, Swargate, Pune 411037	f	\N	\N	\N	\N	f	\N	\N	\N	f	learner-docs/22344e3a-2ddf-401e-a5f6-28f56cbd21dc.png	ACTIVE	7b2acd3e-1ba3-455e-b1a7-32e3541c5094	REFRESHER	Refresher Driving Lessons	5	0	5	3500.00	\N	\N	f	2026-12-26 14:37:53.350187+05:30	2026-12-26 14:38:49.246252+05:30	test.staff@firstgear.local	3	t	{TUE,THU,SAT}	09:00:00	11:00:00
9a07d8fe-c563-4c9b-995c-9ee12e7dc091	LRN-2026-0051	7eeddae9-aa68-49f6-beff-34ebfba8910d	\N	Varun Naik	9860000050	learner.pune.50@demo.firstgear.test	2000-04-26	MALE	Paud Road, Kothrud, Pune 411038	f	\N	\N	\N	\N	f	\N	\N	\N	f	learner-docs/a582f840-462f-40fd-9f78-4c2363edeaea.png	ACTIVE	dc6af84a-34d7-4d29-b908-e9643803336b	TWO_WHEELER	Two Wheeler Course	10	0	10	0.00	LL_APPLIED	\N	t	2026-12-26 14:38:49.298383+05:30	2026-12-26 14:39:01.9822+05:30	test.staff@firstgear.local	7	f	{MON,WED,FRI}	09:00:00	11:00:00
00e36a75-7faa-409c-9ec1-270873b80cc8	LRN-2026-0038	03396768-14c6-479d-affb-02206a17f034	\N	Aarav Kadam	9860000037	learner.pune.37@demo.firstgear.test	1991-09-19	MALE	North Main Road, Koregaon Park, Pune 411001	t	North Main Road, Koregaon Park, Pune 411001	Koregaon Park	\N	\N	f	\N	\N	\N	f	\N	ACTIVE	ec8cbb8d-694d-4f86-b718-3e4f31358659	CAR_LICENCE	Car Learner + Licence Course	20	0	20	5250.00	DOCS_PENDING	\N	f	2026-12-26 14:37:51.59801+05:30	2026-12-26 14:37:51.705107+05:30	test.staff@firstgear.local	4	f	{TUE,THU,SAT}	09:00:00	11:00:00
3784f7f8-5cb2-4d74-940b-f9768e5e7172	LRN-2026-0041	4fc77cc8-038d-4a87-81a2-53737ecd81c0	\N	Atharva Sawant	9860000040	learner.pune.40@demo.firstgear.test	1988-08-17	MALE	Paud Road, Kothrud, Pune 411038	f	\N	\N	\N	\N	f	\N	\N	\N	f	\N	ACTIVE	4e6f5630-b423-487b-ae4f-0c4bac70df23	TWO_WHEELER	Two Wheeler Course	10	0	10	0.00	DOCS_PENDING	\N	f	2026-12-26 14:37:52.064079+05:30	2026-12-26 14:37:52.191014+05:30	test.staff@firstgear.local	4	f	{MON,WED,FRI}	09:00:00	11:00:00
11f7d9c8-44ee-45fd-8a36-a566266865dd	LRN-2026-0043	e75d48a2-ad8b-406a-b85c-3a18bae77d2a	\N	Yash Sawant	9860000042	learner.pune.42@demo.firstgear.test	1986-07-27	MALE	Datta Mandir Road, Wakad, Pune 411057	t	Datta Mandir Road, Wakad, Pune 411057	Wakad	\N	\N	f	\N	\N	\N	f	\N	ACTIVE	fd5eac84-e72d-44f5-b84e-4e56c1e81b98	CAR_LEARNER	Car Learner Course	20	0	20	0.00	DOCS_PENDING	\N	f	2026-12-26 14:37:52.383483+05:30	2026-12-26 14:37:52.490003+05:30	test.staff@firstgear.local	4	t	{MON,WED,FRI}	06:30:00	08:30:00
fe801d30-ddb5-45e0-a748-2445a92496dc	LRN-2026-0046	54680e7c-4fa9-4e9b-a54d-50c765356ca1	\N	Sakshi Patil	9860000045	learner.pune.45@demo.firstgear.test	2005-06-19	FEMALE	FC Road, Deccan Gymkhana, Pune 411004	t	FC Road, Deccan Gymkhana, Pune 411004	Deccan	\N	\N	f	\N	\N	\N	f	\N	ACTIVE	7f8e8d3e-67bc-47fb-ac6d-22b70bf514e5	CAR_LICENCE	Car Learner + Licence Course	20	0	20	5250.00	DOCS_PENDING	\N	f	2026-12-26 14:37:52.773028+05:30	2026-12-26 14:37:52.913323+05:30	test.staff@firstgear.local	4	f	{TUE,THU,SAT}	06:30:00	08:30:00
fb737881-6ede-4096-a010-16a2b4a2d9b7	LRN-2026-0058	494f146b-5e2b-4f62-b733-4dd5afdd2ba1	\N	Aditi More	9860000057	learner.pune.57@demo.firstgear.test	1993-12-07	FEMALE	North Main Road, Koregaon Park, Pune 411001	t	North Main Road, Koregaon Park, Pune 411001	Koregaon Park	\N	\N	f	\N	\N	\N	f	learner-docs/fcf9e641-1f75-4690-9433-5002e8d8abd2.png	ACTIVE	6b8d2f22-fd01-4740-96d3-fbb196aac69b	CAR_LICENCE	Car Learner + Licence Course	20	0	20	5250.00	LL_ISSUED	2027-05-10	t	2026-12-26 14:38:51.763167+05:30	2026-12-26 14:39:01.803988+05:30	test.staff@firstgear.local	8	f	{TUE,THU,SAT}	06:30:00	08:30:00
b76ada6c-13be-41b7-a479-618ae5669367	LRN-2026-0054	8b87dd63-23fa-476b-aedc-962e442349c1	\N	Tanvi Deshmukh	9860000053	learner.pune.53@demo.firstgear.test	1997-03-25	FEMALE	Symbiosis Road, Viman Nagar, Pune 411014	t	Symbiosis Road, Viman Nagar, Pune 411014	Viman Nagar	\N	\N	f	\N	\N	\N	f	learner-docs/b8e5dd9c-2866-4d00-8a3e-5c1d25ee5b17.png	ACTIVE	f509a2e0-1168-4af6-aae8-605d0e31804f	CAR_LEARNER	Car Learner Course	20	0	20	0.00	LL_ISSUED	2027-05-14	t	2026-12-26 14:38:50.331874+05:30	2026-12-26 14:39:01.9233+05:30	test.staff@firstgear.local	8	f	{TUE,THU,SAT}	09:00:00	11:00:00
e114e8b0-a87f-4229-841d-f15c54b8d8ca	LRN-2026-0053	8198763f-9ad9-4110-8cc2-66e4019889e6	\N	Tejas Salunkhe	9860000052	learner.pune.52@demo.firstgear.test	1998-04-05	MALE	Datta Mandir Road, Wakad, Pune 411057	t	Datta Mandir Road, Wakad, Pune 411057	Wakad	\N	\N	f	\N	\N	\N	f	learner-docs/62ea38f8-dfcd-4890-b6ca-7cfb73e27a24.png	ACTIVE	2760d8d4-0e7c-489b-9b25-1cba429cddb8	CAR_LEARNER	Car Learner Course	20	0	20	0.00	LL_ISSUED	2027-05-15	t	2026-12-26 14:38:50.005591+05:30	2026-12-26 14:39:01.956009+05:30	test.staff@firstgear.local	8	f	{MON,WED,FRI}	09:00:00	11:00:00
8945997f-971e-40c1-8537-d6789a964fab	LRN-2026-0059	d84afb86-dad0-4e17-89b7-f5d614c75ebf	\N	Rohan Pawar	9860000058	learner.pune.58@demo.firstgear.test	1992-11-26	MALE	JM Road, Shivajinagar, Pune 411005	t	JM Road, Shivajinagar, Pune 411005	Shivajinagar	\N	\N	f	\N	\N	\N	f	\N	ACTIVE	\N	CAR_LICENCE	Car Learner + Licence Course	0	0	0	0.00	DOCS_PENDING	\N	f	2026-12-26 14:38:52.105958+05:30	2026-12-26 14:38:52.135817+05:30	test.staff@firstgear.local	1	f	{MON,WED,FRI}	09:00:00	11:00:00
fd969c07-c8a3-48ae-8d97-dd9467ce7910	LRN-2026-0060	9c6355e0-48d5-4ae8-bd2d-835bc5a12de4	\N	Kavya Salunkhe	9860000059	learner.pune.59@demo.firstgear.test	1991-11-16	FEMALE	Satara Road, Swargate, Pune 411037	f	\N	\N	\N	\N	f	\N	\N	\N	f	learner-docs/5e1fdc42-fd4f-48c1-a04d-aa18966d7750.png	ACTIVE	\N	REFRESHER	Refresher Driving Lessons	0	0	0	0.00	\N	\N	f	2026-12-26 14:38:52.16513+05:30	2026-12-26 14:38:52.245815+05:30	test.staff@firstgear.local	1	t	{TUE,THU,SAT}	09:00:00	11:00:00
eae1e5b5-04a9-4e46-853b-e707a9c7243c	LRN-2026-0057	dd37fe02-0ae7-49fc-b9f3-4ae6d26998a1	\N	Aniket Deshmukh	9860000056	learner.pune.56@demo.firstgear.test	1994-12-18	MALE	ITI Road, Aundh, Pune 411007	t	ITI Road, Aundh, Pune 411007	Aundh	\N	\N	f	\N	\N	\N	f	learner-docs/082e502e-cbf9-41f1-8147-e0c0b85533e5.png	ACTIVE	cd5973ab-d32e-48e4-86a8-f49eac81500f	CAR_LICENCE	Car Learner + Licence Course	20	0	20	5000.00	LL_ISSUED	2027-05-11	t	2026-12-26 14:38:51.322452+05:30	2026-12-26 14:39:01.831059+05:30	test.staff@firstgear.local	8	f	{MON,WED,FRI}	09:00:00	11:00:00
8b56b516-8015-42a5-b3e5-4aa81adee615	LRN-2026-0061	dd8801ba-9541-4c29-8e25-e85b2677aff5	\N	Aarav Jadhav	9860000060	learner.pune.60@demo.firstgear.test	1990-11-05	MALE	Paud Road, Kothrud, Pune 411038	f	\N	\N	\N	\N	f	\N	\N	\N	f	\N	ACTIVE	\N	TWO_WHEELER	Two Wheeler Course	0	0	0	0.00	DOCS_PENDING	\N	f	2026-12-26 14:38:52.357959+05:30	2026-12-26 14:38:52.374038+05:30	test.staff@firstgear.local	1	t	{MON,WED,FRI}	06:30:00	08:30:00
b2305bdf-f8bc-4f6e-a438-a6b21b2de052	LRN-2026-0055	9996c5d7-abfa-459c-ade5-aa91402d1235	\N	Karan Kadam	9860000054	learner.pune.54@demo.firstgear.test	1996-03-14	MALE	Magarpatta City Road, Hadapsar, Pune 411028	t	Magarpatta City Road, Hadapsar, Pune 411028	Hadapsar	\N	\N	f	\N	\N	\N	f	learner-docs/86bce5ad-8ed2-46d8-8eb3-2ad60df10bbe.png	ACTIVE	d677a685-e49b-490c-8db7-f05fcd810f4a	CAR_LEARNER	Car Learner Course	20	0	20	0.00	LL_ISSUED	2027-05-13	t	2026-12-26 14:38:50.627315+05:30	2026-12-26 14:39:01.893863+05:30	test.staff@firstgear.local	8	t	{MON,WED,FRI}	06:30:00	08:30:00
99882b7d-0b1c-4238-b302-772ef279ab85	LRN-2026-0052	477f987d-504e-4ff7-a1f4-2559c9fda69f	\N	Kavya Bhosale	9860000051	learner.pune.51@demo.firstgear.test	1999-04-16	FEMALE	Baner-Pashan Link Road, Baner, Pune 411045	f	\N	\N	\N	\N	f	\N	\N	\N	f	learner-docs/a24c3c06-0eb6-465d-99a6-9172a0826f62.png	ACTIVE	0864c3c6-2849-41c4-be65-26ec21895582	TWO_WHEELER	Two Wheeler Course	10	0	10	0.00	LL_APPLIED	\N	t	2026-12-26 14:38:49.680895+05:30	2026-12-26 14:39:01.959955+05:30	test.staff@firstgear.local	7	f	{TUE,THU,SAT}	06:30:00	08:30:00
8458e74b-b00c-48a5-99e1-c499b4f44837	LRN-2026-0056	6272a024-5f28-4f83-ae86-b922064725e9	\N	Saanvi Thorat	9860000055	learner.pune.55@demo.firstgear.test	1995-12-29	FEMALE	FC Road, Deccan Gymkhana, Pune 411004	t	FC Road, Deccan Gymkhana, Pune 411004	Deccan	\N	\N	f	\N	\N	\N	f	learner-docs/8e68b1a0-85ab-4d9e-9d76-d506482433b9.png	ACTIVE	9d8ff6a1-738c-4e08-93fd-f8884a887a40	CAR_LICENCE	Car Learner + Licence Course	20	0	20	5250.00	LL_ISSUED	2027-05-12	t	2026-12-26 14:38:50.953972+05:30	2026-12-26 14:39:01.869623+05:30	test.staff@firstgear.local	8	f	{TUE,THU,SAT}	09:00:00	11:00:00
\.


--
-- Data for Name: learner_document; Type: TABLE DATA; Schema: learner; Owner: -
--

COPY learner.learner_document (id, learner_id, learner_name, doc_type, id_last_four, file_path, file_name, mime_type, status, reject_reason, verified_by_email, verified_at, created_at, updated_at, created_by_email, version) FROM stdin;
de660b3b-fb50-463b-b253-444977287648	c1c031dc-1761-434e-b8bf-2d733ff64bc1	Aarohi Patil	PHOTO	\N	learner-docs/02eb60ff-a20b-4e65-ab9d-f4c57d2af881.png	photo.png	image/png	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:40.189224+05:30	2026-12-26 14:25:40.159781+05:30	2026-12-26 14:25:40.193229+05:30	test.staff@firstgear.local	1
9811f137-0e6f-4faa-afe6-b253041df023	c1c031dc-1761-434e-b8bf-2d733ff64bc1	Aarohi Patil	ID_PROOF	1000	learner-docs/8a31a484-7377-4510-91ef-f1eb75711108.pdf	id.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:40.230114+05:30	2026-12-26 14:25:40.230114+05:30	2026-12-26 14:25:40.230114+05:30	test.staff@firstgear.local	1
cbb2b428-1756-4ffb-9b69-a61ccb82eb60	c1c031dc-1761-434e-b8bf-2d733ff64bc1	Aarohi Patil	ADDRESS_PROOF	\N	learner-docs/886593e3-f7f4-4b01-b325-d0ce0df3325b.pdf	addr.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:40.298996+05:30	2026-12-26 14:25:40.261717+05:30	2026-12-26 14:25:40.301158+05:30	test.staff@firstgear.local	1
1d1f75b6-f882-493f-aa9d-797c3f51405c	c1c031dc-1761-434e-b8bf-2d733ff64bc1	Aarohi Patil	AGE_PROOF	\N	learner-docs/ecdf5324-4436-498e-a2bb-871e86feffc4.pdf	age.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:40.343442+05:30	2026-12-26 14:25:40.308847+05:30	2026-12-26 14:25:40.343442+05:30	test.staff@firstgear.local	1
9f48eaf6-b663-4b8e-ab54-13b5f601689e	d3423994-4904-424f-aeec-06b9c2e47414	Aditya Pawar	PHOTO	\N	learner-docs/4cf65c15-7c6a-4ca5-9b91-aa5aa62a9e6d.png	photo.png	image/png	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:41.246424+05:30	2026-12-26 14:25:41.237428+05:30	2026-12-26 14:25:41.246424+05:30	test.staff@firstgear.local	1
c1d037c3-b8f2-49c1-bcf0-2aa30936a3d0	d3423994-4904-424f-aeec-06b9c2e47414	Aditya Pawar	ID_PROOF	1001	learner-docs/4e3238c1-d6f8-4b5c-9262-c08c9a539781.pdf	id.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:41.288359+05:30	2026-12-26 14:25:41.27914+05:30	2026-12-26 14:25:41.288359+05:30	test.staff@firstgear.local	1
bf7176b3-3f20-4428-813e-131bcc6c2a75	d3423994-4904-424f-aeec-06b9c2e47414	Aditya Pawar	ADDRESS_PROOF	\N	learner-docs/4ebaf5f6-060b-491b-bb0c-885823b069a9.pdf	addr.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:41.330763+05:30	2026-12-26 14:25:41.311128+05:30	2026-12-26 14:25:41.331764+05:30	test.staff@firstgear.local	1
8bf2bcad-b765-4e83-8692-b6e7c52c6ffa	d3423994-4904-424f-aeec-06b9c2e47414	Aditya Pawar	AGE_PROOF	\N	learner-docs/c759259b-d66f-4176-aa5b-d9e2d7ce6750.pdf	age.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:41.356589+05:30	2026-12-26 14:25:41.348695+05:30	2026-12-26 14:25:41.356589+05:30	test.staff@firstgear.local	1
d3c0a0f3-5a7e-4cbb-a3b1-ccca6b62a694	97e46b81-7b94-4abc-9f42-efa8aae78e30	Aditi Sawant	PHOTO	\N	learner-docs/a3636feb-d68f-411b-a24c-55b9ebd6aaf4.png	photo.png	image/png	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:41.755629+05:30	2026-12-26 14:25:41.747695+05:30	2026-12-26 14:25:41.760392+05:30	test.staff@firstgear.local	1
31bb68d7-b826-4727-887c-921ca5f4585d	97e46b81-7b94-4abc-9f42-efa8aae78e30	Aditi Sawant	ID_PROOF	1002	learner-docs/8ed12f9a-6249-4555-8fde-d96d22536f99.pdf	id.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:41.803977+05:30	2026-12-26 14:25:41.78456+05:30	2026-12-26 14:25:41.808249+05:30	test.staff@firstgear.local	1
b4936504-2064-4856-8730-95275b73ffa3	97e46b81-7b94-4abc-9f42-efa8aae78e30	Aditi Sawant	ADDRESS_PROOF	\N	learner-docs/b746f3f7-0694-4396-b8c9-a840d20a3257.pdf	addr.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:41.831468+05:30	2026-12-26 14:25:41.82435+05:30	2026-12-26 14:25:41.833464+05:30	test.staff@firstgear.local	1
c0bc0ade-b368-409b-bb38-6de7e5ffadd6	97e46b81-7b94-4abc-9f42-efa8aae78e30	Aditi Sawant	AGE_PROOF	\N	learner-docs/a09c2261-cabf-4cc4-ae13-5ce6d2e938db.pdf	age.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:41.854149+05:30	2026-12-26 14:25:41.846355+05:30	2026-12-26 14:25:41.85574+05:30	test.staff@firstgear.local	1
9371402e-e690-4c49-84b1-846d7d754908	5984d517-ee21-4247-ade2-3c40d084880c	Ameya Bhosale	PHOTO	\N	learner-docs/e0a4ace6-2368-4115-b253-9cec57934521.png	photo.png	image/png	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:42.168922+05:30	2026-12-26 14:25:42.156441+05:30	2026-12-26 14:25:42.170258+05:30	test.staff@firstgear.local	1
d55cdfc5-67b3-42b3-8580-d979cc91e0a8	5984d517-ee21-4247-ade2-3c40d084880c	Ameya Bhosale	ID_PROOF	1003	learner-docs/dd77f12f-8298-45ed-b032-822cbce665c7.pdf	id.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:42.206462+05:30	2026-12-26 14:25:42.185419+05:30	2026-12-26 14:25:42.206462+05:30	test.staff@firstgear.local	1
ce1a7dce-af66-4161-afb5-77ef7364ebc8	5984d517-ee21-4247-ade2-3c40d084880c	Ameya Bhosale	ADDRESS_PROOF	\N	learner-docs/5d4d9d34-278d-41ff-9d64-64c0767a830c.pdf	addr.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:42.255842+05:30	2026-12-26 14:25:42.238232+05:30	2026-12-26 14:25:42.255842+05:30	test.staff@firstgear.local	1
ad972074-c33b-4b79-9ba5-1e7be9633430	5984d517-ee21-4247-ade2-3c40d084880c	Ameya Bhosale	AGE_PROOF	\N	learner-docs/e2513125-df52-4654-afb0-eb3a28fa987b.pdf	age.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:42.288116+05:30	2026-12-26 14:25:42.270107+05:30	2026-12-26 14:25:42.291358+05:30	test.staff@firstgear.local	1
87dbd090-9a52-42cc-806a-b635fc15f0b9	5273cc8b-2658-4f8c-a7f3-ec80a1476866	Isha Jadhav	PHOTO	\N	learner-docs/91a176ca-7dba-4f66-ad1a-5307d56e7c27.png	photo.png	image/png	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:42.618054+05:30	2026-12-26 14:25:42.611916+05:30	2026-12-26 14:25:42.620067+05:30	test.staff@firstgear.local	1
30c370c6-454f-4737-976c-843db320ea2e	5273cc8b-2658-4f8c-a7f3-ec80a1476866	Isha Jadhav	ID_PROOF	1004	learner-docs/1c5dd9da-4eaf-4bdf-9163-762f69f89dcb.pdf	id.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:42.641774+05:30	2026-12-26 14:25:42.635321+05:30	2026-12-26 14:25:42.641774+05:30	test.staff@firstgear.local	1
1e8f1735-37b8-465f-bcd4-af138973946e	5273cc8b-2658-4f8c-a7f3-ec80a1476866	Isha Jadhav	ADDRESS_PROOF	\N	learner-docs/0cbd213b-ab95-48d8-af28-3cb65e4ca352.pdf	addr.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:42.668163+05:30	2026-12-26 14:25:42.656527+05:30	2026-12-26 14:25:42.668163+05:30	test.staff@firstgear.local	1
b0a35260-df81-477f-a9ad-4882f836dc21	5273cc8b-2658-4f8c-a7f3-ec80a1476866	Isha Jadhav	AGE_PROOF	\N	learner-docs/86648bfe-5ab4-457b-b9b1-c9cd8e44e725.pdf	age.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:42.691012+05:30	2026-12-26 14:25:42.684601+05:30	2026-12-26 14:25:42.692777+05:30	test.staff@firstgear.local	1
a7c4be38-1137-4346-b19a-c27d91efb0d8	c32189b3-8887-44f3-a66f-65ab68a79422	Arjun Thorat	PHOTO	\N	learner-docs/32249625-deac-4785-8442-b1a03fb77730.png	photo.png	image/png	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:43.110572+05:30	2026-12-26 14:25:43.103174+05:30	2026-12-26 14:25:43.112066+05:30	test.staff@firstgear.local	1
f2d504fa-3ea0-43dc-ba0a-1d2392acc050	c32189b3-8887-44f3-a66f-65ab68a79422	Arjun Thorat	ID_PROOF	1005	learner-docs/fbf7f319-9c20-477b-a89e-c8e2758e9dea.pdf	id.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:43.141955+05:30	2026-12-26 14:25:43.133097+05:30	2026-12-26 14:25:43.145024+05:30	test.staff@firstgear.local	1
7bf99c81-8320-4016-a235-2c7068f1635d	c32189b3-8887-44f3-a66f-65ab68a79422	Arjun Thorat	ADDRESS_PROOF	\N	learner-docs/07940a7a-4a41-4f53-9d42-69e145f6d91c.pdf	addr.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:43.167525+05:30	2026-12-26 14:25:43.157159+05:30	2026-12-26 14:25:43.168525+05:30	test.staff@firstgear.local	1
8eff132a-148c-4313-8fdb-06c953d45f72	c32189b3-8887-44f3-a66f-65ab68a79422	Arjun Thorat	AGE_PROOF	\N	learner-docs/65cae769-6c84-4312-b9a4-652b5df19211.pdf	age.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:43.185959+05:30	2026-12-26 14:25:43.17995+05:30	2026-12-26 14:25:43.185959+05:30	test.staff@firstgear.local	1
44455d67-c7e1-49d1-8652-1c4521551164	22321a97-db3c-4f4b-b900-662a97353116	Meera Shinde	PHOTO	\N	learner-docs/3bee58d4-74c7-438f-acc4-35802bab7a22.png	photo.png	image/png	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:43.572991+05:30	2026-12-26 14:25:43.53729+05:30	2026-12-26 14:25:43.572991+05:30	test.staff@firstgear.local	1
b76e1cdd-5f42-466e-8299-9a02146efe3d	22321a97-db3c-4f4b-b900-662a97353116	Meera Shinde	ID_PROOF	1006	learner-docs/10c32027-f681-48ae-af69-d6df154153de.pdf	id.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:43.603335+05:30	2026-12-26 14:25:43.585951+05:30	2026-12-26 14:25:43.604335+05:30	test.staff@firstgear.local	1
9f0c24a4-9d0a-49f4-9a1f-562dcf3c6c84	22321a97-db3c-4f4b-b900-662a97353116	Meera Shinde	ADDRESS_PROOF	\N	learner-docs/34df096b-9eda-461a-b7cd-32c017bf6fff.pdf	addr.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:43.646515+05:30	2026-12-26 14:25:43.638008+05:30	2026-12-26 14:25:43.646515+05:30	test.staff@firstgear.local	1
9b769f35-e5cb-4d33-8dec-646e9fc9014a	22321a97-db3c-4f4b-b900-662a97353116	Meera Shinde	AGE_PROOF	\N	learner-docs/899d6ee7-d191-4d7a-89c6-d0a77e7dedf8.pdf	age.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:43.670568+05:30	2026-12-26 14:25:43.661215+05:30	2026-12-26 14:25:43.672582+05:30	test.staff@firstgear.local	1
ba16aad0-1128-4bef-9ea8-1a596543528b	50f9c819-606d-4f8c-8614-631b8b808ec9	Dev Naik	PHOTO	\N	learner-docs/75d3bb18-3fce-4c96-af49-11a963648fda.png	photo.png	image/png	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:44.035474+05:30	2026-12-26 14:25:44.030399+05:30	2026-12-26 14:25:44.035474+05:30	test.staff@firstgear.local	1
2a7c1710-d761-4292-9821-63eaaf7846db	50f9c819-606d-4f8c-8614-631b8b808ec9	Dev Naik	ID_PROOF	1007	learner-docs/b3a0c0ec-b649-4c75-8e2b-3543931b19b0.pdf	id.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:44.083743+05:30	2026-12-26 14:25:44.055779+05:30	2026-12-26 14:25:44.084739+05:30	test.staff@firstgear.local	1
db92a179-f6ea-45ae-8a98-8989b7599e97	50f9c819-606d-4f8c-8614-631b8b808ec9	Dev Naik	ADDRESS_PROOF	\N	learner-docs/44bc8536-5d21-4498-9b89-c393b1669045.pdf	addr.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:44.104718+05:30	2026-12-26 14:25:44.097264+05:30	2026-12-26 14:25:44.105718+05:30	test.staff@firstgear.local	1
e1b1b611-5a20-4a3f-b863-4e79de03f4e6	50f9c819-606d-4f8c-8614-631b8b808ec9	Dev Naik	AGE_PROOF	\N	learner-docs/30b2812d-1745-4c89-900f-59937a4521b9.pdf	age.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:44.147629+05:30	2026-12-26 14:25:44.131778+05:30	2026-12-26 14:25:44.147629+05:30	test.staff@firstgear.local	1
86443fe1-e110-46b8-9b46-74c653c0bb78	4f9022cd-751f-41c4-a967-67a3ebc4dec8	Pooja Rane	PHOTO	\N	learner-docs/f1736fb2-65c7-4233-b088-02e1031a528c.png	photo.png	image/png	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:44.448344+05:30	2026-12-26 14:25:44.440306+05:30	2026-12-26 14:25:44.450343+05:30	test.staff@firstgear.local	1
56b18f45-fe25-4ad1-aeaa-b8b65dab62ce	4f9022cd-751f-41c4-a967-67a3ebc4dec8	Pooja Rane	ID_PROOF	1008	learner-docs/1e896b9d-0369-4d6d-8226-931a7981f143.pdf	id.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:44.467987+05:30	2026-12-26 14:25:44.458824+05:30	2026-12-26 14:25:44.467987+05:30	test.staff@firstgear.local	1
fbc92d8e-eced-41d3-9b8e-982b6122241e	4f9022cd-751f-41c4-a967-67a3ebc4dec8	Pooja Rane	ADDRESS_PROOF	\N	learner-docs/9e71be07-ef36-4202-a79b-72b17ad5ca82.pdf	addr.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:44.489052+05:30	2026-12-26 14:25:44.481829+05:30	2026-12-26 14:25:44.489052+05:30	test.staff@firstgear.local	1
ed18ecb6-cc44-4dc0-a88a-8cf45a8d048f	4f9022cd-751f-41c4-a967-67a3ebc4dec8	Pooja Rane	AGE_PROOF	\N	learner-docs/bfd7902c-6e67-4457-9f99-5f0d3ba54aff.pdf	age.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:44.510657+05:30	2026-12-26 14:25:44.501985+05:30	2026-12-26 14:25:44.511921+05:30	test.staff@firstgear.local	1
38a577cc-e237-400a-98a8-6cb70d4fc2cf	dd6a5a71-7315-4437-9e56-dba6d9ef0639	Karan Chavan	PHOTO	\N	learner-docs/0bea14dd-d480-4bcf-8b8f-e31505c266d4.png	photo.png	image/png	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:44.837286+05:30	2026-12-26 14:25:44.81842+05:30	2026-12-26 14:25:44.838317+05:30	test.staff@firstgear.local	1
1e575dee-1b97-4560-98a4-81b233414f82	dd6a5a71-7315-4437-9e56-dba6d9ef0639	Karan Chavan	ID_PROOF	1009	learner-docs/3c4fdb1a-6fa7-49c9-8ba1-dcfc823b92c6.pdf	id.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:44.855955+05:30	2026-12-26 14:25:44.849996+05:30	2026-12-26 14:25:44.856951+05:30	test.staff@firstgear.local	1
249b4fe5-4312-44ed-84fb-bbcd1215f5f4	dd6a5a71-7315-4437-9e56-dba6d9ef0639	Karan Chavan	DRIVING_LICENCE	2009	learner-docs/a5a12c5f-c6c2-4f35-997c-2c1c0a096968.pdf	dl.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:44.875679+05:30	2026-12-26 14:25:44.868745+05:30	2026-12-26 14:25:44.876826+05:30	test.staff@firstgear.local	1
ea8bfa9f-63f1-462a-8d8e-80baf0464a88	b409f85a-e268-4ce2-ba4b-4306ce97304a	Rhea More	PHOTO	\N	learner-docs/ff785080-6c4f-4cbf-8040-152c732957fa.png	photo.png	image/png	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:45.093393+05:30	2026-12-26 14:25:45.078105+05:30	2026-12-26 14:25:45.093393+05:30	test.staff@firstgear.local	1
87cefa53-e789-432e-b175-63712b2b42ae	b409f85a-e268-4ce2-ba4b-4306ce97304a	Rhea More	ID_PROOF	1010	learner-docs/9cfd30d0-53af-408f-94d6-b5a5f447dea1.pdf	id.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:45.122003+05:30	2026-12-26 14:25:45.116646+05:30	2026-12-26 14:25:45.122003+05:30	test.staff@firstgear.local	1
87958d6a-d24b-4ecf-8b83-1603b2a9e1ce	b409f85a-e268-4ce2-ba4b-4306ce97304a	Rhea More	ADDRESS_PROOF	\N	learner-docs/b7fc4d6f-4bca-48a8-aa1c-43f59d6e6ca5.pdf	addr.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:45.143026+05:30	2026-12-26 14:25:45.134959+05:30	2026-12-26 14:25:45.143026+05:30	test.staff@firstgear.local	1
7e0d865f-2d85-4acc-b2ad-c7d6427b31c8	b409f85a-e268-4ce2-ba4b-4306ce97304a	Rhea More	AGE_PROOF	\N	learner-docs/6c359a56-2828-43f1-aece-330b8e6bd3f4.pdf	age.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:45.182207+05:30	2026-12-26 14:25:45.162795+05:30	2026-12-26 14:25:45.182207+05:30	test.staff@firstgear.local	1
dfd9afad-7645-4dc8-b287-d2509c93db1d	c31ddb77-15d4-46d9-9b50-e57fbf1a7e88	Nikhil Kulkarni	PHOTO	\N	learner-docs/4524b522-cff3-43c1-ba0d-a32286167b5e.png	photo.png	image/png	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:45.481429+05:30	2026-12-26 14:25:45.475115+05:30	2026-12-26 14:25:45.48243+05:30	test.staff@firstgear.local	1
2dae3d49-afe0-4e35-b1ac-42cc8b80dd2a	c31ddb77-15d4-46d9-9b50-e57fbf1a7e88	Nikhil Kulkarni	ID_PROOF	1011	learner-docs/a6e9274e-fe98-449c-a8f8-052932524871.pdf	id.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:45.499931+05:30	2026-12-26 14:25:45.493612+05:30	2026-12-26 14:25:45.500906+05:30	test.staff@firstgear.local	1
a684d0db-5300-42b6-b44a-c57d8fe3ca80	c31ddb77-15d4-46d9-9b50-e57fbf1a7e88	Nikhil Kulkarni	ADDRESS_PROOF	\N	learner-docs/b49512c4-9724-4dab-9af0-1eefa68ad8a3.pdf	addr.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:45.516536+05:30	2026-12-26 14:25:45.510573+05:30	2026-12-26 14:25:45.517546+05:30	test.staff@firstgear.local	1
aaf0ea3f-7152-464d-bd33-37a4ec76477f	c31ddb77-15d4-46d9-9b50-e57fbf1a7e88	Nikhil Kulkarni	AGE_PROOF	\N	learner-docs/ddc5fae3-b877-45dc-9ee0-d8a656b67972.pdf	age.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:25:45.532435+05:30	2026-12-26 14:25:45.52647+05:30	2026-12-26 14:25:45.533435+05:30	test.staff@firstgear.local	1
b7a3f929-1447-4ce4-b355-ac56dcf01ec6	5da934d3-dc08-4791-98e3-247822471643	Pranav Gaikwad	PHOTO	\N	learner-docs/922585ce-7252-4b74-8140-29264ca54afa.png	photo.png	image/png	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:34:02.067362+05:30	2026-12-26 14:34:02.060612+05:30	2026-12-26 14:34:02.067362+05:30	test.staff@firstgear.local	1
67540ca3-1ca5-47d0-9ec5-fba9e1fac890	5da934d3-dc08-4791-98e3-247822471643	Pranav Gaikwad	ID_PROOF	1013	learner-docs/d059f713-28b8-424f-b3fb-d09a46c6f77e.pdf	id.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:34:02.09654+05:30	2026-12-26 14:34:02.089075+05:30	2026-12-26 14:34:02.09654+05:30	test.staff@firstgear.local	1
2260dd2c-9fa0-40ac-9d85-d0e709592552	5da934d3-dc08-4791-98e3-247822471643	Pranav Gaikwad	ADDRESS_PROOF	\N	learner-docs/a1d14efd-168f-4900-9f10-3901cb4eb631.pdf	addr.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:34:02.123487+05:30	2026-12-26 14:34:02.118282+05:30	2026-12-26 14:34:02.124486+05:30	test.staff@firstgear.local	1
d3abd604-c020-41d9-932f-0664329335c3	5da934d3-dc08-4791-98e3-247822471643	Pranav Gaikwad	AGE_PROOF	\N	learner-docs/e5155f21-0518-4e68-b0eb-675c0d3a491e.pdf	age.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:34:02.151038+05:30	2026-12-26 14:34:02.13239+05:30	2026-12-26 14:34:02.152039+05:30	test.staff@firstgear.local	1
237991de-b365-48ad-8dc3-38262032e345	da671fe5-d37f-4786-a09a-b5b777ee5686	Sneha Deshmukh	PHOTO	\N	learner-docs/7f50103b-180e-4d3b-bb05-f969e6667cc2.png	photo.png	image/png	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:34:02.311134+05:30	2026-12-26 14:34:02.290467+05:30	2026-12-26 14:34:02.31213+05:30	test.staff@firstgear.local	1
176c14a6-04d3-4a54-860d-1b64216106f9	da671fe5-d37f-4786-a09a-b5b777ee5686	Sneha Deshmukh	ID_PROOF	1014	learner-docs/8ba84517-58d1-44de-9075-c1012c5f874b.pdf	id.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:34:02.353078+05:30	2026-12-26 14:34:02.330783+05:30	2026-12-26 14:34:02.353078+05:30	test.staff@firstgear.local	1
1468cc87-e17e-47b6-9e87-a1cf3a79a570	da671fe5-d37f-4786-a09a-b5b777ee5686	Sneha Deshmukh	ADDRESS_PROOF	\N	learner-docs/c1458b8f-1ea5-48f9-9596-c8407ff83f8f.pdf	addr.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:34:02.379182+05:30	2026-12-26 14:34:02.361426+05:30	2026-12-26 14:34:02.381851+05:30	test.staff@firstgear.local	1
50c689d8-faf6-476a-af51-6f43a00dc413	da671fe5-d37f-4786-a09a-b5b777ee5686	Sneha Deshmukh	AGE_PROOF	\N	learner-docs/ae8cb006-1d77-4076-8bbb-c5feefa99897.pdf	age.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:34:02.408237+05:30	2026-12-26 14:34:02.390889+05:30	2026-12-26 14:34:02.409237+05:30	test.staff@firstgear.local	1
c93e1a0e-58af-446f-b6a9-63770b6efe78	6b8b9a0d-9785-4981-9c74-da7b79e8676a	Rohan Apte	PHOTO	\N	learner-docs/443acb8e-2a9d-43e8-b2cf-e0a17a69417b.png	photo.png	image/png	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:34:02.604414+05:30	2026-12-26 14:34:02.583516+05:30	2026-12-26 14:34:02.606003+05:30	test.staff@firstgear.local	1
83ce8abb-5642-436e-9a6c-cd6e02ac67e1	6b8b9a0d-9785-4981-9c74-da7b79e8676a	Rohan Apte	ID_PROOF	1015	learner-docs/cdc8e71b-fc59-44f8-998a-a45e06419812.pdf	id.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:34:02.6378+05:30	2026-12-26 14:34:02.633158+05:30	2026-12-26 14:34:02.638801+05:30	test.staff@firstgear.local	1
88bb325c-e3eb-4028-a6f4-1b75be1f01b9	6b8b9a0d-9785-4981-9c74-da7b79e8676a	Rohan Apte	ADDRESS_PROOF	\N	learner-docs/688e959c-eeb3-4d54-913c-c669e773fb72.pdf	addr.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:34:02.649438+05:30	2026-12-26 14:34:02.646276+05:30	2026-12-26 14:34:02.649438+05:30	test.staff@firstgear.local	1
010eee1a-7bc1-4a5d-be6f-b463c9c8e9f1	6b8b9a0d-9785-4981-9c74-da7b79e8676a	Rohan Apte	AGE_PROOF	\N	learner-docs/12ebf4e9-eb98-453c-951c-700c946f6711.pdf	age.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:34:02.67977+05:30	2026-12-26 14:34:02.67443+05:30	2026-12-26 14:34:02.68077+05:30	test.staff@firstgear.local	1
3101b54e-55e1-4073-9054-767fb7d544af	739ee8b4-8a03-47ce-8128-a82123db8d9b	Vaishnavi Kadam	PHOTO	\N	learner-docs/6efbc210-2b54-4b98-9981-c99122029b5f.png	photo.png	image/png	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:34:02.791823+05:30	2026-12-26 14:34:02.782637+05:30	2026-12-26 14:34:02.792827+05:30	test.staff@firstgear.local	1
01d0e18b-95d8-449b-9794-b1a547b80a39	739ee8b4-8a03-47ce-8128-a82123db8d9b	Vaishnavi Kadam	ID_PROOF	1016	learner-docs/5364f746-b0b0-4e61-a2bb-21e083437573.pdf	id.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:34:02.818193+05:30	2026-12-26 14:34:02.802492+05:30	2026-12-26 14:34:02.818193+05:30	test.staff@firstgear.local	1
b342bf19-ea37-4970-97b7-e4b2bd84e140	739ee8b4-8a03-47ce-8128-a82123db8d9b	Vaishnavi Kadam	ADDRESS_PROOF	\N	learner-docs/d7076821-657e-441a-b350-70b3b71334bb.pdf	addr.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:34:02.85986+05:30	2026-12-26 14:34:02.847352+05:30	2026-12-26 14:34:02.862886+05:30	test.staff@firstgear.local	1
ac859df7-4871-424d-b249-0101e4071958	739ee8b4-8a03-47ce-8128-a82123db8d9b	Vaishnavi Kadam	AGE_PROOF	\N	learner-docs/b02746a1-b810-4ce9-a954-eb67849b3724.pdf	age.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:34:02.88949+05:30	2026-12-26 14:34:02.880155+05:30	2026-12-26 14:34:02.890489+05:30	test.staff@firstgear.local	1
1b09026b-30b2-4c9d-b1e5-d6e411c704ea	eb01a985-386c-43ce-8179-9a4373887d89	Sahil Joshi	PHOTO	\N	learner-docs/bb29d646-5f95-4651-9fa7-c14dfaf18baf.png	photo.png	image/png	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:34:03.014577+05:30	2026-12-26 14:34:03.007508+05:30	2026-12-26 14:34:03.018727+05:30	test.staff@firstgear.local	1
29eb418f-0ac9-4212-8a66-404449a8552e	eb01a985-386c-43ce-8179-9a4373887d89	Sahil Joshi	ID_PROOF	1017	learner-docs/8cbedb2c-4ce2-46fc-a263-e52128aa1f16.pdf	id.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:34:03.034834+05:30	2026-12-26 14:34:03.025549+05:30	2026-12-26 14:34:03.034834+05:30	test.staff@firstgear.local	1
c6fdbb47-7ee5-4a02-b588-1e0441dc2eba	eb01a985-386c-43ce-8179-9a4373887d89	Sahil Joshi	ADDRESS_PROOF	\N	learner-docs/c2af80bf-749f-4d91-985c-bc06d1d0d8e9.pdf	addr.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:34:03.046354+05:30	2026-12-26 14:34:03.042071+05:30	2026-12-26 14:34:03.046354+05:30	test.staff@firstgear.local	1
89ec5083-ab90-4be5-9e25-b3e12e423e1f	eb01a985-386c-43ce-8179-9a4373887d89	Sahil Joshi	AGE_PROOF	\N	learner-docs/2cabb816-e202-41fd-a443-2b3b03cbee34.pdf	age.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:34:03.076419+05:30	2026-12-26 14:34:03.053213+05:30	2026-12-26 14:34:03.076419+05:30	test.staff@firstgear.local	1
7a2f4f01-671d-40c9-99a9-30383ee034a0	a0b1c28e-55fb-4f80-a14a-a0c8cfed8cdf	Gauri Kale	PHOTO	\N	learner-docs/22b8b200-dea9-449d-8771-336c14a203a1.png	photo.png	image/png	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:34:03.234175+05:30	2026-12-26 14:34:03.215975+05:30	2026-12-26 14:34:03.234175+05:30	test.staff@firstgear.local	1
9ea79bfc-e15b-460e-aea0-9e2cef24a221	a0b1c28e-55fb-4f80-a14a-a0c8cfed8cdf	Gauri Kale	ID_PROOF	1018	learner-docs/3fad307b-611f-46f3-91c6-a22236aa6de5.pdf	id.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:34:03.262867+05:30	2026-12-26 14:34:03.256951+05:30	2026-12-26 14:34:03.262867+05:30	test.staff@firstgear.local	1
55fced02-2944-446a-aa2c-434e795e4d8d	a0b1c28e-55fb-4f80-a14a-a0c8cfed8cdf	Gauri Kale	ADDRESS_PROOF	\N	learner-docs/c2a88170-b23e-4242-b6be-daed96792895.pdf	addr.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:34:03.319997+05:30	2026-12-26 14:34:03.287792+05:30	2026-12-26 14:34:03.322017+05:30	test.staff@firstgear.local	1
317848a5-a68a-49b8-9e90-ba5a75a69f2a	a0b1c28e-55fb-4f80-a14a-a0c8cfed8cdf	Gauri Kale	AGE_PROOF	\N	learner-docs/597328d5-8874-4854-9d2b-04b5c680e3cf.pdf	age.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:34:03.342421+05:30	2026-12-26 14:34:03.333861+05:30	2026-12-26 14:34:03.343437+05:30	test.staff@firstgear.local	1
64209cf4-1515-47e6-bbea-b7ad380189e5	ecf3166f-aef0-4d02-bcf9-04a610b1f0bf	Siddharth Salunkhe	PHOTO	\N	learner-docs/0bb4c0ce-ad6d-44d1-b053-e8ab8d13c780.png	photo.png	image/png	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:34:03.423936+05:30	2026-12-26 14:34:03.418837+05:30	2026-12-26 14:34:03.423936+05:30	test.staff@firstgear.local	1
f2ee2016-2b12-4f23-b0ed-c4c1eb88740d	ecf3166f-aef0-4d02-bcf9-04a610b1f0bf	Siddharth Salunkhe	ID_PROOF	1019	learner-docs/b1ab194f-653c-4ca3-93db-edbe2105b58d.pdf	id.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:34:03.439782+05:30	2026-12-26 14:34:03.42844+05:30	2026-12-26 14:34:03.440782+05:30	test.staff@firstgear.local	1
6d295064-1bdf-4e82-aedf-be4aacc6104c	ecf3166f-aef0-4d02-bcf9-04a610b1f0bf	Siddharth Salunkhe	DRIVING_LICENCE	2019	learner-docs/45ff383e-1032-40a0-90ff-a9d2fc141d62.pdf	dl.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:34:03.480316+05:30	2026-12-26 14:34:03.459936+05:30	2026-12-26 14:34:03.480316+05:30	test.staff@firstgear.local	1
31349174-206c-42eb-8294-47ae8a496f62	ca060d8b-bb20-4ab9-a727-a51cd7d7bf29	Pooja Kadam	PHOTO	\N	learner-docs/866c5703-2c4f-43c2-a6d9-8e70210ee7e5.png	photo.png	image/png	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:37:48.597454+05:30	2026-12-26 14:37:48.590859+05:30	2026-12-26 14:37:48.598452+05:30	test.staff@firstgear.local	1
58524fc1-74e8-44a5-993f-8d3430d74824	ca060d8b-bb20-4ab9-a727-a51cd7d7bf29	Pooja Kadam	ID_PROOF	1025	learner-docs/e4100bee-2366-47d4-9253-88c5b3838613.pdf	id.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:37:48.616223+05:30	2026-12-26 14:37:48.610483+05:30	2026-12-26 14:37:48.617215+05:30	test.staff@firstgear.local	1
382ee6fe-d339-4522-97bf-ed59ff41ed81	ca060d8b-bb20-4ab9-a727-a51cd7d7bf29	Pooja Kadam	AGE_PROOF	\N	learner-docs/ef574acb-33c6-489f-947b-15f5918453ff.pdf	age.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:37:48.69771+05:30	2026-12-26 14:37:48.680767+05:30	2026-12-26 14:37:48.701486+05:30	test.staff@firstgear.local	1
d1bcbb49-2f12-4be2-b667-8164aae50966	68d1665c-b287-4a8a-a754-f66553372def	Yash More	ID_PROOF	1026	learner-docs/54d7ada8-df28-46c5-b0eb-deb87910df01.pdf	id.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:37:49.007016+05:30	2026-12-26 14:37:49.000786+05:30	2026-12-26 14:37:49.008016+05:30	test.staff@firstgear.local	1
0f035c11-469c-414e-aa49-e18f557f3436	68d1665c-b287-4a8a-a754-f66553372def	Yash More	ADDRESS_PROOF	\N	learner-docs/d0ef7939-b9bb-4d9a-ad02-6ede8a646745.pdf	addr.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:37:49.047531+05:30	2026-12-26 14:37:49.029912+05:30	2026-12-26 14:37:49.047531+05:30	test.staff@firstgear.local	1
958cbffb-d3d6-443d-978d-0d0e06637cdb	68d1665c-b287-4a8a-a754-f66553372def	Yash More	AGE_PROOF	\N	learner-docs/469ac4f8-8093-4d63-a92e-9caa619dc592.pdf	age.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:37:49.095035+05:30	2026-12-26 14:37:49.072979+05:30	2026-12-26 14:37:49.095035+05:30	test.staff@firstgear.local	1
65f99ed8-8e5c-4699-ab23-190c5e502b6c	66d76045-d92a-4100-865c-07b5e03304be	Sahil More	PHOTO	\N	learner-docs/0d23f89d-9d41-4ed5-8a3c-d7fab9d80ffe.png	photo.png	image/png	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:37:49.409577+05:30	2026-12-26 14:37:49.392128+05:30	2026-12-26 14:37:49.410597+05:30	test.staff@firstgear.local	1
3bd22c38-d079-45b5-9f13-c13b3c6d6ef7	66d76045-d92a-4100-865c-07b5e03304be	Sahil More	ID_PROOF	1027	learner-docs/9beee476-4021-4489-af21-74847935d6d7.pdf	id.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:37:49.428006+05:30	2026-12-26 14:37:49.42382+05:30	2026-12-26 14:37:49.428006+05:30	test.staff@firstgear.local	1
bc5eb8eb-bd7c-4f04-9aee-1987ce26a20b	66d76045-d92a-4100-865c-07b5e03304be	Sahil More	ADDRESS_PROOF	\N	learner-docs/c0af3a7e-3979-405e-9673-3d34b00fbe25.pdf	addr.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:37:49.483696+05:30	2026-12-26 14:37:49.454668+05:30	2026-12-26 14:37:49.484696+05:30	test.staff@firstgear.local	1
22f499a1-f4e3-4ce7-a0dc-8373313abe97	bce39c75-ba31-4f2d-8f7e-b6fae8bd4b3c	Sahil Kulkarni	PHOTO	\N	learner-docs/5dd3602f-e835-4a9d-be4e-b7c1f69da80d.png	photo.png	image/png	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:37:49.743929+05:30	2026-12-26 14:37:49.738017+05:30	2026-12-26 14:37:49.744928+05:30	test.staff@firstgear.local	1
1f486053-99c7-457d-a438-88e1442c05b9	ed0645ca-59be-4883-8c9c-5bff41bf3e15	Ananya Rane	PHOTO	\N	learner-docs/89a05ca7-1e44-48b8-b5a4-235a4fd48219.png	photo.png	image/png	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:37:50.53026+05:30	2026-12-26 14:37:50.523213+05:30	2026-12-26 14:37:50.53026+05:30	test.staff@firstgear.local	1
3bba5622-855e-4692-9e19-66d63e499d9d	ca060d8b-bb20-4ab9-a727-a51cd7d7bf29	Pooja Kadam	ADDRESS_PROOF	\N	learner-docs/67a55634-4197-457b-bc69-5c3e895cf569.pdf	addr.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:37:48.657626+05:30	2026-12-26 14:37:48.640047+05:30	2026-12-26 14:37:48.658626+05:30	test.staff@firstgear.local	1
0aac4dc9-490a-4863-b4fc-c6becdfb3279	68d1665c-b287-4a8a-a754-f66553372def	Yash More	PHOTO	\N	learner-docs/54ddda06-8d89-470c-a330-943311f4dc12.png	photo.png	image/png	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:37:48.97596+05:30	2026-12-26 14:37:48.959777+05:30	2026-12-26 14:37:48.97596+05:30	test.staff@firstgear.local	1
1bb0c8ff-2d05-4a85-a447-3dad5123e6a0	66d76045-d92a-4100-865c-07b5e03304be	Sahil More	AGE_PROOF	\N	learner-docs/8fd0358b-5e20-483b-bedd-e11e822f0970.pdf	age.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:37:49.505797+05:30	2026-12-26 14:37:49.486691+05:30	2026-12-26 14:37:49.505797+05:30	test.staff@firstgear.local	1
771eb6ea-2890-4fa7-bb45-00634260f039	bce39c75-ba31-4f2d-8f7e-b6fae8bd4b3c	Sahil Kulkarni	ID_PROOF	1028	learner-docs/9c7ec2ab-ef1e-49c7-a28e-2216f888c0eb.pdf	id.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:37:49.76268+05:30	2026-12-26 14:37:49.747509+05:30	2026-12-26 14:37:49.76268+05:30	test.staff@firstgear.local	1
9b5cb379-bd46-404e-90e0-ccb71e8d12fe	caac6568-38c7-4b32-9715-53dbbc282e51	Saanvi Gaikwad	PHOTO	\N	learner-docs/9693d1d6-b941-4223-b617-d77447b5c069.png	photo.png	image/png	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:37:49.984038+05:30	2026-12-26 14:37:49.977795+05:30	2026-12-26 14:37:49.985746+05:30	test.staff@firstgear.local	1
84319ebf-e14e-42b5-a80e-69f69a55c03b	caac6568-38c7-4b32-9715-53dbbc282e51	Saanvi Gaikwad	ID_PROOF	1029	learner-docs/b43355dc-f1e4-429c-a0bd-936181f8b096.pdf	id.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:37:50.001021+05:30	2026-12-26 14:37:49.997361+05:30	2026-12-26 14:37:50.004557+05:30	test.staff@firstgear.local	1
3eef077c-2ba3-4281-a780-e1db37461af2	9ae016f4-4538-48c2-8a04-3e34bfcc2856	Pranav Chavan	PHOTO	\N	learner-docs/ce01c1ed-7049-4470-9ec3-6fe92bc020ba.png	photo.png	image/png	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:37:50.23226+05:30	2026-12-26 14:37:50.223228+05:30	2026-12-26 14:37:50.233727+05:30	test.staff@firstgear.local	1
b910fba2-7d90-4539-9d6d-337af932208c	9ae016f4-4538-48c2-8a04-3e34bfcc2856	Pranav Chavan	ADDRESS_PROOF	\N	learner-docs/bdd6f82a-3403-4873-b797-3062bb13d7d6.pdf	addr.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:37:50.278766+05:30	2026-12-26 14:37:50.271447+05:30	2026-12-26 14:37:50.279814+05:30	test.staff@firstgear.local	1
5468176e-24f2-4a98-8b00-b7657cbb9977	9ae016f4-4538-48c2-8a04-3e34bfcc2856	Pranav Chavan	AGE_PROOF	\N	learner-docs/dddefb16-4555-49a8-b53d-f1bc3cff9f97.pdf	age.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:37:50.299719+05:30	2026-12-26 14:37:50.292541+05:30	2026-12-26 14:37:50.300867+05:30	test.staff@firstgear.local	1
fab1815e-8100-41e9-9d6c-d7634faf40d9	ed0645ca-59be-4883-8c9c-5bff41bf3e15	Ananya Rane	ID_PROOF	1031	learner-docs/a77b5087-47ae-4895-a91f-e46f01b4ce22.pdf	id.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:37:50.570607+05:30	2026-12-26 14:37:50.544929+05:30	2026-12-26 14:37:50.571611+05:30	test.staff@firstgear.local	1
3254a459-aa15-4c41-ac02-c3442394148d	8bed5975-9db8-419d-af17-e6f29767721e	Sakshi Kulkarni	PHOTO	\N	learner-docs/82880c6a-9d6f-450b-9bd7-b3e81ea71ac1.png	photo.png	image/png	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:37:51.921925+05:30	2026-12-26 14:37:51.915831+05:30	2026-12-26 14:37:51.921925+05:30	test.staff@firstgear.local	1
34b3bf3b-7c9f-405b-8c0b-39a8cb0b6be6	bce39c75-ba31-4f2d-8f7e-b6fae8bd4b3c	Sahil Kulkarni	ADDRESS_PROOF	\N	learner-docs/5488737a-4593-41a7-bde4-a51da97a0ea4.pdf	addr.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:37:49.782271+05:30	2026-12-26 14:37:49.77684+05:30	2026-12-26 14:37:49.782271+05:30	test.staff@firstgear.local	1
3d1d5219-2499-4c6e-8565-e648f568831c	caac6568-38c7-4b32-9715-53dbbc282e51	Saanvi Gaikwad	DRIVING_LICENCE	2029	learner-docs/bc067e23-81de-4a19-81e6-7529f97af8dd.pdf	dl.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:37:50.018733+05:30	2026-12-26 14:37:50.014174+05:30	2026-12-26 14:37:50.018733+05:30	test.staff@firstgear.local	1
c4bb8d79-f3f6-4292-8aa7-148894f2757d	bce39c75-ba31-4f2d-8f7e-b6fae8bd4b3c	Sahil Kulkarni	AGE_PROOF	\N	learner-docs/71471e10-4980-4759-9d8f-b31cc5bddc26.pdf	age.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:37:49.814132+05:30	2026-12-26 14:37:49.807909+05:30	2026-12-26 14:37:49.815131+05:30	test.staff@firstgear.local	1
02733e8b-3402-4b1e-a243-9932c19df5cf	9ae016f4-4538-48c2-8a04-3e34bfcc2856	Pranav Chavan	ID_PROOF	1030	learner-docs/282ade29-e675-4fa4-97c8-b6387d90fe68.pdf	id.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:37:50.2565+05:30	2026-12-26 14:37:50.248274+05:30	2026-12-26 14:37:50.2565+05:30	test.staff@firstgear.local	1
9bbd4e80-bacb-402e-9c16-0fd3dfdb7fb3	ed0645ca-59be-4883-8c9c-5bff41bf3e15	Ananya Rane	ADDRESS_PROOF	\N	learner-docs/ac3fd581-24d6-44f5-955f-0e32cd6b5100.pdf	addr.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:37:50.607067+05:30	2026-12-26 14:37:50.600806+05:30	2026-12-26 14:37:50.61129+05:30	test.staff@firstgear.local	1
9f417e01-c9ae-4ef8-bcdc-eb74182c0490	19bc9c59-bb06-4554-9fd8-3239d1b060ec	Tejas Bhosale	PHOTO	\N	learner-docs/088ca688-e694-4ebe-8861-0c4816bf10a7.png	photo.png	image/png	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:37:50.873261+05:30	2026-12-26 14:37:50.861436+05:30	2026-12-26 14:37:50.874209+05:30	test.staff@firstgear.local	1
690c786f-8a65-4be9-a61c-4a1d472242f4	8bed5975-9db8-419d-af17-e6f29767721e	Sakshi Kulkarni	ID_PROOF	1039	learner-docs/63051c49-c7f0-4a14-a66f-0d6ad02807a1.pdf	id.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:37:51.940755+05:30	2026-12-26 14:37:51.931732+05:30	2026-12-26 14:37:51.940755+05:30	test.staff@firstgear.local	1
6e3334cc-139f-4d6a-8b14-e60dca2d9034	ed0645ca-59be-4883-8c9c-5bff41bf3e15	Ananya Rane	AGE_PROOF	\N	learner-docs/2e79528c-8537-486f-b809-cef73a5d3f34.pdf	age.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:37:50.647503+05:30	2026-12-26 14:37:50.622274+05:30	2026-12-26 14:37:50.648585+05:30	test.staff@firstgear.local	1
c71fce39-a629-45b7-839e-a637c8f4c3d1	19bc9c59-bb06-4554-9fd8-3239d1b060ec	Tejas Bhosale	ID_PROOF	1032	learner-docs/afe1aacb-fa2e-42fd-af96-a1523f598a97.pdf	id.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:37:50.905113+05:30	2026-12-26 14:37:50.884984+05:30	2026-12-26 14:37:50.905113+05:30	test.staff@firstgear.local	1
4e987835-c058-40a4-a003-8b2cc2e79c34	19bc9c59-bb06-4554-9fd8-3239d1b060ec	Tejas Bhosale	ADDRESS_PROOF	\N	learner-docs/1285f746-ccfd-4d99-8bde-4ab92c70d516.pdf	addr.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:37:50.947403+05:30	2026-12-26 14:37:50.941043+05:30	2026-12-26 14:37:50.948401+05:30	test.staff@firstgear.local	1
dd65580c-3670-4fcb-9a9d-be73616868a4	8bed5975-9db8-419d-af17-e6f29767721e	Sakshi Kulkarni	DRIVING_LICENCE	2039	learner-docs/f4fb0049-f615-4326-ab8f-091bc7983dd0.pdf	dl.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:37:51.957437+05:30	2026-12-26 14:37:51.94806+05:30	2026-12-26 14:37:51.959145+05:30	test.staff@firstgear.local	1
235592dd-3b4e-4906-8c62-4abc62d87dd2	19bc9c59-bb06-4554-9fd8-3239d1b060ec	Tejas Bhosale	AGE_PROOF	\N	learner-docs/d643561b-c659-4046-b609-c59520fdab4f.pdf	age.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:37:50.950714+05:30	2026-12-26 14:37:50.950714+05:30	2026-12-26 14:37:50.950714+05:30	test.staff@firstgear.local	1
dbe46a34-d0a8-4e7a-8993-318145b0e4c9	40284968-4e4a-4648-bef9-f23f0f360234	Sneha Kale	PHOTO	\N	learner-docs/22344e3a-2ddf-401e-a5f6-28f56cbd21dc.png	photo.png	image/png	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:38:49.102302+05:30	2026-12-26 14:38:49.09451+05:30	2026-12-26 14:38:49.104301+05:30	test.staff@firstgear.local	1
802a9761-09c5-42d7-87f3-8e33bf27314d	40284968-4e4a-4648-bef9-f23f0f360234	Sneha Kale	ID_PROOF	1049	learner-docs/b1682cfd-183e-4ec1-9937-9c0654545404.pdf	id.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:38:49.143992+05:30	2026-12-26 14:38:49.128201+05:30	2026-12-26 14:38:49.148969+05:30	test.staff@firstgear.local	1
cc849809-c810-425f-8b26-36d8cbc46782	40284968-4e4a-4648-bef9-f23f0f360234	Sneha Kale	DRIVING_LICENCE	2049	learner-docs/24ab2cfc-449d-41fa-bd9e-6fe123f0c5fa.pdf	dl.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:38:49.172479+05:30	2026-12-26 14:38:49.163459+05:30	2026-12-26 14:38:49.177318+05:30	test.staff@firstgear.local	1
5b40ff9e-d31e-4e3d-b767-b82fa457ab0c	9a07d8fe-c563-4c9b-995c-9ee12e7dc091	Varun Naik	PHOTO	\N	learner-docs/a582f840-462f-40fd-9f78-4c2363edeaea.png	photo.png	image/png	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:38:49.431548+05:30	2026-12-26 14:38:49.424494+05:30	2026-12-26 14:38:49.433587+05:30	test.staff@firstgear.local	1
7cfddef0-6575-4487-83f5-aec2d345200b	9a07d8fe-c563-4c9b-995c-9ee12e7dc091	Varun Naik	ID_PROOF	1050	learner-docs/f2aca60f-c94f-44d5-ad5f-09a16f368f28.pdf	id.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:38:49.46537+05:30	2026-12-26 14:38:49.445244+05:30	2026-12-26 14:38:49.46537+05:30	test.staff@firstgear.local	1
954b1c74-2f3b-414d-b9f4-2089d95c95d6	9a07d8fe-c563-4c9b-995c-9ee12e7dc091	Varun Naik	ADDRESS_PROOF	\N	learner-docs/ea0752b8-775c-415a-927a-71de9c93671f.pdf	addr.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:38:49.494503+05:30	2026-12-26 14:38:49.485581+05:30	2026-12-26 14:38:49.495505+05:30	test.staff@firstgear.local	1
90b479d8-dc5d-4701-a8c2-bfe4c627e94e	9a07d8fe-c563-4c9b-995c-9ee12e7dc091	Varun Naik	AGE_PROOF	\N	learner-docs/da98f559-a24c-40f3-a121-eb0fe2590892.pdf	age.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:38:49.517206+05:30	2026-12-26 14:38:49.510204+05:30	2026-12-26 14:38:49.518208+05:30	test.staff@firstgear.local	1
a8ab8da6-268d-41ac-926c-a84bf16a56b7	99882b7d-0b1c-4238-b302-772ef279ab85	Kavya Bhosale	PHOTO	\N	learner-docs/a24c3c06-0eb6-465d-99a6-9172a0826f62.png	photo.png	image/png	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:38:49.783081+05:30	2026-12-26 14:38:49.778395+05:30	2026-12-26 14:38:49.783081+05:30	test.staff@firstgear.local	1
867a71f6-92e4-415c-a819-3c7b758640b1	99882b7d-0b1c-4238-b302-772ef279ab85	Kavya Bhosale	ID_PROOF	1051	learner-docs/c4609d99-a0f9-4240-9f0f-2ea6f460fd7a.pdf	id.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:38:49.807981+05:30	2026-12-26 14:38:49.802396+05:30	2026-12-26 14:38:49.808982+05:30	test.staff@firstgear.local	1
f5b09ed3-a05c-44b8-8c53-87573daaf8d7	99882b7d-0b1c-4238-b302-772ef279ab85	Kavya Bhosale	ADDRESS_PROOF	\N	learner-docs/82b2b039-9ad3-4ac4-a1d0-f69dbab93f99.pdf	addr.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:38:49.859682+05:30	2026-12-26 14:38:49.842125+05:30	2026-12-26 14:38:49.860781+05:30	test.staff@firstgear.local	1
2004c3e1-cec8-4215-a203-b535364979e0	99882b7d-0b1c-4238-b302-772ef279ab85	Kavya Bhosale	AGE_PROOF	\N	learner-docs/b5011db4-908a-4c09-b513-7bd1409fe9d2.pdf	age.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:38:49.879418+05:30	2026-12-26 14:38:49.872939+05:30	2026-12-26 14:38:49.880979+05:30	test.staff@firstgear.local	1
d4c3a9e6-b0c7-47d9-a16f-6d40caea56e8	e114e8b0-a87f-4229-841d-f15c54b8d8ca	Tejas Salunkhe	PHOTO	\N	learner-docs/62ea38f8-dfcd-4890-b6ca-7cfb73e27a24.png	photo.png	image/png	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:38:50.089522+05:30	2026-12-26 14:38:50.079438+05:30	2026-12-26 14:38:50.091651+05:30	test.staff@firstgear.local	1
2e1cf476-aad7-42df-906a-e29580d89275	e114e8b0-a87f-4229-841d-f15c54b8d8ca	Tejas Salunkhe	ID_PROOF	1052	learner-docs/5bdc83c2-2132-462c-ae1e-ebe5e29f5ba2.pdf	id.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:38:50.120143+05:30	2026-12-26 14:38:50.1127+05:30	2026-12-26 14:38:50.123956+05:30	test.staff@firstgear.local	1
49ff1e4e-efd2-41af-af3a-bc1d6002430a	e114e8b0-a87f-4229-841d-f15c54b8d8ca	Tejas Salunkhe	ADDRESS_PROOF	\N	learner-docs/29ae0a34-b6fc-4e9c-b783-c30090d07077.pdf	addr.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:38:50.142819+05:30	2026-12-26 14:38:50.130328+05:30	2026-12-26 14:38:50.144704+05:30	test.staff@firstgear.local	1
d0801d89-5285-4437-a6aa-75a562355e99	e114e8b0-a87f-4229-841d-f15c54b8d8ca	Tejas Salunkhe	AGE_PROOF	\N	learner-docs/333ab149-ae1e-4a28-8ed6-42da2212f404.pdf	age.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:38:50.173905+05:30	2026-12-26 14:38:50.156061+05:30	2026-12-26 14:38:50.174906+05:30	test.staff@firstgear.local	1
d95328bc-a154-4765-a759-1c3239b79625	b76ada6c-13be-41b7-a479-618ae5669367	Tanvi Deshmukh	PHOTO	\N	learner-docs/b8e5dd9c-2866-4d00-8a3e-5c1d25ee5b17.png	photo.png	image/png	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:38:50.425498+05:30	2026-12-26 14:38:50.407895+05:30	2026-12-26 14:38:50.426494+05:30	test.staff@firstgear.local	1
95a1e31c-be30-4ceb-acc2-21dcb615349b	b76ada6c-13be-41b7-a479-618ae5669367	Tanvi Deshmukh	ID_PROOF	1053	learner-docs/24269cf9-c40b-4089-a206-0ef8e25d0748.pdf	id.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:38:50.443543+05:30	2026-12-26 14:38:50.439572+05:30	2026-12-26 14:38:50.443543+05:30	test.staff@firstgear.local	1
5f38b984-447d-4b71-838c-fe18d9cbe4f8	b76ada6c-13be-41b7-a479-618ae5669367	Tanvi Deshmukh	ADDRESS_PROOF	\N	learner-docs/f493c0e0-069c-4e50-a1f3-afa39b808967.pdf	addr.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:38:50.464492+05:30	2026-12-26 14:38:50.458046+05:30	2026-12-26 14:38:50.466524+05:30	test.staff@firstgear.local	1
9877c87d-3046-42e1-97ae-1c13c8729f28	b76ada6c-13be-41b7-a479-618ae5669367	Tanvi Deshmukh	AGE_PROOF	\N	learner-docs/28883639-615d-44ad-89e4-3825dd6a77df.pdf	age.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:38:50.486396+05:30	2026-12-26 14:38:50.47905+05:30	2026-12-26 14:38:50.488442+05:30	test.staff@firstgear.local	1
396f5899-3dcb-40f4-be14-6107caef66c7	b2305bdf-f8bc-4f6e-a438-a6b21b2de052	Karan Kadam	PHOTO	\N	learner-docs/86bce5ad-8ed2-46d8-8eb3-2ad60df10bbe.png	photo.png	image/png	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:38:50.742211+05:30	2026-12-26 14:38:50.736512+05:30	2026-12-26 14:38:50.743592+05:30	test.staff@firstgear.local	1
ef76484f-fa10-41ba-8e00-b50bfdc1e5e6	b2305bdf-f8bc-4f6e-a438-a6b21b2de052	Karan Kadam	ID_PROOF	1054	learner-docs/33a466f8-ab89-4ea3-a9ac-a140e58f8709.pdf	id.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:38:50.771904+05:30	2026-12-26 14:38:50.755145+05:30	2026-12-26 14:38:50.773306+05:30	test.staff@firstgear.local	1
3117a7b6-8975-4104-a8bc-af03a55644b5	b2305bdf-f8bc-4f6e-a438-a6b21b2de052	Karan Kadam	ADDRESS_PROOF	\N	learner-docs/be077c22-bd3a-417b-9ffe-b1dddcd57260.pdf	addr.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:38:50.784726+05:30	2026-12-26 14:38:50.78393+05:30	2026-12-26 14:38:50.79049+05:30	test.staff@firstgear.local	1
9206b09e-4500-472a-b3a5-2e67a356022b	b2305bdf-f8bc-4f6e-a438-a6b21b2de052	Karan Kadam	AGE_PROOF	\N	learner-docs/c0d67cef-009d-4a8e-9a54-f8a33bcf53ac.pdf	age.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:38:50.808513+05:30	2026-12-26 14:38:50.803429+05:30	2026-12-26 14:38:50.811333+05:30	test.staff@firstgear.local	1
fdb2d4ad-92b8-4df1-b39e-c0f497aa21c8	8458e74b-b00c-48a5-99e1-c499b4f44837	Saanvi Thorat	PHOTO	\N	learner-docs/8e68b1a0-85ab-4d9e-9d76-d506482433b9.png	photo.png	image/png	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:38:51.084199+05:30	2026-12-26 14:38:51.080352+05:30	2026-12-26 14:38:51.087152+05:30	test.staff@firstgear.local	1
a426db77-bc80-4d12-88be-008e8398514d	8458e74b-b00c-48a5-99e1-c499b4f44837	Saanvi Thorat	ID_PROOF	1055	learner-docs/60b5e91a-10dc-4285-b765-130bb8d0b3a9.pdf	id.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:38:51.103476+05:30	2026-12-26 14:38:51.096968+05:30	2026-12-26 14:38:51.104741+05:30	test.staff@firstgear.local	1
58cca891-441d-4e2e-9430-fc8ca7f2fc33	8458e74b-b00c-48a5-99e1-c499b4f44837	Saanvi Thorat	ADDRESS_PROOF	\N	learner-docs/3e4c26a7-bbc1-49e1-9342-85ff9ed8c4b6.pdf	addr.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:38:51.118905+05:30	2026-12-26 14:38:51.114338+05:30	2026-12-26 14:38:51.120437+05:30	test.staff@firstgear.local	1
3409c6e2-009f-4004-9536-7332bccc9fa9	8458e74b-b00c-48a5-99e1-c499b4f44837	Saanvi Thorat	AGE_PROOF	\N	learner-docs/2670848a-e3a9-4249-9566-3f3c5fcabe01.pdf	age.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:38:51.154063+05:30	2026-12-26 14:38:51.133011+05:30	2026-12-26 14:38:51.154063+05:30	test.staff@firstgear.local	1
94228cc0-d133-41c2-9eb0-3cfe44df3a1b	eae1e5b5-04a9-4e46-853b-e707a9c7243c	Aniket Deshmukh	PHOTO	\N	learner-docs/082e502e-cbf9-41f1-8147-e0c0b85533e5.png	photo.png	image/png	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:38:51.509155+05:30	2026-12-26 14:38:51.490048+05:30	2026-12-26 14:38:51.510152+05:30	test.staff@firstgear.local	1
006b52a7-07d5-4ee0-a09f-c7d2386372a1	fb737881-6ede-4096-a010-16a2b4a2d9b7	Aditi More	ADDRESS_PROOF	\N	learner-docs/9214269e-9237-4014-bd0a-49cdaa9ff816.pdf	addr.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:38:51.925149+05:30	2026-12-26 14:38:51.917147+05:30	2026-12-26 14:38:51.925623+05:30	test.staff@firstgear.local	1
3a5319db-12af-46c2-a19c-1cd9e6f7d603	eae1e5b5-04a9-4e46-853b-e707a9c7243c	Aniket Deshmukh	ID_PROOF	1056	learner-docs/325143db-d7d8-4163-8dc8-172d132a3531.pdf	id.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:38:51.557017+05:30	2026-12-26 14:38:51.539233+05:30	2026-12-26 14:38:51.559011+05:30	test.staff@firstgear.local	1
ee439bd5-1457-4d5e-a3f4-4791bc8c013d	fb737881-6ede-4096-a010-16a2b4a2d9b7	Aditi More	AGE_PROOF	\N	learner-docs/955a0fa6-42b5-43e6-ada8-1b1d02fe5ae5.pdf	age.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:38:51.942377+05:30	2026-12-26 14:38:51.935662+05:30	2026-12-26 14:38:51.942377+05:30	test.staff@firstgear.local	1
35eb4e6a-b140-4d72-9fa8-3491eb10eed7	fd969c07-c8a3-48ae-8d97-dd9467ce7910	Kavya Salunkhe	PHOTO	\N	learner-docs/5e1fdc42-fd4f-48c1-a04d-aa18966d7750.png	photo.png	image/png	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:38:52.239833+05:30	2026-12-26 14:38:52.231028+05:30	2026-12-26 14:38:52.240856+05:30	test.staff@firstgear.local	1
da933108-7cce-4df1-be53-400ad434120c	fd969c07-c8a3-48ae-8d97-dd9467ce7910	Kavya Salunkhe	ID_PROOF	1059	learner-docs/a649949a-864b-45fa-9d5f-751832162361.pdf	id.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:38:52.25932+05:30	2026-12-26 14:38:52.253795+05:30	2026-12-26 14:38:52.25932+05:30	test.staff@firstgear.local	1
cd5c0e76-7f7b-471d-b875-851ef99b6d0c	eae1e5b5-04a9-4e46-853b-e707a9c7243c	Aniket Deshmukh	ADDRESS_PROOF	\N	learner-docs/249a7fa9-fad3-414c-82f3-f5c6921ca4c9.pdf	addr.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:38:51.575289+05:30	2026-12-26 14:38:51.569397+05:30	2026-12-26 14:38:51.57629+05:30	test.staff@firstgear.local	1
6d312ca5-52b9-4a90-9d8b-b1d211f6a820	fb737881-6ede-4096-a010-16a2b4a2d9b7	Aditi More	PHOTO	\N	learner-docs/fcf9e641-1f75-4690-9433-5002e8d8abd2.png	photo.png	image/png	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:38:51.875086+05:30	2026-12-26 14:38:51.868839+05:30	2026-12-26 14:38:51.87547+05:30	test.staff@firstgear.local	1
98b10884-689d-4edb-b8d2-461d0cbb1fe1	fd969c07-c8a3-48ae-8d97-dd9467ce7910	Kavya Salunkhe	DRIVING_LICENCE	2059	learner-docs/db0e3280-6f4f-4dbe-9bc1-cf86b77b2eea.pdf	dl.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:38:52.283084+05:30	2026-12-26 14:38:52.274559+05:30	2026-12-26 14:38:52.283084+05:30	test.staff@firstgear.local	1
49a4779a-a99d-44bc-9653-35694b7adc02	eae1e5b5-04a9-4e46-853b-e707a9c7243c	Aniket Deshmukh	AGE_PROOF	\N	learner-docs/ede1c410-2967-4736-86e5-a9065f6c68a9.pdf	age.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:38:51.607248+05:30	2026-12-26 14:38:51.600104+05:30	2026-12-26 14:38:51.607949+05:30	test.staff@firstgear.local	1
8fbf808f-575e-4455-bb80-1c08875581f8	fb737881-6ede-4096-a010-16a2b4a2d9b7	Aditi More	ID_PROOF	1057	learner-docs/70776c1d-9208-4e59-a1ff-a4f22530f1ef.pdf	id.pdf	application/pdf	VERIFIED	\N	test.staff@firstgear.local	2026-12-26 14:38:51.906039+05:30	2026-12-26 14:38:51.896357+05:30	2026-12-26 14:38:51.907039+05:30	test.staff@firstgear.local	1
\.


--
-- Data for Name: licence_case; Type: TABLE DATA; Schema: learner; Owner: -
--

COPY learner.licence_case (id, learner_id, enrolment_id, learner_name, learner_phone, learner_email, course_name, vehicle_type, handled_by, stage, missing_documents, ll_application_no, ll_test_at, ll_number, ll_issued_on, dl_eligible_on, ll_expires_on, mock_ready, mock_last_score, dl_test_at, dl_attempts, passed_first_try, test_vehicle_id, test_vehicle_code, dl_number, dl_issued_on, created_at, updated_at, created_by_email, version) FROM stdin;
fc7920e9-2a4b-405c-bcbe-3ea446fcd141	22321a97-db3c-4f4b-b900-662a97353116	41b90c2a-a8bf-4bd6-9369-2ae1ef05060c	Meera Shinde	9860000006	learner.local.6@demo.firstgear.test	Car Learner + Licence Course	CAR	SCHOOL	DL_TEST_BOOKED	\N	MH12-APP-local-006	\N	MH12/LL/2026/1006	2026-11-15	2026-12-15	2027-05-15	f	\N	2027-01-02 14:25:39+05:30	0	\N	10000000-0000-0000-0000-000000000001	CAR-01	\N	\N	2026-12-26 14:25:43.695985+05:30	2026-12-26 14:25:43.911186+05:30	test.staff@firstgear.local	3
53ad9790-1c3e-4830-a999-2f677db3799e	50f9c819-606d-4f8c-8614-631b8b808ec9	02b271b2-268a-4ab5-8999-3796c6b201cb	Dev Naik	9860000007	learner.local.7@demo.firstgear.test	Car Learner + Licence Course	CAR	SCHOOL	DL_TEST_BOOKED	\N	MH12-APP-local-007	\N	MH12/LL/2026/1007	2026-11-14	2026-12-14	2027-05-14	f	\N	2027-01-03 14:25:39+05:30	0	\N	10000000-0000-0000-0000-000000000001	CAR-01	\N	\N	2026-12-26 14:25:44.159645+05:30	2026-12-26 14:25:44.340151+05:30	test.staff@firstgear.local	3
e25d3ca4-e6d2-4d47-b88a-eb9e871e0e29	4f9022cd-751f-41c4-a967-67a3ebc4dec8	56af2e05-8883-4551-aba1-94d38dc94022	Pooja Rane	9860000008	learner.local.8@demo.firstgear.test	Car Learner + Licence Course	CAR	SCHOOL	DL_TEST_BOOKED	\N	MH12-APP-local-008	\N	MH12/LL/2026/1008	2026-11-13	2026-12-13	2027-05-13	f	\N	2027-01-04 14:25:39+05:30	0	\N	10000000-0000-0000-0000-000000000001	CAR-01	\N	\N	2026-12-26 14:25:44.5283+05:30	2026-12-26 14:25:44.726731+05:30	test.staff@firstgear.local	3
7d35b6f6-876a-45e5-aa27-4c39d7210a36	b409f85a-e268-4ce2-ba4b-4306ce97304a	46c3ee70-5ac4-47b1-8c93-5a8d937fe1fc	Rhea More	9860000010	learner.local.10@demo.firstgear.test	Two Wheeler Course	SCOOTER	LEARNER	LL_TEST_BOOKED	\N	MH12-APP-local-010	2027-01-08 14:25:39+05:30	\N	\N	\N	\N	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:25:45.219953+05:30	2026-12-26 14:25:45.342428+05:30	test.staff@firstgear.local	2
501a4cdf-22e2-4ccd-a315-7f10bd3ab86b	c31ddb77-15d4-46d9-9b50-e57fbf1a7e88	bf7357d4-ab1f-419a-b6f1-332071aca1ff	Nikhil Kulkarni	9860000011	learner.local.11@demo.firstgear.test	Two Wheeler Course	SCOOTER	LEARNER	LL_TEST_BOOKED	\N	MH12-APP-local-011	2027-01-09 14:25:39+05:30	\N	\N	\N	\N	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:25:45.549695+05:30	2026-12-26 14:25:45.660851+05:30	test.staff@firstgear.local	2
1ce7f8d4-26b8-465b-a827-a86a1833cbd8	5984d517-ee21-4247-ade2-3c40d084880c	da4da793-6c99-4d0d-911c-df4a305c3e90	Ameya Bhosale	9860000003	learner.local.3@demo.firstgear.test	Car Learner Course	CAR	LEARNER	PASSED	\N	MH12-APP-local-003	\N	MH12/LL/2026/1003	2026-11-18	2026-12-18	2027-05-18	f	\N	2026-12-26 14:25:45+05:30	1	t	\N	\N	\N	\N	2026-12-26 14:25:42.3114+05:30	2026-12-26 14:26:55.261081+05:30	test.staff@firstgear.local	4
dca16698-6515-458f-8e4a-ae56d593c430	5273cc8b-2658-4f8c-a7f3-ec80a1476866	cb58e87f-04b3-43e9-a293-039b57fd97ca	Isha Jadhav	9860000004	learner.local.4@demo.firstgear.test	Car Learner Course	CAR	LEARNER	RETEST_NEEDED	\N	MH12-APP-local-004	\N	MH12/LL/2026/1004	2026-11-17	2026-12-17	2027-05-17	f	\N	2026-12-26 14:25:45+05:30	1	\N	\N	\N	\N	\N	2026-12-26 14:25:42.710088+05:30	2026-12-26 14:26:55.271136+05:30	test.staff@firstgear.local	4
a7d008e0-1d52-4ef8-9768-196bf7e14486	c32189b3-8887-44f3-a66f-65ab68a79422	fd2c45a9-71e7-4db2-9267-a31b14720030	Arjun Thorat	9860000005	learner.local.5@demo.firstgear.test	Car Learner + Licence Course	CAR	SCHOOL	PASSED	\N	MH12-APP-local-005	\N	MH12/LL/2026/1005	2026-11-16	2026-12-16	2027-05-16	f	\N	2026-12-26 14:25:46+05:30	1	t	10000000-0000-0000-0000-000000000001	CAR-01	\N	\N	2026-12-26 14:25:43.206184+05:30	2026-12-26 14:26:55.291741+05:30	test.staff@firstgear.local	4
96b7f48a-0cb1-4ac2-9f2e-92aaca7d7c96	5da934d3-dc08-4791-98e3-247822471643	843c6daa-b10a-41b3-b4c1-c355ad4fa0fa	Pranav Gaikwad	9860000013	learner.local.13@demo.firstgear.test	Car Learner Course	CAR	LEARNER	DOCS_COLLECTED	\N	\N	\N	\N	\N	\N	\N	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:34:02.176926+05:30	2026-12-26 14:34:02.176926+05:30	test.staff@firstgear.local	0
c60e137d-2de1-43a8-af4e-ac3cc8bd83ee	da671fe5-d37f-4786-a09a-b5b777ee5686	f0733e95-032d-4d83-bcea-f0a5a58df08d	Sneha Deshmukh	9860000014	learner.local.14@demo.firstgear.test	Car Learner Course	CAR	LEARNER	DOCS_COLLECTED	\N	\N	\N	\N	\N	\N	\N	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:34:02.421652+05:30	2026-12-26 14:34:02.421652+05:30	test.staff@firstgear.local	0
860f726a-ad62-4cc0-8d27-8ca8fc7638d1	b68e3c67-869d-411f-a28b-5909ce60fff4	d5b5ef7a-e83b-42a0-8e6c-646604d8106a	Aarohi Patil	9860000020	learner.local.20@demo.firstgear.test	Two Wheeler Course	SCOOTER	LEARNER	DOCS_PENDING	{ID_PROOF,ADDRESS_PROOF,AGE_PROOF,PHOTO}	\N	\N	\N	\N	\N	\N	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:34:03.597504+05:30	2026-12-26 14:34:03.597504+05:30	test.staff@firstgear.local	0
5576447e-5ea3-46ae-ba5b-90795138ebed	add2e817-2288-4cf4-9c5b-81554be9c398	03a6b023-1acb-4d98-b134-ca28d41b25ce	Tejas Pawar	9860000021	learner.local.21@demo.firstgear.test	Two Wheeler Course	SCOOTER	LEARNER	DOCS_PENDING	{ID_PROOF,ADDRESS_PROOF,AGE_PROOF,PHOTO}	\N	\N	\N	\N	\N	\N	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:34:03.658318+05:30	2026-12-26 14:34:03.658318+05:30	test.staff@firstgear.local	0
1273aa34-8417-4005-bb48-93cf21513d60	2a7d1c09-fe78-45ac-b6ed-b7a940f30461	86c4efb4-09e7-44a0-855c-2927abe8dedf	Aditi Sawant	9860000022	learner.local.22@demo.firstgear.test	Car Learner Course	CAR	LEARNER	DOCS_PENDING	{ID_PROOF,ADDRESS_PROOF,AGE_PROOF,PHOTO}	\N	\N	\N	\N	\N	\N	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:34:03.718624+05:30	2026-12-26 14:34:03.718624+05:30	test.staff@firstgear.local	0
6c7cd3da-9cbc-41ba-817d-ce1f1c19ac15	230bf71d-21d6-4889-89c6-7a2338ccb7be	ac7b1ad1-f324-4608-9e63-f1f1cf02d95b	Yash Bhosale	9860000023	learner.local.23@demo.firstgear.test	Car Learner Course	CAR	LEARNER	DOCS_PENDING	{ID_PROOF,ADDRESS_PROOF,AGE_PROOF,PHOTO}	\N	\N	\N	\N	\N	\N	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:34:03.779566+05:30	2026-12-26 14:34:03.779566+05:30	test.staff@firstgear.local	0
bec1a853-fce7-4de5-8f11-ec0716e649b2	07ed7c59-05d1-42eb-9625-e7c25b647bf2	268c1ff1-863a-4349-a30c-c5680a6664f3	Isha Jadhav	9860000024	learner.local.24@demo.firstgear.test	Car Learner Course	CAR	LEARNER	CLOSED	{ID_PROOF,ADDRESS_PROOF,AGE_PROOF,PHOTO}	\N	\N	\N	\N	\N	\N	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:34:03.838815+05:30	2026-12-26 14:34:51.64193+05:30	test.staff@firstgear.local	1
5197f62b-09d4-4745-8524-9c84c5af2fb6	eb01a985-386c-43ce-8179-9a4373887d89	9c0c365c-0768-4d9b-8557-13fc1335aac5	Sahil Joshi	9860000017	learner.local.17@demo.firstgear.test	Car Learner + Licence Course	CAR	SCHOOL	LL_ISSUED	\N	MH12-DEMO-17	\N	MH12/LL/2026/DEMO17	2026-12-14	2027-01-13	2027-06-14	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:34:03.089564+05:30	2026-12-26 14:34:51.69759+05:30	test.staff@firstgear.local	2
0a7f9bd7-423c-4c57-be80-ac150553b77e	739ee8b4-8a03-47ce-8128-a82123db8d9b	685a6fdc-8141-4586-a897-5b1e04624696	Vaishnavi Kadam	9860000016	learner.local.16@demo.firstgear.test	Car Learner + Licence Course	CAR	SCHOOL	LL_APPLIED	\N	MH12-DEMO-16	\N	\N	\N	\N	\N	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:34:02.900645+05:30	2026-12-26 14:34:51.705751+05:30	test.staff@firstgear.local	1
a6a56d8f-f918-4a23-8d19-2c4980da3ae2	6b8b9a0d-9785-4981-9c74-da7b79e8676a	26b71836-c48a-4bed-9fd5-30c3c4d8b398	Rohan Apte	9860000015	learner.local.15@demo.firstgear.test	Car Learner + Licence Course	CAR	SCHOOL	LL_APPLIED	\N	MH12-DEMO-15	\N	\N	\N	\N	\N	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:34:02.69121+05:30	2026-12-26 14:34:51.713288+05:30	test.staff@firstgear.local	1
69025863-e40b-4e54-ad24-b4ecd4bbdfcd	97e46b81-7b94-4abc-9f42-efa8aae78e30	7bfefb55-4c82-4236-aeaa-4ca1acec1dd3	Aditi Sawant	9860000002	learner.local.2@demo.firstgear.test	Car Learner Course	CAR	LEARNER	DL_ISSUED	\N	MH12-APP-local-002	\N	MH12/LL/2026/1002	2026-11-19	2026-12-19	2027-05-19	f	\N	2026-12-26 14:25:45+05:30	1	t	\N	\N	MH12DEMO0002	2026-12-26	2026-12-26 14:25:41.878001+05:30	2026-12-26 14:34:51.721655+05:30	test.staff@firstgear.local	5
e4141a3f-2563-43c0-af46-14cc9f7872c2	d3423994-4904-424f-aeec-06b9c2e47414	d07fce93-b84b-477d-882a-faf4df0780af	Aditya Pawar	9860000001	learner.local.1@demo.firstgear.test	Two Wheeler Course	SCOOTER	LEARNER	DL_ISSUED	\N	MH12-APP-local-001	\N	MH12/LL/2026/1001	2026-11-20	2026-12-20	2027-05-20	f	\N	2026-12-26 14:25:44+05:30	1	t	\N	\N	MH12DEMO0001	2026-12-26	2026-12-26 14:25:41.388643+05:30	2026-12-26 14:34:51.739152+05:30	test.staff@firstgear.local	5
b0b7f9af-781d-4328-aa21-753c9267277f	c1c031dc-1761-434e-b8bf-2d733ff64bc1	39d28575-6c93-4d87-aee0-c6ad3b02416a	Aarohi Patil	9860000000	test.learner@firstgear.local	Two Wheeler Course	SCOOTER	LEARNER	PASSED	\N	MH12-APP-local-000	\N	MH12/LL/2026/1000	2026-11-21	2026-12-21	2027-05-21	f	20	2026-12-26 14:25:44+05:30	1	t	\N	\N	\N	\N	2026-12-26 14:25:40.388255+05:30	2026-12-26 14:34:51.877418+05:30	test.staff@firstgear.local	5
229d6cec-cfdf-411e-a6aa-ebb430373153	a0b1c28e-55fb-4f80-a14a-a0c8cfed8cdf	6c70e9cb-13b1-4290-afd2-ff54159f5860	Gauri Kale	9860000018	learner.local.18@demo.firstgear.test	Car Learner + Licence Course	CAR	SCHOOL	LL_EXPIRED	\N	MH12-DEMO-18	\N	MH12/LL/2026/DEMO18	2026-05-10	2026-06-09	2026-11-10	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:34:03.355263+05:30	2026-12-26 14:35:38.738735+05:30	test.staff@firstgear.local	4
6b52c4ef-8436-4557-a6c4-065925791fd1	ca060d8b-bb20-4ab9-a727-a51cd7d7bf29	e8ffa24f-7a21-4d11-a9d0-3efb0803f039	Pooja Kadam	9860000025	learner.pune.25@demo.firstgear.test	Car Learner + Licence Course	CAR	SCHOOL	DOCS_COLLECTED	\N	\N	\N	\N	\N	\N	\N	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:37:48.725167+05:30	2026-12-26 14:37:48.725167+05:30	test.staff@firstgear.local	0
3c42b851-9875-434a-befb-6f347e87a262	68d1665c-b287-4a8a-a754-f66553372def	d7d9187c-a7b2-4275-bbd1-1595294d64ce	Yash More	9860000026	learner.pune.26@demo.firstgear.test	Car Learner + Licence Course	CAR	SCHOOL	DOCS_COLLECTED	\N	\N	\N	\N	\N	\N	\N	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:37:49.114092+05:30	2026-12-26 14:37:49.114092+05:30	test.staff@firstgear.local	0
eab54064-21f9-4f01-8e9f-f0529bf4b07a	66d76045-d92a-4100-865c-07b5e03304be	d29af2b4-13cc-4fa4-90b8-fc320a0a4a95	Sahil More	9860000027	learner.pune.27@demo.firstgear.test	Car Learner + Licence Course	CAR	SCHOOL	DOCS_COLLECTED	\N	\N	\N	\N	\N	\N	\N	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:37:49.524945+05:30	2026-12-26 14:37:49.524945+05:30	test.staff@firstgear.local	0
b80fc74b-8727-4e06-9fd9-f030f2d2a045	bce39c75-ba31-4f2d-8f7e-b6fae8bd4b3c	244e0a82-a663-4f45-ac53-b77643ff8187	Sahil Kulkarni	9860000028	learner.pune.28@demo.firstgear.test	Car Learner + Licence Course	CAR	SCHOOL	DOCS_COLLECTED	\N	\N	\N	\N	\N	\N	\N	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:37:49.829687+05:30	2026-12-26 14:37:49.829687+05:30	test.staff@firstgear.local	0
953a4c43-b64e-4ea8-9a45-af62f74e9f58	9ae016f4-4538-48c2-8a04-3e34bfcc2856	07750562-16ee-4b7d-bc66-fcef6719e45f	Pranav Chavan	9860000030	learner.pune.30@demo.firstgear.test	Two Wheeler Course	SCOOTER	LEARNER	DOCS_COLLECTED	\N	\N	\N	\N	\N	\N	\N	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:37:50.318995+05:30	2026-12-26 14:37:50.318995+05:30	test.staff@firstgear.local	0
a8206b69-db2a-4b83-8c50-ffa9621dffa2	65f1b5d3-77ba-4063-a41a-7b3bf5902a4b	da62e760-7603-48d2-b420-79f061624a96	Nandini More	9860000036	learner.pune.36@demo.firstgear.test	Car Learner + Licence Course	CAR	SCHOOL	DOCS_PENDING	{ID_PROOF,ADDRESS_PROOF,AGE_PROOF,PHOTO}	\N	\N	\N	\N	\N	\N	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:37:51.480691+05:30	2026-12-26 14:37:51.480691+05:30	test.staff@firstgear.local	0
432d3850-e743-4e7b-be3d-56fe9d92ce67	082a4b00-7318-4626-b0dc-02cd8dfb2afd	5bc4b03f-4f4a-4f5e-a3ee-62a3042463b6	Karan Sawant	9860000041	learner.pune.41@demo.firstgear.test	Two Wheeler Course	SCOOTER	LEARNER	DOCS_PENDING	{ID_PROOF,ADDRESS_PROOF,AGE_PROOF,PHOTO}	\N	\N	\N	\N	\N	\N	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:37:52.276298+05:30	2026-12-26 14:37:52.276298+05:30	test.staff@firstgear.local	0
d5325a0c-8f81-458f-9967-bdc0a6182773	1d9350b8-1736-43c6-9c4c-8c46c9929adc	6303adf4-8b8c-4bcf-a990-27fffaece477	Pranav Kale	9860000046	learner.pune.46@demo.firstgear.test	Car Learner + Licence Course	CAR	SCHOOL	DOCS_PENDING	{ID_PROOF,ADDRESS_PROOF,AGE_PROOF,PHOTO}	\N	\N	\N	\N	\N	\N	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:37:52.951264+05:30	2026-12-26 14:37:52.951264+05:30	test.staff@firstgear.local	0
00196a8d-ea4d-4c72-93fb-78bb5395ae02	661272ce-16a8-4d27-b6d6-e1b5a8b06b7b	46ba731c-7153-46fb-94b4-355622b59d57	Nandini Rane	9860000034	learner.pune.34@demo.firstgear.test	Car Learner Course	CAR	LEARNER	DOCS_PENDING	{ID_PROOF,ADDRESS_PROOF,AGE_PROOF,PHOTO}	\N	\N	\N	\N	\N	\N	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:37:51.222555+05:30	2026-12-26 14:37:51.222555+05:30	test.staff@firstgear.local	0
397e52b4-cba2-44a1-8f51-fdbcf0665382	00e36a75-7faa-409c-9ec1-270873b80cc8	ec8cbb8d-694d-4f86-b718-3e4f31358659	Aarav Kadam	9860000037	learner.pune.37@demo.firstgear.test	Car Learner + Licence Course	CAR	SCHOOL	DOCS_PENDING	{ID_PROOF,ADDRESS_PROOF,AGE_PROOF,PHOTO}	\N	\N	\N	\N	\N	\N	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:37:51.611987+05:30	2026-12-26 14:37:51.611987+05:30	test.staff@firstgear.local	0
2c994645-d06c-4cbe-a23a-96e40acdb50f	11f7d9c8-44ee-45fd-8a36-a566266865dd	fd5eac84-e72d-44f5-b84e-4e56c1e81b98	Yash Sawant	9860000042	learner.pune.42@demo.firstgear.test	Car Learner Course	CAR	LEARNER	DOCS_PENDING	{ID_PROOF,ADDRESS_PROOF,AGE_PROOF,PHOTO}	\N	\N	\N	\N	\N	\N	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:37:52.396715+05:30	2026-12-26 14:37:52.396715+05:30	test.staff@firstgear.local	0
33f69e02-82f5-4eb9-a5d1-f656df0c1fa8	ec5a2f1a-c4e2-4c52-b495-b39198bb1c1e	822fd3d7-c79b-4b7d-ae90-a69e9f9fe60d	Pooja Patil	9860000044	learner.pune.44@demo.firstgear.test	Car Learner Course	CAR	LEARNER	DOCS_PENDING	{ID_PROOF,ADDRESS_PROOF,AGE_PROOF,PHOTO}	\N	\N	\N	\N	\N	\N	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:37:52.673285+05:30	2026-12-26 14:37:52.673285+05:30	test.staff@firstgear.local	0
6189a3b0-a13b-4019-ac7b-00581ae88b52	f5a8d68e-3a70-44e5-85a9-d9eddef4c85a	9febe144-fd43-4c37-b5b5-3480947a4808	Ananya Gaikwad	9860000047	learner.pune.47@demo.firstgear.test	Car Learner + Licence Course	CAR	SCHOOL	DOCS_PENDING	{ID_PROOF,ADDRESS_PROOF,AGE_PROOF,PHOTO}	\N	\N	\N	\N	\N	\N	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:37:53.121176+05:30	2026-12-26 14:37:53.121176+05:30	test.staff@firstgear.local	0
f1bde9d3-4a46-4340-a718-b54df6b5e2ad	8458e74b-b00c-48a5-99e1-c499b4f44837	9d8ff6a1-738c-4e08-93fd-f8884a887a40	Saanvi Thorat	9860000055	learner.pune.55@demo.firstgear.test	Car Learner + Licence Course	CAR	SCHOOL	LL_ISSUED	\N	PUNE-DEC-102	\N	MH12-LL-DEMO-202	2026-11-12	2026-12-12	2027-05-12	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:38:51.182476+05:30	2026-12-26 14:39:01.866253+05:30	test.staff@firstgear.local	2
454ea5f9-0f95-4431-873f-e1116b68196e	b76ada6c-13be-41b7-a479-618ae5669367	f509a2e0-1168-4af6-aae8-605d0e31804f	Tanvi Deshmukh	9860000053	learner.pune.53@demo.firstgear.test	Car Learner Course	CAR	LEARNER	LL_ISSUED	\N	PUNE-DEC-104	\N	MH12-LL-DEMO-204	2026-11-14	2026-12-14	2027-05-14	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:38:50.507667+05:30	2026-12-26 14:39:01.922293+05:30	test.staff@firstgear.local	2
a54af724-fc47-4c39-989a-3815fadfb0a2	9a07d8fe-c563-4c9b-995c-9ee12e7dc091	dc6af84a-34d7-4d29-b908-e9643803336b	Varun Naik	9860000050	learner.pune.50@demo.firstgear.test	Two Wheeler Course	SCOOTER	LEARNER	LL_APPLIED	\N	PUNE-DEC-107	\N	\N	\N	\N	\N	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:38:49.548022+05:30	2026-12-26 14:39:01.9822+05:30	test.staff@firstgear.local	1
0b00a10e-e463-4acb-8542-7ef36183fbef	19bc9c59-bb06-4554-9fd8-3239d1b060ec	34d2426a-6a78-406e-a7f2-20633bd0b13b	Tejas Bhosale	9860000032	learner.pune.32@demo.firstgear.test	Car Learner Course	CAR	LEARNER	LL_APPLIED	\N	PUNE-DEC-108	\N	\N	\N	\N	\N	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:37:50.980097+05:30	2026-12-26 14:39:01.995394+05:30	test.staff@firstgear.local	1
8cfdb3e2-d5c8-463b-bebe-f139c5b70575	ed0645ca-59be-4883-8c9c-5bff41bf3e15	1f826619-e4f5-4835-b0c1-055781377c0d	Ananya Rane	9860000031	learner.pune.31@demo.firstgear.test	Two Wheeler Course	SCOOTER	LEARNER	LL_APPLIED	\N	PUNE-DEC-109	\N	\N	\N	\N	\N	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:37:50.675856+05:30	2026-12-26 14:39:02.011148+05:30	test.staff@firstgear.local	1
1e921477-fcc3-47eb-aeb9-56d31b4a795e	a27071b1-9699-4879-ac1a-d288f820800f	e7e3a426-3042-463b-921d-226bb07a36d8	Shruti Sawant	9860000033	learner.pune.33@demo.firstgear.test	Car Learner Course	CAR	LEARNER	DOCS_PENDING	{ID_PROOF,ADDRESS_PROOF,AGE_PROOF,PHOTO}	\N	\N	\N	\N	\N	\N	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:37:51.094119+05:30	2026-12-26 14:37:51.094119+05:30	test.staff@firstgear.local	0
51d23385-8d51-402c-bad1-d6b655cc9bcd	027805bf-ed9e-41e0-8895-0931412e2d2c	df551a8e-c83d-4e9a-8d4d-2ea0dea1e546	Akshay Joshi	9860000035	learner.pune.35@demo.firstgear.test	Car Learner + Licence Course	CAR	SCHOOL	DOCS_PENDING	{ID_PROOF,ADDRESS_PROOF,AGE_PROOF,PHOTO}	\N	\N	\N	\N	\N	\N	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:37:51.367998+05:30	2026-12-26 14:37:51.367998+05:30	test.staff@firstgear.local	0
7d8c93f2-bf09-499f-9397-5beed7fb5158	d6c6c5e7-e5e0-4aa6-bdbc-d9c6ce8d06b6	0f2f543d-88b9-49bf-a7a6-be6f5eae6d94	Pooja Pawar	9860000038	learner.pune.38@demo.firstgear.test	Car Learner + Licence Course	CAR	SCHOOL	DOCS_PENDING	{ID_PROOF,ADDRESS_PROOF,AGE_PROOF,PHOTO}	\N	\N	\N	\N	\N	\N	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:37:51.73014+05:30	2026-12-26 14:37:51.73014+05:30	test.staff@firstgear.local	0
123f843d-8286-4fa4-97c3-d2041d834b99	3784f7f8-5cb2-4d74-940b-f9768e5e7172	4e6f5630-b423-487b-ae4f-0c4bac70df23	Atharva Sawant	9860000040	learner.pune.40@demo.firstgear.test	Two Wheeler Course	SCOOTER	LEARNER	DOCS_PENDING	{ID_PROOF,ADDRESS_PROOF,AGE_PROOF,PHOTO}	\N	\N	\N	\N	\N	\N	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:37:52.07882+05:30	2026-12-26 14:37:52.07882+05:30	test.staff@firstgear.local	0
5493b106-8a55-4816-8262-14d7913859ea	425f1751-a1d1-4134-a6d1-6f6009f17766	4dab93cb-9a76-4cb1-a526-3d526d64955e	Diya Kale	9860000043	learner.pune.43@demo.firstgear.test	Car Learner Course	CAR	LEARNER	DOCS_PENDING	{ID_PROOF,ADDRESS_PROOF,AGE_PROOF,PHOTO}	\N	\N	\N	\N	\N	\N	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:37:52.515572+05:30	2026-12-26 14:37:52.515572+05:30	test.staff@firstgear.local	0
3169751f-a876-47a6-aa56-fe356288185c	fe801d30-ddb5-45e0-a748-2445a92496dc	7f8e8d3e-67bc-47fb-ac6d-22b70bf514e5	Sakshi Patil	9860000045	learner.pune.45@demo.firstgear.test	Car Learner + Licence Course	CAR	SCHOOL	DOCS_PENDING	{ID_PROOF,ADDRESS_PROOF,AGE_PROOF,PHOTO}	\N	\N	\N	\N	\N	\N	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:37:52.803521+05:30	2026-12-26 14:37:52.803521+05:30	test.staff@firstgear.local	0
6ad8d1f9-272f-45e5-9e3e-3430caf5753b	94124aa8-8a77-4307-ac76-2037f91acca4	957a2031-eb10-49b6-bbb6-b69aab94976a	Yash Gokhale	9860000048	learner.pune.48@demo.firstgear.test	Car Learner + Licence Course	CAR	SCHOOL	DOCS_PENDING	{ID_PROOF,ADDRESS_PROOF,AGE_PROOF,PHOTO}	\N	\N	\N	\N	\N	\N	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:37:53.25281+05:30	2026-12-26 14:37:53.25281+05:30	test.staff@firstgear.local	0
3a8a7fb0-8aab-46dc-be06-e28c7855971a	8945997f-971e-40c1-8537-d6789a964fab	e8c18055-fdcd-4428-8cd4-9f1f4a015420	Rohan Pawar	9860000058	learner.pune.58@demo.firstgear.test	Car Learner + Licence Course	CAR	SCHOOL	DOCS_PENDING	{ID_PROOF,ADDRESS_PROOF,AGE_PROOF,PHOTO}	\N	\N	\N	\N	\N	\N	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:38:52.135817+05:30	2026-12-26 14:38:52.135817+05:30	test.staff@firstgear.local	0
8e704abd-b26e-402b-bfb8-1889d0ac100f	8b56b516-8015-42a5-b3e5-4aa81adee615	a8d28cce-73b3-417c-bcfb-059e1225f3b7	Aarav Jadhav	9860000060	learner.pune.60@demo.firstgear.test	Two Wheeler Course	SCOOTER	LEARNER	DOCS_PENDING	{ID_PROOF,ADDRESS_PROOF,AGE_PROOF,PHOTO}	\N	\N	\N	\N	\N	\N	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:38:52.374038+05:30	2026-12-26 14:38:52.374038+05:30	test.staff@firstgear.local	0
1b10a2c8-e1ce-49aa-807c-f5623097cf35	fb737881-6ede-4096-a010-16a2b4a2d9b7	6b8d2f22-fd01-4740-96d3-fbb196aac69b	Aditi More	9860000057	learner.pune.57@demo.firstgear.test	Car Learner + Licence Course	CAR	SCHOOL	LL_ISSUED	\N	PUNE-DEC-100	\N	MH12-LL-DEMO-200	2026-11-10	2026-12-10	2027-05-10	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:38:51.967988+05:30	2026-12-26 14:39:01.800212+05:30	test.staff@firstgear.local	2
416cf73f-595a-459d-b0f0-c42a739640c5	eae1e5b5-04a9-4e46-853b-e707a9c7243c	cd5973ab-d32e-48e4-86a8-f49eac81500f	Aniket Deshmukh	9860000056	learner.pune.56@demo.firstgear.test	Car Learner + Licence Course	CAR	SCHOOL	LL_ISSUED	\N	PUNE-DEC-101	\N	MH12-LL-DEMO-201	2026-11-11	2026-12-11	2027-05-11	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:38:51.621946+05:30	2026-12-26 14:39:01.831059+05:30	test.staff@firstgear.local	2
4928309e-1781-441a-acbb-08483ea6e056	b2305bdf-f8bc-4f6e-a438-a6b21b2de052	d677a685-e49b-490c-8db7-f05fcd810f4a	Karan Kadam	9860000054	learner.pune.54@demo.firstgear.test	Car Learner Course	CAR	LEARNER	LL_ISSUED	\N	PUNE-DEC-103	\N	MH12-LL-DEMO-203	2026-11-13	2026-12-13	2027-05-13	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:38:50.827105+05:30	2026-12-26 14:39:01.890572+05:30	test.staff@firstgear.local	2
472072ee-3eff-4e78-ac39-b9a51eaed45d	e114e8b0-a87f-4229-841d-f15c54b8d8ca	2760d8d4-0e7c-489b-9b25-1cba429cddb8	Tejas Salunkhe	9860000052	learner.pune.52@demo.firstgear.test	Car Learner Course	CAR	LEARNER	LL_ISSUED	\N	PUNE-DEC-105	\N	MH12-LL-DEMO-205	2026-11-15	2026-12-15	2027-05-15	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:38:50.203585+05:30	2026-12-26 14:39:01.953449+05:30	test.staff@firstgear.local	2
91b47217-05dd-45b1-97bc-30d7c8b4d2a6	99882b7d-0b1c-4238-b302-772ef279ab85	0864c3c6-2849-41c4-be65-26ec21895582	Kavya Bhosale	9860000051	learner.pune.51@demo.firstgear.test	Two Wheeler Course	SCOOTER	LEARNER	LL_APPLIED	\N	PUNE-DEC-106	\N	\N	\N	\N	\N	f	\N	\N	0	\N	\N	\N	\N	\N	2026-12-26 14:38:49.896385+05:30	2026-12-26 14:39:01.959955+05:30	test.staff@firstgear.local	1
\.


--
-- Data for Name: licence_stage_log; Type: TABLE DATA; Schema: learner; Owner: -
--

COPY learner.licence_stage_log (id, licence_case_id, learner_id, from_stage, to_stage, note, changed_by_email, created_at, updated_at, created_by_email, version) FROM stdin;
9e393159-71a9-457f-b8fd-587c00537a99	b0b7f9af-781d-4328-aa21-753c9267277f	c1c031dc-1761-434e-b8bf-2d733ff64bc1	\N	DOCS_COLLECTED	Licence case opened on enrolment ENR-2026-0001	test.staff@firstgear.local	2026-12-26 14:25:40.388255+05:30	2026-12-26 14:25:40.388255+05:30	test.staff@firstgear.local	0
78c7aadc-aad4-4166-9ff7-cf945ca3f7dc	b0b7f9af-781d-4328-aa21-753c9267277f	c1c031dc-1761-434e-b8bf-2d733ff64bc1	DOCS_COLLECTED	LL_APPLIED	\N	test.staff@firstgear.local	2026-12-26 14:25:40.955255+05:30	2026-12-26 14:25:40.955255+05:30	test.staff@firstgear.local	0
bfc3e9de-120c-47a7-a471-c950fc212c73	b0b7f9af-781d-4328-aa21-753c9267277f	c1c031dc-1761-434e-b8bf-2d733ff64bc1	LL_APPLIED	LL_ISSUED	\N	test.staff@firstgear.local	2026-12-26 14:25:40.993129+05:30	2026-12-26 14:25:40.993129+05:30	test.staff@firstgear.local	0
9f938f62-1600-4bf6-a884-bc7b999975d3	b0b7f9af-781d-4328-aa21-753c9267277f	c1c031dc-1761-434e-b8bf-2d733ff64bc1	LL_ISSUED	DL_TEST_BOOKED	DRIVING test booked (attempt 1)	test.staff@firstgear.local	2026-12-26 14:25:41.078381+05:30	2026-12-26 14:25:41.078381+05:30	test.staff@firstgear.local	0
731902f4-6edd-4aec-a661-67adf473511a	e4141a3f-2563-43c0-af46-14cc9f7872c2	d3423994-4904-424f-aeec-06b9c2e47414	\N	DOCS_COLLECTED	Licence case opened on enrolment ENR-2026-0002	test.staff@firstgear.local	2026-12-26 14:25:41.388643+05:30	2026-12-26 14:25:41.388643+05:30	test.staff@firstgear.local	0
b240ab8c-1d0d-430c-b9a6-54780f3d3344	e4141a3f-2563-43c0-af46-14cc9f7872c2	d3423994-4904-424f-aeec-06b9c2e47414	DOCS_COLLECTED	LL_APPLIED	\N	test.staff@firstgear.local	2026-12-26 14:25:41.572267+05:30	2026-12-26 14:25:41.572267+05:30	test.staff@firstgear.local	0
f77035a0-c818-4130-8c37-b095b4f2642f	e4141a3f-2563-43c0-af46-14cc9f7872c2	d3423994-4904-424f-aeec-06b9c2e47414	LL_APPLIED	LL_ISSUED	\N	test.staff@firstgear.local	2026-12-26 14:25:41.586929+05:30	2026-12-26 14:25:41.586929+05:30	test.staff@firstgear.local	0
7030e3b9-45c0-48cf-940f-b198cf543314	e4141a3f-2563-43c0-af46-14cc9f7872c2	d3423994-4904-424f-aeec-06b9c2e47414	LL_ISSUED	DL_TEST_BOOKED	DRIVING test booked (attempt 1)	test.staff@firstgear.local	2026-12-26 14:25:41.62196+05:30	2026-12-26 14:25:41.62196+05:30	test.staff@firstgear.local	0
975b4154-03c1-4b85-9635-bee86697a7b1	69025863-e40b-4e54-ad24-b4ecd4bbdfcd	97e46b81-7b94-4abc-9f42-efa8aae78e30	\N	DOCS_COLLECTED	Licence case opened on enrolment ENR-2026-0003	test.staff@firstgear.local	2026-12-26 14:25:41.878001+05:30	2026-12-26 14:25:41.878001+05:30	test.staff@firstgear.local	0
7d7a0b8b-b43f-4758-86e0-8802351514d2	69025863-e40b-4e54-ad24-b4ecd4bbdfcd	97e46b81-7b94-4abc-9f42-efa8aae78e30	DOCS_COLLECTED	LL_APPLIED	\N	test.staff@firstgear.local	2026-12-26 14:25:42.01258+05:30	2026-12-26 14:25:42.01258+05:30	test.staff@firstgear.local	0
f276bfed-2d3e-4cbf-b154-9dc153142d3f	69025863-e40b-4e54-ad24-b4ecd4bbdfcd	97e46b81-7b94-4abc-9f42-efa8aae78e30	LL_APPLIED	LL_ISSUED	\N	test.staff@firstgear.local	2026-12-26 14:25:42.024813+05:30	2026-12-26 14:25:42.024813+05:30	test.staff@firstgear.local	0
79d550bd-5791-437e-8ad5-7b04a13fbcc4	69025863-e40b-4e54-ad24-b4ecd4bbdfcd	97e46b81-7b94-4abc-9f42-efa8aae78e30	LL_ISSUED	DL_TEST_BOOKED	DRIVING test booked (attempt 1)	test.staff@firstgear.local	2026-12-26 14:25:42.066894+05:30	2026-12-26 14:25:42.066894+05:30	test.staff@firstgear.local	0
b4076675-fac2-40bf-89bd-7b8de8120a07	1ce7f8d4-26b8-465b-a827-a86a1833cbd8	5984d517-ee21-4247-ade2-3c40d084880c	\N	DOCS_COLLECTED	Licence case opened on enrolment ENR-2026-0004	test.staff@firstgear.local	2026-12-26 14:25:42.312394+05:30	2026-12-26 14:25:42.312394+05:30	test.staff@firstgear.local	0
0df8a905-9d4d-4b3b-9a19-9b4868e40867	1ce7f8d4-26b8-465b-a827-a86a1833cbd8	5984d517-ee21-4247-ade2-3c40d084880c	DOCS_COLLECTED	LL_APPLIED	\N	test.staff@firstgear.local	2026-12-26 14:25:42.459738+05:30	2026-12-26 14:25:42.459738+05:30	test.staff@firstgear.local	0
74212780-1ec4-4bc7-8571-af23d73aaada	1ce7f8d4-26b8-465b-a827-a86a1833cbd8	5984d517-ee21-4247-ade2-3c40d084880c	LL_APPLIED	LL_ISSUED	\N	test.staff@firstgear.local	2026-12-26 14:25:42.468222+05:30	2026-12-26 14:25:42.468222+05:30	test.staff@firstgear.local	0
3d63966f-e4cb-4b70-80bd-19fbc2a43821	1ce7f8d4-26b8-465b-a827-a86a1833cbd8	5984d517-ee21-4247-ade2-3c40d084880c	LL_ISSUED	DL_TEST_BOOKED	DRIVING test booked (attempt 1)	test.staff@firstgear.local	2026-12-26 14:25:42.483779+05:30	2026-12-26 14:25:42.483779+05:30	test.staff@firstgear.local	0
ce8eb6f5-f33b-49ea-b7c6-d0fc77c98cc9	dca16698-6515-458f-8e4a-ae56d593c430	5273cc8b-2658-4f8c-a7f3-ec80a1476866	\N	DOCS_COLLECTED	Licence case opened on enrolment ENR-2026-0005	test.staff@firstgear.local	2026-12-26 14:25:42.710088+05:30	2026-12-26 14:25:42.710088+05:30	test.staff@firstgear.local	0
632656b9-dde3-43ca-a25b-de2b3b583586	dca16698-6515-458f-8e4a-ae56d593c430	5273cc8b-2658-4f8c-a7f3-ec80a1476866	DOCS_COLLECTED	LL_APPLIED	\N	test.staff@firstgear.local	2026-12-26 14:25:42.873507+05:30	2026-12-26 14:25:42.873507+05:30	test.staff@firstgear.local	0
6355954e-2da3-4baf-bc24-193e28da24f5	dca16698-6515-458f-8e4a-ae56d593c430	5273cc8b-2658-4f8c-a7f3-ec80a1476866	LL_APPLIED	LL_ISSUED	\N	test.staff@firstgear.local	2026-12-26 14:25:42.888597+05:30	2026-12-26 14:25:42.888597+05:30	test.staff@firstgear.local	0
a31591bf-0714-4b2f-9356-680d79d09514	dca16698-6515-458f-8e4a-ae56d593c430	5273cc8b-2658-4f8c-a7f3-ec80a1476866	LL_ISSUED	DL_TEST_BOOKED	DRIVING test booked (attempt 1)	test.staff@firstgear.local	2026-12-26 14:25:42.958173+05:30	2026-12-26 14:25:42.958173+05:30	test.staff@firstgear.local	0
a6b6e18b-d975-4ff4-a27a-c2f88848b5d6	a7d008e0-1d52-4ef8-9768-196bf7e14486	c32189b3-8887-44f3-a66f-65ab68a79422	\N	DOCS_COLLECTED	Licence case opened on enrolment ENR-2026-0006	test.staff@firstgear.local	2026-12-26 14:25:43.206184+05:30	2026-12-26 14:25:43.206184+05:30	test.staff@firstgear.local	0
b18bba45-30cb-4b8c-a4d6-e61cf06def81	a7d008e0-1d52-4ef8-9768-196bf7e14486	c32189b3-8887-44f3-a66f-65ab68a79422	DOCS_COLLECTED	LL_APPLIED	\N	test.staff@firstgear.local	2026-12-26 14:25:43.352581+05:30	2026-12-26 14:25:43.352581+05:30	test.staff@firstgear.local	0
64f34cd5-4a6c-4f17-b2ee-7126c03d316e	a7d008e0-1d52-4ef8-9768-196bf7e14486	c32189b3-8887-44f3-a66f-65ab68a79422	LL_APPLIED	LL_ISSUED	\N	test.staff@firstgear.local	2026-12-26 14:25:43.365558+05:30	2026-12-26 14:25:43.365558+05:30	test.staff@firstgear.local	0
fc2539bd-e3b2-40bd-b3cd-518a8ebf440e	a7d008e0-1d52-4ef8-9768-196bf7e14486	c32189b3-8887-44f3-a66f-65ab68a79422	LL_ISSUED	DL_TEST_BOOKED	DRIVING test booked (attempt 1)	test.staff@firstgear.local	2026-12-26 14:25:43.421465+05:30	2026-12-26 14:25:43.421465+05:30	test.staff@firstgear.local	0
798a8f3c-23fc-423a-bb14-f65880a9f58d	fc7920e9-2a4b-405c-bcbe-3ea446fcd141	22321a97-db3c-4f4b-b900-662a97353116	\N	DOCS_COLLECTED	Licence case opened on enrolment ENR-2026-0007	test.staff@firstgear.local	2026-12-26 14:25:43.695985+05:30	2026-12-26 14:25:43.695985+05:30	test.staff@firstgear.local	0
45481e1e-9d34-477e-b349-114c887c945d	fc7920e9-2a4b-405c-bcbe-3ea446fcd141	22321a97-db3c-4f4b-b900-662a97353116	DOCS_COLLECTED	LL_APPLIED	\N	test.staff@firstgear.local	2026-12-26 14:25:43.807686+05:30	2026-12-26 14:25:43.807686+05:30	test.staff@firstgear.local	0
ab527279-7e94-469b-bbaa-7dcf8a8bf27d	fc7920e9-2a4b-405c-bcbe-3ea446fcd141	22321a97-db3c-4f4b-b900-662a97353116	LL_APPLIED	LL_ISSUED	\N	test.staff@firstgear.local	2026-12-26 14:25:43.828787+05:30	2026-12-26 14:25:43.828787+05:30	test.staff@firstgear.local	0
e2ecc3ef-d628-4f46-888b-3d87a789021e	fc7920e9-2a4b-405c-bcbe-3ea446fcd141	22321a97-db3c-4f4b-b900-662a97353116	LL_ISSUED	DL_TEST_BOOKED	DRIVING test booked (attempt 1)	test.staff@firstgear.local	2026-12-26 14:25:43.90973+05:30	2026-12-26 14:25:43.90973+05:30	test.staff@firstgear.local	0
b91782e8-e259-4d85-9c1c-2e60e0ee3079	53ad9790-1c3e-4830-a999-2f677db3799e	50f9c819-606d-4f8c-8614-631b8b808ec9	\N	DOCS_COLLECTED	Licence case opened on enrolment ENR-2026-0008	test.staff@firstgear.local	2026-12-26 14:25:44.166222+05:30	2026-12-26 14:25:44.166222+05:30	test.staff@firstgear.local	0
bc46e61b-a31a-4def-8a83-dc8436b8c4d5	53ad9790-1c3e-4830-a999-2f677db3799e	50f9c819-606d-4f8c-8614-631b8b808ec9	DOCS_COLLECTED	LL_APPLIED	\N	test.staff@firstgear.local	2026-12-26 14:25:44.290542+05:30	2026-12-26 14:25:44.290542+05:30	test.staff@firstgear.local	0
4641964c-9eae-4185-a88e-93ced3e88c39	53ad9790-1c3e-4830-a999-2f677db3799e	50f9c819-606d-4f8c-8614-631b8b808ec9	LL_APPLIED	LL_ISSUED	\N	test.staff@firstgear.local	2026-12-26 14:25:44.30902+05:30	2026-12-26 14:25:44.30902+05:30	test.staff@firstgear.local	0
94aaa92c-3d43-49cd-9cbe-2a32899c3094	53ad9790-1c3e-4830-a999-2f677db3799e	50f9c819-606d-4f8c-8614-631b8b808ec9	LL_ISSUED	DL_TEST_BOOKED	DRIVING test booked (attempt 1)	test.staff@firstgear.local	2026-12-26 14:25:44.336331+05:30	2026-12-26 14:25:44.336331+05:30	test.staff@firstgear.local	0
29ffbc0b-7284-48e2-ba4b-9dc05ecfbd8a	e25d3ca4-e6d2-4d47-b88a-eb9e871e0e29	4f9022cd-751f-41c4-a967-67a3ebc4dec8	\N	DOCS_COLLECTED	Licence case opened on enrolment ENR-2026-0009	test.staff@firstgear.local	2026-12-26 14:25:44.5283+05:30	2026-12-26 14:25:44.5283+05:30	test.staff@firstgear.local	0
816622ba-023c-4101-ab57-09120acf972a	e25d3ca4-e6d2-4d47-b88a-eb9e871e0e29	4f9022cd-751f-41c4-a967-67a3ebc4dec8	DOCS_COLLECTED	LL_APPLIED	\N	test.staff@firstgear.local	2026-12-26 14:25:44.660826+05:30	2026-12-26 14:25:44.660826+05:30	test.staff@firstgear.local	0
ea39d14b-3b56-49d8-8d80-b45bb538920a	e25d3ca4-e6d2-4d47-b88a-eb9e871e0e29	4f9022cd-751f-41c4-a967-67a3ebc4dec8	LL_APPLIED	LL_ISSUED	\N	test.staff@firstgear.local	2026-12-26 14:25:44.673945+05:30	2026-12-26 14:25:44.673945+05:30	test.staff@firstgear.local	0
6b2f7a28-e7f3-4410-b76d-e7b42092a61e	e25d3ca4-e6d2-4d47-b88a-eb9e871e0e29	4f9022cd-751f-41c4-a967-67a3ebc4dec8	LL_ISSUED	DL_TEST_BOOKED	DRIVING test booked (attempt 1)	test.staff@firstgear.local	2026-12-26 14:25:44.723493+05:30	2026-12-26 14:25:44.723493+05:30	test.staff@firstgear.local	0
3c869551-38d5-40c5-bcce-51f1f041f7f0	7d35b6f6-876a-45e5-aa27-4c39d7210a36	b409f85a-e268-4ce2-ba4b-4306ce97304a	\N	DOCS_COLLECTED	Licence case opened on enrolment ENR-2026-0011	test.staff@firstgear.local	2026-12-26 14:25:45.219953+05:30	2026-12-26 14:25:45.219953+05:30	test.staff@firstgear.local	0
3842688e-ef36-4e58-8c5d-3d6be1a76711	7d35b6f6-876a-45e5-aa27-4c39d7210a36	b409f85a-e268-4ce2-ba4b-4306ce97304a	DOCS_COLLECTED	LL_APPLIED	\N	test.staff@firstgear.local	2026-12-26 14:25:45.330571+05:30	2026-12-26 14:25:45.330571+05:30	test.staff@firstgear.local	0
4bcfb671-b128-46ac-bfd9-90b188e6c2bf	7d35b6f6-876a-45e5-aa27-4c39d7210a36	b409f85a-e268-4ce2-ba4b-4306ce97304a	LL_APPLIED	LL_TEST_BOOKED	LEARNER_LICENCE test booked (attempt 1)	test.staff@firstgear.local	2026-12-26 14:25:45.342428+05:30	2026-12-26 14:25:45.342428+05:30	test.staff@firstgear.local	0
a85bd7ec-daed-416b-9e15-e59fcbed6105	501a4cdf-22e2-4ccd-a315-7f10bd3ab86b	c31ddb77-15d4-46d9-9b50-e57fbf1a7e88	DOCS_COLLECTED	LL_APPLIED	\N	test.staff@firstgear.local	2026-12-26 14:25:45.64799+05:30	2026-12-26 14:25:45.64799+05:30	test.staff@firstgear.local	0
07ff3bfb-727c-47c4-935b-d38ac2e08cbe	e4141a3f-2563-43c0-af46-14cc9f7872c2	d3423994-4904-424f-aeec-06b9c2e47414	DL_TEST_BOOKED	PASSED	Passed driving test on attempt 1	test.staff@firstgear.local	2026-12-26 14:26:55.187837+05:30	2026-12-26 14:26:55.187837+05:30	test.staff@firstgear.local	0
3a3e9a28-9b24-46e7-9c00-d9bd9eb3fd74	dca16698-6515-458f-8e4a-ae56d593c430	5273cc8b-2658-4f8c-a7f3-ec80a1476866	DL_TEST_BOOKED	RETEST_NEEDED	Driving test FAILED on attempt 1	test.staff@firstgear.local	2026-12-26 14:26:55.271136+05:30	2026-12-26 14:26:55.271136+05:30	test.staff@firstgear.local	0
efa0cf68-d820-4271-baa8-47a4f018695c	860f726a-ad62-4cc0-8d27-8ca8fc7638d1	b68e3c67-869d-411f-a28b-5909ce60fff4	\N	DOCS_PENDING	Licence case opened on enrolment ENR-2026-0020	test.staff@firstgear.local	2026-12-26 14:34:03.597504+05:30	2026-12-26 14:34:03.597504+05:30	test.staff@firstgear.local	0
5ce0e909-f57b-4212-93a5-dc61382a87d5	bec1a853-fce7-4de5-8f11-ec0716e649b2	07ed7c59-05d1-42eb-9625-e7c25b647bf2	DOCS_PENDING	CLOSED	\N	test.staff@firstgear.local	2026-12-26 14:34:51.643103+05:30	2026-12-26 14:34:51.643103+05:30	test.staff@firstgear.local	0
8f79d0ed-1dca-4b42-9acc-ef96a885e66b	501a4cdf-22e2-4ccd-a315-7f10bd3ab86b	c31ddb77-15d4-46d9-9b50-e57fbf1a7e88	\N	DOCS_COLLECTED	Licence case opened on enrolment ENR-2026-0012	test.staff@firstgear.local	2026-12-26 14:25:45.550794+05:30	2026-12-26 14:25:45.550794+05:30	test.staff@firstgear.local	0
2daa7831-f0bd-4420-941c-13c79c7509f2	b0b7f9af-781d-4328-aa21-753c9267277f	c1c031dc-1761-434e-b8bf-2d733ff64bc1	DL_TEST_BOOKED	PASSED	Passed driving test on attempt 1	test.staff@firstgear.local	2026-12-26 14:26:55.156132+05:30	2026-12-26 14:26:55.156132+05:30	test.staff@firstgear.local	0
c4d88d81-7744-4e10-897d-beb623545f00	1ce7f8d4-26b8-465b-a827-a86a1833cbd8	5984d517-ee21-4247-ade2-3c40d084880c	DL_TEST_BOOKED	PASSED	Passed driving test on attempt 1	test.staff@firstgear.local	2026-12-26 14:26:55.256366+05:30	2026-12-26 14:26:55.256366+05:30	test.staff@firstgear.local	0
73772baf-e50f-4813-bacf-7faaf034f214	5576447e-5ea3-46ae-ba5b-90795138ebed	add2e817-2288-4cf4-9c5b-81554be9c398	\N	DOCS_PENDING	Licence case opened on enrolment ENR-2026-0021	test.staff@firstgear.local	2026-12-26 14:34:03.658318+05:30	2026-12-26 14:34:03.658318+05:30	test.staff@firstgear.local	0
3ee0e36a-7a5a-448a-8ddc-d2bb680ec1be	6c7cd3da-9cbc-41ba-817d-ce1f1c19ac15	230bf71d-21d6-4889-89c6-7a2338ccb7be	\N	DOCS_PENDING	Licence case opened on enrolment ENR-2026-0023	test.staff@firstgear.local	2026-12-26 14:34:03.779566+05:30	2026-12-26 14:34:03.779566+05:30	test.staff@firstgear.local	0
ea00b05f-2856-4dd4-ba72-9c1f47dd8c35	5197f62b-09d4-4745-8524-9c84c5af2fb6	eb01a985-386c-43ce-8179-9a4373887d89	LL_APPLIED	LL_ISSUED	\N	test.staff@firstgear.local	2026-12-26 14:34:51.69759+05:30	2026-12-26 14:34:51.69759+05:30	test.staff@firstgear.local	0
7410f586-3048-45df-93b1-bd60d35dcb65	501a4cdf-22e2-4ccd-a315-7f10bd3ab86b	c31ddb77-15d4-46d9-9b50-e57fbf1a7e88	LL_APPLIED	LL_TEST_BOOKED	LEARNER_LICENCE test booked (attempt 1)	test.staff@firstgear.local	2026-12-26 14:25:45.659842+05:30	2026-12-26 14:25:45.659842+05:30	test.staff@firstgear.local	0
486f2a19-2de1-4b08-8e3c-2de4883c5e35	69025863-e40b-4e54-ad24-b4ecd4bbdfcd	97e46b81-7b94-4abc-9f42-efa8aae78e30	PASSED	DL_ISSUED	\N	test.staff@firstgear.local	2026-12-26 14:34:51.722654+05:30	2026-12-26 14:34:51.722654+05:30	test.staff@firstgear.local	0
92360c79-267c-433e-bf6e-e10bb855eb59	69025863-e40b-4e54-ad24-b4ecd4bbdfcd	97e46b81-7b94-4abc-9f42-efa8aae78e30	DL_TEST_BOOKED	PASSED	Passed driving test on attempt 1	test.staff@firstgear.local	2026-12-26 14:26:55.219992+05:30	2026-12-26 14:26:55.219992+05:30	test.staff@firstgear.local	0
8246a505-2e31-481d-b54e-e24fae150fa8	a7d008e0-1d52-4ef8-9768-196bf7e14486	c32189b3-8887-44f3-a66f-65ab68a79422	DL_TEST_BOOKED	PASSED	Passed driving test on attempt 1	test.staff@firstgear.local	2026-12-26 14:26:55.285707+05:30	2026-12-26 14:26:55.285707+05:30	test.staff@firstgear.local	0
28c1ce9b-3952-4d4f-b73c-42bdecc4d2cb	96b7f48a-0cb1-4ac2-9f2e-92aaca7d7c96	5da934d3-dc08-4791-98e3-247822471643	\N	DOCS_COLLECTED	Licence case opened on enrolment ENR-2026-0013	test.staff@firstgear.local	2026-12-26 14:34:02.176926+05:30	2026-12-26 14:34:02.176926+05:30	test.staff@firstgear.local	0
ab3f972a-dbc5-46eb-8b30-62d624d6639b	c60e137d-2de1-43a8-af4e-ac3cc8bd83ee	da671fe5-d37f-4786-a09a-b5b777ee5686	\N	DOCS_COLLECTED	Licence case opened on enrolment ENR-2026-0014	test.staff@firstgear.local	2026-12-26 14:34:02.421652+05:30	2026-12-26 14:34:02.421652+05:30	test.staff@firstgear.local	0
1306e657-0af5-408a-9eff-64e34805cb7f	a6a56d8f-f918-4a23-8d19-2c4980da3ae2	6b8b9a0d-9785-4981-9c74-da7b79e8676a	\N	DOCS_COLLECTED	Licence case opened on enrolment ENR-2026-0015	test.staff@firstgear.local	2026-12-26 14:34:02.69121+05:30	2026-12-26 14:34:02.69121+05:30	test.staff@firstgear.local	0
19073cf0-b8c6-4761-8bad-8832607a5c65	0a7f9bd7-423c-4c57-be80-ac150553b77e	739ee8b4-8a03-47ce-8128-a82123db8d9b	\N	DOCS_COLLECTED	Licence case opened on enrolment ENR-2026-0016	test.staff@firstgear.local	2026-12-26 14:34:02.900645+05:30	2026-12-26 14:34:02.900645+05:30	test.staff@firstgear.local	0
7b0d2329-5047-4604-9690-9a954886b50b	5197f62b-09d4-4745-8524-9c84c5af2fb6	eb01a985-386c-43ce-8179-9a4373887d89	\N	DOCS_COLLECTED	Licence case opened on enrolment ENR-2026-0017	test.staff@firstgear.local	2026-12-26 14:34:03.089564+05:30	2026-12-26 14:34:03.089564+05:30	test.staff@firstgear.local	0
6a4d6e62-9292-4fed-8223-d6a7eb1f9298	229d6cec-cfdf-411e-a6aa-ebb430373153	a0b1c28e-55fb-4f80-a14a-a0c8cfed8cdf	\N	DOCS_COLLECTED	Licence case opened on enrolment ENR-2026-0018	test.staff@firstgear.local	2026-12-26 14:34:03.355263+05:30	2026-12-26 14:34:03.355263+05:30	test.staff@firstgear.local	0
65c83d0c-1b7e-4865-a8c7-ac51598bbb65	1273aa34-8417-4005-bb48-93cf21513d60	2a7d1c09-fe78-45ac-b6ed-b7a940f30461	\N	DOCS_PENDING	Licence case opened on enrolment ENR-2026-0022	test.staff@firstgear.local	2026-12-26 14:34:03.718624+05:30	2026-12-26 14:34:03.718624+05:30	test.staff@firstgear.local	0
8acb46e6-80e9-47da-bbe6-946ffa0d8113	bec1a853-fce7-4de5-8f11-ec0716e649b2	07ed7c59-05d1-42eb-9625-e7c25b647bf2	\N	DOCS_PENDING	Licence case opened on enrolment ENR-2026-0024	test.staff@firstgear.local	2026-12-26 14:34:03.838815+05:30	2026-12-26 14:34:03.838815+05:30	test.staff@firstgear.local	0
7376bf2a-e02f-451d-a858-780458e5f1e9	229d6cec-cfdf-411e-a6aa-ebb430373153	a0b1c28e-55fb-4f80-a14a-a0c8cfed8cdf	DOCS_COLLECTED	LL_APPLIED	\N	test.staff@firstgear.local	2026-12-26 14:34:51.664774+05:30	2026-12-26 14:34:51.664774+05:30	test.staff@firstgear.local	0
030a23ba-5eec-443e-b431-d689d411860f	5197f62b-09d4-4745-8524-9c84c5af2fb6	eb01a985-386c-43ce-8179-9a4373887d89	DOCS_COLLECTED	LL_APPLIED	\N	test.staff@firstgear.local	2026-12-26 14:34:51.678781+05:30	2026-12-26 14:34:51.678781+05:30	test.staff@firstgear.local	0
63a73c84-2045-4f9b-ab50-9b91b67d621b	0a7f9bd7-423c-4c57-be80-ac150553b77e	739ee8b4-8a03-47ce-8128-a82123db8d9b	DOCS_COLLECTED	LL_APPLIED	\N	test.staff@firstgear.local	2026-12-26 14:34:51.705751+05:30	2026-12-26 14:34:51.705751+05:30	test.staff@firstgear.local	0
d191ff4d-ab27-44af-8477-c4eb933c42b0	a6a56d8f-f918-4a23-8d19-2c4980da3ae2	6b8b9a0d-9785-4981-9c74-da7b79e8676a	DOCS_COLLECTED	LL_APPLIED	\N	test.staff@firstgear.local	2026-12-26 14:34:51.714289+05:30	2026-12-26 14:34:51.714289+05:30	test.staff@firstgear.local	0
e96f2642-7f23-46d9-be72-98ceccdeaa73	e4141a3f-2563-43c0-af46-14cc9f7872c2	d3423994-4904-424f-aeec-06b9c2e47414	PASSED	DL_ISSUED	\N	test.staff@firstgear.local	2026-12-26 14:34:51.740151+05:30	2026-12-26 14:34:51.740151+05:30	test.staff@firstgear.local	0
719fcd66-c76a-4ca3-a157-b476735d7d2e	229d6cec-cfdf-411e-a6aa-ebb430373153	a0b1c28e-55fb-4f80-a14a-a0c8cfed8cdf	LL_APPLIED	LL_ISSUED	\N	test.staff@firstgear.local	2026-12-26 14:35:38.727184+05:30	2026-12-26 14:35:38.727184+05:30	test.staff@firstgear.local	0
365b41ea-48ad-43b8-a7a0-ab2deff59803	229d6cec-cfdf-411e-a6aa-ebb430373153	a0b1c28e-55fb-4f80-a14a-a0c8cfed8cdf	LL_ISSUED	LL_EXPIRED	\N	test.staff@firstgear.local	2026-12-26 14:35:38.740059+05:30	2026-12-26 14:35:38.740059+05:30	test.staff@firstgear.local	0
08c99a50-a756-435d-a0df-f1f4bf0e422a	6b52c4ef-8436-4557-a6c4-065925791fd1	ca060d8b-bb20-4ab9-a727-a51cd7d7bf29	\N	DOCS_COLLECTED	Licence case opened on enrolment ENR-2026-0025	test.staff@firstgear.local	2026-12-26 14:37:48.725167+05:30	2026-12-26 14:37:48.725167+05:30	test.staff@firstgear.local	0
1a05f4b3-c0a3-4e4d-846c-93959e6724dc	3c42b851-9875-434a-befb-6f347e87a262	68d1665c-b287-4a8a-a754-f66553372def	\N	DOCS_COLLECTED	Licence case opened on enrolment ENR-2026-0026	test.staff@firstgear.local	2026-12-26 14:37:49.114092+05:30	2026-12-26 14:37:49.114092+05:30	test.staff@firstgear.local	0
0d9c8980-0452-4f07-94c9-19d78f64282a	eab54064-21f9-4f01-8e9f-f0529bf4b07a	66d76045-d92a-4100-865c-07b5e03304be	\N	DOCS_COLLECTED	Licence case opened on enrolment ENR-2026-0027	test.staff@firstgear.local	2026-12-26 14:37:49.524945+05:30	2026-12-26 14:37:49.524945+05:30	test.staff@firstgear.local	0
102db38f-993b-490d-a6ee-7d0183cc5059	b80fc74b-8727-4e06-9fd9-f030f2d2a045	bce39c75-ba31-4f2d-8f7e-b6fae8bd4b3c	\N	DOCS_COLLECTED	Licence case opened on enrolment ENR-2026-0028	test.staff@firstgear.local	2026-12-26 14:37:49.829687+05:30	2026-12-26 14:37:49.829687+05:30	test.staff@firstgear.local	0
88f99fcd-2d63-45b3-be74-8ea1c4bd834d	953a4c43-b64e-4ea8-9a45-af62f74e9f58	9ae016f4-4538-48c2-8a04-3e34bfcc2856	\N	DOCS_COLLECTED	Licence case opened on enrolment ENR-2026-0030	test.staff@firstgear.local	2026-12-26 14:37:50.318995+05:30	2026-12-26 14:37:50.318995+05:30	test.staff@firstgear.local	0
226c720c-31a3-4b27-b87a-508581356ac0	8cfdb3e2-d5c8-463b-bebe-f139c5b70575	ed0645ca-59be-4883-8c9c-5bff41bf3e15	\N	DOCS_COLLECTED	Licence case opened on enrolment ENR-2026-0031	test.staff@firstgear.local	2026-12-26 14:37:50.675856+05:30	2026-12-26 14:37:50.675856+05:30	test.staff@firstgear.local	0
c89f4839-4459-47cc-ae3c-60ee58eb7c61	0b00a10e-e463-4acb-8542-7ef36183fbef	19bc9c59-bb06-4554-9fd8-3239d1b060ec	\N	DOCS_COLLECTED	Licence case opened on enrolment ENR-2026-0032	test.staff@firstgear.local	2026-12-26 14:37:50.980097+05:30	2026-12-26 14:37:50.980097+05:30	test.staff@firstgear.local	0
6d66b270-6e5e-461d-b3de-6f6be71bfa31	1e921477-fcc3-47eb-aeb9-56d31b4a795e	a27071b1-9699-4879-ac1a-d288f820800f	\N	DOCS_PENDING	Licence case opened on enrolment ENR-2026-0033	test.staff@firstgear.local	2026-12-26 14:37:51.094119+05:30	2026-12-26 14:37:51.094119+05:30	test.staff@firstgear.local	0
bca4cae4-eafc-41e5-8c33-3af44ab80633	00196a8d-ea4d-4c72-93fb-78bb5395ae02	661272ce-16a8-4d27-b6d6-e1b5a8b06b7b	\N	DOCS_PENDING	Licence case opened on enrolment ENR-2026-0034	test.staff@firstgear.local	2026-12-26 14:37:51.222555+05:30	2026-12-26 14:37:51.222555+05:30	test.staff@firstgear.local	0
edcf56a3-efde-4bb4-b466-3327b98b30fd	51d23385-8d51-402c-bad1-d6b655cc9bcd	027805bf-ed9e-41e0-8895-0931412e2d2c	\N	DOCS_PENDING	Licence case opened on enrolment ENR-2026-0035	test.staff@firstgear.local	2026-12-26 14:37:51.367998+05:30	2026-12-26 14:37:51.367998+05:30	test.staff@firstgear.local	0
e96b9bc2-5148-4e98-b4e1-b1636d4e7c71	a8206b69-db2a-4b83-8c50-ffa9621dffa2	65f1b5d3-77ba-4063-a41a-7b3bf5902a4b	\N	DOCS_PENDING	Licence case opened on enrolment ENR-2026-0036	test.staff@firstgear.local	2026-12-26 14:37:51.481693+05:30	2026-12-26 14:37:51.481693+05:30	test.staff@firstgear.local	0
d15ce614-e530-4270-ba03-14fbd1e0373f	397e52b4-cba2-44a1-8f51-fdbcf0665382	00e36a75-7faa-409c-9ec1-270873b80cc8	\N	DOCS_PENDING	Licence case opened on enrolment ENR-2026-0037	test.staff@firstgear.local	2026-12-26 14:37:51.611987+05:30	2026-12-26 14:37:51.611987+05:30	test.staff@firstgear.local	0
4339a7ce-c904-487f-9faa-33a357e8a583	7d8c93f2-bf09-499f-9397-5beed7fb5158	d6c6c5e7-e5e0-4aa6-bdbc-d9c6ce8d06b6	\N	DOCS_PENDING	Licence case opened on enrolment ENR-2026-0038	test.staff@firstgear.local	2026-12-26 14:37:51.73014+05:30	2026-12-26 14:37:51.73014+05:30	test.staff@firstgear.local	0
93b052f2-5d35-46bd-8b45-50bc4c382eb2	123f843d-8286-4fa4-97c3-d2041d834b99	3784f7f8-5cb2-4d74-940b-f9768e5e7172	\N	DOCS_PENDING	Licence case opened on enrolment ENR-2026-0040	test.staff@firstgear.local	2026-12-26 14:37:52.081807+05:30	2026-12-26 14:37:52.081807+05:30	test.staff@firstgear.local	0
e3e17ef1-0adb-402a-af72-e18ab57f12e6	432d3850-e743-4e7b-be3d-56fe9d92ce67	082a4b00-7318-4626-b0dc-02cd8dfb2afd	\N	DOCS_PENDING	Licence case opened on enrolment ENR-2026-0041	test.staff@firstgear.local	2026-12-26 14:37:52.276298+05:30	2026-12-26 14:37:52.276298+05:30	test.staff@firstgear.local	0
1a3c61ac-f96a-4721-b962-5fe439d6df8c	2c994645-d06c-4cbe-a23a-96e40acdb50f	11f7d9c8-44ee-45fd-8a36-a566266865dd	\N	DOCS_PENDING	Licence case opened on enrolment ENR-2026-0042	test.staff@firstgear.local	2026-12-26 14:37:52.396715+05:30	2026-12-26 14:37:52.396715+05:30	test.staff@firstgear.local	0
2b121731-cd93-418a-84c5-cd6464aa1b10	5493b106-8a55-4816-8262-14d7913859ea	425f1751-a1d1-4134-a6d1-6f6009f17766	\N	DOCS_PENDING	Licence case opened on enrolment ENR-2026-0043	test.staff@firstgear.local	2026-12-26 14:37:52.515572+05:30	2026-12-26 14:37:52.515572+05:30	test.staff@firstgear.local	0
8d8eab84-3f84-4a46-9779-43818216b984	33f69e02-82f5-4eb9-a5d1-f656df0c1fa8	ec5a2f1a-c4e2-4c52-b495-b39198bb1c1e	\N	DOCS_PENDING	Licence case opened on enrolment ENR-2026-0044	test.staff@firstgear.local	2026-12-26 14:37:52.673285+05:30	2026-12-26 14:37:52.673285+05:30	test.staff@firstgear.local	0
a3be1ddb-87fa-41fc-8bb7-6392c80e5887	3169751f-a876-47a6-aa56-fe356288185c	fe801d30-ddb5-45e0-a748-2445a92496dc	\N	DOCS_PENDING	Licence case opened on enrolment ENR-2026-0045	test.staff@firstgear.local	2026-12-26 14:37:52.803521+05:30	2026-12-26 14:37:52.803521+05:30	test.staff@firstgear.local	0
2912ea6c-ca49-4178-9955-7087fd2e688d	d5325a0c-8f81-458f-9967-bdc0a6182773	1d9350b8-1736-43c6-9c4c-8c46c9929adc	\N	DOCS_PENDING	Licence case opened on enrolment ENR-2026-0046	test.staff@firstgear.local	2026-12-26 14:37:52.951264+05:30	2026-12-26 14:37:52.951264+05:30	test.staff@firstgear.local	0
98be5fd3-7654-4632-878d-736bb3689571	454ea5f9-0f95-4431-873f-e1116b68196e	b76ada6c-13be-41b7-a479-618ae5669367	DOCS_COLLECTED	LL_APPLIED	\N	test.staff@firstgear.local	2026-12-26 14:39:01.901737+05:30	2026-12-26 14:39:01.901737+05:30	test.staff@firstgear.local	0
29e75b12-daa7-4aa8-ba66-e9c8aada0df3	6189a3b0-a13b-4019-ac7b-00581ae88b52	f5a8d68e-3a70-44e5-85a9-d9eddef4c85a	\N	DOCS_PENDING	Licence case opened on enrolment ENR-2026-0047	test.staff@firstgear.local	2026-12-26 14:37:53.121176+05:30	2026-12-26 14:37:53.121176+05:30	test.staff@firstgear.local	0
ddd3ebaf-e27f-470e-b3bc-0583efa46606	a54af724-fc47-4c39-989a-3815fadfb0a2	9a07d8fe-c563-4c9b-995c-9ee12e7dc091	\N	DOCS_COLLECTED	Licence case opened on enrolment ENR-2026-0050	test.staff@firstgear.local	2026-12-26 14:38:49.548022+05:30	2026-12-26 14:38:49.548022+05:30	test.staff@firstgear.local	0
a15f274e-bd12-4e3d-9b21-cdd640c5148a	f1bde9d3-4a46-4340-a718-b54df6b5e2ad	8458e74b-b00c-48a5-99e1-c499b4f44837	\N	DOCS_COLLECTED	Licence case opened on enrolment ENR-2026-0055	test.staff@firstgear.local	2026-12-26 14:38:51.182476+05:30	2026-12-26 14:38:51.182476+05:30	test.staff@firstgear.local	0
1a2529f7-4a15-4a6b-b937-97eb986c4df4	416cf73f-595a-459d-b0f0-c42a739640c5	eae1e5b5-04a9-4e46-853b-e707a9c7243c	LL_APPLIED	LL_ISSUED	\N	test.staff@firstgear.local	2026-12-26 14:39:01.831059+05:30	2026-12-26 14:39:01.831059+05:30	test.staff@firstgear.local	0
e564fc40-68fa-4718-99ad-03b0e25c96b8	a54af724-fc47-4c39-989a-3815fadfb0a2	9a07d8fe-c563-4c9b-995c-9ee12e7dc091	DOCS_COLLECTED	LL_APPLIED	\N	test.staff@firstgear.local	2026-12-26 14:39:01.9822+05:30	2026-12-26 14:39:01.9822+05:30	test.staff@firstgear.local	0
7796d455-ad9d-4aa8-bc9e-211bb26d89fb	6ad8d1f9-272f-45e5-9e3e-3430caf5753b	94124aa8-8a77-4307-ac76-2037f91acca4	\N	DOCS_PENDING	Licence case opened on enrolment ENR-2026-0048	test.staff@firstgear.local	2026-12-26 14:37:53.25281+05:30	2026-12-26 14:37:53.25281+05:30	test.staff@firstgear.local	0
bf3fdd5f-9d0a-4276-8777-62b284019ec5	91b47217-05dd-45b1-97bc-30d7c8b4d2a6	99882b7d-0b1c-4238-b302-772ef279ab85	\N	DOCS_COLLECTED	Licence case opened on enrolment ENR-2026-0051	test.staff@firstgear.local	2026-12-26 14:38:49.896385+05:30	2026-12-26 14:38:49.896385+05:30	test.staff@firstgear.local	0
e662bc31-5773-46c0-a4ed-6f8c1f544a0a	416cf73f-595a-459d-b0f0-c42a739640c5	eae1e5b5-04a9-4e46-853b-e707a9c7243c	\N	DOCS_COLLECTED	Licence case opened on enrolment ENR-2026-0056	test.staff@firstgear.local	2026-12-26 14:38:51.621946+05:30	2026-12-26 14:38:51.621946+05:30	test.staff@firstgear.local	0
f3480c4d-7048-4c12-96f0-5311672fda1e	1b10a2c8-e1ce-49aa-807c-f5623097cf35	fb737881-6ede-4096-a010-16a2b4a2d9b7	DOCS_COLLECTED	LL_APPLIED	\N	test.staff@firstgear.local	2026-12-26 14:39:01.78245+05:30	2026-12-26 14:39:01.78245+05:30	test.staff@firstgear.local	0
78ccc9bd-414f-4885-86e7-7d0d55bccf66	4928309e-1781-441a-acbb-08483ea6e056	b2305bdf-f8bc-4f6e-a438-a6b21b2de052	LL_APPLIED	LL_ISSUED	\N	test.staff@firstgear.local	2026-12-26 14:39:01.891864+05:30	2026-12-26 14:39:01.891864+05:30	test.staff@firstgear.local	0
eaab2d75-2150-4b22-ba6f-0d84b87603d6	472072ee-3eff-4e78-ac39-b9a51eaed45d	e114e8b0-a87f-4229-841d-f15c54b8d8ca	DOCS_COLLECTED	LL_APPLIED	\N	test.staff@firstgear.local	2026-12-26 14:39:01.942448+05:30	2026-12-26 14:39:01.942448+05:30	test.staff@firstgear.local	0
b52aaa11-27a5-4991-beef-ba84afe592a6	472072ee-3eff-4e78-ac39-b9a51eaed45d	e114e8b0-a87f-4229-841d-f15c54b8d8ca	\N	DOCS_COLLECTED	Licence case opened on enrolment ENR-2026-0052	test.staff@firstgear.local	2026-12-26 14:38:50.203585+05:30	2026-12-26 14:38:50.203585+05:30	test.staff@firstgear.local	0
276f0adc-f24f-44b2-9167-55edcce49960	1b10a2c8-e1ce-49aa-807c-f5623097cf35	fb737881-6ede-4096-a010-16a2b4a2d9b7	\N	DOCS_COLLECTED	Licence case opened on enrolment ENR-2026-0057	test.staff@firstgear.local	2026-12-26 14:38:51.967988+05:30	2026-12-26 14:38:51.967988+05:30	test.staff@firstgear.local	0
b5dbfc92-890a-4709-a207-00fa2f03bc1d	1b10a2c8-e1ce-49aa-807c-f5623097cf35	fb737881-6ede-4096-a010-16a2b4a2d9b7	LL_APPLIED	LL_ISSUED	\N	test.staff@firstgear.local	2026-12-26 14:39:01.803988+05:30	2026-12-26 14:39:01.803988+05:30	test.staff@firstgear.local	0
b9c6399b-435c-47a4-9337-bc2460f45421	472072ee-3eff-4e78-ac39-b9a51eaed45d	e114e8b0-a87f-4229-841d-f15c54b8d8ca	LL_APPLIED	LL_ISSUED	\N	test.staff@firstgear.local	2026-12-26 14:39:01.954497+05:30	2026-12-26 14:39:01.954497+05:30	test.staff@firstgear.local	0
40f7af8c-8a0d-4577-a371-9324a9f9d383	454ea5f9-0f95-4431-873f-e1116b68196e	b76ada6c-13be-41b7-a479-618ae5669367	\N	DOCS_COLLECTED	Licence case opened on enrolment ENR-2026-0053	test.staff@firstgear.local	2026-12-26 14:38:50.507667+05:30	2026-12-26 14:38:50.507667+05:30	test.staff@firstgear.local	0
26feb1b6-c577-4220-8ba0-2a15e00ead3a	4928309e-1781-441a-acbb-08483ea6e056	b2305bdf-f8bc-4f6e-a438-a6b21b2de052	\N	DOCS_COLLECTED	Licence case opened on enrolment ENR-2026-0054	test.staff@firstgear.local	2026-12-26 14:38:50.827105+05:30	2026-12-26 14:38:50.827105+05:30	test.staff@firstgear.local	0
2e554406-17fc-4a85-a0f9-1cb3d2f4f3fd	3a8a7fb0-8aab-46dc-be06-e28c7855971a	8945997f-971e-40c1-8537-d6789a964fab	\N	DOCS_PENDING	Licence case opened on enrolment ENR-2026-0058	test.staff@firstgear.local	2026-12-26 14:38:52.135817+05:30	2026-12-26 14:38:52.135817+05:30	test.staff@firstgear.local	0
9abe2188-a93b-495e-814c-aa60620de3e5	8e704abd-b26e-402b-bfb8-1889d0ac100f	8b56b516-8015-42a5-b3e5-4aa81adee615	\N	DOCS_PENDING	Licence case opened on enrolment ENR-2026-0060	test.staff@firstgear.local	2026-12-26 14:38:52.374038+05:30	2026-12-26 14:38:52.374038+05:30	test.staff@firstgear.local	0
807c59d8-b78e-4885-81a3-50fcc1dbc656	416cf73f-595a-459d-b0f0-c42a739640c5	eae1e5b5-04a9-4e46-853b-e707a9c7243c	DOCS_COLLECTED	LL_APPLIED	\N	test.staff@firstgear.local	2026-12-26 14:39:01.824325+05:30	2026-12-26 14:39:01.824325+05:30	test.staff@firstgear.local	0
edbc31d7-6f0d-4179-9422-0206277b518a	f1bde9d3-4a46-4340-a718-b54df6b5e2ad	8458e74b-b00c-48a5-99e1-c499b4f44837	LL_APPLIED	LL_ISSUED	\N	test.staff@firstgear.local	2026-12-26 14:39:01.866253+05:30	2026-12-26 14:39:01.866253+05:30	test.staff@firstgear.local	0
3c7a4f3c-4041-41d5-a700-6960ca8e602d	454ea5f9-0f95-4431-873f-e1116b68196e	b76ada6c-13be-41b7-a479-618ae5669367	LL_APPLIED	LL_ISSUED	\N	test.staff@firstgear.local	2026-12-26 14:39:01.922293+05:30	2026-12-26 14:39:01.922293+05:30	test.staff@firstgear.local	0
db6038a4-aa25-4369-bb7b-d2dcda0cf69b	91b47217-05dd-45b1-97bc-30d7c8b4d2a6	99882b7d-0b1c-4238-b302-772ef279ab85	DOCS_COLLECTED	LL_APPLIED	\N	test.staff@firstgear.local	2026-12-26 14:39:01.959955+05:30	2026-12-26 14:39:01.959955+05:30	test.staff@firstgear.local	0
441a61a7-648d-4ee2-b6b5-c9d6960fd678	8cfdb3e2-d5c8-463b-bebe-f139c5b70575	ed0645ca-59be-4883-8c9c-5bff41bf3e15	DOCS_COLLECTED	LL_APPLIED	\N	test.staff@firstgear.local	2026-12-26 14:39:02.011148+05:30	2026-12-26 14:39:02.011148+05:30	test.staff@firstgear.local	0
540a6e97-2c3c-43a5-b765-3b26def09d67	f1bde9d3-4a46-4340-a718-b54df6b5e2ad	8458e74b-b00c-48a5-99e1-c499b4f44837	DOCS_COLLECTED	LL_APPLIED	\N	test.staff@firstgear.local	2026-12-26 14:39:01.842043+05:30	2026-12-26 14:39:01.842043+05:30	test.staff@firstgear.local	0
bd612636-b6bb-4ac8-a7c7-4d5b373c2b10	4928309e-1781-441a-acbb-08483ea6e056	b2305bdf-f8bc-4f6e-a438-a6b21b2de052	DOCS_COLLECTED	LL_APPLIED	\N	test.staff@firstgear.local	2026-12-26 14:39:01.880212+05:30	2026-12-26 14:39:01.880212+05:30	test.staff@firstgear.local	0
82ed5802-27f2-4d92-97d9-2c74211d950e	0b00a10e-e463-4acb-8542-7ef36183fbef	19bc9c59-bb06-4554-9fd8-3239d1b060ec	DOCS_COLLECTED	LL_APPLIED	\N	test.staff@firstgear.local	2026-12-26 14:39:01.997404+05:30	2026-12-26 14:39:01.997404+05:30	test.staff@firstgear.local	0
\.


--
-- Data for Name: review; Type: TABLE DATA; Schema: learner; Owner: -
--

COPY learner.review (id, learner_id, learner_name, course_name, requested_at, rating, comment, submitted_at, offered_course_code, offered_course_name, offer_status, created_at, updated_at, created_by_email, version, follow_up_enquiry_id) FROM stdin;
eea1735e-560b-4c9d-84cd-4e92b7c0ddbd	c1c031dc-1761-434e-b8bf-2d733ff64bc1	Aarohi Patil	Two Wheeler Course	2026-12-26 14:26:55.172201+05:30	\N	\N	\N	CAR_LEARNER	Car Learner Course	OFFERED	2026-12-26 14:26:55.172201+05:30	2026-12-26 14:26:55.172201+05:30	test.staff@firstgear.local	0	\N
ce1bb6e4-5018-437f-b958-1834063092a0	d3423994-4904-424f-aeec-06b9c2e47414	Aditya Pawar	Two Wheeler Course	2026-12-26 14:26:55.187837+05:30	\N	\N	\N	CAR_LEARNER	Car Learner Course	OFFERED	2026-12-26 14:26:55.187837+05:30	2026-12-26 14:26:55.187837+05:30	test.staff@firstgear.local	0	\N
2f8ddff2-b3f1-471b-8bc2-0cee6feb51c7	97e46b81-7b94-4abc-9f42-efa8aae78e30	Aditi Sawant	Car Learner Course	2026-12-26 14:26:55.219992+05:30	\N	\N	\N	REFRESHER	Refresher Driving Lessons	OFFERED	2026-12-26 14:26:55.219992+05:30	2026-12-26 14:26:55.219992+05:30	test.staff@firstgear.local	0	\N
a021fe50-615c-456a-a0b8-fb94b214ada8	5984d517-ee21-4247-ade2-3c40d084880c	Ameya Bhosale	Car Learner Course	2026-12-26 14:26:55.261081+05:30	\N	\N	\N	REFRESHER	Refresher Driving Lessons	OFFERED	2026-12-26 14:26:55.261081+05:30	2026-12-26 14:26:55.261081+05:30	test.staff@firstgear.local	0	\N
10045eeb-c867-4a26-a7a4-f586f5f738d9	c32189b3-8887-44f3-a66f-65ab68a79422	Arjun Thorat	Car Learner + Licence Course	2026-12-26 14:26:55.291741+05:30	\N	\N	\N	REFRESHER	Refresher Driving Lessons	OFFERED	2026-12-26 14:26:55.291741+05:30	2026-12-26 14:26:55.291741+05:30	test.staff@firstgear.local	0	\N
\.


--
-- Data for Name: rto_test; Type: TABLE DATA; Schema: learner; Owner: -
--

COPY learner.rto_test (id, licence_case_id, learner_id, learner_name, learner_phone, test_type, attempt_no, rto_office, booking_ref, slot_at, status, vehicle_id, vehicle_code, test_lesson_id, result_note, result_by_email, result_at, created_at, updated_at, created_by_email, version, suggested_retest_on) FROM stdin;
02a769b7-d7e6-46cc-aa42-aa8100868bf7	fc7920e9-2a4b-405c-bcbe-3ea446fcd141	22321a97-db3c-4f4b-b900-662a97353116	Meera Shinde	9860000006	DRIVING	1	Pune RTO (MH-12)	RTO-local-006	2027-01-02 14:25:39+05:30	BOOKED	10000000-0000-0000-0000-000000000001	CAR-01	8c95bba8-966f-4f65-994d-24ae3c4a1439	\N	\N	\N	2026-12-26 14:25:43.888825+05:30	2026-12-26 14:25:43.911186+05:30	test.staff@firstgear.local	1	\N
975724a8-86b5-43ce-a6d0-65b49d6cd06d	53ad9790-1c3e-4830-a999-2f677db3799e	50f9c819-606d-4f8c-8614-631b8b808ec9	Dev Naik	9860000007	DRIVING	1	Pune RTO (MH-12)	RTO-local-007	2027-01-03 14:25:39+05:30	BOOKED	10000000-0000-0000-0000-000000000001	CAR-01	b9aa1f06-b45b-4a6f-9e94-a210a5c69066	\N	\N	\N	2026-12-26 14:25:44.324015+05:30	2026-12-26 14:25:44.340151+05:30	test.staff@firstgear.local	1	\N
da7ff4f0-df80-4ce4-84fe-289fa96cda60	e25d3ca4-e6d2-4d47-b88a-eb9e871e0e29	4f9022cd-751f-41c4-a967-67a3ebc4dec8	Pooja Rane	9860000008	DRIVING	1	Pune RTO (MH-12)	RTO-local-008	2027-01-04 14:25:39+05:30	BOOKED	10000000-0000-0000-0000-000000000001	CAR-01	7b78e7bf-fafa-4e93-ba4a-08b88db91ed3	\N	\N	\N	2026-12-26 14:25:44.71131+05:30	2026-12-26 14:25:44.726731+05:30	test.staff@firstgear.local	1	\N
4a74cd0f-1eba-47d1-91cc-d13b98fb96ec	7d35b6f6-876a-45e5-aa27-4c39d7210a36	b409f85a-e268-4ce2-ba4b-4306ce97304a	Rhea More	9860000010	LEARNER_LICENCE	1	Pune RTO (MH-12)	LL-local-010	2027-01-08 14:25:39+05:30	BOOKED	\N	\N	\N	\N	\N	\N	2026-12-26 14:25:45.342428+05:30	2026-12-26 14:25:45.342428+05:30	test.staff@firstgear.local	0	\N
d5e806e4-8dc0-4920-8fb4-0264b7d69f4a	501a4cdf-22e2-4ccd-a315-7f10bd3ab86b	c31ddb77-15d4-46d9-9b50-e57fbf1a7e88	Nikhil Kulkarni	9860000011	LEARNER_LICENCE	1	Pune RTO (MH-12)	LL-local-011	2027-01-09 14:25:39+05:30	BOOKED	\N	\N	\N	\N	\N	\N	2026-12-26 14:25:45.659842+05:30	2026-12-26 14:25:45.659842+05:30	test.staff@firstgear.local	0	\N
bdf7dffb-cee6-4769-89d3-47750c399ab1	b0b7f9af-781d-4328-aa21-753c9267277f	c1c031dc-1761-434e-b8bf-2d733ff64bc1	Aarohi Patil	9860000000	DRIVING	1	Pune RTO (MH-12)	RTO-local-000	2026-12-26 14:25:44+05:30	PASSED	\N	\N	\N	Good control	test.staff@firstgear.local	2026-12-26 14:26:55.156132+05:30	2026-12-26 14:25:41.074712+05:30	2026-12-26 14:26:55.172201+05:30	test.staff@firstgear.local	1	\N
f7247c6a-f616-47a0-9922-ecb634c08df9	e4141a3f-2563-43c0-af46-14cc9f7872c2	d3423994-4904-424f-aeec-06b9c2e47414	Aditya Pawar	9860000001	DRIVING	1	Pune RTO (MH-12)	RTO-local-001	2026-12-26 14:25:44+05:30	PASSED	\N	\N	\N	Good control	test.staff@firstgear.local	2026-12-26 14:26:55.187837+05:30	2026-12-26 14:25:41.619755+05:30	2026-12-26 14:26:55.187837+05:30	test.staff@firstgear.local	1	\N
35b99561-3cfe-4fe3-9a1b-c0a0d5c37764	69025863-e40b-4e54-ad24-b4ecd4bbdfcd	97e46b81-7b94-4abc-9f42-efa8aae78e30	Aditi Sawant	9860000002	DRIVING	1	Pune RTO (MH-12)	RTO-local-002	2026-12-26 14:25:45+05:30	PASSED	\N	\N	\N	Good control	test.staff@firstgear.local	2026-12-26 14:26:55.219992+05:30	2026-12-26 14:25:42.066894+05:30	2026-12-26 14:26:55.219992+05:30	test.staff@firstgear.local	1	\N
3a59a0a8-0bdc-4c8b-9e2a-c74507abc3bc	1ce7f8d4-26b8-465b-a827-a86a1833cbd8	5984d517-ee21-4247-ade2-3c40d084880c	Ameya Bhosale	9860000003	DRIVING	1	Pune RTO (MH-12)	RTO-local-003	2026-12-26 14:25:45+05:30	PASSED	\N	\N	\N	Good control	test.staff@firstgear.local	2026-12-26 14:26:55.256366+05:30	2026-12-26 14:25:42.483779+05:30	2026-12-26 14:26:55.261081+05:30	test.staff@firstgear.local	1	\N
805b2952-1155-4488-aa21-74f7caf95a3f	dca16698-6515-458f-8e4a-ae56d593c430	5273cc8b-2658-4f8c-a7f3-ec80a1476866	Isha Jadhav	9860000004	DRIVING	1	Pune RTO (MH-12)	RTO-local-004	2026-12-26 14:25:45+05:30	FAILED	\N	\N	\N	Practice clutch control	test.staff@firstgear.local	2026-12-26 14:26:55.271136+05:30	2026-12-26 14:25:42.958173+05:30	2026-12-26 14:26:55.271136+05:30	test.staff@firstgear.local	1	2027-01-02
0f91b41c-4f1e-4698-b09e-3b38c2d2750e	a7d008e0-1d52-4ef8-9768-196bf7e14486	c32189b3-8887-44f3-a66f-65ab68a79422	Arjun Thorat	9860000005	DRIVING	1	Pune RTO (MH-12)	RTO-local-005	2026-12-26 14:25:46+05:30	PASSED	10000000-0000-0000-0000-000000000001	CAR-01	9935855e-05d1-422c-ad8a-b067909e16e2	Good control	test.staff@firstgear.local	2026-12-26 14:26:55.285707+05:30	2026-12-26 14:25:43.3788+05:30	2026-12-26 14:26:55.291741+05:30	test.staff@firstgear.local	2	\N
\.


--
-- Data for Name: bookable_vehicle; Type: TABLE DATA; Schema: training; Owner: -
--

COPY training.bookable_vehicle (id, created_at, updated_at, created_by_email, version, vehicle_id, code, registration_no, vehicle_type, make, model, transmission, dual_control, status, bookable, saved_at) FROM stdin;
6428266e-fa67-482a-be3a-02395dd00284	2026-12-26 14:14:02.704504+05:30	2026-12-26 14:19:27.657757+05:30	\N	2	10000000-0000-0000-0000-000000000001	CAR-01	MH12FG1001	CAR	Maruti Suzuki	Swift	MANUAL	t	AVAILABLE	t	2026-12-26 14:19:27.614749+05:30
2c8131f1-5e76-4b44-9edb-450254655435	2026-12-26 14:14:02.732177+05:30	2026-12-26 14:19:27.688235+05:30	\N	2	10000000-0000-0000-0000-000000000002	CAR-02	MH12FG1002	CAR	Maruti Suzuki	Swift	MANUAL	t	AVAILABLE	t	2026-12-26 14:19:27.652214+05:30
13b59d0a-2057-4be3-8102-19fc79d57057	2026-12-26 14:14:02.737091+05:30	2026-12-26 14:19:27.696843+05:30	\N	2	10000000-0000-0000-0000-000000000003	CAR-03	MH12FG1003	CAR	Hyundai	Grand i10 Nios	MANUAL	t	AVAILABLE	t	2026-12-26 14:19:27.683211+05:30
9cc4b24a-9b8e-4c2a-b1b9-1203d4b0114f	2026-12-26 14:14:02.749814+05:30	2026-12-26 14:19:27.699471+05:30	\N	2	10000000-0000-0000-0000-000000000004	CAR-04	MH12FG1004	CAR	Hyundai	Grand i10 Nios	MANUAL	t	AVAILABLE	t	2026-12-26 14:19:27.688235+05:30
c7c50f6e-6767-4304-80ee-f6461fe3d7c4	2026-12-26 14:14:02.757016+05:30	2026-12-26 14:19:27.708477+05:30	\N	2	10000000-0000-0000-0000-000000000005	CAR-05	MH12FG1005	CAR	Maruti Suzuki	WagonR	MANUAL	t	AVAILABLE	t	2026-12-26 14:19:27.699471+05:30
1575528b-1d6c-4667-b16d-11503cd7c8c9	2026-12-26 14:14:02.761038+05:30	2026-12-26 14:19:27.714517+05:30	\N	2	10000000-0000-0000-0000-000000000006	CAR-06	MH12FG1006	CAR	Maruti Suzuki	WagonR	MANUAL	t	AVAILABLE	t	2026-12-26 14:19:27.706465+05:30
8594e8e2-c414-4f17-a883-cf10d20e5b4f	2026-12-26 14:14:02.770868+05:30	2026-12-26 14:19:27.718541+05:30	\N	2	10000000-0000-0000-0000-000000000007	CAR-07	MH12FG1007	CAR	Tata	Tiago	MANUAL	t	AVAILABLE	t	2026-12-26 14:19:27.711498+05:30
e5eafa9a-b0d2-4c45-989f-c5321c459f92	2026-12-26 14:14:02.77748+05:30	2026-12-26 14:19:27.724573+05:30	\N	2	10000000-0000-0000-0000-000000000008	CAR-08	MH12FG1008	CAR	Tata	Tiago	MANUAL	t	AVAILABLE	t	2026-12-26 14:19:27.71653+05:30
7e1196fb-204b-4796-b566-2c39ab6566c3	2026-12-26 14:14:02.782992+05:30	2026-12-26 14:19:27.728594+05:30	\N	2	10000000-0000-0000-0000-000000000009	CAR-09	MH12FG1009	CAR	Maruti Suzuki	Alto K10	MANUAL	t	AVAILABLE	t	2026-12-26 14:19:27.722562+05:30
ca13f3a1-1ecf-427f-b83e-53bd63f61033	2026-12-26 14:14:02.788001+05:30	2026-12-26 14:19:27.73437+05:30	\N	2	10000000-0000-0000-0000-000000000010	CAR-10	MH12FG1010	CAR	Maruti Suzuki	Alto K10	AUTOMATIC	t	AVAILABLE	t	2026-12-26 14:19:27.726585+05:30
5a08ddc1-e314-42b2-a408-49742fc95988	2026-12-26 14:14:02.792218+05:30	2026-12-26 14:19:27.740403+05:30	\N	2	10000000-0000-0000-0000-000000000011	CAR-11	MH12FG1011	CAR	Hyundai	Aura	MANUAL	t	AVAILABLE	t	2026-12-26 14:19:27.730346+05:30
46188d06-a1d1-4a6a-9b1a-a2c4596d0ba9	2026-12-26 14:14:02.798727+05:30	2026-12-26 14:19:27.742412+05:30	\N	2	10000000-0000-0000-0000-000000000012	CAR-12	MH12FG1012	CAR	Maruti Suzuki	Dzire	AUTOMATIC	t	AVAILABLE	t	2026-12-26 14:19:27.73638+05:30
5e75a4f5-f6bb-4ec9-b5db-b13be113315e	2026-12-26 14:14:02.803573+05:30	2026-12-26 14:19:27.746175+05:30	\N	2	20000000-0000-0000-0000-000000000001	SCOOTER-01	MH12FG2001	SCOOTER	Honda	Activa 6G	AUTOMATIC	f	AVAILABLE	t	2026-12-26 14:19:27.742412+05:30
456cc032-2b5f-4ff0-899a-9f6a4626c85f	2026-12-26 14:14:02.803573+05:30	2026-12-26 14:19:27.748187+05:30	\N	2	20000000-0000-0000-0000-000000000002	SCOOTER-02	MH12FG2002	SCOOTER	Honda	Activa 6G	AUTOMATIC	f	AVAILABLE	t	2026-12-26 14:19:27.744422+05:30
7b54c9ab-88ed-4411-be79-d18f1ac4f356	2026-12-26 14:14:02.810831+05:30	2026-12-26 14:19:27.752028+05:30	\N	2	20000000-0000-0000-0000-000000000003	SCOOTER-03	MH12FG2003	SCOOTER	TVS	Jupiter	AUTOMATIC	f	AVAILABLE	t	2026-12-26 14:19:27.748187+05:30
a816eac0-d3b8-4bda-977d-4a6cb56e83cb	2026-12-26 14:14:02.814647+05:30	2026-12-26 14:19:27.752028+05:30	\N	2	20000000-0000-0000-0000-000000000004	SCOOTER-04	MH12FG2004	SCOOTER	TVS	Jupiter	AUTOMATIC	f	AVAILABLE	t	2026-12-26 14:19:27.752028+05:30
98f03e60-874c-405c-aa44-092f1460a417	2026-12-26 14:14:02.814647+05:30	2026-12-26 14:19:27.76187+05:30	\N	2	20000000-0000-0000-0000-000000000005	SCOOTER-05	MH12FG2005	SCOOTER	Ather	450S	AUTOMATIC	f	AVAILABLE	t	2026-12-26 14:19:27.752028+05:30
f51cfe50-9f64-4589-b6cd-19348f15c309	2026-12-26 14:14:02.822561+05:30	2026-12-26 14:19:27.763841+05:30	\N	2	20000000-0000-0000-0000-000000000006	SCOOTER-06	MH12FG2006	SCOOTER	Ola	S1 Air	AUTOMATIC	f	AVAILABLE	t	2026-12-26 14:19:27.752028+05:30
\.


--
-- Data for Name: calendar_hold; Type: TABLE DATA; Schema: training; Owner: -
--

COPY training.calendar_hold (id, created_at, updated_at, created_by_email, version, person_type, person_id, from_at, to_at, source_ref, reason) FROM stdin;
\.


--
-- Data for Name: call_log; Type: TABLE DATA; Schema: training; Owner: -
--

COPY training.call_log (id, created_at, updated_at, created_by_email, version, call_task_id, lesson_id, lesson_no, contact_name, phone_called, attempt_no, called_by_email, called_at, spoke_to, outcome, note, callback_at, old_from_at, new_from_at, counted_as_used, request_key) FROM stdin;
15385928-1a4a-4a87-9901-70bb3639931f	2026-12-26 14:35:38.870599+05:30	2026-12-26 14:35:38.870599+05:30	test.staff@firstgear.local	0	cc68426c-e98a-496b-af6e-20138fe5b5e0	0c7618e7-3df6-42f3-a580-d92718315411	DEMO-8-2	Pooja Rane	9860000008	1	test.staff@firstgear.local	2026-12-26 14:35:38.851792+05:30	NOBODY	NO_ANSWER	Try again this evening	\N	\N	\N	f	demo-call-cc68426c-e98a-496b-af6e-20138fe5b5e0
c8815d67-f770-483b-8ed7-58cdc1af9d88	2026-12-26 14:35:38.956973+05:30	2026-12-26 14:35:38.956973+05:30	test.staff@firstgear.local	0	8fcd27ed-8b35-434c-afd5-47136b4c1d2d	89c3cdef-59ae-448c-9640-532595ffef05	DEMO-4-2	Isha Jadhav	9860000004	1	test.staff@firstgear.local	2026-12-26 14:35:38.950958+05:30	NOBODY	BUSY	Try again this evening	\N	\N	\N	f	demo-call-8fcd27ed-8b35-434c-afd5-47136b4c1d2d
\.


--
-- Data for Name: call_task; Type: TABLE DATA; Schema: training; Owner: -
--

COPY training.call_task (id, created_at, updated_at, created_by_email, version, lesson_id, lesson_no, lesson_kind, lesson_on, lesson_from_at, learner_id, enquiry_id, contact_name, contact_phone, other_contact_name, other_contact_phone, instructor_name, vehicle_code, pickup_address, task_type, reason_text, priority, status, due_at, next_call_at, attempts, wrong_number, claimed_by_email, claimed_until, last_called_at, last_called_by_email, last_outcome, last_note, closed_at, closed_by_email, closed_reason) FROM stdin;
78acfa64-ce1e-4498-9dce-b6f83dcb4c78	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	b182cf4e-d7b0-4ae2-aa92-f256b722ad26	DEMO-9-2	PACKAGE	2026-12-28	2026-12-28 11:00:00+05:30	dd6a5a71-7315-4437-9e56-dba6d9ef0639	\N	Karan Chavan	9860000009	\N	\N	Sunita Deshmukh	CAR-03	\N	BOOKING_CONFIRM	\N	2	PENDING	2026-12-26 14:26:29.722691+05:30	\N	0	f	\N	\N	\N	\N	\N	\N	\N	\N	\N
5052a322-cf71-4fd7-84a4-323f936ba277	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	16f76e79-e3c1-4921-b884-82c86e0c4699	DEMO-5-2	PACKAGE	2026-12-28	2026-12-28 09:00:00+05:30	c32189b3-8887-44f3-a66f-65ab68a79422	\N	Arjun Thorat	9860000005	\N	\N	Sunita Deshmukh	CAR-03	\N	BOOKING_CONFIRM	\N	2	PENDING	2026-12-26 14:26:29.722691+05:30	\N	0	f	\N	\N	\N	\N	\N	\N	\N	\N	\N
0a83c869-7164-480f-a91f-ab6a6faede89	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	c69b5066-b242-40da-81c6-1e2e3e4d6e22	DEMO-6-2	PACKAGE	2026-12-28	2026-12-28 09:00:00+05:30	22321a97-db3c-4f4b-b900-662a97353116	\N	Meera Shinde	9860000006	\N	\N	Meenakshi Joshi	CAR-04	\N	BOOKING_CONFIRM	\N	2	PENDING	2026-12-26 14:26:29.722691+05:30	\N	0	f	\N	\N	\N	\N	\N	\N	\N	\N	\N
26030598-90eb-4352-8fb5-dad4fb371141	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	c546426f-8486-4ce5-9315-a7e76239a287	DEMO-2-2	PACKAGE	2026-12-28	2026-12-28 07:00:00+05:30	97e46b81-7b94-4abc-9f42-efa8aae78e30	\N	Aditi Sawant	9860000002	\N	\N	Meenakshi Joshi	CAR-04	\N	BOOKING_CONFIRM	\N	2	PENDING	2026-12-26 14:26:29.722691+05:30	\N	0	f	\N	\N	\N	\N	\N	\N	\N	\N	\N
41da6d28-c786-44e7-8810-056710579084	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	8f082f01-38a3-4867-8fdb-7b680b06bac7	DEMO-7-2	PACKAGE	2026-12-28	2026-12-28 09:00:00+05:30	50f9c819-606d-4f8c-8614-631b8b808ec9	\N	Dev Naik	9860000007	\N	\N	Mahesh Pawar	CAR-05	\N	BOOKING_CONFIRM	\N	2	PENDING	2026-12-26 14:26:29.722691+05:30	\N	0	f	\N	\N	\N	\N	\N	\N	\N	\N	\N
42aba4c8-41a7-4306-8338-e13965fa94de	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	186b6e5d-05f0-43a0-94c6-bc8f401fb1fc	DEMO-3-2	PACKAGE	2026-12-28	2026-12-28 07:00:00+05:30	5984d517-ee21-4247-ade2-3c40d084880c	\N	Ameya Bhosale	9860000003	\N	\N	Mahesh Pawar	CAR-05	\N	BOOKING_CONFIRM	\N	2	PENDING	2026-12-26 14:26:29.722691+05:30	\N	0	f	\N	\N	\N	\N	\N	\N	\N	\N	\N
84ddf7a9-bbe6-4330-a5b0-86efa0aa5a2e	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	1279c93d-a97a-44dd-b140-3a87c1cef192	DEMO-0-2	PACKAGE	2026-12-28	2026-12-28 07:00:00+05:30	c1c031dc-1761-434e-b8bf-2d733ff64bc1	\N	Aarohi Patil	9860000000	\N	\N	Rajesh Kulkarni	SCOOTER-02	\N	BOOKING_CONFIRM	\N	2	PENDING	2026-12-26 14:26:29.722691+05:30	\N	0	f	\N	\N	\N	\N	\N	\N	\N	\N	\N
50a3941a-3d67-4544-8511-78e8ce400367	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	5d1ee660-458d-409f-b26f-004a95b45bc5	DEMO-1-2	PACKAGE	2026-12-28	2026-12-28 07:00:00+05:30	d3423994-4904-424f-aeec-06b9c2e47414	\N	Aditya Pawar	9860000001	\N	\N	Sunita Deshmukh	SCOOTER-03	\N	BOOKING_CONFIRM	\N	2	PENDING	2026-12-26 14:26:29.722691+05:30	\N	0	f	\N	\N	\N	\N	\N	\N	\N	\N	\N
d9977768-d25d-42e5-87f4-abef1600adeb	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	b97a12f5-047e-4538-a04b-76a69c889841	DEMO-10-2	PACKAGE	2026-12-28	2026-12-28 11:00:00+05:30	b409f85a-e268-4ce2-ba4b-4306ce97304a	\N	Rhea More	9860000010	\N	\N	Meenakshi Joshi	SCOOTER-04	\N	BOOKING_CONFIRM	\N	2	PENDING	2026-12-26 14:26:29.722691+05:30	\N	0	f	\N	\N	\N	\N	\N	\N	\N	\N	\N
2c9491fd-d5b8-4208-9582-356c290df19b	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	46c125b0-3f84-41de-9d13-d6e37d2caab4	DEMO-11-2	PACKAGE	2026-12-28	2026-12-28 11:00:00+05:30	c31ddb77-15d4-46d9-9b50-e57fbf1a7e88	\N	Nikhil Kulkarni	9860000011	\N	\N	Mahesh Pawar	SCOOTER-05	\N	BOOKING_CONFIRM	\N	2	PENDING	2026-12-26 14:26:29.722691+05:30	\N	0	f	\N	\N	\N	\N	\N	\N	\N	\N	\N
cc68426c-e98a-496b-af6e-20138fe5b5e0	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:35:38.859984+05:30	\N	2	0c7618e7-3df6-42f3-a580-d92718315411	DEMO-8-2	PACKAGE	2026-12-28	2026-12-28 11:00:00+05:30	4f9022cd-751f-41c4-a967-67a3ebc4dec8	\N	Pooja Rane	9860000008	\N	\N	Rajesh Kulkarni	CAR-02	\N	BOOKING_CONFIRM	\N	2	NO_ANSWER	2026-12-26 14:26:29.722691+05:30	2026-12-26 15:35:38.851792+05:30	1	f	\N	\N	2026-12-26 14:35:38.851792+05:30	test.staff@firstgear.local	NO_ANSWER	Try again this evening	\N	\N	\N
8fcd27ed-8b35-434c-afd5-47136b4c1d2d	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:35:38.954259+05:30	\N	2	89c3cdef-59ae-448c-9640-532595ffef05	DEMO-4-2	PACKAGE	2026-12-28	2026-12-28 09:00:00+05:30	5273cc8b-2658-4f8c-a7f3-ec80a1476866	\N	Isha Jadhav	9860000004	\N	\N	Rajesh Kulkarni	CAR-02	\N	BOOKING_CONFIRM	\N	2	NO_ANSWER	2026-12-26 14:26:29.722691+05:30	2026-12-26 15:35:38.950958+05:30	1	f	\N	\N	2026-12-26 14:35:38.950958+05:30	test.staff@firstgear.local	BUSY	Try again this evening	\N	\N	\N
16e25282-c709-43ec-b73c-b7d75384986f	2026-12-26 14:38:43.52051+05:30	2026-12-26 14:38:43.52051+05:30	test.staff@firstgear.local	0	7cac725d-5cf7-41c2-8945-25d9e53b7387	LSN-2026-000007	PACKAGE	2026-12-29	2026-12-29 08:00:00+05:30	68d1665c-b287-4a8a-a754-f66553372def	\N	Yash More	9860000026	\N	\N	Rajesh Kulkarni	CAR-01	ITI Road, Aundh, Pune 411007	MANUAL	Confirm lesson time and pickup point	2	PENDING	2026-12-26 16:38:43.516497+05:30	2026-12-26 14:38:43.516497+05:30	0	f	\N	\N	\N	\N	\N	\N	\N	\N	\N
dac6ecb0-ce6e-4a40-8935-9b967ff9df33	2026-12-26 14:38:43.541547+05:30	2026-12-26 14:38:43.541547+05:30	test.staff@firstgear.local	0	02e80900-2268-4ee0-89f9-d411d732ca2b	LSN-2026-000037	PACKAGE	2026-12-29	2026-12-29 08:00:00+05:30	11f7d9c8-44ee-45fd-8a36-a566266865dd	\N	Yash Sawant	9860000042	\N	\N	Meenakshi Joshi	CAR-04	Datta Mandir Road, Wakad, Pune 411057	MANUAL	Confirm lesson time and pickup point	2	PENDING	2026-12-26 16:38:43.540506+05:30	2026-12-26 14:38:43.540506+05:30	0	f	\N	\N	\N	\N	\N	\N	\N	\N	\N
66b4f4ec-7af5-4343-b853-e24921414e96	2026-12-26 14:38:43.566586+05:30	2026-12-26 14:38:43.566586+05:30	test.staff@firstgear.local	0	8ed470d2-5c4f-49ec-8dfd-a97ab6c65434	LSN-2026-000019	PACKAGE	2026-12-29	2026-12-29 09:00:00+05:30	a27071b1-9699-4879-ac1a-d288f820800f	\N	Shruti Sawant	9860000033	\N	\N	Meenakshi Joshi	CAR-04	Symbiosis Road, Viman Nagar, Pune 411014	MANUAL	Confirm lesson time and pickup point	2	PENDING	2026-12-26 16:38:43.566586+05:30	2026-12-26 14:38:43.566586+05:30	0	f	\N	\N	\N	\N	\N	\N	\N	\N	\N
44be2541-2b5b-4d82-ae0e-8473b49c8a7e	2026-12-26 14:38:43.578521+05:30	2026-12-26 14:38:43.578521+05:30	test.staff@firstgear.local	0	5f5b68f1-66db-4b21-83f1-c4a41fa1e163	LSN-2026-000049	PACKAGE	2026-12-29	2026-12-29 09:00:00+05:30	94124aa8-8a77-4307-ac76-2037f91acca4	\N	Yash Gokhale	9860000048	\N	\N	Mahesh Pawar	CAR-07	JM Road, Shivajinagar, Pune 411005	MANUAL	Confirm lesson time and pickup point	2	PENDING	2026-12-26 16:38:43.577388+05:30	2026-12-26 14:38:43.577388+05:30	0	f	\N	\N	\N	\N	\N	\N	\N	\N	\N
d86c8501-ea2b-4f6d-816b-e6a75d54b224	2026-12-26 14:38:43.599312+05:30	2026-12-26 14:38:43.599312+05:30	test.staff@firstgear.local	0	4f2e6dd8-9aea-4a99-85d3-367a4aeea93e	LSN-2026-000031	PACKAGE	2026-12-29	2026-12-29 10:00:00+05:30	8bed5975-9db8-419d-af17-e6f29767721e	\N	Sakshi Kulkarni	9860000039	\N	\N	Rajesh Kulkarni	CAR-04	\N	MANUAL	Confirm lesson time and pickup point	2	PENDING	2026-12-26 16:38:43.599312+05:30	2026-12-26 14:38:43.599312+05:30	0	f	\N	\N	\N	\N	\N	\N	\N	\N	\N
fa39c10a-b53e-4dfe-b0eb-a26cd54a9ff7	2026-12-26 14:38:43.613621+05:30	2026-12-26 14:38:43.613621+05:30	test.staff@firstgear.local	0	c37060b6-8e68-4e47-8e26-b733646e9dbc	LSN-2026-000013	PACKAGE	2026-12-29	2026-12-29 11:00:00+05:30	9ae016f4-4538-48c2-8a04-3e34bfcc2856	\N	Pranav Chavan	9860000030	\N	\N	Rajesh Kulkarni	SCOOTER-02	\N	MANUAL	Confirm lesson time and pickup point	2	PENDING	2026-12-26 16:38:43.613621+05:30	2026-12-26 14:38:43.613621+05:30	0	f	\N	\N	\N	\N	\N	\N	\N	\N	\N
a1222a47-9e16-45cd-b530-fb1a0b1ef99a	2026-12-26 14:38:43.620372+05:30	2026-12-26 14:38:43.620372+05:30	test.staff@firstgear.local	0	b582a759-3e0e-4440-894f-53dd7142a7d7	LSN-2026-000043	PACKAGE	2026-12-29	2026-12-29 11:00:00+05:30	fe801d30-ddb5-45e0-a748-2445a92496dc	\N	Sakshi Patil	9860000045	\N	\N	Vikram Shinde	CAR-02	FC Road, Deccan Gymkhana, Pune 411004	MANUAL	Confirm lesson time and pickup point	2	PENDING	2026-12-26 16:38:43.620372+05:30	2026-12-26 14:38:43.620372+05:30	0	f	\N	\N	\N	\N	\N	\N	\N	\N	\N
e927a569-834a-4ff6-ad77-e5277234e26d	2026-12-26 14:38:43.629526+05:30	2026-12-26 14:38:43.629526+05:30	test.staff@firstgear.local	0	fc469060-98b3-421e-a87e-f639b4d4438b	LSN-2026-000025	PACKAGE	2026-12-29	2026-12-29 12:00:00+05:30	65f1b5d3-77ba-4063-a41a-7b3bf5902a4b	\N	Nandini More	9860000036	\N	\N	Sunita Deshmukh	CAR-01	ITI Road, Aundh, Pune 411007	MANUAL	Confirm lesson time and pickup point	2	PENDING	2026-12-26 16:38:43.629526+05:30	2026-12-26 14:38:43.629526+05:30	0	f	\N	\N	\N	\N	\N	\N	\N	\N	\N
\.


--
-- Data for Name: class_booking; Type: TABLE DATA; Schema: training; Owner: -
--

COPY training.class_booking (id, created_at, updated_at, created_by_email, version, session_id, session_type, title, room, starts_at, ends_at, package_id, learner_id, learner_name, learner_phone, learner_email, status, booked_via, marked_by_email, marked_at) FROM stdin;
05bfa374-f155-4ba4-b412-ec2caf8d60b3	2026-12-26 14:36:04.902112+05:30	2026-12-26 14:36:04.902112+05:30	test.learner@firstgear.local	0	f3170fda-5fc8-49d4-a2f7-02f40a0609de	ROAD_SIGNS	Junctions and road signs	Studio 1	2026-12-29 15:00:00+05:30	2026-12-29 16:00:00+05:30	d6c00e11-f5a1-476d-9ef6-c515077a2d76	c1c031dc-1761-434e-b8bf-2d733ff64bc1	Aarohi Patil	\N	test.learner@firstgear.local	BOOKED	APP	\N	\N
561faa46-8dcd-4597-b027-a5eac26ec4cd	2026-12-26 14:36:04.933796+05:30	2026-12-26 14:36:04.933796+05:30	test.staff@firstgear.local	0	f500a8b3-309a-4c7b-99a6-5ed651b716f8	SIMULATOR	Parking practice	Studio 1	2026-12-30 15:00:00+05:30	2026-12-30 16:00:00+05:30	c930e19b-3f66-4eea-b2e8-6ef7d789b0d9	97e46b81-7b94-4abc-9f42-efa8aae78e30	Aditi Sawant	\N	learner.local.2@demo.firstgear.test	BOOKED	STAFF	\N	\N
\.


--
-- Data for Name: class_session; Type: TABLE DATA; Schema: training; Owner: -
--

COPY training.class_session (id, created_at, updated_at, created_by_email, version, session_type, title, room, vehicle_type, starts_at, ends_at, teacher_instructor_id, teacher_name, capacity, booked_count, status, cancel_reason) FROM stdin;
78e0549d-fe5c-4f89-a607-60a77748c259	2026-12-26 14:34:51.761243+05:30	2026-12-26 14:34:51.761243+05:30	test.staff@firstgear.local	0	THEORY	City driving and safe turns	Studio 1	SCOOTER	2026-12-28 15:00:00+05:30	2026-12-28 16:00:00+05:30	409bd335-3175-42e7-9805-4f0d5653d26d	Rajesh Kulkarni	12	0	SCHEDULED	\N
f3170fda-5fc8-49d4-a2f7-02f40a0609de	2026-12-26 14:34:51.783116+05:30	2026-12-26 14:36:04.902112+05:30	test.staff@firstgear.local	1	ROAD_SIGNS	Junctions and road signs	Studio 1	SCOOTER	2026-12-29 15:00:00+05:30	2026-12-29 16:00:00+05:30	409bd335-3175-42e7-9805-4f0d5653d26d	Rajesh Kulkarni	12	1	SCHEDULED	\N
f500a8b3-309a-4c7b-99a6-5ed651b716f8	2026-12-26 14:34:51.792687+05:30	2026-12-26 14:36:04.933796+05:30	test.staff@firstgear.local	1	SIMULATOR	Parking practice	Studio 1	CAR	2026-12-30 15:00:00+05:30	2026-12-30 16:00:00+05:30	409bd335-3175-42e7-9805-4f0d5653d26d	Rajesh Kulkarni	12	1	SCHEDULED	\N
\.


--
-- Data for Name: instructor; Type: TABLE DATA; Schema: training; Owner: -
--

COPY training.instructor (id, created_at, updated_at, created_by_email, version, code, full_name, phone, email, gender, can_teach_car, can_teach_scooter, max_minutes_per_day, has_rate, joined_on, active) FROM stdin;
409bd335-3175-42e7-9805-4f0d5653d26d	2026-12-26 14:25:38.532842+05:30	2026-12-26 14:25:38.5959+05:30	test.owner@firstgear.local	1	INST-01	Rajesh Kulkarni	9822010001	test.instructor@firstgear.local	MALE	t	t	480	t	2026-10-27	t
38001887-90a2-4a62-ab55-fdaaf1efe32c	2026-12-26 14:25:38.697237+05:30	2026-12-26 14:25:38.710121+05:30	test.owner@firstgear.local	1	INST-02	Sunita Deshmukh	9822010002	sunita.instructor@demo.firstgear.test	FEMALE	t	t	480	t	2026-10-27	t
230ec13a-8213-41b6-8d06-149a7f6535bf	2026-12-26 14:25:38.76889+05:30	2026-12-26 14:25:38.78086+05:30	test.owner@firstgear.local	1	INST-03	Vikram Shinde	9822010003	vikram.instructor@demo.firstgear.test	MALE	t	f	480	t	2026-10-27	t
7ee19bf6-1f19-413c-b7c0-ca9562bd1756	2026-12-26 14:25:38.823476+05:30	2026-12-26 14:25:38.836759+05:30	test.owner@firstgear.local	1	INST-04	Meenakshi Joshi	9822010004	meenakshi.instructor@demo.firstgear.test	FEMALE	t	t	480	t	2026-10-27	t
caffe905-313a-4aed-8962-ee13f77b0377	2026-12-26 14:25:38.875619+05:30	2026-12-26 14:25:38.886559+05:30	test.owner@firstgear.local	1	INST-05	Sanjay Patil	9822010005	sanjay.instructor@demo.firstgear.test	MALE	t	f	480	t	2026-10-27	t
3e646bbe-2d63-48a0-9347-f574729944d7	2026-12-26 14:25:38.919763+05:30	2026-12-26 14:25:38.933525+05:30	test.owner@firstgear.local	1	INST-06	Deepa Gokhale	9822010006	deepa.instructor@demo.firstgear.test	FEMALE	f	t	480	t	2026-10-27	t
a905d331-c5d2-46a2-8d38-acb465979f6d	2026-12-26 14:25:38.976233+05:30	2026-12-26 14:25:38.998939+05:30	test.owner@firstgear.local	1	INST-07	Mahesh Pawar	9822010007	mahesh.instructor@demo.firstgear.test	MALE	t	t	480	t	2026-10-27	t
461c3202-4723-48f6-8cd5-9f0d65daca54	2026-12-26 14:25:39.045523+05:30	2026-12-26 14:25:39.073777+05:30	test.owner@firstgear.local	1	INST-08	Anjali Kale	9822010008	anjali.instructor@demo.firstgear.test	FEMALE	t	f	480	t	2026-10-27	t
d55596d9-1423-409b-af36-0a828d24756b	2026-12-26 14:25:39.116914+05:30	2026-12-26 14:25:39.130421+05:30	test.owner@firstgear.local	1	INST-09	Prashant Naik	9822010009	prashant.instructor@demo.firstgear.test	MALE	t	f	480	t	2026-10-27	t
ea9efba0-c4fb-4baa-af47-ceeb7e6d0ee4	2026-12-26 14:25:39.16577+05:30	2026-12-26 14:25:39.182916+05:30	test.owner@firstgear.local	1	INST-10	Kiran Bhosale	9822010010	kiran.instructor@demo.firstgear.test	MALE	f	t	480	t	2026-10-27	t
\.


--
-- Data for Name: instructor_leave; Type: TABLE DATA; Schema: training; Owner: -
--

COPY training.instructor_leave (id, created_at, updated_at, created_by_email, version, instructor_id, instructor_name, leave_type, from_at, to_at, note, lessons_affected, lessons_moved, lessons_pending, cancelled_at, cancelled_by_email) FROM stdin;
ff6021c5-81b7-4d8b-b491-c93f8c3e32de	2026-12-26 14:34:51.802285+05:30	2026-12-26 14:34:51.802285+05:30	test.staff@firstgear.local	0	d55596d9-1423-409b-af36-0a828d24756b	Prashant Naik	LEAVE	2026-12-30 07:00:00+05:30	2026-12-30 12:00:00+05:30	Personal leave	0	0	0	\N	\N
\.


--
-- Data for Name: instructor_rate; Type: TABLE DATA; Schema: training; Owner: -
--

COPY training.instructor_rate (id, created_at, updated_at, created_by_email, version, instructor_id, instructor_name, hourly_rate, from_date) FROM stdin;
a5152dd5-5b61-4eed-80b0-55f3bec42a2c	2026-12-26 14:25:38.592025+05:30	2026-12-26 14:25:38.592025+05:30	test.owner@firstgear.local	0	409bd335-3175-42e7-9805-4f0d5653d26d	Rajesh Kulkarni	220.00	2026-12-26
730ed056-19d1-4982-8ca5-4e382e1700ac	2026-12-26 14:25:38.705605+05:30	2026-12-26 14:25:38.705605+05:30	test.owner@firstgear.local	0	38001887-90a2-4a62-ab55-fdaaf1efe32c	Sunita Deshmukh	240.00	2026-12-26
fe11b720-e8be-469a-bb40-dfc64adf22b1	2026-12-26 14:25:38.769892+05:30	2026-12-26 14:25:38.769892+05:30	test.owner@firstgear.local	0	230ec13a-8213-41b6-8d06-149a7f6535bf	Vikram Shinde	210.00	2026-12-26
5e9cbc77-ad8b-4b27-af94-6af6f4811023	2026-12-26 14:25:38.836759+05:30	2026-12-26 14:25:38.836759+05:30	test.owner@firstgear.local	0	7ee19bf6-1f19-413c-b7c0-ca9562bd1756	Meenakshi Joshi	250.00	2026-12-26
680463d6-b757-4ed9-b72b-292e7a3b24cf	2026-12-26 14:25:38.886559+05:30	2026-12-26 14:25:38.886559+05:30	test.owner@firstgear.local	0	caffe905-313a-4aed-8962-ee13f77b0377	Sanjay Patil	200.00	2026-12-26
36abe6dd-88a3-446d-855b-a84c99286834	2026-12-26 14:25:38.932525+05:30	2026-12-26 14:25:38.932525+05:30	test.owner@firstgear.local	0	3e646bbe-2d63-48a0-9347-f574729944d7	Deepa Gokhale	190.00	2026-12-26
7dd54088-50df-4490-a1dc-f89ac4f866dc	2026-12-26 14:25:38.997543+05:30	2026-12-26 14:25:38.997543+05:30	test.owner@firstgear.local	0	a905d331-c5d2-46a2-8d38-acb465979f6d	Mahesh Pawar	230.00	2026-12-26
7e8b6fb9-51a8-415d-a74e-c8a7a88eec07	2026-12-26 14:25:39.072778+05:30	2026-12-26 14:25:39.072778+05:30	test.owner@firstgear.local	0	461c3202-4723-48f6-8cd5-9f0d65daca54	Anjali Kale	225.00	2026-12-26
dbdc7fbc-c3a5-4407-8c6e-a27197cf0ce7	2026-12-26 14:25:39.128261+05:30	2026-12-26 14:25:39.128261+05:30	test.owner@firstgear.local	0	d55596d9-1423-409b-af36-0a828d24756b	Prashant Naik	215.00	2026-12-26
ca9b6573-ec4d-4d80-a8fb-14119030cead	2026-12-26 14:25:39.181899+05:30	2026-12-26 14:25:39.181899+05:30	test.owner@firstgear.local	0	ea9efba0-c4fb-4baa-af47-ceeb7e6d0ee4	Kiran Bhosale	185.00	2026-12-26
\.


--
-- Data for Name: instructor_shift; Type: TABLE DATA; Schema: training; Owner: -
--

COPY training.instructor_shift (id, created_at, updated_at, created_by_email, version, instructor_id, day_of_week, shift_name, from_time, to_time, valid_from, valid_to) FROM stdin;
0c1acbbd-7d9a-4df7-8f0d-bfa9e8f5c36a	2026-12-26 14:25:38.671906+05:30	2026-12-26 14:25:38.671906+05:30	test.owner@firstgear.local	0	409bd335-3175-42e7-9805-4f0d5653d26d	1	MORNING	06:00:00	14:00:00	2026-10-27	\N
c0792f5a-8294-4ef6-9839-3218164d805a	2026-12-26 14:25:38.67313+05:30	2026-12-26 14:25:38.67313+05:30	test.owner@firstgear.local	0	409bd335-3175-42e7-9805-4f0d5653d26d	2	MORNING	06:00:00	14:00:00	2026-10-27	\N
38a5598b-f381-40fa-b2ee-02e6daae6903	2026-12-26 14:25:38.67313+05:30	2026-12-26 14:25:38.67313+05:30	test.owner@firstgear.local	0	409bd335-3175-42e7-9805-4f0d5653d26d	3	MORNING	06:00:00	14:00:00	2026-10-27	\N
5e80e82e-1a69-4d82-b24f-21ecc83e863d	2026-12-26 14:25:38.67313+05:30	2026-12-26 14:25:38.67313+05:30	test.owner@firstgear.local	0	409bd335-3175-42e7-9805-4f0d5653d26d	4	MORNING	06:00:00	14:00:00	2026-10-27	\N
c88acce7-3658-4f7d-a270-e8a16344a389	2026-12-26 14:25:38.67313+05:30	2026-12-26 14:25:38.67313+05:30	test.owner@firstgear.local	0	409bd335-3175-42e7-9805-4f0d5653d26d	5	MORNING	06:00:00	14:00:00	2026-10-27	\N
6b561c6a-6d44-448e-8bc9-2f25a26478c5	2026-12-26 14:25:38.67313+05:30	2026-12-26 14:25:38.67313+05:30	test.owner@firstgear.local	0	409bd335-3175-42e7-9805-4f0d5653d26d	6	MORNING	06:00:00	14:00:00	2026-10-27	\N
b8b7a33c-465b-41d7-a38a-52bffbcc4b33	2026-12-26 14:25:38.724287+05:30	2026-12-26 14:25:38.724287+05:30	test.owner@firstgear.local	0	38001887-90a2-4a62-ab55-fdaaf1efe32c	1	MORNING	06:00:00	14:00:00	2026-10-27	\N
c63a52a9-9267-4213-8a04-9e3cb886fca8	2026-12-26 14:25:38.724629+05:30	2026-12-26 14:25:38.724629+05:30	test.owner@firstgear.local	0	38001887-90a2-4a62-ab55-fdaaf1efe32c	2	MORNING	06:00:00	14:00:00	2026-10-27	\N
896a3ad3-ff36-461c-a0d2-d913ae49519c	2026-12-26 14:25:38.724629+05:30	2026-12-26 14:25:38.724629+05:30	test.owner@firstgear.local	0	38001887-90a2-4a62-ab55-fdaaf1efe32c	3	MORNING	06:00:00	14:00:00	2026-10-27	\N
557564f1-6f95-4a23-bc3d-8f2989a0d48b	2026-12-26 14:25:38.724629+05:30	2026-12-26 14:25:38.724629+05:30	test.owner@firstgear.local	0	38001887-90a2-4a62-ab55-fdaaf1efe32c	4	MORNING	06:00:00	14:00:00	2026-10-27	\N
45d597fc-2952-4942-911c-85f96d14c1b2	2026-12-26 14:25:38.724629+05:30	2026-12-26 14:25:38.724629+05:30	test.owner@firstgear.local	0	38001887-90a2-4a62-ab55-fdaaf1efe32c	5	MORNING	06:00:00	14:00:00	2026-10-27	\N
b56900fa-463e-4c27-86c9-bd18d0f481ba	2026-12-26 14:25:38.724629+05:30	2026-12-26 14:25:38.724629+05:30	test.owner@firstgear.local	0	38001887-90a2-4a62-ab55-fdaaf1efe32c	6	MORNING	06:00:00	14:00:00	2026-10-27	\N
beb11218-1fb4-42f9-8f86-fe13cdcbc58c	2026-12-26 14:25:38.787875+05:30	2026-12-26 14:25:38.787875+05:30	test.owner@firstgear.local	0	230ec13a-8213-41b6-8d06-149a7f6535bf	1	MORNING	06:00:00	14:00:00	2026-10-27	\N
82a1234d-0eb1-4901-98e0-313acc91696c	2026-12-26 14:25:38.787875+05:30	2026-12-26 14:25:38.787875+05:30	test.owner@firstgear.local	0	230ec13a-8213-41b6-8d06-149a7f6535bf	2	MORNING	06:00:00	14:00:00	2026-10-27	\N
3ab960ff-7e33-49f5-9e67-3a3f686aee32	2026-12-26 14:25:38.787875+05:30	2026-12-26 14:25:38.787875+05:30	test.owner@firstgear.local	0	230ec13a-8213-41b6-8d06-149a7f6535bf	3	MORNING	06:00:00	14:00:00	2026-10-27	\N
ee02864d-759c-42c9-8774-0e8ac818acff	2026-12-26 14:25:38.787875+05:30	2026-12-26 14:25:38.787875+05:30	test.owner@firstgear.local	0	230ec13a-8213-41b6-8d06-149a7f6535bf	4	MORNING	06:00:00	14:00:00	2026-10-27	\N
96574c96-eb99-4a09-a80d-9ebc6e28bfda	2026-12-26 14:25:38.787875+05:30	2026-12-26 14:25:38.787875+05:30	test.owner@firstgear.local	0	230ec13a-8213-41b6-8d06-149a7f6535bf	5	MORNING	06:00:00	14:00:00	2026-10-27	\N
19639220-579f-4e8f-8492-662a5829fed1	2026-12-26 14:25:38.787875+05:30	2026-12-26 14:25:38.787875+05:30	test.owner@firstgear.local	0	230ec13a-8213-41b6-8d06-149a7f6535bf	6	MORNING	06:00:00	14:00:00	2026-10-27	\N
aa2b6ba7-bf6b-4cba-aab8-14d60cf5e9df	2026-12-26 14:25:38.85806+05:30	2026-12-26 14:25:38.85806+05:30	test.owner@firstgear.local	0	7ee19bf6-1f19-413c-b7c0-ca9562bd1756	1	MORNING	06:00:00	14:00:00	2026-10-27	\N
7b5af20a-1f5b-4ff3-b6de-c62cbf74ac79	2026-12-26 14:25:38.858694+05:30	2026-12-26 14:25:38.858694+05:30	test.owner@firstgear.local	0	7ee19bf6-1f19-413c-b7c0-ca9562bd1756	2	MORNING	06:00:00	14:00:00	2026-10-27	\N
86927d6c-fa8a-4cd3-a6a6-4b6bf6070dd6	2026-12-26 14:25:38.859382+05:30	2026-12-26 14:25:38.859382+05:30	test.owner@firstgear.local	0	7ee19bf6-1f19-413c-b7c0-ca9562bd1756	3	MORNING	06:00:00	14:00:00	2026-10-27	\N
68627ff1-f586-46b4-95bc-d9e2540708b3	2026-12-26 14:25:38.859382+05:30	2026-12-26 14:25:38.859382+05:30	test.owner@firstgear.local	0	7ee19bf6-1f19-413c-b7c0-ca9562bd1756	4	MORNING	06:00:00	14:00:00	2026-10-27	\N
cfeea640-3894-45ac-8b0e-b6a512509dd9	2026-12-26 14:25:38.860404+05:30	2026-12-26 14:25:38.860404+05:30	test.owner@firstgear.local	0	7ee19bf6-1f19-413c-b7c0-ca9562bd1756	5	MORNING	06:00:00	14:00:00	2026-10-27	\N
eb4375e9-fe5f-462f-81f3-28b465ee1562	2026-12-26 14:25:38.860404+05:30	2026-12-26 14:25:38.860404+05:30	test.owner@firstgear.local	0	7ee19bf6-1f19-413c-b7c0-ca9562bd1756	6	MORNING	06:00:00	14:00:00	2026-10-27	\N
b4405498-f9fc-4392-8323-46b29a518081	2026-12-26 14:25:38.90061+05:30	2026-12-26 14:25:38.90061+05:30	test.owner@firstgear.local	0	caffe905-313a-4aed-8962-ee13f77b0377	1	MORNING	06:00:00	14:00:00	2026-10-27	\N
798ba752-8291-4e9b-b11e-d22eac18841e	2026-12-26 14:25:38.901935+05:30	2026-12-26 14:25:38.901935+05:30	test.owner@firstgear.local	0	caffe905-313a-4aed-8962-ee13f77b0377	2	MORNING	06:00:00	14:00:00	2026-10-27	\N
bb10f820-f9bb-468d-909e-b72fbdf8ca6a	2026-12-26 14:25:38.901935+05:30	2026-12-26 14:25:38.901935+05:30	test.owner@firstgear.local	0	caffe905-313a-4aed-8962-ee13f77b0377	3	MORNING	06:00:00	14:00:00	2026-10-27	\N
662bd276-ed06-4343-8dd9-898990ac03d5	2026-12-26 14:25:38.901935+05:30	2026-12-26 14:25:38.901935+05:30	test.owner@firstgear.local	0	caffe905-313a-4aed-8962-ee13f77b0377	4	MORNING	06:00:00	14:00:00	2026-10-27	\N
fb84edf1-94fe-4cc9-b629-d8322984dd05	2026-12-26 14:25:38.901935+05:30	2026-12-26 14:25:38.901935+05:30	test.owner@firstgear.local	0	caffe905-313a-4aed-8962-ee13f77b0377	5	MORNING	06:00:00	14:00:00	2026-10-27	\N
019673ee-3353-42c5-be3e-2934d4b7e70d	2026-12-26 14:25:38.902977+05:30	2026-12-26 14:25:38.902977+05:30	test.owner@firstgear.local	0	caffe905-313a-4aed-8962-ee13f77b0377	6	MORNING	06:00:00	14:00:00	2026-10-27	\N
66acbf99-ced6-45fe-971a-7f4b7f9bc6b5	2026-12-26 14:25:38.94751+05:30	2026-12-26 14:25:38.94751+05:30	test.owner@firstgear.local	0	3e646bbe-2d63-48a0-9347-f574729944d7	1	MORNING	06:00:00	14:00:00	2026-10-27	\N
b3c3b58d-9536-4fae-a106-3f2bfd855193	2026-12-26 14:25:38.94751+05:30	2026-12-26 14:25:38.94751+05:30	test.owner@firstgear.local	0	3e646bbe-2d63-48a0-9347-f574729944d7	2	MORNING	06:00:00	14:00:00	2026-10-27	\N
5708556d-7a1d-4d14-b8bf-3127532b3be8	2026-12-26 14:25:38.94751+05:30	2026-12-26 14:25:38.94751+05:30	test.owner@firstgear.local	0	3e646bbe-2d63-48a0-9347-f574729944d7	3	MORNING	06:00:00	14:00:00	2026-10-27	\N
506a144e-227f-4515-8bcb-b7464e941aa7	2026-12-26 14:25:38.948517+05:30	2026-12-26 14:25:38.948517+05:30	test.owner@firstgear.local	0	3e646bbe-2d63-48a0-9347-f574729944d7	4	MORNING	06:00:00	14:00:00	2026-10-27	\N
3ce7e50f-0469-45c0-a9fa-98d140582bf4	2026-12-26 14:25:38.948517+05:30	2026-12-26 14:25:38.948517+05:30	test.owner@firstgear.local	0	3e646bbe-2d63-48a0-9347-f574729944d7	5	MORNING	06:00:00	14:00:00	2026-10-27	\N
e8ca476c-0522-4464-95bc-cfe3bdbbd34b	2026-12-26 14:25:38.948517+05:30	2026-12-26 14:25:38.948517+05:30	test.owner@firstgear.local	0	3e646bbe-2d63-48a0-9347-f574729944d7	6	MORNING	06:00:00	14:00:00	2026-10-27	\N
163e2cde-e932-45e1-94b6-b970e70a8ecd	2026-12-26 14:25:39.029807+05:30	2026-12-26 14:25:39.029807+05:30	test.owner@firstgear.local	0	a905d331-c5d2-46a2-8d38-acb465979f6d	1	MORNING	06:00:00	14:00:00	2026-10-27	\N
bd53572f-8866-4e7b-ac10-a10b05c51388	2026-12-26 14:25:39.029807+05:30	2026-12-26 14:25:39.029807+05:30	test.owner@firstgear.local	0	a905d331-c5d2-46a2-8d38-acb465979f6d	2	MORNING	06:00:00	14:00:00	2026-10-27	\N
e43419e6-a77e-43a4-a3ce-c37dba2424b1	2026-12-26 14:25:39.029807+05:30	2026-12-26 14:25:39.029807+05:30	test.owner@firstgear.local	0	a905d331-c5d2-46a2-8d38-acb465979f6d	3	MORNING	06:00:00	14:00:00	2026-10-27	\N
c2f77173-624c-4bd6-9e3a-fe2afab4a153	2026-12-26 14:25:39.030807+05:30	2026-12-26 14:25:39.030807+05:30	test.owner@firstgear.local	0	a905d331-c5d2-46a2-8d38-acb465979f6d	4	MORNING	06:00:00	14:00:00	2026-10-27	\N
9feac298-72a8-435b-af89-424e143bd565	2026-12-26 14:25:39.030807+05:30	2026-12-26 14:25:39.030807+05:30	test.owner@firstgear.local	0	a905d331-c5d2-46a2-8d38-acb465979f6d	5	MORNING	06:00:00	14:00:00	2026-10-27	\N
ef78c45b-fe24-46fe-9c16-4968bd3208ad	2026-12-26 14:25:39.030807+05:30	2026-12-26 14:25:39.030807+05:30	test.owner@firstgear.local	0	a905d331-c5d2-46a2-8d38-acb465979f6d	6	MORNING	06:00:00	14:00:00	2026-10-27	\N
a385204e-8ac3-4ce4-94e8-f857bdda7ed1	2026-12-26 14:25:39.098285+05:30	2026-12-26 14:25:39.098285+05:30	test.owner@firstgear.local	0	461c3202-4723-48f6-8cd5-9f0d65daca54	1	MORNING	06:00:00	14:00:00	2026-10-27	\N
59dadc5c-ed44-42c6-9b33-99007307cb91	2026-12-26 14:25:39.098285+05:30	2026-12-26 14:25:39.098285+05:30	test.owner@firstgear.local	0	461c3202-4723-48f6-8cd5-9f0d65daca54	2	MORNING	06:00:00	14:00:00	2026-10-27	\N
6f6382a7-2bfa-4345-aa74-edf58d5abd57	2026-12-26 14:25:39.098285+05:30	2026-12-26 14:25:39.098285+05:30	test.owner@firstgear.local	0	461c3202-4723-48f6-8cd5-9f0d65daca54	3	MORNING	06:00:00	14:00:00	2026-10-27	\N
5063bfdd-14c0-4f9d-af3d-8ebf3083e00d	2026-12-26 14:25:39.098285+05:30	2026-12-26 14:25:39.098285+05:30	test.owner@firstgear.local	0	461c3202-4723-48f6-8cd5-9f0d65daca54	4	MORNING	06:00:00	14:00:00	2026-10-27	\N
bf30514a-9651-46c5-ba26-5a682349dd2a	2026-12-26 14:25:39.0993+05:30	2026-12-26 14:25:39.0993+05:30	test.owner@firstgear.local	0	461c3202-4723-48f6-8cd5-9f0d65daca54	5	MORNING	06:00:00	14:00:00	2026-10-27	\N
4adfeafd-b5a4-4478-8f3b-10fe333b311e	2026-12-26 14:25:39.0993+05:30	2026-12-26 14:25:39.0993+05:30	test.owner@firstgear.local	0	461c3202-4723-48f6-8cd5-9f0d65daca54	6	MORNING	06:00:00	14:00:00	2026-10-27	\N
166471d0-4936-4fa6-b902-54cf9522779d	2026-12-26 14:25:39.152682+05:30	2026-12-26 14:25:39.152682+05:30	test.owner@firstgear.local	0	d55596d9-1423-409b-af36-0a828d24756b	1	MORNING	06:00:00	14:00:00	2026-10-27	\N
455cd3f9-4216-4c3a-a033-2c074bcdcba4	2026-12-26 14:25:39.153187+05:30	2026-12-26 14:25:39.153187+05:30	test.owner@firstgear.local	0	d55596d9-1423-409b-af36-0a828d24756b	2	MORNING	06:00:00	14:00:00	2026-10-27	\N
a5c9da33-28d2-4244-abfc-f1db59dc71b2	2026-12-26 14:25:39.153187+05:30	2026-12-26 14:25:39.153187+05:30	test.owner@firstgear.local	0	d55596d9-1423-409b-af36-0a828d24756b	3	MORNING	06:00:00	14:00:00	2026-10-27	\N
13a7654c-8eb7-45d1-9d54-2b039edc8910	2026-12-26 14:25:39.153187+05:30	2026-12-26 14:25:39.153187+05:30	test.owner@firstgear.local	0	d55596d9-1423-409b-af36-0a828d24756b	4	MORNING	06:00:00	14:00:00	2026-10-27	\N
0f6b4a69-952b-44d2-9ec5-2c7832c93f5c	2026-12-26 14:25:39.153187+05:30	2026-12-26 14:25:39.153187+05:30	test.owner@firstgear.local	0	d55596d9-1423-409b-af36-0a828d24756b	5	MORNING	06:00:00	14:00:00	2026-10-27	\N
09b573f3-6e84-4932-9c37-4e5b058ab5df	2026-12-26 14:25:39.153187+05:30	2026-12-26 14:25:39.153187+05:30	test.owner@firstgear.local	0	d55596d9-1423-409b-af36-0a828d24756b	6	MORNING	06:00:00	14:00:00	2026-10-27	\N
c4cac9bb-8186-48f7-8faf-abce22c3d813	2026-12-26 14:25:39.194508+05:30	2026-12-26 14:25:39.194508+05:30	test.owner@firstgear.local	0	ea9efba0-c4fb-4baa-af47-ceeb7e6d0ee4	1	MORNING	06:00:00	14:00:00	2026-10-27	\N
5ef551ea-d5d3-4a67-ad38-d0ddaad80656	2026-12-26 14:25:39.194508+05:30	2026-12-26 14:25:39.194508+05:30	test.owner@firstgear.local	0	ea9efba0-c4fb-4baa-af47-ceeb7e6d0ee4	2	MORNING	06:00:00	14:00:00	2026-10-27	\N
043b3a78-05fa-431d-ad20-bb1f1e951920	2026-12-26 14:25:39.194508+05:30	2026-12-26 14:25:39.194508+05:30	test.owner@firstgear.local	0	ea9efba0-c4fb-4baa-af47-ceeb7e6d0ee4	3	MORNING	06:00:00	14:00:00	2026-10-27	\N
a43b087b-aee2-4133-8935-558c8d3fc370	2026-12-26 14:25:39.194508+05:30	2026-12-26 14:25:39.194508+05:30	test.owner@firstgear.local	0	ea9efba0-c4fb-4baa-af47-ceeb7e6d0ee4	4	MORNING	06:00:00	14:00:00	2026-10-27	\N
6a1b3c09-f33a-4e23-a39b-fef96fd15c74	2026-12-26 14:25:39.194508+05:30	2026-12-26 14:25:39.194508+05:30	test.owner@firstgear.local	0	ea9efba0-c4fb-4baa-af47-ceeb7e6d0ee4	5	MORNING	06:00:00	14:00:00	2026-10-27	\N
2b53ff06-71f0-4e61-974c-8a6423b1f064	2026-12-26 14:25:39.195536+05:30	2026-12-26 14:25:39.195536+05:30	test.owner@firstgear.local	0	ea9efba0-c4fb-4baa-af47-ceeb7e6d0ee4	6	MORNING	06:00:00	14:00:00	2026-10-27	\N
\.


--
-- Data for Name: learner_skill; Type: TABLE DATA; Schema: training; Owner: -
--

COPY training.learner_skill (id, created_at, updated_at, created_by_email, version, learner_id, vehicle_type, skill_code, skill_name, sort_order, latest_rating, previous_rating, times_practised, last_practised_on, last_instructor_name) FROM stdin;
9b0bd986-d1fd-4b8e-bd46-e38d3f8c1707	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	4f9022cd-751f-41c4-a967-67a3ebc4dec8	CAR	CLUTCH_CONTROL	Clutch control	10	3	\N	1	2026-12-26	Rajesh Kulkarni
dfbe3e67-2be4-4276-8267-bec6818d92b2	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	4f9022cd-751f-41c4-a967-67a3ebc4dec8	CAR	BRAKE_CONTROL	Brake control	20	3	\N	1	2026-12-26	Rajesh Kulkarni
658bfe72-324d-49db-8292-04bc4a3087a9	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	5273cc8b-2658-4f8c-a7f3-ec80a1476866	CAR	CLUTCH_CONTROL	Clutch control	10	3	\N	1	2026-12-26	Rajesh Kulkarni
13e0c13b-a2f2-4e0c-949d-a5a6a4248463	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	5273cc8b-2658-4f8c-a7f3-ec80a1476866	CAR	BRAKE_CONTROL	Brake control	20	3	\N	1	2026-12-26	Rajesh Kulkarni
7e8f6f7c-34d7-4350-9d61-4aeeb2d12eae	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	dd6a5a71-7315-4437-9e56-dba6d9ef0639	CAR	CLUTCH_CONTROL	Clutch control	10	3	\N	1	2026-12-26	Sunita Deshmukh
97a0f795-3817-4a4b-a299-6fab6be436b8	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	dd6a5a71-7315-4437-9e56-dba6d9ef0639	CAR	BRAKE_CONTROL	Brake control	20	3	\N	1	2026-12-26	Sunita Deshmukh
98e4b00b-fd00-4a07-8e84-5c7e1bfe8d23	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	c32189b3-8887-44f3-a66f-65ab68a79422	CAR	CLUTCH_CONTROL	Clutch control	10	3	\N	1	2026-12-26	Sunita Deshmukh
8aa77ecd-682b-4bd7-b5a4-eba5de8c3c02	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	c32189b3-8887-44f3-a66f-65ab68a79422	CAR	BRAKE_CONTROL	Brake control	20	3	\N	1	2026-12-26	Sunita Deshmukh
6b92c0f2-601a-4b47-a4f2-9cb243613056	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	22321a97-db3c-4f4b-b900-662a97353116	CAR	CLUTCH_CONTROL	Clutch control	10	3	\N	1	2026-12-26	Meenakshi Joshi
6bcee6b0-611b-449c-9ddd-4de3277714fc	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	22321a97-db3c-4f4b-b900-662a97353116	CAR	BRAKE_CONTROL	Brake control	20	3	\N	1	2026-12-26	Meenakshi Joshi
0c961df2-9106-4e8d-8427-fd9041a42391	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	97e46b81-7b94-4abc-9f42-efa8aae78e30	CAR	CLUTCH_CONTROL	Clutch control	10	3	\N	1	2026-12-26	Meenakshi Joshi
fcf79204-d236-41da-939f-e27f2d6bbbdb	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	97e46b81-7b94-4abc-9f42-efa8aae78e30	CAR	BRAKE_CONTROL	Brake control	20	3	\N	1	2026-12-26	Meenakshi Joshi
33155777-8232-4c7e-beab-5553b9f91f6f	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	50f9c819-606d-4f8c-8614-631b8b808ec9	CAR	CLUTCH_CONTROL	Clutch control	10	3	\N	1	2026-12-26	Mahesh Pawar
34a99482-919f-4c18-b7bc-e01a853976b6	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	50f9c819-606d-4f8c-8614-631b8b808ec9	CAR	BRAKE_CONTROL	Brake control	20	3	\N	1	2026-12-26	Mahesh Pawar
a7344ff3-54a7-4a8f-a3a7-eb5a14a621a4	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	5984d517-ee21-4247-ade2-3c40d084880c	CAR	CLUTCH_CONTROL	Clutch control	10	3	\N	1	2026-12-26	Mahesh Pawar
c56578e1-e9df-4ace-ad59-10445a656a95	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	5984d517-ee21-4247-ade2-3c40d084880c	CAR	BRAKE_CONTROL	Brake control	20	3	\N	1	2026-12-26	Mahesh Pawar
b1cf7b72-39de-48f8-a915-fd1675b2ace7	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	c1c031dc-1761-434e-b8bf-2d733ff64bc1	SCOOTER	BALANCE	Balance	10	3	\N	1	2026-12-26	Rajesh Kulkarni
54f483a3-abaa-4a41-938e-e1f266943786	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	c1c031dc-1761-434e-b8bf-2d733ff64bc1	SCOOTER	BRAKE_CONTROL	Brake control	20	3	\N	1	2026-12-26	Rajesh Kulkarni
4a04657c-f0c8-412c-9048-8fdb19e22b14	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	d3423994-4904-424f-aeec-06b9c2e47414	SCOOTER	BALANCE	Balance	10	3	\N	1	2026-12-26	Sunita Deshmukh
88d7d4ea-efff-4c7a-8a57-02d4d055ca29	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	d3423994-4904-424f-aeec-06b9c2e47414	SCOOTER	BRAKE_CONTROL	Brake control	20	3	\N	1	2026-12-26	Sunita Deshmukh
d2b6a113-57ab-4fad-8fab-52cf41122068	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	b409f85a-e268-4ce2-ba4b-4306ce97304a	SCOOTER	BALANCE	Balance	10	3	\N	1	2026-12-26	Meenakshi Joshi
2671c531-de08-4116-8cbc-bb2c016f826d	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	b409f85a-e268-4ce2-ba4b-4306ce97304a	SCOOTER	BRAKE_CONTROL	Brake control	20	3	\N	1	2026-12-26	Meenakshi Joshi
e29e5e91-a1cb-4f86-94bd-a39ab33dbc02	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	c31ddb77-15d4-46d9-9b50-e57fbf1a7e88	SCOOTER	BALANCE	Balance	10	3	\N	1	2026-12-26	Mahesh Pawar
2717b432-5f8a-4392-aa54-18f96e0f8e71	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	c31ddb77-15d4-46d9-9b50-e57fbf1a7e88	SCOOTER	BRAKE_CONTROL	Brake control	20	3	\N	1	2026-12-26	Mahesh Pawar
\.


--
-- Data for Name: lesson; Type: TABLE DATA; Schema: training; Owner: -
--

COPY training.lesson (id, created_at, updated_at, created_by_email, version, lesson_no, kind, status, package_id, enrolment_id, enquiry_id, rto_test_id, learner_id, learner_name, learner_phone, learner_email, course_code, course_name, vehicle_type, instructor_id, instructor_name, instructor_phone, instructor_email, vehicle_id, vehicle_code, registration_no, lesson_on, from_at, to_at, busy_from_at, busy_to_at, lesson_minutes, pickup_required, pickup_address, pickup_area, pickup_lat, pickup_lng, booked_via, charge_amount, confirmation_status, confirmed_at, confirmed_via, confirmed_by_email, call_attempts, last_call_at, last_call_outcome, started_at, ended_at, taught_minutes, start_km, end_km, hourly_rate, package_lesson_no, trial_feedback, attention_reason, attention_ref, reassign_tries, cancelled_at, cancelled_by, cancel_reason, late_waived, waive_reason, moved_from_lesson_id, closed_at, closed_by_email) FROM stdin;
9935855e-05d1-422c-ad8a-b067909e16e2	2026-12-26 14:25:43.408199+05:30	2026-12-26 14:25:43.408199+05:30	test.staff@firstgear.local	0	LSN-2026-000001	TEST_DAY	BOOKED	98f80af2-b534-4bb5-86a3-c933067a920e	fd2c45a9-71e7-4db2-9267-a31b14720030	\N	0f91b41c-4f1e-4698-b09e-3b38c2d2750e	c32189b3-8887-44f3-a66f-65ab68a79422	Arjun Thorat	9860000005	learner.local.5@demo.firstgear.test	CAR_LICENCE	Car Learner + Licence Course	CAR	\N	\N	\N	\N	10000000-0000-0000-0000-000000000001	CAR-01	MH12FG1001	2026-12-26	2026-12-26 14:25:46+05:30	2026-12-26 15:25:46+05:30	2026-12-26 13:55:46+05:30	2026-12-26 15:55:46+05:30	60	f	\N	\N	\N	\N	SYSTEM	\N	PENDING	\N	\N	\N	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
8c95bba8-966f-4f65-994d-24ae3c4a1439	2026-12-26 14:25:43.902673+05:30	2026-12-26 14:25:43.902673+05:30	test.staff@firstgear.local	0	LSN-2026-000002	TEST_DAY	BOOKED	571e03f4-acd3-4540-99e2-ad4493e46d91	41b90c2a-a8bf-4bd6-9369-2ae1ef05060c	\N	02a769b7-d7e6-46cc-aa42-aa8100868bf7	22321a97-db3c-4f4b-b900-662a97353116	Meera Shinde	9860000006	learner.local.6@demo.firstgear.test	CAR_LICENCE	Car Learner + Licence Course	CAR	\N	\N	\N	\N	10000000-0000-0000-0000-000000000001	CAR-01	MH12FG1001	2027-01-02	2027-01-02 14:25:39+05:30	2027-01-02 15:25:39+05:30	2027-01-02 13:55:39+05:30	2027-01-02 15:55:39+05:30	60	f	\N	\N	\N	\N	SYSTEM	\N	PENDING	\N	\N	\N	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
b9aa1f06-b45b-4a6f-9e94-a210a5c69066	2026-12-26 14:25:44.334329+05:30	2026-12-26 14:25:44.334329+05:30	test.staff@firstgear.local	0	LSN-2026-000003	TEST_DAY	BOOKED	942da3fd-f41b-45d0-92e4-b02eb6cf39c4	02b271b2-268a-4ab5-8999-3796c6b201cb	\N	975724a8-86b5-43ce-a6d0-65b49d6cd06d	50f9c819-606d-4f8c-8614-631b8b808ec9	Dev Naik	9860000007	learner.local.7@demo.firstgear.test	CAR_LICENCE	Car Learner + Licence Course	CAR	\N	\N	\N	\N	10000000-0000-0000-0000-000000000001	CAR-01	MH12FG1001	2027-01-03	2027-01-03 14:25:39+05:30	2027-01-03 15:25:39+05:30	2027-01-03 13:55:39+05:30	2027-01-03 15:55:39+05:30	60	f	\N	\N	\N	\N	SYSTEM	\N	PENDING	\N	\N	\N	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
7b78e7bf-fafa-4e93-ba4a-08b88db91ed3	2026-12-26 14:25:44.723493+05:30	2026-12-26 14:25:44.723493+05:30	test.staff@firstgear.local	0	LSN-2026-000004	TEST_DAY	BOOKED	24504ba0-9177-44d2-8657-e8b34d379a74	56af2e05-8883-4551-aba1-94d38dc94022	\N	da7ff4f0-df80-4ce4-84fe-289fa96cda60	4f9022cd-751f-41c4-a967-67a3ebc4dec8	Pooja Rane	9860000008	learner.local.8@demo.firstgear.test	CAR_LICENCE	Car Learner + Licence Course	CAR	\N	\N	\N	\N	10000000-0000-0000-0000-000000000001	CAR-01	MH12FG1001	2027-01-04	2027-01-04 14:25:39+05:30	2027-01-04 15:25:39+05:30	2027-01-04 13:55:39+05:30	2027-01-04 15:55:39+05:30	60	f	\N	\N	\N	\N	SYSTEM	\N	PENDING	\N	\N	\N	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
32bf0a8c-bde0-493e-9475-732775c20d87	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	DEMO-8-0	PACKAGE	COMPLETED	24504ba0-9177-44d2-8657-e8b34d379a74	56af2e05-8883-4551-aba1-94d38dc94022	\N	\N	4f9022cd-751f-41c4-a967-67a3ebc4dec8	Pooja Rane	9860000008	learner.local.8@demo.firstgear.test	CAR_LICENCE	Car Learner + Licence Course	CAR	409bd335-3175-42e7-9805-4f0d5653d26d	Rajesh Kulkarni	9822010001	test.instructor@firstgear.local	10000000-0000-0000-0000-000000000002	CAR-02	MH12FG1002	2026-12-26	2026-12-26 11:00:00+05:30	2026-12-26 11:45:00+05:30	2026-12-26 11:00:00+05:30	2026-12-26 11:45:00+05:30	45	f	\N	\N	\N	\N	STAFF	\N	CONFIRMED	\N	\N	\N	0	\N	\N	2026-12-26 11:00:00+05:30	2026-12-26 11:45:00+05:30	45	\N	\N	220.00	1	\N	\N	\N	0	\N	\N	\N	f	\N	\N	2026-12-26 11:45:00+05:30	\N
393801b3-637e-406a-9349-6b3b73ef619d	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	DEMO-4-0	PACKAGE	COMPLETED	a513daa7-f2d6-4665-a52f-060fae533c3f	cb58e87f-04b3-43e9-a293-039b57fd97ca	\N	\N	5273cc8b-2658-4f8c-a7f3-ec80a1476866	Isha Jadhav	9860000004	learner.local.4@demo.firstgear.test	CAR_LEARNER	Car Learner Course	CAR	409bd335-3175-42e7-9805-4f0d5653d26d	Rajesh Kulkarni	9822010001	test.instructor@firstgear.local	10000000-0000-0000-0000-000000000002	CAR-02	MH12FG1002	2026-12-26	2026-12-26 09:00:00+05:30	2026-12-26 09:45:00+05:30	2026-12-26 09:00:00+05:30	2026-12-26 09:45:00+05:30	45	f	\N	\N	\N	\N	STAFF	\N	CONFIRMED	\N	\N	\N	0	\N	\N	2026-12-26 09:00:00+05:30	2026-12-26 09:45:00+05:30	45	\N	\N	220.00	1	\N	\N	\N	0	\N	\N	\N	f	\N	\N	2026-12-26 09:45:00+05:30	\N
e4cc14b8-fee4-49b6-9011-e38f40d42c46	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	DEMO-9-0	PACKAGE	COMPLETED	41d82455-763b-4095-a226-2d2c60d65bc9	3606f0d2-427e-43c7-95a4-ce4b41448e7a	\N	\N	dd6a5a71-7315-4437-9e56-dba6d9ef0639	Karan Chavan	9860000009	learner.local.9@demo.firstgear.test	REFRESHER	Refresher Driving Lessons	CAR	38001887-90a2-4a62-ab55-fdaaf1efe32c	Sunita Deshmukh	9822010002	sunita.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000003	CAR-03	MH12FG1003	2026-12-26	2026-12-26 11:00:00+05:30	2026-12-26 12:00:00+05:30	2026-12-26 11:00:00+05:30	2026-12-26 12:00:00+05:30	60	f	\N	\N	\N	\N	STAFF	\N	CONFIRMED	\N	\N	\N	0	\N	\N	2026-12-26 11:00:00+05:30	2026-12-26 12:00:00+05:30	60	\N	\N	240.00	1	\N	\N	\N	0	\N	\N	\N	f	\N	\N	2026-12-26 12:00:00+05:30	\N
b182cf4e-d7b0-4ae2-aa92-f256b722ad26	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	DEMO-9-2	PACKAGE	BOOKED	41d82455-763b-4095-a226-2d2c60d65bc9	3606f0d2-427e-43c7-95a4-ce4b41448e7a	\N	\N	dd6a5a71-7315-4437-9e56-dba6d9ef0639	Karan Chavan	9860000009	learner.local.9@demo.firstgear.test	REFRESHER	Refresher Driving Lessons	CAR	38001887-90a2-4a62-ab55-fdaaf1efe32c	Sunita Deshmukh	9822010002	sunita.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000003	CAR-03	MH12FG1003	2026-12-28	2026-12-28 11:00:00+05:30	2026-12-28 12:00:00+05:30	2026-12-28 11:00:00+05:30	2026-12-28 12:00:00+05:30	60	f	\N	\N	\N	\N	STAFF	\N	PENDING	\N	\N	\N	0	\N	\N	\N	\N	\N	\N	\N	240.00	2	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
b61447d8-0d70-4b16-9117-87f88029493d	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	DEMO-5-0	PACKAGE	COMPLETED	98f80af2-b534-4bb5-86a3-c933067a920e	fd2c45a9-71e7-4db2-9267-a31b14720030	\N	\N	c32189b3-8887-44f3-a66f-65ab68a79422	Arjun Thorat	9860000005	learner.local.5@demo.firstgear.test	CAR_LICENCE	Car Learner + Licence Course	CAR	38001887-90a2-4a62-ab55-fdaaf1efe32c	Sunita Deshmukh	9822010002	sunita.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000003	CAR-03	MH12FG1003	2026-12-26	2026-12-26 09:00:00+05:30	2026-12-26 09:45:00+05:30	2026-12-26 09:00:00+05:30	2026-12-26 09:45:00+05:30	45	f	\N	\N	\N	\N	STAFF	\N	CONFIRMED	\N	\N	\N	0	\N	\N	2026-12-26 09:00:00+05:30	2026-12-26 09:45:00+05:30	45	\N	\N	240.00	1	\N	\N	\N	0	\N	\N	\N	f	\N	\N	2026-12-26 09:45:00+05:30	\N
16f76e79-e3c1-4921-b884-82c86e0c4699	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	DEMO-5-2	PACKAGE	BOOKED	98f80af2-b534-4bb5-86a3-c933067a920e	fd2c45a9-71e7-4db2-9267-a31b14720030	\N	\N	c32189b3-8887-44f3-a66f-65ab68a79422	Arjun Thorat	9860000005	learner.local.5@demo.firstgear.test	CAR_LICENCE	Car Learner + Licence Course	CAR	38001887-90a2-4a62-ab55-fdaaf1efe32c	Sunita Deshmukh	9822010002	sunita.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000003	CAR-03	MH12FG1003	2026-12-28	2026-12-28 09:00:00+05:30	2026-12-28 09:45:00+05:30	2026-12-28 09:00:00+05:30	2026-12-28 09:45:00+05:30	45	f	\N	\N	\N	\N	STAFF	\N	PENDING	\N	\N	\N	0	\N	\N	\N	\N	\N	\N	\N	240.00	2	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
2a901242-43db-4a82-a08c-520e3408cd61	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	DEMO-6-0	PACKAGE	COMPLETED	571e03f4-acd3-4540-99e2-ad4493e46d91	41b90c2a-a8bf-4bd6-9369-2ae1ef05060c	\N	\N	22321a97-db3c-4f4b-b900-662a97353116	Meera Shinde	9860000006	learner.local.6@demo.firstgear.test	CAR_LICENCE	Car Learner + Licence Course	CAR	7ee19bf6-1f19-413c-b7c0-ca9562bd1756	Meenakshi Joshi	9822010004	meenakshi.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000004	CAR-04	MH12FG1004	2026-12-26	2026-12-26 09:00:00+05:30	2026-12-26 09:45:00+05:30	2026-12-26 09:00:00+05:30	2026-12-26 09:45:00+05:30	45	f	\N	\N	\N	\N	STAFF	\N	CONFIRMED	\N	\N	\N	0	\N	\N	2026-12-26 09:00:00+05:30	2026-12-26 09:45:00+05:30	45	\N	\N	250.00	1	\N	\N	\N	0	\N	\N	\N	f	\N	\N	2026-12-26 09:45:00+05:30	\N
c69b5066-b242-40da-81c6-1e2e3e4d6e22	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	DEMO-6-2	PACKAGE	BOOKED	571e03f4-acd3-4540-99e2-ad4493e46d91	41b90c2a-a8bf-4bd6-9369-2ae1ef05060c	\N	\N	22321a97-db3c-4f4b-b900-662a97353116	Meera Shinde	9860000006	learner.local.6@demo.firstgear.test	CAR_LICENCE	Car Learner + Licence Course	CAR	7ee19bf6-1f19-413c-b7c0-ca9562bd1756	Meenakshi Joshi	9822010004	meenakshi.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000004	CAR-04	MH12FG1004	2026-12-28	2026-12-28 09:00:00+05:30	2026-12-28 09:45:00+05:30	2026-12-28 09:00:00+05:30	2026-12-28 09:45:00+05:30	45	f	\N	\N	\N	\N	STAFF	\N	PENDING	\N	\N	\N	0	\N	\N	\N	\N	\N	\N	\N	250.00	2	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
ecbdff86-c5ef-4489-ac33-c9280e849dbb	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	DEMO-2-0	PACKAGE	COMPLETED	c930e19b-3f66-4eea-b2e8-6ef7d789b0d9	7bfefb55-4c82-4236-aeaa-4ca1acec1dd3	\N	\N	97e46b81-7b94-4abc-9f42-efa8aae78e30	Aditi Sawant	9860000002	learner.local.2@demo.firstgear.test	CAR_LEARNER	Car Learner Course	CAR	7ee19bf6-1f19-413c-b7c0-ca9562bd1756	Meenakshi Joshi	9822010004	meenakshi.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000004	CAR-04	MH12FG1004	2026-12-26	2026-12-26 07:00:00+05:30	2026-12-26 07:45:00+05:30	2026-12-26 07:00:00+05:30	2026-12-26 07:45:00+05:30	45	f	\N	\N	\N	\N	STAFF	\N	CONFIRMED	\N	\N	\N	0	\N	\N	2026-12-26 07:00:00+05:30	2026-12-26 07:45:00+05:30	45	\N	\N	250.00	1	\N	\N	\N	0	\N	\N	\N	f	\N	\N	2026-12-26 07:45:00+05:30	\N
c546426f-8486-4ce5-9315-a7e76239a287	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	DEMO-2-2	PACKAGE	BOOKED	c930e19b-3f66-4eea-b2e8-6ef7d789b0d9	7bfefb55-4c82-4236-aeaa-4ca1acec1dd3	\N	\N	97e46b81-7b94-4abc-9f42-efa8aae78e30	Aditi Sawant	9860000002	learner.local.2@demo.firstgear.test	CAR_LEARNER	Car Learner Course	CAR	7ee19bf6-1f19-413c-b7c0-ca9562bd1756	Meenakshi Joshi	9822010004	meenakshi.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000004	CAR-04	MH12FG1004	2026-12-28	2026-12-28 07:00:00+05:30	2026-12-28 07:45:00+05:30	2026-12-28 07:00:00+05:30	2026-12-28 07:45:00+05:30	45	f	\N	\N	\N	\N	STAFF	\N	PENDING	\N	\N	\N	0	\N	\N	\N	\N	\N	\N	\N	250.00	2	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
03c51110-3a5b-46e4-bbcf-13829f525bf3	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	DEMO-7-0	PACKAGE	COMPLETED	942da3fd-f41b-45d0-92e4-b02eb6cf39c4	02b271b2-268a-4ab5-8999-3796c6b201cb	\N	\N	50f9c819-606d-4f8c-8614-631b8b808ec9	Dev Naik	9860000007	learner.local.7@demo.firstgear.test	CAR_LICENCE	Car Learner + Licence Course	CAR	a905d331-c5d2-46a2-8d38-acb465979f6d	Mahesh Pawar	9822010007	mahesh.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000005	CAR-05	MH12FG1005	2026-12-26	2026-12-26 09:00:00+05:30	2026-12-26 09:45:00+05:30	2026-12-26 09:00:00+05:30	2026-12-26 09:45:00+05:30	45	f	\N	\N	\N	\N	STAFF	\N	CONFIRMED	\N	\N	\N	0	\N	\N	2026-12-26 09:00:00+05:30	2026-12-26 09:45:00+05:30	45	\N	\N	230.00	1	\N	\N	\N	0	\N	\N	\N	f	\N	\N	2026-12-26 09:45:00+05:30	\N
159820dc-e208-466e-9c36-4918b330edcd	2026-12-26 14:38:23.795684+05:30	2026-12-26 14:38:23.795684+05:30	test.staff@firstgear.local	0	LSN-2026-000014	PACKAGE	BOOKED	e4685382-3fac-4caf-960c-e69c99756874	07750562-16ee-4b7d-bc66-fcef6719e45f	\N	\N	9ae016f4-4538-48c2-8a04-3e34bfcc2856	Pranav Chavan	9860000030	learner.pune.30@demo.firstgear.test	TWO_WHEELER	Two Wheeler Course	SCOOTER	409bd335-3175-42e7-9805-4f0d5653d26d	Rajesh Kulkarni	9822010001	test.instructor@firstgear.local	20000000-0000-0000-0000-000000000001	SCOOTER-01	MH12FG2001	2026-12-31	2026-12-31 11:00:00+05:30	2026-12-31 11:30:00+05:30	2026-12-31 11:00:00+05:30	2026-12-31 11:30:00+05:30	30	f	\N	\N	\N	\N	STAFF	\N	PENDING	\N	\N	\N	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
fa11671c-0803-4db1-80a2-38202fd59dd7	2026-12-26 14:38:24.494444+05:30	2026-12-26 14:38:24.494444+05:30	test.staff@firstgear.local	0	LSN-2026-000024	PACKAGE	BOOKED	76d35651-db14-4206-9a29-41619f1f0af2	df551a8e-c83d-4e9a-8d4d-2ea0dea1e546	\N	\N	027805bf-ed9e-41e0-8895-0931412e2d2c	Akshay Joshi	9860000035	learner.pune.35@demo.firstgear.test	CAR_LICENCE	Car Learner + Licence Course	CAR	38001887-90a2-4a62-ab55-fdaaf1efe32c	Sunita Deshmukh	9822010002	sunita.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000001	CAR-01	MH12FG1001	2026-12-31	2026-12-31 11:00:00+05:30	2026-12-31 11:45:00+05:30	2026-12-31 10:45:00+05:30	2026-12-31 11:45:00+05:30	45	t	FC Road, Deccan Gymkhana, Pune 411004	Deccan	\N	\N	STAFF	\N	CONFIRMED	2026-12-26 14:38:24.440665+05:30	BOOKING	test.staff@firstgear.local	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
8f082f01-38a3-4867-8fdb-7b680b06bac7	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	DEMO-7-2	PACKAGE	BOOKED	942da3fd-f41b-45d0-92e4-b02eb6cf39c4	02b271b2-268a-4ab5-8999-3796c6b201cb	\N	\N	50f9c819-606d-4f8c-8614-631b8b808ec9	Dev Naik	9860000007	learner.local.7@demo.firstgear.test	CAR_LICENCE	Car Learner + Licence Course	CAR	a905d331-c5d2-46a2-8d38-acb465979f6d	Mahesh Pawar	9822010007	mahesh.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000005	CAR-05	MH12FG1005	2026-12-28	2026-12-28 09:00:00+05:30	2026-12-28 09:45:00+05:30	2026-12-28 09:00:00+05:30	2026-12-28 09:45:00+05:30	45	f	\N	\N	\N	\N	STAFF	\N	PENDING	\N	\N	\N	0	\N	\N	\N	\N	\N	\N	\N	230.00	2	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
6999496f-3699-43d0-ab90-a4432aed44e6	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	DEMO-3-0	PACKAGE	COMPLETED	1e7a04a8-f92c-49d5-8f47-694b5083b6bf	da4da793-6c99-4d0d-911c-df4a305c3e90	\N	\N	5984d517-ee21-4247-ade2-3c40d084880c	Ameya Bhosale	9860000003	learner.local.3@demo.firstgear.test	CAR_LEARNER	Car Learner Course	CAR	a905d331-c5d2-46a2-8d38-acb465979f6d	Mahesh Pawar	9822010007	mahesh.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000005	CAR-05	MH12FG1005	2026-12-26	2026-12-26 07:00:00+05:30	2026-12-26 07:45:00+05:30	2026-12-26 07:00:00+05:30	2026-12-26 07:45:00+05:30	45	f	\N	\N	\N	\N	STAFF	\N	CONFIRMED	\N	\N	\N	0	\N	\N	2026-12-26 07:00:00+05:30	2026-12-26 07:45:00+05:30	45	\N	\N	230.00	1	\N	\N	\N	0	\N	\N	\N	f	\N	\N	2026-12-26 07:45:00+05:30	\N
186b6e5d-05f0-43a0-94c6-bc8f401fb1fc	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	DEMO-3-2	PACKAGE	BOOKED	1e7a04a8-f92c-49d5-8f47-694b5083b6bf	da4da793-6c99-4d0d-911c-df4a305c3e90	\N	\N	5984d517-ee21-4247-ade2-3c40d084880c	Ameya Bhosale	9860000003	learner.local.3@demo.firstgear.test	CAR_LEARNER	Car Learner Course	CAR	a905d331-c5d2-46a2-8d38-acb465979f6d	Mahesh Pawar	9822010007	mahesh.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000005	CAR-05	MH12FG1005	2026-12-28	2026-12-28 07:00:00+05:30	2026-12-28 07:45:00+05:30	2026-12-28 07:00:00+05:30	2026-12-28 07:45:00+05:30	45	f	\N	\N	\N	\N	STAFF	\N	PENDING	\N	\N	\N	0	\N	\N	\N	\N	\N	\N	\N	230.00	2	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
7919226b-2c1c-4f2f-a97e-c5adcf9206d6	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	DEMO-0-0	PACKAGE	COMPLETED	d6c00e11-f5a1-476d-9ef6-c515077a2d76	39d28575-6c93-4d87-aee0-c6ad3b02416a	\N	\N	c1c031dc-1761-434e-b8bf-2d733ff64bc1	Aarohi Patil	9860000000	test.learner@firstgear.local	TWO_WHEELER	Two Wheeler Course	SCOOTER	409bd335-3175-42e7-9805-4f0d5653d26d	Rajesh Kulkarni	9822010001	test.instructor@firstgear.local	20000000-0000-0000-0000-000000000002	SCOOTER-02	MH12FG2002	2026-12-26	2026-12-26 07:00:00+05:30	2026-12-26 07:30:00+05:30	2026-12-26 07:00:00+05:30	2026-12-26 07:30:00+05:30	30	f	\N	\N	\N	\N	STAFF	\N	CONFIRMED	\N	\N	\N	0	\N	\N	2026-12-26 07:00:00+05:30	2026-12-26 07:30:00+05:30	30	\N	\N	220.00	1	\N	\N	\N	0	\N	\N	\N	f	\N	\N	2026-12-26 07:30:00+05:30	\N
1279c93d-a97a-44dd-b140-3a87c1cef192	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	DEMO-0-2	PACKAGE	BOOKED	d6c00e11-f5a1-476d-9ef6-c515077a2d76	39d28575-6c93-4d87-aee0-c6ad3b02416a	\N	\N	c1c031dc-1761-434e-b8bf-2d733ff64bc1	Aarohi Patil	9860000000	test.learner@firstgear.local	TWO_WHEELER	Two Wheeler Course	SCOOTER	409bd335-3175-42e7-9805-4f0d5653d26d	Rajesh Kulkarni	9822010001	test.instructor@firstgear.local	20000000-0000-0000-0000-000000000002	SCOOTER-02	MH12FG2002	2026-12-28	2026-12-28 07:00:00+05:30	2026-12-28 07:30:00+05:30	2026-12-28 07:00:00+05:30	2026-12-28 07:30:00+05:30	30	f	\N	\N	\N	\N	STAFF	\N	PENDING	\N	\N	\N	0	\N	\N	\N	\N	\N	\N	\N	220.00	2	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
f3277fb7-1b32-4006-81f2-f42ffe87a178	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	DEMO-1-0	PACKAGE	COMPLETED	b6394c5b-51e6-41f4-9348-b489e32f5581	d07fce93-b84b-477d-882a-faf4df0780af	\N	\N	d3423994-4904-424f-aeec-06b9c2e47414	Aditya Pawar	9860000001	learner.local.1@demo.firstgear.test	TWO_WHEELER	Two Wheeler Course	SCOOTER	38001887-90a2-4a62-ab55-fdaaf1efe32c	Sunita Deshmukh	9822010002	sunita.instructor@demo.firstgear.test	20000000-0000-0000-0000-000000000003	SCOOTER-03	MH12FG2003	2026-12-26	2026-12-26 07:00:00+05:30	2026-12-26 07:30:00+05:30	2026-12-26 07:00:00+05:30	2026-12-26 07:30:00+05:30	30	f	\N	\N	\N	\N	STAFF	\N	CONFIRMED	\N	\N	\N	0	\N	\N	2026-12-26 07:00:00+05:30	2026-12-26 07:30:00+05:30	30	\N	\N	240.00	1	\N	\N	\N	0	\N	\N	\N	f	\N	\N	2026-12-26 07:30:00+05:30	\N
5d1ee660-458d-409f-b26f-004a95b45bc5	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	DEMO-1-2	PACKAGE	BOOKED	b6394c5b-51e6-41f4-9348-b489e32f5581	d07fce93-b84b-477d-882a-faf4df0780af	\N	\N	d3423994-4904-424f-aeec-06b9c2e47414	Aditya Pawar	9860000001	learner.local.1@demo.firstgear.test	TWO_WHEELER	Two Wheeler Course	SCOOTER	38001887-90a2-4a62-ab55-fdaaf1efe32c	Sunita Deshmukh	9822010002	sunita.instructor@demo.firstgear.test	20000000-0000-0000-0000-000000000003	SCOOTER-03	MH12FG2003	2026-12-28	2026-12-28 07:00:00+05:30	2026-12-28 07:30:00+05:30	2026-12-28 07:00:00+05:30	2026-12-28 07:30:00+05:30	30	f	\N	\N	\N	\N	STAFF	\N	PENDING	\N	\N	\N	0	\N	\N	\N	\N	\N	\N	\N	240.00	2	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
6bfbd9d2-fe89-4dee-a3e9-b66f2caa32a6	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	DEMO-10-0	PACKAGE	COMPLETED	82cff1af-0913-4930-bb98-59a2c50a501b	46c3ee70-5ac4-47b1-8c93-5a8d937fe1fc	\N	\N	b409f85a-e268-4ce2-ba4b-4306ce97304a	Rhea More	9860000010	learner.local.10@demo.firstgear.test	TWO_WHEELER	Two Wheeler Course	SCOOTER	7ee19bf6-1f19-413c-b7c0-ca9562bd1756	Meenakshi Joshi	9822010004	meenakshi.instructor@demo.firstgear.test	20000000-0000-0000-0000-000000000004	SCOOTER-04	MH12FG2004	2026-12-26	2026-12-26 11:00:00+05:30	2026-12-26 11:30:00+05:30	2026-12-26 11:00:00+05:30	2026-12-26 11:30:00+05:30	30	f	\N	\N	\N	\N	STAFF	\N	CONFIRMED	\N	\N	\N	0	\N	\N	2026-12-26 11:00:00+05:30	2026-12-26 11:30:00+05:30	30	\N	\N	250.00	1	\N	\N	\N	0	\N	\N	\N	f	\N	\N	2026-12-26 11:30:00+05:30	\N
b97a12f5-047e-4538-a04b-76a69c889841	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	DEMO-10-2	PACKAGE	BOOKED	82cff1af-0913-4930-bb98-59a2c50a501b	46c3ee70-5ac4-47b1-8c93-5a8d937fe1fc	\N	\N	b409f85a-e268-4ce2-ba4b-4306ce97304a	Rhea More	9860000010	learner.local.10@demo.firstgear.test	TWO_WHEELER	Two Wheeler Course	SCOOTER	7ee19bf6-1f19-413c-b7c0-ca9562bd1756	Meenakshi Joshi	9822010004	meenakshi.instructor@demo.firstgear.test	20000000-0000-0000-0000-000000000004	SCOOTER-04	MH12FG2004	2026-12-28	2026-12-28 11:00:00+05:30	2026-12-28 11:30:00+05:30	2026-12-28 11:00:00+05:30	2026-12-28 11:30:00+05:30	30	f	\N	\N	\N	\N	STAFF	\N	PENDING	\N	\N	\N	0	\N	\N	\N	\N	\N	\N	\N	250.00	2	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
ef58876e-da58-46dd-98a8-30fb65898cc9	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	DEMO-11-0	PACKAGE	COMPLETED	87887e2d-9dcb-493c-b14c-293d95ab82a0	bf7357d4-ab1f-419a-b6f1-332071aca1ff	\N	\N	c31ddb77-15d4-46d9-9b50-e57fbf1a7e88	Nikhil Kulkarni	9860000011	learner.local.11@demo.firstgear.test	TWO_WHEELER	Two Wheeler Course	SCOOTER	a905d331-c5d2-46a2-8d38-acb465979f6d	Mahesh Pawar	9822010007	mahesh.instructor@demo.firstgear.test	20000000-0000-0000-0000-000000000005	SCOOTER-05	MH12FG2005	2026-12-26	2026-12-26 11:00:00+05:30	2026-12-26 11:30:00+05:30	2026-12-26 11:00:00+05:30	2026-12-26 11:30:00+05:30	30	f	\N	\N	\N	\N	STAFF	\N	CONFIRMED	\N	\N	\N	0	\N	\N	2026-12-26 11:00:00+05:30	2026-12-26 11:30:00+05:30	30	\N	\N	230.00	1	\N	\N	\N	0	\N	\N	\N	f	\N	\N	2026-12-26 11:30:00+05:30	\N
46c125b0-3f84-41de-9d13-d6e37d2caab4	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	DEMO-11-2	PACKAGE	BOOKED	87887e2d-9dcb-493c-b14c-293d95ab82a0	bf7357d4-ab1f-419a-b6f1-332071aca1ff	\N	\N	c31ddb77-15d4-46d9-9b50-e57fbf1a7e88	Nikhil Kulkarni	9860000011	learner.local.11@demo.firstgear.test	TWO_WHEELER	Two Wheeler Course	SCOOTER	a905d331-c5d2-46a2-8d38-acb465979f6d	Mahesh Pawar	9822010007	mahesh.instructor@demo.firstgear.test	20000000-0000-0000-0000-000000000005	SCOOTER-05	MH12FG2005	2026-12-28	2026-12-28 11:00:00+05:30	2026-12-28 11:30:00+05:30	2026-12-28 11:00:00+05:30	2026-12-28 11:30:00+05:30	30	f	\N	\N	\N	\N	STAFF	\N	PENDING	\N	\N	\N	0	\N	\N	\N	\N	\N	\N	\N	230.00	2	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
0c7618e7-3df6-42f3-a580-d92718315411	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:35:38.868601+05:30	\N	2	DEMO-8-2	PACKAGE	BOOKED	24504ba0-9177-44d2-8657-e8b34d379a74	56af2e05-8883-4551-aba1-94d38dc94022	\N	\N	4f9022cd-751f-41c4-a967-67a3ebc4dec8	Pooja Rane	9860000008	learner.local.8@demo.firstgear.test	CAR_LICENCE	Car Learner + Licence Course	CAR	409bd335-3175-42e7-9805-4f0d5653d26d	Rajesh Kulkarni	9822010001	test.instructor@firstgear.local	10000000-0000-0000-0000-000000000002	CAR-02	MH12FG1002	2026-12-28	2026-12-28 11:00:00+05:30	2026-12-28 11:45:00+05:30	2026-12-28 11:00:00+05:30	2026-12-28 11:45:00+05:30	45	f	\N	\N	\N	\N	STAFF	\N	PENDING	\N	\N	\N	1	2026-12-26 14:35:38.851792+05:30	NO_ANSWER	\N	\N	\N	\N	\N	220.00	2	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
89c3cdef-59ae-448c-9640-532595ffef05	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:35:38.956973+05:30	\N	2	DEMO-4-2	PACKAGE	BOOKED	a513daa7-f2d6-4665-a52f-060fae533c3f	cb58e87f-04b3-43e9-a293-039b57fd97ca	\N	\N	5273cc8b-2658-4f8c-a7f3-ec80a1476866	Isha Jadhav	9860000004	learner.local.4@demo.firstgear.test	CAR_LEARNER	Car Learner Course	CAR	409bd335-3175-42e7-9805-4f0d5653d26d	Rajesh Kulkarni	9822010001	test.instructor@firstgear.local	10000000-0000-0000-0000-000000000002	CAR-02	MH12FG1002	2026-12-28	2026-12-28 09:00:00+05:30	2026-12-28 09:45:00+05:30	2026-12-28 09:00:00+05:30	2026-12-28 09:45:00+05:30	45	f	\N	\N	\N	\N	STAFF	\N	PENDING	\N	\N	\N	1	2026-12-26 14:35:38.950958+05:30	BUSY	\N	\N	\N	\N	\N	220.00	2	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
5f0d5853-6a41-4c2d-89bd-013457cd9bee	2026-12-26 14:38:09.414946+05:30	2026-12-26 14:38:09.414946+05:30	test.staff@firstgear.local	0	LSN-2026-000005	PACKAGE	BOOKED	0b717a2b-ff3e-46d0-8e73-231f9e45b482	abaf555e-d364-4e6a-ae72-de877b42e626	\N	\N	caac6568-38c7-4b32-9715-53dbbc282e51	Saanvi Gaikwad	9860000029	learner.pune.29@demo.firstgear.test	REFRESHER	Refresher Driving Lessons	CAR	409bd335-3175-42e7-9805-4f0d5653d26d	Rajesh Kulkarni	9822010001	test.instructor@firstgear.local	10000000-0000-0000-0000-000000000001	CAR-01	MH12FG1001	2026-12-29	2026-12-29 09:00:00+05:30	2026-12-29 10:00:00+05:30	2026-12-29 09:00:00+05:30	2026-12-29 10:00:00+05:30	60	f	\N	\N	\N	\N	STAFF	\N	CONFIRMED	2026-12-26 14:38:09.308084+05:30	BOOKING	test.staff@firstgear.local	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
de926689-73c3-49c3-a8fe-96755623d462	2026-12-26 14:38:09.527223+05:30	2026-12-26 14:38:09.527223+05:30	test.staff@firstgear.local	0	LSN-2026-000006	PACKAGE	BOOKED	f8e16752-f283-426c-8736-e55454c9b7d0	e8ffa24f-7a21-4d11-a9d0-3efb0803f039	\N	\N	ca060d8b-bb20-4ab9-a727-a51cd7d7bf29	Pooja Kadam	9860000025	learner.pune.25@demo.firstgear.test	CAR_LICENCE	Car Learner + Licence Course	CAR	38001887-90a2-4a62-ab55-fdaaf1efe32c	Sunita Deshmukh	9822010002	sunita.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000002	CAR-02	MH12FG1002	2026-12-29	2026-12-29 09:00:00+05:30	2026-12-29 09:45:00+05:30	2026-12-29 08:45:00+05:30	2026-12-29 09:45:00+05:30	45	t	FC Road, Deccan Gymkhana, Pune 411004	Deccan	\N	\N	STAFF	\N	CONFIRMED	2026-12-26 14:38:09.436599+05:30	BOOKING	test.staff@firstgear.local	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
7cac725d-5cf7-41c2-8945-25d9e53b7387	2026-12-26 14:38:23.249105+05:30	2026-12-26 14:38:23.249105+05:30	test.staff@firstgear.local	0	LSN-2026-000007	PACKAGE	BOOKED	f2020320-48ca-4391-b68c-3f84fc41be0f	d7d9187c-a7b2-4275-bbd1-1595294d64ce	\N	\N	68d1665c-b287-4a8a-a754-f66553372def	Yash More	9860000026	learner.pune.26@demo.firstgear.test	CAR_LICENCE	Car Learner + Licence Course	CAR	409bd335-3175-42e7-9805-4f0d5653d26d	Rajesh Kulkarni	9822010001	test.instructor@firstgear.local	10000000-0000-0000-0000-000000000001	CAR-01	MH12FG1001	2026-12-29	2026-12-29 08:00:00+05:30	2026-12-29 08:45:00+05:30	2026-12-29 07:45:00+05:30	2026-12-29 08:45:00+05:30	45	t	ITI Road, Aundh, Pune 411007	Aundh	\N	\N	STAFF	\N	PENDING	\N	\N	\N	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
1e852e31-d54f-4298-98fe-93e227ab8d4b	2026-12-26 14:38:23.333683+05:30	2026-12-26 14:38:23.333683+05:30	test.staff@firstgear.local	0	LSN-2026-000008	PACKAGE	BOOKED	f2020320-48ca-4391-b68c-3f84fc41be0f	d7d9187c-a7b2-4275-bbd1-1595294d64ce	\N	\N	68d1665c-b287-4a8a-a754-f66553372def	Yash More	9860000026	learner.pune.26@demo.firstgear.test	CAR_LICENCE	Car Learner + Licence Course	CAR	409bd335-3175-42e7-9805-4f0d5653d26d	Rajesh Kulkarni	9822010001	test.instructor@firstgear.local	10000000-0000-0000-0000-000000000001	CAR-01	MH12FG1001	2026-12-31	2026-12-31 08:00:00+05:30	2026-12-31 08:45:00+05:30	2026-12-31 07:45:00+05:30	2026-12-31 08:45:00+05:30	45	t	ITI Road, Aundh, Pune 411007	Aundh	\N	\N	STAFF	\N	PENDING	\N	\N	\N	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
b293ed1e-506d-486e-81a2-94acce1d1b6c	2026-12-26 14:38:23.422982+05:30	2026-12-26 14:38:23.422982+05:30	test.staff@firstgear.local	0	LSN-2026-000009	PACKAGE	BOOKED	f9b501c1-6dbb-49db-827e-eb976cefb11d	d29af2b4-13cc-4fa4-90b8-fc320a0a4a95	\N	\N	66d76045-d92a-4100-865c-07b5e03304be	Sahil More	9860000027	learner.pune.27@demo.firstgear.test	CAR_LICENCE	Car Learner + Licence Course	CAR	230ec13a-8213-41b6-8d06-149a7f6535bf	Vikram Shinde	9822010003	vikram.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000003	CAR-03	MH12FG1003	2026-12-29	2026-12-29 09:00:00+05:30	2026-12-29 09:45:00+05:30	2026-12-29 08:45:00+05:30	2026-12-29 09:45:00+05:30	45	t	North Main Road, Koregaon Park, Pune 411001	Koregaon Park	\N	\N	STAFF	\N	CONFIRMED	2026-12-26 14:38:23.370493+05:30	BOOKING	test.staff@firstgear.local	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
912edb9a-cc79-4613-95f8-15a31a64baa3	2026-12-26 14:38:23.494341+05:30	2026-12-26 14:38:23.494341+05:30	test.staff@firstgear.local	0	LSN-2026-000010	PACKAGE	BOOKED	f9b501c1-6dbb-49db-827e-eb976cefb11d	d29af2b4-13cc-4fa4-90b8-fc320a0a4a95	\N	\N	66d76045-d92a-4100-865c-07b5e03304be	Sahil More	9860000027	learner.pune.27@demo.firstgear.test	CAR_LICENCE	Car Learner + Licence Course	CAR	409bd335-3175-42e7-9805-4f0d5653d26d	Rajesh Kulkarni	9822010001	test.instructor@firstgear.local	10000000-0000-0000-0000-000000000001	CAR-01	MH12FG1001	2026-12-31	2026-12-31 09:00:00+05:30	2026-12-31 09:45:00+05:30	2026-12-31 08:45:00+05:30	2026-12-31 09:45:00+05:30	45	t	North Main Road, Koregaon Park, Pune 411001	Koregaon Park	\N	\N	STAFF	\N	CONFIRMED	2026-12-26 14:38:23.438725+05:30	BOOKING	test.staff@firstgear.local	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
1ea8b9a2-54e9-4c87-b2ee-ddb58429d257	2026-12-26 14:38:23.58379+05:30	2026-12-26 14:38:23.58379+05:30	test.staff@firstgear.local	0	LSN-2026-000011	PACKAGE	BOOKED	261d8d25-8d1b-4dcb-874f-e6894c114536	244e0a82-a663-4f45-ac53-b77643ff8187	\N	\N	bce39c75-ba31-4f2d-8f7e-b6fae8bd4b3c	Sahil Kulkarni	9860000028	learner.pune.28@demo.firstgear.test	CAR_LICENCE	Car Learner + Licence Course	CAR	38001887-90a2-4a62-ab55-fdaaf1efe32c	Sunita Deshmukh	9822010002	sunita.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000002	CAR-02	MH12FG1002	2026-12-29	2026-12-29 10:00:00+05:30	2026-12-29 10:45:00+05:30	2026-12-29 09:45:00+05:30	2026-12-29 10:45:00+05:30	45	t	JM Road, Shivajinagar, Pune 411005	Shivajinagar	\N	\N	STAFF	\N	CONFIRMED	2026-12-26 14:38:23.516054+05:30	BOOKING	test.staff@firstgear.local	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
100b0bb0-f318-43f7-8f83-cffea832913c	2026-12-26 14:38:23.66642+05:30	2026-12-26 14:38:23.66642+05:30	test.staff@firstgear.local	0	LSN-2026-000012	PACKAGE	BOOKED	261d8d25-8d1b-4dcb-874f-e6894c114536	244e0a82-a663-4f45-ac53-b77643ff8187	\N	\N	bce39c75-ba31-4f2d-8f7e-b6fae8bd4b3c	Sahil Kulkarni	9860000028	learner.pune.28@demo.firstgear.test	CAR_LICENCE	Car Learner + Licence Course	CAR	409bd335-3175-42e7-9805-4f0d5653d26d	Rajesh Kulkarni	9822010001	test.instructor@firstgear.local	10000000-0000-0000-0000-000000000001	CAR-01	MH12FG1001	2026-12-31	2026-12-31 10:00:00+05:30	2026-12-31 10:45:00+05:30	2026-12-31 09:45:00+05:30	2026-12-31 10:45:00+05:30	45	t	JM Road, Shivajinagar, Pune 411005	Shivajinagar	\N	\N	STAFF	\N	CONFIRMED	2026-12-26 14:38:23.594929+05:30	BOOKING	test.staff@firstgear.local	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
c37060b6-8e68-4e47-8e26-b733646e9dbc	2026-12-26 14:38:23.727358+05:30	2026-12-26 14:38:23.727358+05:30	test.staff@firstgear.local	0	LSN-2026-000013	PACKAGE	BOOKED	e4685382-3fac-4caf-960c-e69c99756874	07750562-16ee-4b7d-bc66-fcef6719e45f	\N	\N	9ae016f4-4538-48c2-8a04-3e34bfcc2856	Pranav Chavan	9860000030	learner.pune.30@demo.firstgear.test	TWO_WHEELER	Two Wheeler Course	SCOOTER	409bd335-3175-42e7-9805-4f0d5653d26d	Rajesh Kulkarni	9822010001	test.instructor@firstgear.local	20000000-0000-0000-0000-000000000002	SCOOTER-02	MH12FG2002	2026-12-29	2026-12-29 11:00:00+05:30	2026-12-29 11:30:00+05:30	2026-12-29 11:00:00+05:30	2026-12-29 11:30:00+05:30	30	f	\N	\N	\N	\N	STAFF	\N	PENDING	\N	\N	\N	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
20594512-6d74-4eed-b957-59596cea160a	2026-12-26 14:38:23.843353+05:30	2026-12-26 14:38:23.843353+05:30	test.staff@firstgear.local	0	LSN-2026-000015	PACKAGE	BOOKED	89f2451c-5f0e-42b5-ad2b-003460379c77	1f826619-e4f5-4835-b0c1-055781377c0d	\N	\N	ed0645ca-59be-4883-8c9c-5bff41bf3e15	Ananya Rane	9860000031	learner.pune.31@demo.firstgear.test	TWO_WHEELER	Two Wheeler Course	SCOOTER	409bd335-3175-42e7-9805-4f0d5653d26d	Rajesh Kulkarni	9822010001	test.instructor@firstgear.local	20000000-0000-0000-0000-000000000002	SCOOTER-02	MH12FG2002	2026-12-29	2026-12-29 12:00:00+05:30	2026-12-29 12:30:00+05:30	2026-12-29 12:00:00+05:30	2026-12-29 12:30:00+05:30	30	f	\N	\N	\N	\N	STAFF	\N	CONFIRMED	2026-12-26 14:38:23.805573+05:30	BOOKING	test.staff@firstgear.local	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
6f591958-bb26-4429-b736-ae3c59189a7a	2026-12-26 14:38:23.921591+05:30	2026-12-26 14:38:23.921591+05:30	test.staff@firstgear.local	0	LSN-2026-000016	PACKAGE	BOOKED	89f2451c-5f0e-42b5-ad2b-003460379c77	1f826619-e4f5-4835-b0c1-055781377c0d	\N	\N	ed0645ca-59be-4883-8c9c-5bff41bf3e15	Ananya Rane	9860000031	learner.pune.31@demo.firstgear.test	TWO_WHEELER	Two Wheeler Course	SCOOTER	409bd335-3175-42e7-9805-4f0d5653d26d	Rajesh Kulkarni	9822010001	test.instructor@firstgear.local	20000000-0000-0000-0000-000000000001	SCOOTER-01	MH12FG2001	2026-12-31	2026-12-31 12:00:00+05:30	2026-12-31 12:30:00+05:30	2026-12-31 12:00:00+05:30	2026-12-31 12:30:00+05:30	30	f	\N	\N	\N	\N	STAFF	\N	CONFIRMED	2026-12-26 14:38:23.870372+05:30	BOOKING	test.staff@firstgear.local	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
bca7b461-b921-4e7b-8fed-84502d9e31bb	2026-12-26 14:38:23.993383+05:30	2026-12-26 14:38:23.993383+05:30	test.staff@firstgear.local	0	LSN-2026-000017	PACKAGE	BOOKED	1b928110-9acf-4400-9993-2cb936e0c5dd	34d2426a-6a78-406e-a7f2-20633bd0b13b	\N	\N	19bc9c59-bb06-4554-9fd8-3239d1b060ec	Tejas Bhosale	9860000032	learner.pune.32@demo.firstgear.test	CAR_LEARNER	Car Learner Course	CAR	38001887-90a2-4a62-ab55-fdaaf1efe32c	Sunita Deshmukh	9822010002	sunita.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000002	CAR-02	MH12FG1002	2026-12-29	2026-12-29 08:00:00+05:30	2026-12-29 08:45:00+05:30	2026-12-29 07:45:00+05:30	2026-12-29 08:45:00+05:30	45	t	Datta Mandir Road, Wakad, Pune 411057	Wakad	\N	\N	STAFF	\N	CONFIRMED	2026-12-26 14:38:23.945141+05:30	BOOKING	test.staff@firstgear.local	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
8ce63b26-a365-4ac0-990c-5d940a2d75da	2026-12-26 14:38:24.063595+05:30	2026-12-26 14:38:24.063595+05:30	test.staff@firstgear.local	0	LSN-2026-000018	PACKAGE	BOOKED	1b928110-9acf-4400-9993-2cb936e0c5dd	34d2426a-6a78-406e-a7f2-20633bd0b13b	\N	\N	19bc9c59-bb06-4554-9fd8-3239d1b060ec	Tejas Bhosale	9860000032	learner.pune.32@demo.firstgear.test	CAR_LEARNER	Car Learner Course	CAR	38001887-90a2-4a62-ab55-fdaaf1efe32c	Sunita Deshmukh	9822010002	sunita.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000002	CAR-02	MH12FG1002	2026-12-31	2026-12-31 08:00:00+05:30	2026-12-31 08:45:00+05:30	2026-12-31 07:45:00+05:30	2026-12-31 08:45:00+05:30	45	t	Datta Mandir Road, Wakad, Pune 411057	Wakad	\N	\N	STAFF	\N	CONFIRMED	2026-12-26 14:38:24.010038+05:30	BOOKING	test.staff@firstgear.local	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
8ed470d2-5c4f-49ec-8dfd-a97ab6c65434	2026-12-26 14:38:24.146406+05:30	2026-12-26 14:38:24.146406+05:30	test.staff@firstgear.local	0	LSN-2026-000019	PACKAGE	BOOKED	aeedadd9-6a04-4454-ba74-28d8d0a4bab8	e7e3a426-3042-463b-921d-226bb07a36d8	\N	\N	a27071b1-9699-4879-ac1a-d288f820800f	Shruti Sawant	9860000033	learner.pune.33@demo.firstgear.test	CAR_LEARNER	Car Learner Course	CAR	7ee19bf6-1f19-413c-b7c0-ca9562bd1756	Meenakshi Joshi	9822010004	meenakshi.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000004	CAR-04	MH12FG1004	2026-12-29	2026-12-29 09:00:00+05:30	2026-12-29 09:45:00+05:30	2026-12-29 08:45:00+05:30	2026-12-29 09:45:00+05:30	45	t	Symbiosis Road, Viman Nagar, Pune 411014	Viman Nagar	\N	\N	STAFF	\N	PENDING	\N	\N	\N	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
3c6d6f86-a804-405f-8f0d-b9e129837017	2026-12-26 14:38:24.78725+05:30	2026-12-26 14:38:24.78725+05:30	test.staff@firstgear.local	0	LSN-2026-000029	PACKAGE	BOOKED	aeb3d93a-a7d1-4fe6-aa24-17098b1bdb1c	0f2f543d-88b9-49bf-a7a6-be6f5eae6d94	\N	\N	d6c6c5e7-e5e0-4aa6-bdbc-d9c6ce8d06b6	Pooja Pawar	9860000038	learner.pune.38@demo.firstgear.test	CAR_LICENCE	Car Learner + Licence Course	CAR	461c3202-4723-48f6-8cd5-9f0d65daca54	Anjali Kale	9822010008	anjali.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000005	CAR-05	MH12FG1005	2026-12-29	2026-12-29 09:00:00+05:30	2026-12-29 09:45:00+05:30	2026-12-29 08:45:00+05:30	2026-12-29 09:45:00+05:30	45	t	JM Road, Shivajinagar, Pune 411005	Shivajinagar	\N	\N	STAFF	\N	CONFIRMED	2026-12-26 14:38:24.761832+05:30	BOOKING	test.staff@firstgear.local	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
34f3ee06-965b-4d2c-a556-4cae41a875ec	2026-12-26 14:38:25.443898+05:30	2026-12-26 14:38:25.443898+05:30	test.staff@firstgear.local	0	LSN-2026-000039	PACKAGE	BOOKED	a3b7179d-5137-4aa5-abca-6778bdc77064	4dab93cb-9a76-4cb1-a526-3d526d64955e	\N	\N	425f1751-a1d1-4134-a6d1-6f6009f17766	Diya Kale	9860000043	learner.pune.43@demo.firstgear.test	CAR_LEARNER	Car Learner Course	CAR	caffe905-313a-4aed-8962-ee13f77b0377	Sanjay Patil	9822010005	sanjay.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000006	CAR-06	MH12FG1006	2026-12-29	2026-12-29 09:00:00+05:30	2026-12-29 09:45:00+05:30	2026-12-29 08:45:00+05:30	2026-12-29 09:45:00+05:30	45	t	Symbiosis Road, Viman Nagar, Pune 411014	Viman Nagar	\N	\N	STAFF	\N	CONFIRMED	2026-12-26 14:38:25.395825+05:30	BOOKING	test.staff@firstgear.local	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
5f5b68f1-66db-4b21-83f1-c4a41fa1e163	2026-12-26 14:38:26.052005+05:30	2026-12-26 14:38:26.052005+05:30	test.staff@firstgear.local	0	LSN-2026-000049	PACKAGE	BOOKED	1556527f-9af8-4c42-b7e6-d9125234f288	957a2031-eb10-49b6-bbb6-b69aab94976a	\N	\N	94124aa8-8a77-4307-ac76-2037f91acca4	Yash Gokhale	9860000048	learner.pune.48@demo.firstgear.test	CAR_LICENCE	Car Learner + Licence Course	CAR	a905d331-c5d2-46a2-8d38-acb465979f6d	Mahesh Pawar	9822010007	mahesh.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000007	CAR-07	MH12FG1007	2026-12-29	2026-12-29 09:00:00+05:30	2026-12-29 09:45:00+05:30	2026-12-29 08:45:00+05:30	2026-12-29 09:45:00+05:30	45	t	JM Road, Shivajinagar, Pune 411005	Shivajinagar	\N	\N	STAFF	\N	PENDING	\N	\N	\N	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
88994f71-b573-4740-a22c-09e7e5aecb0f	2026-12-26 14:39:00.77661+05:30	2026-12-26 14:39:00.77661+05:30	test.staff@firstgear.local	0	LSN-2026-000054	PACKAGE	BOOKED	e2aafb60-8314-4d7c-807c-2322c2ad14b9	dc6af84a-34d7-4d29-b908-e9643803336b	\N	\N	9a07d8fe-c563-4c9b-995c-9ee12e7dc091	Varun Naik	9860000050	learner.pune.50@demo.firstgear.test	TWO_WHEELER	Two Wheeler Course	SCOOTER	409bd335-3175-42e7-9805-4f0d5653d26d	Rajesh Kulkarni	9822010001	test.instructor@firstgear.local	20000000-0000-0000-0000-000000000001	SCOOTER-01	MH12FG2001	2026-12-30	2026-12-30 11:00:00+05:30	2026-12-30 11:30:00+05:30	2026-12-30 11:00:00+05:30	2026-12-30 11:30:00+05:30	30	f	\N	\N	\N	\N	STAFF	\N	CONFIRMED	2026-12-26 14:39:00.745259+05:30	BOOKING	test.staff@firstgear.local	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
9bb0ab06-88fe-4316-9606-0077849f9d03	2026-12-26 14:39:01.452613+05:30	2026-12-26 14:39:01.452613+05:30	test.staff@firstgear.local	0	LSN-2026-000064	PACKAGE	BOOKED	9cdc0f6e-d3b9-43ab-a3ea-53c7b1093914	9d8ff6a1-738c-4e08-93fd-f8884a887a40	\N	\N	8458e74b-b00c-48a5-99e1-c499b4f44837	Saanvi Thorat	9860000055	learner.pune.55@demo.firstgear.test	CAR_LICENCE	Car Learner + Licence Course	CAR	38001887-90a2-4a62-ab55-fdaaf1efe32c	Sunita Deshmukh	9822010002	sunita.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000001	CAR-01	MH12FG1001	2026-12-30	2026-12-30 12:00:00+05:30	2026-12-30 12:45:00+05:30	2026-12-30 11:45:00+05:30	2026-12-30 12:45:00+05:30	45	t	FC Road, Deccan Gymkhana, Pune 411004	Deccan	\N	\N	STAFF	\N	PENDING	\N	\N	\N	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
b652e8ba-11d0-4a50-8187-4991dac8eaab	2026-12-26 14:38:24.222938+05:30	2026-12-26 14:38:24.222938+05:30	test.staff@firstgear.local	0	LSN-2026-000020	PACKAGE	BOOKED	aeedadd9-6a04-4454-ba74-28d8d0a4bab8	e7e3a426-3042-463b-921d-226bb07a36d8	\N	\N	a27071b1-9699-4879-ac1a-d288f820800f	Shruti Sawant	9860000033	learner.pune.33@demo.firstgear.test	CAR_LEARNER	Car Learner Course	CAR	38001887-90a2-4a62-ab55-fdaaf1efe32c	Sunita Deshmukh	9822010002	sunita.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000002	CAR-02	MH12FG1002	2026-12-31	2026-12-31 09:00:00+05:30	2026-12-31 09:45:00+05:30	2026-12-31 08:45:00+05:30	2026-12-31 09:45:00+05:30	45	t	Symbiosis Road, Viman Nagar, Pune 411014	Viman Nagar	\N	\N	STAFF	\N	PENDING	\N	\N	\N	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
4958b64e-beec-4b37-a540-fc66fe419b7d	2026-12-26 14:38:24.847194+05:30	2026-12-26 14:38:24.847194+05:30	test.staff@firstgear.local	0	LSN-2026-000030	PACKAGE	BOOKED	aeb3d93a-a7d1-4fe6-aa24-17098b1bdb1c	0f2f543d-88b9-49bf-a7a6-be6f5eae6d94	\N	\N	d6c6c5e7-e5e0-4aa6-bdbc-d9c6ce8d06b6	Pooja Pawar	9860000038	learner.pune.38@demo.firstgear.test	CAR_LICENCE	Car Learner + Licence Course	CAR	7ee19bf6-1f19-413c-b7c0-ca9562bd1756	Meenakshi Joshi	9822010004	meenakshi.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000003	CAR-03	MH12FG1003	2026-12-31	2026-12-31 09:00:00+05:30	2026-12-31 09:45:00+05:30	2026-12-31 08:45:00+05:30	2026-12-31 09:45:00+05:30	45	t	JM Road, Shivajinagar, Pune 411005	Shivajinagar	\N	\N	STAFF	\N	CONFIRMED	2026-12-26 14:38:24.815742+05:30	BOOKING	test.staff@firstgear.local	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
69704785-4d41-48d6-a146-bd2384761dd5	2026-12-26 14:38:25.525403+05:30	2026-12-26 14:38:25.525403+05:30	test.staff@firstgear.local	0	LSN-2026-000040	PACKAGE	BOOKED	a3b7179d-5137-4aa5-abca-6778bdc77064	4dab93cb-9a76-4cb1-a526-3d526d64955e	\N	\N	425f1751-a1d1-4134-a6d1-6f6009f17766	Diya Kale	9860000043	learner.pune.43@demo.firstgear.test	CAR_LEARNER	Car Learner Course	CAR	230ec13a-8213-41b6-8d06-149a7f6535bf	Vikram Shinde	9822010003	vikram.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000004	CAR-04	MH12FG1004	2026-12-31	2026-12-31 09:00:00+05:30	2026-12-31 09:45:00+05:30	2026-12-31 08:45:00+05:30	2026-12-31 09:45:00+05:30	45	t	Symbiosis Road, Viman Nagar, Pune 411014	Viman Nagar	\N	\N	STAFF	\N	CONFIRMED	2026-12-26 14:38:25.471982+05:30	BOOKING	test.staff@firstgear.local	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
faac2eab-1c96-4c46-aa00-3401b0110c38	2026-12-26 14:38:26.112992+05:30	2026-12-26 14:38:26.112992+05:30	test.staff@firstgear.local	0	LSN-2026-000050	PACKAGE	BOOKED	1556527f-9af8-4c42-b7e6-d9125234f288	957a2031-eb10-49b6-bbb6-b69aab94976a	\N	\N	94124aa8-8a77-4307-ac76-2037f91acca4	Yash Gokhale	9860000048	learner.pune.48@demo.firstgear.test	CAR_LICENCE	Car Learner + Licence Course	CAR	caffe905-313a-4aed-8962-ee13f77b0377	Sanjay Patil	9822010005	sanjay.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000005	CAR-05	MH12FG1005	2026-12-31	2026-12-31 09:00:00+05:30	2026-12-31 09:45:00+05:30	2026-12-31 08:45:00+05:30	2026-12-31 09:45:00+05:30	45	t	JM Road, Shivajinagar, Pune 411005	Shivajinagar	\N	\N	STAFF	\N	PENDING	\N	\N	\N	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
0c33a172-0d47-4f69-8a0c-e25dd8ef9b76	2026-12-26 14:39:00.833297+05:30	2026-12-26 14:39:00.833297+05:30	test.staff@firstgear.local	0	LSN-2026-000055	PACKAGE	BOOKED	a8bbe58f-a1f2-4a9d-ae8c-9c302d3e5fb9	0864c3c6-2849-41c4-be65-26ec21895582	\N	\N	99882b7d-0b1c-4238-b302-772ef279ab85	Kavya Bhosale	9860000051	learner.pune.51@demo.firstgear.test	TWO_WHEELER	Two Wheeler Course	SCOOTER	409bd335-3175-42e7-9805-4f0d5653d26d	Rajesh Kulkarni	9822010001	test.instructor@firstgear.local	20000000-0000-0000-0000-000000000001	SCOOTER-01	MH12FG2001	2026-12-28	2026-12-28 12:00:00+05:30	2026-12-28 12:30:00+05:30	2026-12-28 12:00:00+05:30	2026-12-28 12:30:00+05:30	30	f	\N	\N	\N	\N	STAFF	\N	CONFIRMED	2026-12-26 14:39:00.80158+05:30	BOOKING	test.staff@firstgear.local	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
6eeec939-9218-4caa-85ad-130f0b93fdc9	2026-12-26 14:39:01.525759+05:30	2026-12-26 14:39:01.525759+05:30	test.staff@firstgear.local	0	LSN-2026-000065	PACKAGE	BOOKED	9fe0ef9f-d088-491e-b929-9cbed3d5dc4a	cd5973ab-d32e-48e4-86a8-f49eac81500f	\N	\N	eae1e5b5-04a9-4e46-853b-e707a9c7243c	Aniket Deshmukh	9860000056	learner.pune.56@demo.firstgear.test	CAR_LICENCE	Car Learner + Licence Course	CAR	38001887-90a2-4a62-ab55-fdaaf1efe32c	Sunita Deshmukh	9822010002	sunita.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000002	CAR-02	MH12FG1002	2026-12-28	2026-12-28 13:00:00+05:30	2026-12-28 13:45:00+05:30	2026-12-28 12:45:00+05:30	2026-12-28 13:45:00+05:30	45	t	ITI Road, Aundh, Pune 411007	Aundh	\N	\N	STAFF	\N	CONFIRMED	2026-12-26 14:39:01.4735+05:30	BOOKING	test.staff@firstgear.local	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
b85c4f89-0012-41b5-b065-f16d93684222	2026-12-26 14:38:24.280298+05:30	2026-12-26 14:38:24.280298+05:30	test.staff@firstgear.local	0	LSN-2026-000021	PACKAGE	BOOKED	adc8a646-75f3-4133-9f13-3864f77817aa	46ba731c-7153-46fb-94b4-355622b59d57	\N	\N	661272ce-16a8-4d27-b6d6-e1b5a8b06b7b	Nandini Rane	9860000034	learner.pune.34@demo.firstgear.test	CAR_LEARNER	Car Learner Course	CAR	7ee19bf6-1f19-413c-b7c0-ca9562bd1756	Meenakshi Joshi	9822010004	meenakshi.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000003	CAR-03	MH12FG1003	2026-12-29	2026-12-29 10:00:00+05:30	2026-12-29 10:45:00+05:30	2026-12-29 09:45:00+05:30	2026-12-29 10:45:00+05:30	45	t	Magarpatta City Road, Hadapsar, Pune 411028	Hadapsar	\N	\N	STAFF	\N	CONFIRMED	2026-12-26 14:38:24.244038+05:30	BOOKING	test.staff@firstgear.local	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
4f2e6dd8-9aea-4a99-85d3-367a4aeea93e	2026-12-26 14:38:24.930856+05:30	2026-12-26 14:38:24.930856+05:30	test.staff@firstgear.local	0	LSN-2026-000031	PACKAGE	BOOKED	9e965be9-1f39-41d1-b9b4-83c4effc6a45	7317ef65-6051-407d-8d2d-a5f0bd29bc76	\N	\N	8bed5975-9db8-419d-af17-e6f29767721e	Sakshi Kulkarni	9860000039	learner.pune.39@demo.firstgear.test	REFRESHER	Refresher Driving Lessons	CAR	409bd335-3175-42e7-9805-4f0d5653d26d	Rajesh Kulkarni	9822010001	test.instructor@firstgear.local	10000000-0000-0000-0000-000000000004	CAR-04	MH12FG1004	2026-12-29	2026-12-29 10:00:00+05:30	2026-12-29 11:00:00+05:30	2026-12-29 10:00:00+05:30	2026-12-29 11:00:00+05:30	60	f	\N	\N	\N	\N	STAFF	\N	PENDING	\N	\N	\N	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
8fd761a5-034c-46be-801e-65a37668390a	2026-12-26 14:38:25.566123+05:30	2026-12-26 14:38:25.566123+05:30	test.staff@firstgear.local	0	LSN-2026-000041	PACKAGE	BOOKED	df052ac8-6bf6-4910-9d0d-b9004ed700c1	822fd3d7-c79b-4b7d-ae90-a69e9f9fe60d	\N	\N	ec5a2f1a-c4e2-4c52-b495-b39198bb1c1e	Pooja Patil	9860000044	learner.pune.44@demo.firstgear.test	CAR_LEARNER	Car Learner Course	CAR	461c3202-4723-48f6-8cd5-9f0d65daca54	Anjali Kale	9822010008	anjali.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000005	CAR-05	MH12FG1005	2026-12-29	2026-12-29 10:00:00+05:30	2026-12-29 10:45:00+05:30	2026-12-29 09:45:00+05:30	2026-12-29 10:45:00+05:30	45	t	Magarpatta City Road, Hadapsar, Pune 411028	Hadapsar	\N	\N	STAFF	\N	CONFIRMED	2026-12-26 14:38:25.540396+05:30	BOOKING	test.staff@firstgear.local	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
35de10d7-16d7-4f3c-ae25-7081da85f2b6	2026-12-26 14:39:00.908833+05:30	2026-12-26 14:39:00.908833+05:30	test.staff@firstgear.local	0	LSN-2026-000056	PACKAGE	BOOKED	a8bbe58f-a1f2-4a9d-ae8c-9c302d3e5fb9	0864c3c6-2849-41c4-be65-26ec21895582	\N	\N	99882b7d-0b1c-4238-b302-772ef279ab85	Kavya Bhosale	9860000051	learner.pune.51@demo.firstgear.test	TWO_WHEELER	Two Wheeler Course	SCOOTER	409bd335-3175-42e7-9805-4f0d5653d26d	Rajesh Kulkarni	9822010001	test.instructor@firstgear.local	20000000-0000-0000-0000-000000000001	SCOOTER-01	MH12FG2001	2026-12-30	2026-12-30 12:00:00+05:30	2026-12-30 12:30:00+05:30	2026-12-30 12:00:00+05:30	2026-12-30 12:30:00+05:30	30	f	\N	\N	\N	\N	STAFF	\N	CONFIRMED	2026-12-26 14:39:00.870217+05:30	BOOKING	test.staff@firstgear.local	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
4e6bc396-d868-47ce-8f6c-875b55f564b7	2026-12-26 14:39:01.590535+05:30	2026-12-26 14:39:01.590535+05:30	test.staff@firstgear.local	0	LSN-2026-000066	PACKAGE	BOOKED	9fe0ef9f-d088-491e-b929-9cbed3d5dc4a	cd5973ab-d32e-48e4-86a8-f49eac81500f	\N	\N	eae1e5b5-04a9-4e46-853b-e707a9c7243c	Aniket Deshmukh	9860000056	learner.pune.56@demo.firstgear.test	CAR_LICENCE	Car Learner + Licence Course	CAR	38001887-90a2-4a62-ab55-fdaaf1efe32c	Sunita Deshmukh	9822010002	sunita.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000002	CAR-02	MH12FG1002	2026-12-30	2026-12-30 13:00:00+05:30	2026-12-30 13:45:00+05:30	2026-12-30 12:45:00+05:30	2026-12-30 13:45:00+05:30	45	t	ITI Road, Aundh, Pune 411007	Aundh	\N	\N	STAFF	\N	CONFIRMED	2026-12-26 14:39:01.536765+05:30	BOOKING	test.staff@firstgear.local	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
00eb4934-88a4-41e0-8727-09bd8c00e18d	2026-12-26 14:38:24.344619+05:30	2026-12-26 14:38:24.344619+05:30	test.staff@firstgear.local	0	LSN-2026-000022	PACKAGE	BOOKED	adc8a646-75f3-4133-9f13-3864f77817aa	46ba731c-7153-46fb-94b4-355622b59d57	\N	\N	661272ce-16a8-4d27-b6d6-e1b5a8b06b7b	Nandini Rane	9860000034	learner.pune.34@demo.firstgear.test	CAR_LEARNER	Car Learner Course	CAR	38001887-90a2-4a62-ab55-fdaaf1efe32c	Sunita Deshmukh	9822010002	sunita.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000002	CAR-02	MH12FG1002	2026-12-31	2026-12-31 10:00:00+05:30	2026-12-31 10:45:00+05:30	2026-12-31 09:45:00+05:30	2026-12-31 10:45:00+05:30	45	t	Magarpatta City Road, Hadapsar, Pune 411028	Hadapsar	\N	\N	STAFF	\N	CONFIRMED	2026-12-26 14:38:24.308514+05:30	BOOKING	test.staff@firstgear.local	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
fc469060-98b3-421e-a87e-f639b4d4438b	2026-12-26 14:38:24.536188+05:30	2026-12-26 14:38:24.536188+05:30	test.staff@firstgear.local	0	LSN-2026-000025	PACKAGE	BOOKED	57a55c3f-c667-44fb-98f8-1c79417732f5	da62e760-7603-48d2-b420-79f061624a96	\N	\N	65f1b5d3-77ba-4063-a41a-7b3bf5902a4b	Nandini More	9860000036	learner.pune.36@demo.firstgear.test	CAR_LICENCE	Car Learner + Licence Course	CAR	38001887-90a2-4a62-ab55-fdaaf1efe32c	Sunita Deshmukh	9822010002	sunita.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000001	CAR-01	MH12FG1001	2026-12-29	2026-12-29 12:00:00+05:30	2026-12-29 12:45:00+05:30	2026-12-29 11:45:00+05:30	2026-12-29 12:45:00+05:30	45	t	ITI Road, Aundh, Pune 411007	Aundh	\N	\N	STAFF	\N	PENDING	\N	\N	\N	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
e74d85be-45d5-4ce8-afad-9a54b26819ce	2026-12-26 14:38:25.008827+05:30	2026-12-26 14:38:25.008827+05:30	test.staff@firstgear.local	0	LSN-2026-000032	PACKAGE	BOOKED	9e965be9-1f39-41d1-b9b4-83c4effc6a45	7317ef65-6051-407d-8d2d-a5f0bd29bc76	\N	\N	8bed5975-9db8-419d-af17-e6f29767721e	Sakshi Kulkarni	9860000039	learner.pune.39@demo.firstgear.test	REFRESHER	Refresher Driving Lessons	CAR	230ec13a-8213-41b6-8d06-149a7f6535bf	Vikram Shinde	9822010003	vikram.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000003	CAR-03	MH12FG1003	2026-12-31	2026-12-31 10:00:00+05:30	2026-12-31 11:00:00+05:30	2026-12-31 10:00:00+05:30	2026-12-31 11:00:00+05:30	60	f	\N	\N	\N	\N	STAFF	\N	PENDING	\N	\N	\N	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
0050aa84-9ac1-4838-a0df-cfd46d67e590	2026-12-26 14:38:25.157969+05:30	2026-12-26 14:38:25.157969+05:30	test.staff@firstgear.local	0	LSN-2026-000035	PACKAGE	BOOKED	67a498e1-8585-4f21-966c-bad4235a9848	5bc4b03f-4f4a-4f5e-a3ee-62a3042463b6	\N	\N	082a4b00-7318-4626-b0dc-02cd8dfb2afd	Karan Sawant	9860000041	learner.pune.41@demo.firstgear.test	TWO_WHEELER	Two Wheeler Course	SCOOTER	7ee19bf6-1f19-413c-b7c0-ca9562bd1756	Meenakshi Joshi	9822010004	meenakshi.instructor@demo.firstgear.test	20000000-0000-0000-0000-000000000003	SCOOTER-03	MH12FG2003	2026-12-29	2026-12-29 12:00:00+05:30	2026-12-29 12:30:00+05:30	2026-12-29 12:00:00+05:30	2026-12-29 12:30:00+05:30	30	f	\N	\N	\N	\N	STAFF	\N	CONFIRMED	2026-12-26 14:38:25.122598+05:30	BOOKING	test.staff@firstgear.local	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
415cf0d9-8f37-43cb-bbfb-a4a0cfc6a7f6	2026-12-26 14:38:25.623789+05:30	2026-12-26 14:38:25.623789+05:30	test.staff@firstgear.local	0	LSN-2026-000042	PACKAGE	BOOKED	df052ac8-6bf6-4910-9d0d-b9004ed700c1	822fd3d7-c79b-4b7d-ae90-a69e9f9fe60d	\N	\N	ec5a2f1a-c4e2-4c52-b495-b39198bb1c1e	Pooja Patil	9860000044	learner.pune.44@demo.firstgear.test	CAR_LEARNER	Car Learner Course	CAR	7ee19bf6-1f19-413c-b7c0-ca9562bd1756	Meenakshi Joshi	9822010004	meenakshi.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000004	CAR-04	MH12FG1004	2026-12-31	2026-12-31 10:00:00+05:30	2026-12-31 10:45:00+05:30	2026-12-31 09:45:00+05:30	2026-12-31 10:45:00+05:30	45	t	Magarpatta City Road, Hadapsar, Pune 411028	Hadapsar	\N	\N	STAFF	\N	CONFIRMED	2026-12-26 14:38:25.58111+05:30	BOOKING	test.staff@firstgear.local	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
db686c56-50d7-4fc7-8684-45ce9c629e65	2026-12-26 14:38:25.804819+05:30	2026-12-26 14:38:25.804819+05:30	test.staff@firstgear.local	0	LSN-2026-000045	PACKAGE	BOOKED	5d9a1a04-27fb-42a9-989c-9107583216f1	6303adf4-8b8c-4bcf-a990-27fffaece477	\N	\N	1d9350b8-1736-43c6-9c4c-8c46c9929adc	Pranav Kale	9860000046	learner.pune.46@demo.firstgear.test	CAR_LICENCE	Car Learner + Licence Course	CAR	230ec13a-8213-41b6-8d06-149a7f6535bf	Vikram Shinde	9822010003	vikram.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000002	CAR-02	MH12FG1002	2026-12-29	2026-12-29 12:00:00+05:30	2026-12-29 12:45:00+05:30	2026-12-29 11:45:00+05:30	2026-12-29 12:45:00+05:30	45	t	ITI Road, Aundh, Pune 411007	Aundh	\N	\N	STAFF	\N	CONFIRMED	2026-12-26 14:38:25.755245+05:30	BOOKING	test.staff@firstgear.local	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
a3f73ce4-5470-4372-9d1e-d80ee0cbf823	2026-12-26 14:39:00.973705+05:30	2026-12-26 14:39:00.973705+05:30	test.staff@firstgear.local	0	LSN-2026-000057	PACKAGE	BOOKED	8f895ef0-e67a-493e-9974-9161e2fb0115	2760d8d4-0e7c-489b-9b25-1cba429cddb8	\N	\N	e114e8b0-a87f-4229-841d-f15c54b8d8ca	Tejas Salunkhe	9860000052	learner.pune.52@demo.firstgear.test	CAR_LEARNER	Car Learner Course	CAR	409bd335-3175-42e7-9805-4f0d5653d26d	Rajesh Kulkarni	9822010001	test.instructor@firstgear.local	10000000-0000-0000-0000-000000000001	CAR-01	MH12FG1001	2026-12-28	2026-12-28 13:00:00+05:30	2026-12-28 13:45:00+05:30	2026-12-28 12:45:00+05:30	2026-12-28 13:45:00+05:30	45	t	Datta Mandir Road, Wakad, Pune 411057	Wakad	\N	\N	STAFF	\N	PENDING	\N	\N	\N	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
87203e5c-bb8a-40b5-b1fa-e087257774e8	2026-12-26 14:39:01.191091+05:30	2026-12-26 14:39:01.191091+05:30	test.staff@firstgear.local	0	LSN-2026-000060	PACKAGE	BOOKED	f788981b-b13d-45be-a6ee-4b92c56a8fbb	f509a2e0-1168-4af6-aae8-605d0e31804f	\N	\N	b76ada6c-13be-41b7-a479-618ae5669367	Tanvi Deshmukh	9860000053	learner.pune.53@demo.firstgear.test	CAR_LEARNER	Car Learner Course	CAR	38001887-90a2-4a62-ab55-fdaaf1efe32c	Sunita Deshmukh	9822010002	sunita.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000002	CAR-02	MH12FG1002	2026-12-30	2026-12-30 10:00:00+05:30	2026-12-30 10:45:00+05:30	2026-12-30 09:45:00+05:30	2026-12-30 10:45:00+05:30	45	t	Symbiosis Road, Viman Nagar, Pune 411014	Viman Nagar	\N	\N	STAFF	\N	CONFIRMED	2026-12-26 14:39:01.141853+05:30	BOOKING	test.staff@firstgear.local	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
c09ba533-1d58-4386-a591-777e2c72b720	2026-12-26 14:39:01.670393+05:30	2026-12-26 14:39:01.670393+05:30	test.staff@firstgear.local	0	LSN-2026-000067	PACKAGE	BOOKED	c68c0ebd-29fd-413d-8568-8f4bc8e7f550	6b8d2f22-fd01-4740-96d3-fbb196aac69b	\N	\N	fb737881-6ede-4096-a010-16a2b4a2d9b7	Aditi More	9860000057	learner.pune.57@demo.firstgear.test	CAR_LICENCE	Car Learner + Licence Course	CAR	230ec13a-8213-41b6-8d06-149a7f6535bf	Vikram Shinde	9822010003	vikram.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000003	CAR-03	MH12FG1003	2026-12-28	2026-12-28 10:00:00+05:30	2026-12-28 10:45:00+05:30	2026-12-28 09:45:00+05:30	2026-12-28 10:45:00+05:30	45	t	North Main Road, Koregaon Park, Pune 411001	Koregaon Park	\N	\N	STAFF	\N	CONFIRMED	2026-12-26 14:39:01.621782+05:30	BOOKING	test.staff@firstgear.local	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
71b499e6-72be-4c21-a21a-1108d65de3e1	2026-12-26 14:38:24.411152+05:30	2026-12-26 14:38:24.411152+05:30	test.staff@firstgear.local	0	LSN-2026-000023	PACKAGE	BOOKED	76d35651-db14-4206-9a29-41619f1f0af2	df551a8e-c83d-4e9a-8d4d-2ea0dea1e546	\N	\N	027805bf-ed9e-41e0-8895-0931412e2d2c	Akshay Joshi	9860000035	learner.pune.35@demo.firstgear.test	CAR_LICENCE	Car Learner + Licence Course	CAR	38001887-90a2-4a62-ab55-fdaaf1efe32c	Sunita Deshmukh	9822010002	sunita.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000001	CAR-01	MH12FG1001	2026-12-29	2026-12-29 11:00:00+05:30	2026-12-29 11:45:00+05:30	2026-12-29 10:45:00+05:30	2026-12-29 11:45:00+05:30	45	t	FC Road, Deccan Gymkhana, Pune 411004	Deccan	\N	\N	STAFF	\N	CONFIRMED	2026-12-26 14:38:24.358426+05:30	BOOKING	test.staff@firstgear.local	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
ce42c06f-0d82-4b59-ade5-80e027089019	2026-12-26 14:38:24.673257+05:30	2026-12-26 14:38:24.673257+05:30	test.staff@firstgear.local	0	LSN-2026-000027	PACKAGE	BOOKED	7dcd76f3-d09e-41a3-9f93-687b132a9d47	ec8cbb8d-694d-4f86-b718-3e4f31358659	\N	\N	00e36a75-7faa-409c-9ec1-270873b80cc8	Aarav Kadam	9860000037	learner.pune.37@demo.firstgear.test	CAR_LICENCE	Car Learner + Licence Course	CAR	230ec13a-8213-41b6-8d06-149a7f6535bf	Vikram Shinde	9822010003	vikram.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000003	CAR-03	MH12FG1003	2026-12-29	2026-12-29 08:00:00+05:30	2026-12-29 08:45:00+05:30	2026-12-29 07:45:00+05:30	2026-12-29 08:45:00+05:30	45	t	North Main Road, Koregaon Park, Pune 411001	Koregaon Park	\N	\N	STAFF	\N	CONFIRMED	2026-12-26 14:38:24.61927+05:30	BOOKING	test.staff@firstgear.local	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
c1e20f3e-9f6d-4df9-ada3-f92b1b867a83	2026-12-26 14:38:25.054168+05:30	2026-12-26 14:38:25.054168+05:30	test.staff@firstgear.local	0	LSN-2026-000033	PACKAGE	BOOKED	accfba68-db30-4c25-ad3c-09b6adc1187a	4e6f5630-b423-487b-ae4f-0c4bac70df23	\N	\N	3784f7f8-5cb2-4d74-940b-f9768e5e7172	Atharva Sawant	9860000040	learner.pune.40@demo.firstgear.test	TWO_WHEELER	Two Wheeler Course	SCOOTER	7ee19bf6-1f19-413c-b7c0-ca9562bd1756	Meenakshi Joshi	9822010004	meenakshi.instructor@demo.firstgear.test	20000000-0000-0000-0000-000000000003	SCOOTER-03	MH12FG2003	2026-12-29	2026-12-29 11:00:00+05:30	2026-12-29 11:30:00+05:30	2026-12-29 11:00:00+05:30	2026-12-29 11:30:00+05:30	30	f	\N	\N	\N	\N	STAFF	\N	CONFIRMED	2026-12-26 14:38:25.01882+05:30	BOOKING	test.staff@firstgear.local	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
02e80900-2268-4ee0-89f9-d411d732ca2b	2026-12-26 14:38:25.303008+05:30	2026-12-26 14:38:25.303008+05:30	test.staff@firstgear.local	0	LSN-2026-000037	PACKAGE	BOOKED	6a8fdf7f-f4dc-40a7-b8ca-e39fa3700e98	fd5eac84-e72d-44f5-b84e-4e56c1e81b98	\N	\N	11f7d9c8-44ee-45fd-8a36-a566266865dd	Yash Sawant	9860000042	learner.pune.42@demo.firstgear.test	CAR_LEARNER	Car Learner Course	CAR	7ee19bf6-1f19-413c-b7c0-ca9562bd1756	Meenakshi Joshi	9822010004	meenakshi.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000004	CAR-04	MH12FG1004	2026-12-29	2026-12-29 08:00:00+05:30	2026-12-29 08:45:00+05:30	2026-12-29 07:45:00+05:30	2026-12-29 08:45:00+05:30	45	t	Datta Mandir Road, Wakad, Pune 411057	Wakad	\N	\N	STAFF	\N	PENDING	\N	\N	\N	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
b582a759-3e0e-4440-894f-53dd7142a7d7	2026-12-26 14:38:25.683415+05:30	2026-12-26 14:38:25.683415+05:30	test.staff@firstgear.local	0	LSN-2026-000043	PACKAGE	BOOKED	71c9b805-4860-40c2-be91-01920c03bdd5	7f8e8d3e-67bc-47fb-ac6d-22b70bf514e5	\N	\N	fe801d30-ddb5-45e0-a748-2445a92496dc	Sakshi Patil	9860000045	learner.pune.45@demo.firstgear.test	CAR_LICENCE	Car Learner + Licence Course	CAR	230ec13a-8213-41b6-8d06-149a7f6535bf	Vikram Shinde	9822010003	vikram.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000002	CAR-02	MH12FG1002	2026-12-29	2026-12-29 11:00:00+05:30	2026-12-29 11:45:00+05:30	2026-12-29 10:45:00+05:30	2026-12-29 11:45:00+05:30	45	t	FC Road, Deccan Gymkhana, Pune 411004	Deccan	\N	\N	STAFF	\N	PENDING	\N	\N	\N	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
988cf61f-c74d-4995-a1c1-78696a8cb4e4	2026-12-26 14:38:25.923931+05:30	2026-12-26 14:38:25.923931+05:30	test.staff@firstgear.local	0	LSN-2026-000047	PACKAGE	BOOKED	54e73bf0-f94c-4be1-9690-49c3b5f03607	9febe144-fd43-4c37-b5b5-3480947a4808	\N	\N	f5a8d68e-3a70-44e5-85a9-d9eddef4c85a	Ananya Gaikwad	9860000047	learner.pune.47@demo.firstgear.test	CAR_LICENCE	Car Learner + Licence Course	CAR	caffe905-313a-4aed-8962-ee13f77b0377	Sanjay Patil	9822010005	sanjay.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000005	CAR-05	MH12FG1005	2026-12-29	2026-12-29 08:00:00+05:30	2026-12-29 08:45:00+05:30	2026-12-29 07:45:00+05:30	2026-12-29 08:45:00+05:30	45	t	North Main Road, Koregaon Park, Pune 411001	Koregaon Park	\N	\N	STAFF	\N	CONFIRMED	2026-12-26 14:38:25.875448+05:30	BOOKING	test.staff@firstgear.local	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
5eb1117b-61f1-4f57-847d-25849c4b1a08	2026-12-26 14:39:00.667792+05:30	2026-12-26 14:39:00.667792+05:30	test.staff@firstgear.local	0	LSN-2026-000052	PACKAGE	BOOKED	cb4c49ca-13ab-4ff2-8c90-ae02831f10fe	7b2acd3e-1ba3-455e-b1a7-32e3541c5094	\N	\N	40284968-4e4a-4648-bef9-f23f0f360234	Sneha Kale	9860000049	learner.pune.49@demo.firstgear.test	REFRESHER	Refresher Driving Lessons	CAR	409bd335-3175-42e7-9805-4f0d5653d26d	Rajesh Kulkarni	9822010001	test.instructor@firstgear.local	10000000-0000-0000-0000-000000000001	CAR-01	MH12FG1001	2026-12-30	2026-12-30 10:00:00+05:30	2026-12-30 11:00:00+05:30	2026-12-30 10:00:00+05:30	2026-12-30 11:00:00+05:30	60	f	\N	\N	\N	\N	STAFF	\N	PENDING	\N	\N	\N	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
d7b150ba-b993-40a1-b1f0-e3fa3a5abda1	2026-12-26 14:39:01.118231+05:30	2026-12-26 14:39:01.118231+05:30	test.staff@firstgear.local	0	LSN-2026-000059	PACKAGE	BOOKED	f788981b-b13d-45be-a6ee-4b92c56a8fbb	f509a2e0-1168-4af6-aae8-605d0e31804f	\N	\N	b76ada6c-13be-41b7-a479-618ae5669367	Tanvi Deshmukh	9860000053	learner.pune.53@demo.firstgear.test	CAR_LEARNER	Car Learner Course	CAR	38001887-90a2-4a62-ab55-fdaaf1efe32c	Sunita Deshmukh	9822010002	sunita.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000002	CAR-02	MH12FG1002	2026-12-28	2026-12-28 10:00:00+05:30	2026-12-28 10:45:00+05:30	2026-12-28 09:45:00+05:30	2026-12-28 10:45:00+05:30	45	t	Symbiosis Road, Viman Nagar, Pune 411014	Viman Nagar	\N	\N	STAFF	\N	CONFIRMED	2026-12-26 14:39:01.072119+05:30	BOOKING	test.staff@firstgear.local	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
078e409e-7aef-43ea-bb75-59aae5f9ec26	2026-12-26 14:39:01.313461+05:30	2026-12-26 14:39:01.313461+05:30	test.staff@firstgear.local	0	LSN-2026-000062	PACKAGE	BOOKED	5885fd13-1439-4e80-a498-61221d3aedcf	d677a685-e49b-490c-8db7-f05fcd810f4a	\N	\N	b2305bdf-f8bc-4f6e-a438-a6b21b2de052	Karan Kadam	9860000054	learner.pune.54@demo.firstgear.test	CAR_LEARNER	Car Learner Course	CAR	38001887-90a2-4a62-ab55-fdaaf1efe32c	Sunita Deshmukh	9822010002	sunita.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000002	CAR-02	MH12FG1002	2026-12-30	2026-12-30 11:00:00+05:30	2026-12-30 11:45:00+05:30	2026-12-30 10:45:00+05:30	2026-12-30 11:45:00+05:30	45	t	Magarpatta City Road, Hadapsar, Pune 411028	Hadapsar	\N	\N	STAFF	\N	CONFIRMED	2026-12-26 14:39:01.267212+05:30	BOOKING	test.staff@firstgear.local	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
8a610881-3c02-4678-bba6-82eeadc35b31	2026-12-26 14:38:24.608159+05:30	2026-12-26 14:38:24.608159+05:30	test.staff@firstgear.local	0	LSN-2026-000026	PACKAGE	BOOKED	57a55c3f-c667-44fb-98f8-1c79417732f5	da62e760-7603-48d2-b420-79f061624a96	\N	\N	65f1b5d3-77ba-4063-a41a-7b3bf5902a4b	Nandini More	9860000036	learner.pune.36@demo.firstgear.test	CAR_LICENCE	Car Learner + Licence Course	CAR	38001887-90a2-4a62-ab55-fdaaf1efe32c	Sunita Deshmukh	9822010002	sunita.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000001	CAR-01	MH12FG1001	2026-12-31	2026-12-31 12:00:00+05:30	2026-12-31 12:45:00+05:30	2026-12-31 11:45:00+05:30	2026-12-31 12:45:00+05:30	45	t	ITI Road, Aundh, Pune 411007	Aundh	\N	\N	STAFF	\N	PENDING	\N	\N	\N	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
89ded4c7-8395-4e3c-8f4a-dfd57a474486	2026-12-26 14:38:25.221581+05:30	2026-12-26 14:38:25.221581+05:30	test.staff@firstgear.local	0	LSN-2026-000036	PACKAGE	BOOKED	67a498e1-8585-4f21-966c-bad4235a9848	5bc4b03f-4f4a-4f5e-a3ee-62a3042463b6	\N	\N	082a4b00-7318-4626-b0dc-02cd8dfb2afd	Karan Sawant	9860000041	learner.pune.41@demo.firstgear.test	TWO_WHEELER	Two Wheeler Course	SCOOTER	7ee19bf6-1f19-413c-b7c0-ca9562bd1756	Meenakshi Joshi	9822010004	meenakshi.instructor@demo.firstgear.test	20000000-0000-0000-0000-000000000002	SCOOTER-02	MH12FG2002	2026-12-31	2026-12-31 12:00:00+05:30	2026-12-31 12:30:00+05:30	2026-12-31 12:00:00+05:30	2026-12-31 12:30:00+05:30	30	f	\N	\N	\N	\N	STAFF	\N	CONFIRMED	2026-12-26 14:38:25.184714+05:30	BOOKING	test.staff@firstgear.local	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
162837a5-da1d-4870-b355-90ffc60bea29	2026-12-26 14:38:25.865231+05:30	2026-12-26 14:38:25.865231+05:30	test.staff@firstgear.local	0	LSN-2026-000046	PACKAGE	BOOKED	5d9a1a04-27fb-42a9-989c-9107583216f1	6303adf4-8b8c-4bcf-a990-27fffaece477	\N	\N	1d9350b8-1736-43c6-9c4c-8c46c9929adc	Pranav Kale	9860000046	learner.pune.46@demo.firstgear.test	CAR_LICENCE	Car Learner + Licence Course	CAR	230ec13a-8213-41b6-8d06-149a7f6535bf	Vikram Shinde	9822010003	vikram.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000002	CAR-02	MH12FG1002	2026-12-31	2026-12-31 12:00:00+05:30	2026-12-31 12:45:00+05:30	2026-12-31 11:45:00+05:30	2026-12-31 12:45:00+05:30	45	t	ITI Road, Aundh, Pune 411007	Aundh	\N	\N	STAFF	\N	CONFIRMED	2026-12-26 14:38:25.814813+05:30	BOOKING	test.staff@firstgear.local	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
374148ee-0f76-4330-b6c8-68581f4a995a	2026-12-26 14:39:00.606079+05:30	2026-12-26 14:39:00.606079+05:30	test.staff@firstgear.local	0	LSN-2026-000051	PACKAGE	BOOKED	cb4c49ca-13ab-4ff2-8c90-ae02831f10fe	7b2acd3e-1ba3-455e-b1a7-32e3541c5094	\N	\N	40284968-4e4a-4648-bef9-f23f0f360234	Sneha Kale	9860000049	learner.pune.49@demo.firstgear.test	REFRESHER	Refresher Driving Lessons	CAR	409bd335-3175-42e7-9805-4f0d5653d26d	Rajesh Kulkarni	9822010001	test.instructor@firstgear.local	10000000-0000-0000-0000-000000000001	CAR-01	MH12FG1001	2026-12-28	2026-12-28 10:00:00+05:30	2026-12-28 11:00:00+05:30	2026-12-28 10:00:00+05:30	2026-12-28 11:00:00+05:30	60	f	\N	\N	\N	\N	STAFF	\N	PENDING	\N	\N	\N	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
73b35748-3dd2-4857-b80a-8089f7b13e15	2026-12-26 14:39:01.248979+05:30	2026-12-26 14:39:01.248979+05:30	test.staff@firstgear.local	0	LSN-2026-000061	PACKAGE	BOOKED	5885fd13-1439-4e80-a498-61221d3aedcf	d677a685-e49b-490c-8db7-f05fcd810f4a	\N	\N	b2305bdf-f8bc-4f6e-a438-a6b21b2de052	Karan Kadam	9860000054	learner.pune.54@demo.firstgear.test	CAR_LEARNER	Car Learner Course	CAR	230ec13a-8213-41b6-8d06-149a7f6535bf	Vikram Shinde	9822010003	vikram.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000004	CAR-04	MH12FG1004	2026-12-28	2026-12-28 11:00:00+05:30	2026-12-28 11:45:00+05:30	2026-12-28 10:45:00+05:30	2026-12-28 11:45:00+05:30	45	t	Magarpatta City Road, Hadapsar, Pune 411028	Hadapsar	\N	\N	STAFF	\N	CONFIRMED	2026-12-26 14:39:01.198974+05:30	BOOKING	test.staff@firstgear.local	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
bdf8347a-771f-425d-a029-3d15c598553a	2026-12-26 14:38:24.743804+05:30	2026-12-26 14:38:24.743804+05:30	test.staff@firstgear.local	0	LSN-2026-000028	PACKAGE	BOOKED	7dcd76f3-d09e-41a3-9f93-687b132a9d47	ec8cbb8d-694d-4f86-b718-3e4f31358659	\N	\N	00e36a75-7faa-409c-9ec1-270873b80cc8	Aarav Kadam	9860000037	learner.pune.37@demo.firstgear.test	CAR_LICENCE	Car Learner + Licence Course	CAR	230ec13a-8213-41b6-8d06-149a7f6535bf	Vikram Shinde	9822010003	vikram.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000003	CAR-03	MH12FG1003	2026-12-31	2026-12-31 08:00:00+05:30	2026-12-31 08:45:00+05:30	2026-12-31 07:45:00+05:30	2026-12-31 08:45:00+05:30	45	t	North Main Road, Koregaon Park, Pune 411001	Koregaon Park	\N	\N	STAFF	\N	CONFIRMED	2026-12-26 14:38:24.69219+05:30	BOOKING	test.staff@firstgear.local	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
3e12b5de-1777-4924-a840-258c15c16be4	2026-12-26 14:38:25.373561+05:30	2026-12-26 14:38:25.373561+05:30	test.staff@firstgear.local	0	LSN-2026-000038	PACKAGE	BOOKED	6a8fdf7f-f4dc-40a7-b8ca-e39fa3700e98	fd5eac84-e72d-44f5-b84e-4e56c1e81b98	\N	\N	11f7d9c8-44ee-45fd-8a36-a566266865dd	Yash Sawant	9860000042	learner.pune.42@demo.firstgear.test	CAR_LEARNER	Car Learner Course	CAR	7ee19bf6-1f19-413c-b7c0-ca9562bd1756	Meenakshi Joshi	9822010004	meenakshi.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000004	CAR-04	MH12FG1004	2026-12-31	2026-12-31 08:00:00+05:30	2026-12-31 08:45:00+05:30	2026-12-31 07:45:00+05:30	2026-12-31 08:45:00+05:30	45	t	Datta Mandir Road, Wakad, Pune 411057	Wakad	\N	\N	STAFF	\N	PENDING	\N	\N	\N	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
377efdbd-c401-4eb8-88c2-fa502253c595	2026-12-26 14:38:25.983526+05:30	2026-12-26 14:38:25.983526+05:30	test.staff@firstgear.local	0	LSN-2026-000048	PACKAGE	BOOKED	54e73bf0-f94c-4be1-9690-49c3b5f03607	9febe144-fd43-4c37-b5b5-3480947a4808	\N	\N	f5a8d68e-3a70-44e5-85a9-d9eddef4c85a	Ananya Gaikwad	9860000047	learner.pune.47@demo.firstgear.test	CAR_LICENCE	Car Learner + Licence Course	CAR	caffe905-313a-4aed-8962-ee13f77b0377	Sanjay Patil	9822010005	sanjay.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000005	CAR-05	MH12FG1005	2026-12-31	2026-12-31 08:00:00+05:30	2026-12-31 08:45:00+05:30	2026-12-31 07:45:00+05:30	2026-12-31 08:45:00+05:30	45	t	North Main Road, Koregaon Park, Pune 411001	Koregaon Park	\N	\N	STAFF	\N	CONFIRMED	2026-12-26 14:38:25.934431+05:30	BOOKING	test.staff@firstgear.local	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
25d2786c-30dc-49a3-9637-51caf074f365	2026-12-26 14:39:00.722626+05:30	2026-12-26 14:39:00.722626+05:30	test.staff@firstgear.local	0	LSN-2026-000053	PACKAGE	BOOKED	e2aafb60-8314-4d7c-807c-2322c2ad14b9	dc6af84a-34d7-4d29-b908-e9643803336b	\N	\N	9a07d8fe-c563-4c9b-995c-9ee12e7dc091	Varun Naik	9860000050	learner.pune.50@demo.firstgear.test	TWO_WHEELER	Two Wheeler Course	SCOOTER	3e646bbe-2d63-48a0-9347-f574729944d7	Deepa Gokhale	9822010006	deepa.instructor@demo.firstgear.test	20000000-0000-0000-0000-000000000001	SCOOTER-01	MH12FG2001	2026-12-28	2026-12-28 11:00:00+05:30	2026-12-28 11:30:00+05:30	2026-12-28 11:00:00+05:30	2026-12-28 11:30:00+05:30	30	f	\N	\N	\N	\N	STAFF	\N	CONFIRMED	2026-12-26 14:39:00.694315+05:30	BOOKING	test.staff@firstgear.local	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
135c1eaa-903f-4631-b978-3e5ea58ceea7	2026-12-26 14:39:01.379372+05:30	2026-12-26 14:39:01.379372+05:30	test.staff@firstgear.local	0	LSN-2026-000063	PACKAGE	BOOKED	9cdc0f6e-d3b9-43ab-a3ea-53c7b1093914	9d8ff6a1-738c-4e08-93fd-f8884a887a40	\N	\N	8458e74b-b00c-48a5-99e1-c499b4f44837	Saanvi Thorat	9860000055	learner.pune.55@demo.firstgear.test	CAR_LICENCE	Car Learner + Licence Course	CAR	230ec13a-8213-41b6-8d06-149a7f6535bf	Vikram Shinde	9822010003	vikram.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000001	CAR-01	MH12FG1001	2026-12-28	2026-12-28 12:00:00+05:30	2026-12-28 12:45:00+05:30	2026-12-28 11:45:00+05:30	2026-12-28 12:45:00+05:30	45	t	FC Road, Deccan Gymkhana, Pune 411004	Deccan	\N	\N	STAFF	\N	PENDING	\N	\N	\N	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
ea191e94-78b2-49ef-bc98-098e66eb8ec4	2026-12-26 14:38:25.111689+05:30	2026-12-26 14:38:25.111689+05:30	test.staff@firstgear.local	0	LSN-2026-000034	PACKAGE	BOOKED	accfba68-db30-4c25-ad3c-09b6adc1187a	4e6f5630-b423-487b-ae4f-0c4bac70df23	\N	\N	3784f7f8-5cb2-4d74-940b-f9768e5e7172	Atharva Sawant	9860000040	learner.pune.40@demo.firstgear.test	TWO_WHEELER	Two Wheeler Course	SCOOTER	7ee19bf6-1f19-413c-b7c0-ca9562bd1756	Meenakshi Joshi	9822010004	meenakshi.instructor@demo.firstgear.test	20000000-0000-0000-0000-000000000002	SCOOTER-02	MH12FG2002	2026-12-31	2026-12-31 11:00:00+05:30	2026-12-31 11:30:00+05:30	2026-12-31 11:00:00+05:30	2026-12-31 11:30:00+05:30	30	f	\N	\N	\N	\N	STAFF	\N	CONFIRMED	2026-12-26 14:38:25.074826+05:30	BOOKING	test.staff@firstgear.local	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
4e9b15f2-2d42-44d6-a489-f482c991a631	2026-12-26 14:38:25.743457+05:30	2026-12-26 14:38:25.743457+05:30	test.staff@firstgear.local	0	LSN-2026-000044	PACKAGE	BOOKED	71c9b805-4860-40c2-be91-01920c03bdd5	7f8e8d3e-67bc-47fb-ac6d-22b70bf514e5	\N	\N	fe801d30-ddb5-45e0-a748-2445a92496dc	Sakshi Patil	9860000045	learner.pune.45@demo.firstgear.test	CAR_LICENCE	Car Learner + Licence Course	CAR	caffe905-313a-4aed-8962-ee13f77b0377	Sanjay Patil	9822010005	sanjay.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000002	CAR-02	MH12FG1002	2026-12-31	2026-12-31 11:00:00+05:30	2026-12-31 11:45:00+05:30	2026-12-31 10:45:00+05:30	2026-12-31 11:45:00+05:30	45	t	FC Road, Deccan Gymkhana, Pune 411004	Deccan	\N	\N	STAFF	\N	PENDING	\N	\N	\N	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
8cd09760-5548-4701-aad4-aeb68bf9fc16	2026-12-26 14:39:01.048805+05:30	2026-12-26 14:39:01.048805+05:30	test.staff@firstgear.local	0	LSN-2026-000058	PACKAGE	BOOKED	8f895ef0-e67a-493e-9974-9161e2fb0115	2760d8d4-0e7c-489b-9b25-1cba429cddb8	\N	\N	e114e8b0-a87f-4229-841d-f15c54b8d8ca	Tejas Salunkhe	9860000052	learner.pune.52@demo.firstgear.test	CAR_LEARNER	Car Learner Course	CAR	409bd335-3175-42e7-9805-4f0d5653d26d	Rajesh Kulkarni	9822010001	test.instructor@firstgear.local	10000000-0000-0000-0000-000000000001	CAR-01	MH12FG1001	2026-12-30	2026-12-30 13:00:00+05:30	2026-12-30 13:45:00+05:30	2026-12-30 12:45:00+05:30	2026-12-30 13:45:00+05:30	45	t	Datta Mandir Road, Wakad, Pune 411057	Wakad	\N	\N	STAFF	\N	PENDING	\N	\N	\N	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
fb5bfdaf-62c9-4bf5-a8a9-c27aefe29cb4	2026-12-26 14:39:01.732421+05:30	2026-12-26 14:39:01.732421+05:30	test.staff@firstgear.local	0	LSN-2026-000068	PACKAGE	BOOKED	c68c0ebd-29fd-413d-8568-8f4bc8e7f550	6b8d2f22-fd01-4740-96d3-fbb196aac69b	\N	\N	fb737881-6ede-4096-a010-16a2b4a2d9b7	Aditi More	9860000057	learner.pune.57@demo.firstgear.test	CAR_LICENCE	Car Learner + Licence Course	CAR	230ec13a-8213-41b6-8d06-149a7f6535bf	Vikram Shinde	9822010003	vikram.instructor@demo.firstgear.test	10000000-0000-0000-0000-000000000003	CAR-03	MH12FG1003	2026-12-30	2026-12-30 10:00:00+05:30	2026-12-30 10:45:00+05:30	2026-12-30 09:45:00+05:30	2026-12-30 10:45:00+05:30	45	t	North Main Road, Koregaon Park, Pune 411001	Koregaon Park	\N	\N	STAFF	\N	CONFIRMED	2026-12-26 14:39:01.682772+05:30	BOOKING	test.staff@firstgear.local	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	\N	\N	\N	f	\N	\N	\N	\N
\.


--
-- Data for Name: lesson_change_log; Type: TABLE DATA; Schema: training; Owner: -
--

COPY training.lesson_change_log (id, created_at, updated_at, created_by_email, version, lesson_id, lesson_no, action, old_value, new_value, reason, source_ref, done_by_email, done_at) FROM stdin;
07bf2264-b1fa-4230-bcaa-e6dcb19da346	2026-12-26 14:25:43.420455+05:30	2026-12-26 14:25:43.420455+05:30	test.staff@firstgear.local	0	9935855e-05d1-422c-ad8a-b067909e16e2	LSN-2026-000001	BOOKED	\N	TEST_DAY car CAR-01 @ Pune RTO (MH-12)	\N	\N	\N	2026-12-26 14:25:43.420455+05:30
620bf74a-6dc3-4357-90ad-bb78d6f256f0	2026-12-26 14:25:43.908916+05:30	2026-12-26 14:25:43.908916+05:30	test.staff@firstgear.local	0	8c95bba8-966f-4f65-994d-24ae3c4a1439	LSN-2026-000002	BOOKED	\N	TEST_DAY car CAR-01 @ Pune RTO (MH-12)	\N	\N	\N	2026-12-26 14:25:43.908916+05:30
919d5f2d-d377-454b-a640-a763ea2718cb	2026-12-26 14:25:44.336331+05:30	2026-12-26 14:25:44.336331+05:30	test.staff@firstgear.local	0	b9aa1f06-b45b-4a6f-9e94-a210a5c69066	LSN-2026-000003	BOOKED	\N	TEST_DAY car CAR-01 @ Pune RTO (MH-12)	\N	\N	\N	2026-12-26 14:25:44.336331+05:30
58303f49-1039-493e-81e9-351528f4d832	2026-12-26 14:25:44.723493+05:30	2026-12-26 14:25:44.723493+05:30	test.staff@firstgear.local	0	7b78e7bf-fafa-4e93-ba4a-08b88db91ed3	LSN-2026-000004	BOOKED	\N	TEST_DAY car CAR-01 @ Pune RTO (MH-12)	\N	\N	\N	2026-12-26 14:25:44.723493+05:30
39556b63-5d15-47e6-b4f4-1d3d32685e94	2026-12-26 14:38:09.418929+05:30	2026-12-26 14:38:09.418929+05:30	test.staff@firstgear.local	0	5f0d5853-6a41-4c2d-89bd-013457cd9bee	LSN-2026-000005	BOOKED	\N	Tue 29 Dec, 9:00 AM | Rajesh Kulkarni | CAR-01	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:09.308084+05:30
ca02d356-c2e8-45e7-8157-2ec97eed8f15	2026-12-26 14:38:09.527223+05:30	2026-12-26 14:38:09.527223+05:30	test.staff@firstgear.local	0	de926689-73c3-49c3-a8fe-96755623d462	LSN-2026-000006	BOOKED	\N	Tue 29 Dec, 9:00 AM | Sunita Deshmukh | CAR-02	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:09.436599+05:30
aaaeaf3a-1fd2-48ff-8633-e65fb057a068	2026-12-26 14:38:23.249105+05:30	2026-12-26 14:38:23.249105+05:30	test.staff@firstgear.local	0	7cac725d-5cf7-41c2-8945-25d9e53b7387	LSN-2026-000007	BOOKED	\N	Tue 29 Dec, 8:00 AM | Rajesh Kulkarni | CAR-01	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:23.179959+05:30
31ce5e08-f898-44f2-9bd4-8c4ec36700ba	2026-12-26 14:38:23.333683+05:30	2026-12-26 14:38:23.333683+05:30	test.staff@firstgear.local	0	1e852e31-d54f-4298-98fe-93e227ab8d4b	LSN-2026-000008	BOOKED	\N	Thu 31 Dec, 8:00 AM | Rajesh Kulkarni | CAR-01	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:23.264553+05:30
1fdacd9f-5c4d-4fd8-8167-a1ca1ec5f988	2026-12-26 14:38:23.422982+05:30	2026-12-26 14:38:23.422982+05:30	test.staff@firstgear.local	0	b293ed1e-506d-486e-81a2-94acce1d1b6c	LSN-2026-000009	BOOKED	\N	Tue 29 Dec, 9:00 AM | Vikram Shinde | CAR-03	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:23.370493+05:30
5bc48e43-d7b5-4caa-a542-b059676ba5cf	2026-12-26 14:38:23.495347+05:30	2026-12-26 14:38:23.495347+05:30	test.staff@firstgear.local	0	912edb9a-cc79-4613-95f8-15a31a64baa3	LSN-2026-000010	BOOKED	\N	Thu 31 Dec, 9:00 AM | Rajesh Kulkarni | CAR-01	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:23.438725+05:30
837c429c-946e-48d5-abc7-358892b0e652	2026-12-26 14:38:23.58379+05:30	2026-12-26 14:38:23.58379+05:30	test.staff@firstgear.local	0	1ea8b9a2-54e9-4c87-b2ee-ddb58429d257	LSN-2026-000011	BOOKED	\N	Tue 29 Dec, 10:00 AM | Sunita Deshmukh | CAR-02	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:23.516054+05:30
a69556bd-f993-4139-8df5-065b8ac6a4f8	2026-12-26 14:38:23.666974+05:30	2026-12-26 14:38:23.666974+05:30	test.staff@firstgear.local	0	100b0bb0-f318-43f7-8f83-cffea832913c	LSN-2026-000012	BOOKED	\N	Thu 31 Dec, 10:00 AM | Rajesh Kulkarni | CAR-01	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:23.594929+05:30
3f758bd8-5758-4550-aa2a-6e73c48ef0a1	2026-12-26 14:38:23.72953+05:30	2026-12-26 14:38:23.72953+05:30	test.staff@firstgear.local	0	c37060b6-8e68-4e47-8e26-b733646e9dbc	LSN-2026-000013	BOOKED	\N	Tue 29 Dec, 11:00 AM | Rajesh Kulkarni | SCOOTER-02	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:23.689612+05:30
4af66ec9-e076-4572-b18a-38ee2b5d5410	2026-12-26 14:38:23.797685+05:30	2026-12-26 14:38:23.797685+05:30	test.staff@firstgear.local	0	159820dc-e208-466e-9c36-4918b330edcd	LSN-2026-000014	BOOKED	\N	Thu 31 Dec, 11:00 AM | Rajesh Kulkarni | SCOOTER-01	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:23.745461+05:30
d3c7b02d-f532-4651-9be8-06f3582dfeec	2026-12-26 14:38:23.845349+05:30	2026-12-26 14:38:23.845349+05:30	test.staff@firstgear.local	0	20594512-6d74-4eed-b957-59596cea160a	LSN-2026-000015	BOOKED	\N	Tue 29 Dec, 12:00 PM | Rajesh Kulkarni | SCOOTER-02	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:23.805573+05:30
23914689-d4ab-4501-8376-1c0a70fa4f49	2026-12-26 14:38:23.92398+05:30	2026-12-26 14:38:23.92398+05:30	test.staff@firstgear.local	0	6f591958-bb26-4429-b736-ae3c59189a7a	LSN-2026-000016	BOOKED	\N	Thu 31 Dec, 12:00 PM | Rajesh Kulkarni | SCOOTER-01	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:23.870372+05:30
945e5a75-eef4-421a-98b7-e42364fbeb76	2026-12-26 14:38:24.001628+05:30	2026-12-26 14:38:24.001628+05:30	test.staff@firstgear.local	0	bca7b461-b921-4e7b-8fed-84502d9e31bb	LSN-2026-000017	BOOKED	\N	Tue 29 Dec, 8:00 AM | Sunita Deshmukh | CAR-02	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:23.945141+05:30
e2e7104f-2d05-4a7c-bf66-5deaeb7fd407	2026-12-26 14:38:24.065859+05:30	2026-12-26 14:38:24.065859+05:30	test.staff@firstgear.local	0	8ce63b26-a365-4ac0-990c-5d940a2d75da	LSN-2026-000018	BOOKED	\N	Thu 31 Dec, 8:00 AM | Sunita Deshmukh | CAR-02	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:24.010038+05:30
ab425d25-046f-4beb-b415-93ed808205f4	2026-12-26 14:38:24.146406+05:30	2026-12-26 14:38:24.146406+05:30	test.staff@firstgear.local	0	8ed470d2-5c4f-49ec-8dfd-a97ab6c65434	LSN-2026-000019	BOOKED	\N	Tue 29 Dec, 9:00 AM | Meenakshi Joshi | CAR-04	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:24.093934+05:30
0344885e-54b6-433d-9201-2e7415066dd2	2026-12-26 14:38:24.222938+05:30	2026-12-26 14:38:24.222938+05:30	test.staff@firstgear.local	0	b652e8ba-11d0-4a50-8187-4991dac8eaab	LSN-2026-000020	BOOKED	\N	Thu 31 Dec, 9:00 AM | Sunita Deshmukh | CAR-02	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:24.16755+05:30
36929917-742d-4d9b-8ed5-ea70f2aa7ae3	2026-12-26 14:38:24.281064+05:30	2026-12-26 14:38:24.281064+05:30	test.staff@firstgear.local	0	b85c4f89-0012-41b5-b065-f16d93684222	LSN-2026-000021	BOOKED	\N	Tue 29 Dec, 10:00 AM | Meenakshi Joshi | CAR-03	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:24.244038+05:30
043e4073-9909-412a-bd69-77f06c85c214	2026-12-26 14:38:24.34662+05:30	2026-12-26 14:38:24.34662+05:30	test.staff@firstgear.local	0	00eb4934-88a4-41e0-8727-09bd8c00e18d	LSN-2026-000022	BOOKED	\N	Thu 31 Dec, 10:00 AM | Sunita Deshmukh | CAR-02	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:24.308514+05:30
593e6266-64d4-48b2-bc5f-3ac6447498d0	2026-12-26 14:38:24.417572+05:30	2026-12-26 14:38:24.417572+05:30	test.staff@firstgear.local	0	71b499e6-72be-4c21-a21a-1108d65de3e1	LSN-2026-000023	BOOKED	\N	Tue 29 Dec, 11:00 AM | Sunita Deshmukh | CAR-01	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:24.358426+05:30
4ecdf09d-d66e-4522-8ad3-b5af9b4c157c	2026-12-26 14:38:24.501113+05:30	2026-12-26 14:38:24.501113+05:30	test.staff@firstgear.local	0	fa11671c-0803-4db1-80a2-38202fd59dd7	LSN-2026-000024	BOOKED	\N	Thu 31 Dec, 11:00 AM | Sunita Deshmukh | CAR-01	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:24.440665+05:30
19e66f3e-38d9-4d83-b398-e0bf5011fca2	2026-12-26 14:38:24.542792+05:30	2026-12-26 14:38:24.542792+05:30	test.staff@firstgear.local	0	fc469060-98b3-421e-a87e-f639b4d4438b	LSN-2026-000025	BOOKED	\N	Tue 29 Dec, 12:00 PM | Sunita Deshmukh | CAR-01	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:24.510308+05:30
81aa1926-bb76-415d-996b-84bc8c3e2e6a	2026-12-26 14:38:24.610167+05:30	2026-12-26 14:38:24.610167+05:30	test.staff@firstgear.local	0	8a610881-3c02-4678-bba6-82eeadc35b31	LSN-2026-000026	BOOKED	\N	Thu 31 Dec, 12:00 PM | Sunita Deshmukh | CAR-01	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:24.572745+05:30
33bbcde6-3c73-4fba-ad2c-dd0a56eee451	2026-12-26 14:38:24.675239+05:30	2026-12-26 14:38:24.675239+05:30	test.staff@firstgear.local	0	ce42c06f-0d82-4b59-ade5-80e027089019	LSN-2026-000027	BOOKED	\N	Tue 29 Dec, 8:00 AM | Vikram Shinde | CAR-03	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:24.61927+05:30
34f620ea-5f66-4895-a5fd-3d00f0710be3	2026-12-26 14:38:24.744859+05:30	2026-12-26 14:38:24.744859+05:30	test.staff@firstgear.local	0	bdf8347a-771f-425d-a029-3d15c598553a	LSN-2026-000028	BOOKED	\N	Thu 31 Dec, 8:00 AM | Vikram Shinde | CAR-03	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:24.69219+05:30
a0a1a470-c5c9-43d6-842f-774bf69ec620	2026-12-26 14:38:24.793202+05:30	2026-12-26 14:38:24.793202+05:30	test.staff@firstgear.local	0	3c6d6f86-a804-405f-8f0d-b9e129837017	LSN-2026-000029	BOOKED	\N	Tue 29 Dec, 9:00 AM | Anjali Kale | CAR-05	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:24.761832+05:30
8021ac99-2858-4043-8dda-2f755fe4ddda	2026-12-26 14:38:24.848748+05:30	2026-12-26 14:38:24.848748+05:30	test.staff@firstgear.local	0	4958b64e-beec-4b37-a540-fc66fe419b7d	LSN-2026-000030	BOOKED	\N	Thu 31 Dec, 9:00 AM | Meenakshi Joshi | CAR-03	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:24.815742+05:30
dbdc6ff4-4bfe-4f70-b395-e8ba2043ef3a	2026-12-26 14:38:24.933303+05:30	2026-12-26 14:38:24.933303+05:30	test.staff@firstgear.local	0	4f2e6dd8-9aea-4a99-85d3-367a4aeea93e	LSN-2026-000031	BOOKED	\N	Tue 29 Dec, 10:00 AM | Rajesh Kulkarni | CAR-04	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:24.871099+05:30
87951e44-601d-4f7c-a0d4-bf72ab30ddc8	2026-12-26 14:38:25.010822+05:30	2026-12-26 14:38:25.010822+05:30	test.staff@firstgear.local	0	e74d85be-45d5-4ce8-afad-9a54b26819ce	LSN-2026-000032	BOOKED	\N	Thu 31 Dec, 10:00 AM | Vikram Shinde | CAR-03	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:24.955764+05:30
dfe7ddc6-9ff8-475b-84e3-b3b0d02d2f31	2026-12-26 14:38:25.056159+05:30	2026-12-26 14:38:25.056159+05:30	test.staff@firstgear.local	0	c1e20f3e-9f6d-4df9-ada3-f92b1b867a83	LSN-2026-000033	BOOKED	\N	Tue 29 Dec, 11:00 AM | Meenakshi Joshi | SCOOTER-03	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:25.01882+05:30
9d4d9614-0866-42c1-ab5a-23c7db3729d8	2026-12-26 14:38:25.113695+05:30	2026-12-26 14:38:25.113695+05:30	test.staff@firstgear.local	0	ea191e94-78b2-49ef-bc98-098e66eb8ec4	LSN-2026-000034	BOOKED	\N	Thu 31 Dec, 11:00 AM | Meenakshi Joshi | SCOOTER-02	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:25.074826+05:30
93e11f9c-dd31-42df-968a-d37d72b51b95	2026-12-26 14:38:25.158974+05:30	2026-12-26 14:38:25.158974+05:30	test.staff@firstgear.local	0	0050aa84-9ac1-4838-a0df-cfd46d67e590	LSN-2026-000035	BOOKED	\N	Tue 29 Dec, 12:00 PM | Meenakshi Joshi | SCOOTER-03	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:25.122598+05:30
18c7f13f-c1c0-4797-a299-24fc946428d5	2026-12-26 14:38:25.223581+05:30	2026-12-26 14:38:25.223581+05:30	test.staff@firstgear.local	0	89ded4c7-8395-4e3c-8f4a-dfd57a474486	LSN-2026-000036	BOOKED	\N	Thu 31 Dec, 12:00 PM | Meenakshi Joshi | SCOOTER-02	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:25.184714+05:30
a9c757f5-11d4-4c52-8615-c80b70cc0abf	2026-12-26 14:38:25.867241+05:30	2026-12-26 14:38:25.867241+05:30	test.staff@firstgear.local	0	162837a5-da1d-4870-b355-90ffc60bea29	LSN-2026-000046	BOOKED	\N	Thu 31 Dec, 12:00 PM | Vikram Shinde | CAR-02	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:25.814813+05:30
e26ccc97-a04f-4d27-859e-e08e645ce83d	2026-12-26 14:39:00.608083+05:30	2026-12-26 14:39:00.608083+05:30	test.staff@firstgear.local	0	374148ee-0f76-4330-b6c8-68581f4a995a	LSN-2026-000051	BOOKED	\N	Mon 28 Dec, 10:00 AM | Rajesh Kulkarni | CAR-01	\N	\N	test.staff@firstgear.local	2026-12-26 14:39:00.549396+05:30
2b3ac1ee-e286-40cc-8bdc-2ac0d035b566	2026-12-26 14:39:01.250507+05:30	2026-12-26 14:39:01.250507+05:30	test.staff@firstgear.local	0	73b35748-3dd2-4857-b80a-8089f7b13e15	LSN-2026-000061	BOOKED	\N	Mon 28 Dec, 11:00 AM | Vikram Shinde | CAR-04	\N	\N	test.staff@firstgear.local	2026-12-26 14:39:01.198974+05:30
f022467e-78c0-45d1-9fb3-55cc923d1fa0	2026-12-26 14:38:25.304008+05:30	2026-12-26 14:38:25.304008+05:30	test.staff@firstgear.local	0	02e80900-2268-4ee0-89f9-d411d732ca2b	LSN-2026-000037	BOOKED	\N	Tue 29 Dec, 8:00 AM | Meenakshi Joshi | CAR-04	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:25.248213+05:30
9a8f7c14-f7df-4a09-b0f3-a6e27a70c7bf	2026-12-26 14:38:25.685527+05:30	2026-12-26 14:38:25.685527+05:30	test.staff@firstgear.local	0	b582a759-3e0e-4440-894f-53dd7142a7d7	LSN-2026-000043	BOOKED	\N	Tue 29 Dec, 11:00 AM | Vikram Shinde | CAR-02	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:25.633307+05:30
899dc944-a5da-4b58-a134-99cae0d5d1b8	2026-12-26 14:38:25.925931+05:30	2026-12-26 14:38:25.925931+05:30	test.staff@firstgear.local	0	988cf61f-c74d-4995-a1c1-78696a8cb4e4	LSN-2026-000047	BOOKED	\N	Tue 29 Dec, 8:00 AM | Sanjay Patil | CAR-05	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:25.875448+05:30
c142811b-16a0-45b7-9183-6a069de569c9	2026-12-26 14:39:00.667792+05:30	2026-12-26 14:39:00.667792+05:30	test.staff@firstgear.local	0	5eb1117b-61f1-4f57-847d-25849c4b1a08	LSN-2026-000052	BOOKED	\N	Wed 30 Dec, 10:00 AM | Rajesh Kulkarni | CAR-01	\N	\N	test.staff@firstgear.local	2026-12-26 14:39:00.617693+05:30
5114ba1f-26e6-4be6-afda-7b1a88dd4fd5	2026-12-26 14:39:01.122947+05:30	2026-12-26 14:39:01.122947+05:30	test.staff@firstgear.local	0	d7b150ba-b993-40a1-b1f0-e3fa3a5abda1	LSN-2026-000059	BOOKED	\N	Mon 28 Dec, 10:00 AM | Sunita Deshmukh | CAR-02	\N	\N	test.staff@firstgear.local	2026-12-26 14:39:01.072119+05:30
52bf4e4b-bbcc-4d5a-8cb6-e10b95c23856	2026-12-26 14:39:01.315516+05:30	2026-12-26 14:39:01.315516+05:30	test.staff@firstgear.local	0	078e409e-7aef-43ea-bb75-59aae5f9ec26	LSN-2026-000062	BOOKED	\N	Wed 30 Dec, 11:00 AM | Sunita Deshmukh | CAR-02	\N	\N	test.staff@firstgear.local	2026-12-26 14:39:01.267212+05:30
9824d20e-b933-47f5-a268-deb0fa1216f6	2026-12-26 14:38:25.375565+05:30	2026-12-26 14:38:25.375565+05:30	test.staff@firstgear.local	0	3e12b5de-1777-4924-a840-258c15c16be4	LSN-2026-000038	BOOKED	\N	Thu 31 Dec, 8:00 AM | Meenakshi Joshi | CAR-04	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:25.32299+05:30
ebbe9f97-cc53-4316-8510-ed3500a04a1e	2026-12-26 14:38:25.984526+05:30	2026-12-26 14:38:25.984526+05:30	test.staff@firstgear.local	0	377efdbd-c401-4eb8-88c2-fa502253c595	LSN-2026-000048	BOOKED	\N	Thu 31 Dec, 8:00 AM | Sanjay Patil | CAR-05	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:25.934431+05:30
5fbc2903-7577-4cfe-adf5-82e62b6ecd95	2026-12-26 14:39:00.722626+05:30	2026-12-26 14:39:00.722626+05:30	test.staff@firstgear.local	0	25d2786c-30dc-49a3-9637-51caf074f365	LSN-2026-000053	BOOKED	\N	Mon 28 Dec, 11:00 AM | Deepa Gokhale | SCOOTER-01	\N	\N	test.staff@firstgear.local	2026-12-26 14:39:00.694315+05:30
5df0c3a1-69c0-473b-a59d-25ee79995dea	2026-12-26 14:39:01.381391+05:30	2026-12-26 14:39:01.381391+05:30	test.staff@firstgear.local	0	135c1eaa-903f-4631-b978-3e5ea58ceea7	LSN-2026-000063	BOOKED	\N	Mon 28 Dec, 12:00 PM | Vikram Shinde | CAR-01	\N	\N	test.staff@firstgear.local	2026-12-26 14:39:01.323163+05:30
a9788e4d-da1b-4e49-9b85-d404fa867058	2026-12-26 14:38:25.446902+05:30	2026-12-26 14:38:25.446902+05:30	test.staff@firstgear.local	0	34f3ee06-965b-4d2c-a556-4cae41a875ec	LSN-2026-000039	BOOKED	\N	Tue 29 Dec, 9:00 AM | Sanjay Patil | CAR-06	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:25.395825+05:30
8c85001e-b68f-42dc-bed2-987d21145ec6	2026-12-26 14:38:26.05318+05:30	2026-12-26 14:38:26.05318+05:30	test.staff@firstgear.local	0	5f5b68f1-66db-4b21-83f1-c4a41fa1e163	LSN-2026-000049	BOOKED	\N	Tue 29 Dec, 9:00 AM | Mahesh Pawar | CAR-07	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:26.004533+05:30
d56f56eb-83e9-4880-9596-2df47c974acf	2026-12-26 14:39:00.777555+05:30	2026-12-26 14:39:00.777555+05:30	test.staff@firstgear.local	0	88994f71-b573-4740-a22c-09e7e5aecb0f	LSN-2026-000054	BOOKED	\N	Wed 30 Dec, 11:00 AM | Rajesh Kulkarni | SCOOTER-01	\N	\N	test.staff@firstgear.local	2026-12-26 14:39:00.745259+05:30
c4cac6e9-f5e3-43a1-889a-276c9698ac57	2026-12-26 14:39:01.452613+05:30	2026-12-26 14:39:01.452613+05:30	test.staff@firstgear.local	0	9bb0ab06-88fe-4316-9606-0077849f9d03	LSN-2026-000064	BOOKED	\N	Wed 30 Dec, 12:00 PM | Sunita Deshmukh | CAR-01	\N	\N	test.staff@firstgear.local	2026-12-26 14:39:01.400733+05:30
8dc73128-4ac5-4dfc-bc90-d3eafeee7ff1	2026-12-26 14:38:25.52729+05:30	2026-12-26 14:38:25.52729+05:30	test.staff@firstgear.local	0	69704785-4d41-48d6-a146-bd2384761dd5	LSN-2026-000040	BOOKED	\N	Thu 31 Dec, 9:00 AM | Vikram Shinde | CAR-04	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:25.471982+05:30
22bf5fed-7a25-4d64-85e6-5835cfb264f1	2026-12-26 14:38:26.11461+05:30	2026-12-26 14:38:26.11461+05:30	test.staff@firstgear.local	0	faac2eab-1c96-4c46-aa00-3401b0110c38	LSN-2026-000050	BOOKED	\N	Thu 31 Dec, 9:00 AM | Sanjay Patil | CAR-05	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:26.063192+05:30
6b377b76-5816-4066-8f2e-0ca4da3e2b0a	2026-12-26 14:39:00.840241+05:30	2026-12-26 14:39:00.840241+05:30	test.staff@firstgear.local	0	0c33a172-0d47-4f69-8a0c-e25dd8ef9b76	LSN-2026-000055	BOOKED	\N	Mon 28 Dec, 12:00 PM | Rajesh Kulkarni | SCOOTER-01	\N	\N	test.staff@firstgear.local	2026-12-26 14:39:00.80158+05:30
7c8f87f4-8fd3-4bf5-bea3-4215a2a8694e	2026-12-26 14:39:01.528796+05:30	2026-12-26 14:39:01.528796+05:30	test.staff@firstgear.local	0	6eeec939-9218-4caa-85ad-130f0b93fdc9	LSN-2026-000065	BOOKED	\N	Mon 28 Dec, 1:00 PM | Sunita Deshmukh | CAR-02	\N	\N	test.staff@firstgear.local	2026-12-26 14:39:01.4735+05:30
ec5bce41-f40e-4857-ba81-d2ba6b9dfc97	2026-12-26 14:38:25.572127+05:30	2026-12-26 14:38:25.572127+05:30	test.staff@firstgear.local	0	8fd761a5-034c-46be-801e-65a37668390a	LSN-2026-000041	BOOKED	\N	Tue 29 Dec, 10:00 AM | Anjali Kale | CAR-05	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:25.540396+05:30
c3d4e480-7401-4156-8d86-f937b09384cb	2026-12-26 14:39:00.911086+05:30	2026-12-26 14:39:00.911086+05:30	test.staff@firstgear.local	0	35de10d7-16d7-4f3c-ae25-7081da85f2b6	LSN-2026-000056	BOOKED	\N	Wed 30 Dec, 12:00 PM | Rajesh Kulkarni | SCOOTER-01	\N	\N	test.staff@firstgear.local	2026-12-26 14:39:00.870217+05:30
a34bc6c7-96bf-4ff8-9473-6aa81e4fbb3c	2026-12-26 14:39:01.592548+05:30	2026-12-26 14:39:01.592548+05:30	test.staff@firstgear.local	0	4e6bc396-d868-47ce-8f6c-875b55f564b7	LSN-2026-000066	BOOKED	\N	Wed 30 Dec, 1:00 PM | Sunita Deshmukh | CAR-02	\N	\N	test.staff@firstgear.local	2026-12-26 14:39:01.536765+05:30
2a6695b6-18ff-43e7-8a07-19ef6e67a885	2026-12-26 14:38:25.62479+05:30	2026-12-26 14:38:25.62479+05:30	test.staff@firstgear.local	0	415cf0d9-8f37-43cb-bbfb-a4a0cfc6a7f6	LSN-2026-000042	BOOKED	\N	Thu 31 Dec, 10:00 AM | Meenakshi Joshi | CAR-04	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:25.58111+05:30
ac920598-9653-4dc2-8760-dc9310ecd85a	2026-12-26 14:38:25.806814+05:30	2026-12-26 14:38:25.806814+05:30	test.staff@firstgear.local	0	db686c56-50d7-4fc7-8684-45ce9c629e65	LSN-2026-000045	BOOKED	\N	Tue 29 Dec, 12:00 PM | Vikram Shinde | CAR-02	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:25.755245+05:30
18522ce5-f26c-4acd-a164-85423ada3c3f	2026-12-26 14:39:00.975746+05:30	2026-12-26 14:39:00.975746+05:30	test.staff@firstgear.local	0	a3f73ce4-5470-4372-9d1e-d80ee0cbf823	LSN-2026-000057	BOOKED	\N	Mon 28 Dec, 1:00 PM | Rajesh Kulkarni | CAR-01	\N	\N	test.staff@firstgear.local	2026-12-26 14:39:00.919809+05:30
141a1b9a-8371-4295-b8f8-b639e76b4d6b	2026-12-26 14:39:01.192093+05:30	2026-12-26 14:39:01.192093+05:30	test.staff@firstgear.local	0	87203e5c-bb8a-40b5-b1fa-e087257774e8	LSN-2026-000060	BOOKED	\N	Wed 30 Dec, 10:00 AM | Sunita Deshmukh | CAR-02	\N	\N	test.staff@firstgear.local	2026-12-26 14:39:01.141853+05:30
4ad2b181-8373-419f-a333-2434bda177f3	2026-12-26 14:39:01.670393+05:30	2026-12-26 14:39:01.670393+05:30	test.staff@firstgear.local	0	c09ba533-1d58-4386-a591-777e2c72b720	LSN-2026-000067	BOOKED	\N	Mon 28 Dec, 10:00 AM | Vikram Shinde | CAR-03	\N	\N	test.staff@firstgear.local	2026-12-26 14:39:01.621782+05:30
432f8641-985e-46e3-830b-08dae2b4aff0	2026-12-26 14:38:25.745971+05:30	2026-12-26 14:38:25.745971+05:30	test.staff@firstgear.local	0	4e9b15f2-2d42-44d6-a489-f482c991a631	LSN-2026-000044	BOOKED	\N	Thu 31 Dec, 11:00 AM | Sanjay Patil | CAR-02	\N	\N	test.staff@firstgear.local	2026-12-26 14:38:25.693513+05:30
4abbc893-ed6b-4efc-887e-373e558a4266	2026-12-26 14:39:01.048805+05:30	2026-12-26 14:39:01.048805+05:30	test.staff@firstgear.local	0	8cd09760-5548-4701-aad4-aeb68bf9fc16	LSN-2026-000058	BOOKED	\N	Wed 30 Dec, 1:00 PM | Rajesh Kulkarni | CAR-01	\N	\N	test.staff@firstgear.local	2026-12-26 14:39:01.009498+05:30
4ceb43f5-db5f-4919-b442-6d363da8cf1c	2026-12-26 14:39:01.732421+05:30	2026-12-26 14:39:01.732421+05:30	test.staff@firstgear.local	0	fb5bfdaf-62c9-4bf5-a8a9-c27aefe29cb4	LSN-2026-000068	BOOKED	\N	Wed 30 Dec, 10:00 AM | Vikram Shinde | CAR-03	\N	\N	test.staff@firstgear.local	2026-12-26 14:39:01.682772+05:30
\.


--
-- Data for Name: lesson_feedback; Type: TABLE DATA; Schema: training; Owner: -
--

COPY training.lesson_feedback (id, created_at, updated_at, created_by_email, version, lesson_id, lesson_no, lesson_on, learner_id, learner_name, instructor_id, instructor_name, rating, comment, handled_by_email, handled_note, handled_at) FROM stdin;
7dcdb4e0-5c6a-471d-b8c4-1a36b96c6f15	2026-12-26 14:34:51.913549+05:30	2026-12-26 14:34:51.913549+05:30	test.learner@firstgear.local	0	7919226b-2c1c-4f2f-a97e-c5adcf9206d6	DEMO-0-0	2026-12-26	c1c031dc-1761-434e-b8bf-2d733ff64bc1	Aarohi Patil	409bd335-3175-42e7-9805-4f0d5653d26d	Rajesh Kulkarni	5	Clear instructions on braking and balance.	\N	\N	\N
\.


--
-- Data for Name: lesson_note; Type: TABLE DATA; Schema: training; Owner: -
--

COPY training.lesson_note (id, created_at, updated_at, created_by_email, version, lesson_id, lesson_no, lesson_on, package_lesson_no, learner_id, learner_name, vehicle_type, instructor_id, instructor_name, instructor_email, status, practised, overall_rating, next_focus, staff_note, written_at, written_by_email, lesson_closed_at) FROM stdin;
11a42767-5dc1-4b9c-9ad5-0ffa8e8f5e0f	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	32bf0a8c-bde0-493e-9475-732775c20d87	DEMO-8-0	2026-12-26	1	4f9022cd-751f-41c4-a967-67a3ebc4dec8	Pooja Rane	CAR	409bd335-3175-42e7-9805-4f0d5653d26d	Rajesh Kulkarni	test.instructor@firstgear.local	WRITTEN	Low-speed control and smooth stops	3	Check mirrors before turning	\N	2026-12-26 11:45:00+05:30	test.instructor@firstgear.local	2026-12-26 11:45:00+05:30
e6d3f3eb-fdef-4256-af4d-dc71e00476fd	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	393801b3-637e-406a-9349-6b3b73ef619d	DEMO-4-0	2026-12-26	1	5273cc8b-2658-4f8c-a7f3-ec80a1476866	Isha Jadhav	CAR	409bd335-3175-42e7-9805-4f0d5653d26d	Rajesh Kulkarni	test.instructor@firstgear.local	WRITTEN	Low-speed control and smooth stops	3	Check mirrors before turning	\N	2026-12-26 09:45:00+05:30	test.instructor@firstgear.local	2026-12-26 09:45:00+05:30
b322ff19-6f7c-4f8b-95dc-da7a04f6b355	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	e4cc14b8-fee4-49b6-9011-e38f40d42c46	DEMO-9-0	2026-12-26	1	dd6a5a71-7315-4437-9e56-dba6d9ef0639	Karan Chavan	CAR	38001887-90a2-4a62-ab55-fdaaf1efe32c	Sunita Deshmukh	sunita.instructor@demo.firstgear.test	WRITTEN	Low-speed control and smooth stops	3	Check mirrors before turning	\N	2026-12-26 12:00:00+05:30	sunita.instructor@demo.firstgear.test	2026-12-26 12:00:00+05:30
49d663e0-91e4-4dd7-b665-ced37093cc04	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	b61447d8-0d70-4b16-9117-87f88029493d	DEMO-5-0	2026-12-26	1	c32189b3-8887-44f3-a66f-65ab68a79422	Arjun Thorat	CAR	38001887-90a2-4a62-ab55-fdaaf1efe32c	Sunita Deshmukh	sunita.instructor@demo.firstgear.test	WRITTEN	Low-speed control and smooth stops	3	Check mirrors before turning	\N	2026-12-26 09:45:00+05:30	sunita.instructor@demo.firstgear.test	2026-12-26 09:45:00+05:30
65e8ee5b-1f38-4763-8b53-a0f55a96bf75	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	2a901242-43db-4a82-a08c-520e3408cd61	DEMO-6-0	2026-12-26	1	22321a97-db3c-4f4b-b900-662a97353116	Meera Shinde	CAR	7ee19bf6-1f19-413c-b7c0-ca9562bd1756	Meenakshi Joshi	meenakshi.instructor@demo.firstgear.test	WRITTEN	Low-speed control and smooth stops	3	Check mirrors before turning	\N	2026-12-26 09:45:00+05:30	meenakshi.instructor@demo.firstgear.test	2026-12-26 09:45:00+05:30
f61b8bdb-3e60-472f-8154-9aa34662c547	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	ecbdff86-c5ef-4489-ac33-c9280e849dbb	DEMO-2-0	2026-12-26	1	97e46b81-7b94-4abc-9f42-efa8aae78e30	Aditi Sawant	CAR	7ee19bf6-1f19-413c-b7c0-ca9562bd1756	Meenakshi Joshi	meenakshi.instructor@demo.firstgear.test	WRITTEN	Low-speed control and smooth stops	3	Check mirrors before turning	\N	2026-12-26 07:45:00+05:30	meenakshi.instructor@demo.firstgear.test	2026-12-26 07:45:00+05:30
2e36ceb2-169b-4b09-a0df-a81fd31682d5	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	03c51110-3a5b-46e4-bbcf-13829f525bf3	DEMO-7-0	2026-12-26	1	50f9c819-606d-4f8c-8614-631b8b808ec9	Dev Naik	CAR	a905d331-c5d2-46a2-8d38-acb465979f6d	Mahesh Pawar	mahesh.instructor@demo.firstgear.test	WRITTEN	Low-speed control and smooth stops	3	Check mirrors before turning	\N	2026-12-26 09:45:00+05:30	mahesh.instructor@demo.firstgear.test	2026-12-26 09:45:00+05:30
e03c6e7b-bce2-405c-9715-f1baaf730eba	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	6999496f-3699-43d0-ab90-a4432aed44e6	DEMO-3-0	2026-12-26	1	5984d517-ee21-4247-ade2-3c40d084880c	Ameya Bhosale	CAR	a905d331-c5d2-46a2-8d38-acb465979f6d	Mahesh Pawar	mahesh.instructor@demo.firstgear.test	WRITTEN	Low-speed control and smooth stops	3	Check mirrors before turning	\N	2026-12-26 07:45:00+05:30	mahesh.instructor@demo.firstgear.test	2026-12-26 07:45:00+05:30
8f5bc78b-cbc0-4d98-9f6a-97d39e4c523d	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	7919226b-2c1c-4f2f-a97e-c5adcf9206d6	DEMO-0-0	2026-12-26	1	c1c031dc-1761-434e-b8bf-2d733ff64bc1	Aarohi Patil	SCOOTER	409bd335-3175-42e7-9805-4f0d5653d26d	Rajesh Kulkarni	test.instructor@firstgear.local	WRITTEN	Low-speed control and smooth stops	3	Check mirrors before turning	\N	2026-12-26 07:30:00+05:30	test.instructor@firstgear.local	2026-12-26 07:30:00+05:30
057e6404-5806-48ca-946c-b0152343ef1f	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	f3277fb7-1b32-4006-81f2-f42ffe87a178	DEMO-1-0	2026-12-26	1	d3423994-4904-424f-aeec-06b9c2e47414	Aditya Pawar	SCOOTER	38001887-90a2-4a62-ab55-fdaaf1efe32c	Sunita Deshmukh	sunita.instructor@demo.firstgear.test	WRITTEN	Low-speed control and smooth stops	3	Check mirrors before turning	\N	2026-12-26 07:30:00+05:30	sunita.instructor@demo.firstgear.test	2026-12-26 07:30:00+05:30
90b5e8ee-a668-4120-b540-e1111b0ef639	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	6bfbd9d2-fe89-4dee-a3e9-b66f2caa32a6	DEMO-10-0	2026-12-26	1	b409f85a-e268-4ce2-ba4b-4306ce97304a	Rhea More	SCOOTER	7ee19bf6-1f19-413c-b7c0-ca9562bd1756	Meenakshi Joshi	meenakshi.instructor@demo.firstgear.test	WRITTEN	Low-speed control and smooth stops	3	Check mirrors before turning	\N	2026-12-26 11:30:00+05:30	meenakshi.instructor@demo.firstgear.test	2026-12-26 11:30:00+05:30
916b544d-7059-4281-98c3-4c69238b33c9	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	ef58876e-da58-46dd-98a8-30fb65898cc9	DEMO-11-0	2026-12-26	1	c31ddb77-15d4-46d9-9b50-e57fbf1a7e88	Nikhil Kulkarni	SCOOTER	a905d331-c5d2-46a2-8d38-acb465979f6d	Mahesh Pawar	mahesh.instructor@demo.firstgear.test	WRITTEN	Low-speed control and smooth stops	3	Check mirrors before turning	\N	2026-12-26 11:30:00+05:30	mahesh.instructor@demo.firstgear.test	2026-12-26 11:30:00+05:30
\.


--
-- Data for Name: lesson_package; Type: TABLE DATA; Schema: training; Owner: -
--

COPY training.lesson_package (id, created_at, updated_at, created_by_email, version, enrolment_id, enrolment_no, learner_id, learner_name, learner_phone, learner_email, parent_name, parent_phone, parent_email, parent_can_view, course_code, course_name, vehicle_type, lesson_minutes, lessons_total, lessons_used, lessons_booked, late_cancel_count, no_show_count, simulator_sessions, includes_theory, includes_road_signs, includes_test_car, extra_lesson_price, pickup_required, pickup_address, pickup_area, pickup_lat, pickup_lng, wants_woman_instructor, preferred_days, preferred_time_from, preferred_time_to, has_learner_licence, ll_number, ll_expires_on, has_driving_licence, usual_instructor_id, usual_instructor_name, usual_vehicle_id, usual_vehicle_code, last_lesson_on, status, activated_at) FROM stdin;
c930e19b-3f66-4eea-b2e8-6ef7d789b0d9	2026-12-26 14:25:41.945973+05:30	2026-12-26 14:34:51.723072+05:30	\N	2	7bfefb55-4c82-4236-aeaa-4ca1acec1dd3	ENR-2026-0003	97e46b81-7b94-4abc-9f42-efa8aae78e30	Aditi Sawant	9860000002	learner.local.2@demo.firstgear.test	\N	\N	parent.local.2@demo.firstgear.test	t	CAR_LEARNER	Car Learner Course	CAR	45	20	1	1	0	0	4	t	f	f	450.00	t	Datta Mandir Road, Wakad, Pune 411057	Wakad	\N	\N	t	{MON,WED,FRI}	09:00:00	11:00:00	t	MH12/LL/2026/1002	2027-05-19	t	7ee19bf6-1f19-413c-b7c0-ca9562bd1756	Meenakshi Joshi	10000000-0000-0000-0000-000000000004	CAR-04	2026-12-26	ACTIVE	2026-12-26 14:25:41.903634+05:30
102dea8c-580a-45d4-ab76-e63581c75777	2026-12-26 14:35:39.016842+05:30	2026-12-26 14:35:39.016842+05:30	\N	0	843c6daa-b10a-41b3-b4c1-c355ad4fa0fa	ENR-2026-0013	5da934d3-dc08-4791-98e3-247822471643	Pranav Gaikwad	9860000013	learner.local.13@demo.firstgear.test	\N	\N	\N	f	CAR_LEARNER	Car Learner Course	CAR	45	20	0	0	0	0	4	t	f	f	450.00	t	Symbiosis Road, Viman Nagar, Pune 411014	Viman Nagar	\N	\N	f	{TUE,THU,SAT}	09:00:00	11:00:00	f	\N	\N	f	\N	\N	\N	\N	\N	ACTIVE	2026-12-26 14:35:38.987295+05:30
5e35f057-f4f1-4b57-83ec-a8a8a04261c5	2026-12-26 14:35:39.140602+05:30	2026-12-26 14:35:39.140602+05:30	\N	0	26b71836-c48a-4bed-9fd5-30c3c4d8b398	ENR-2026-0015	6b8b9a0d-9785-4981-9c74-da7b79e8676a	Rohan Apte	9860000015	learner.local.15@demo.firstgear.test	\N	\N	\N	f	CAR_LICENCE	Car Learner + Licence Course	CAR	45	20	0	0	0	0	4	t	f	t	450.00	t	FC Road, Deccan Gymkhana, Pune 411004	Deccan	\N	\N	f	{TUE,THU,SAT}	06:30:00	08:30:00	f	\N	\N	f	\N	\N	\N	\N	\N	ACTIVE	2026-12-26 14:35:39.11776+05:30
d8e89081-527b-45dd-8a61-33c6cf53a68f	2026-12-26 14:35:39.220179+05:30	2026-12-26 14:35:39.220179+05:30	\N	0	685a6fdc-8141-4586-a897-5b1e04624696	ENR-2026-0016	739ee8b4-8a03-47ce-8128-a82123db8d9b	Vaishnavi Kadam	9860000016	learner.local.16@demo.firstgear.test	\N	\N	\N	f	CAR_LICENCE	Car Learner + Licence Course	CAR	45	20	0	0	0	0	4	t	f	t	450.00	t	ITI Road, Aundh, Pune 411007	Aundh	\N	\N	t	{MON,WED,FRI}	09:00:00	11:00:00	f	\N	\N	f	\N	\N	\N	\N	\N	ACTIVE	2026-12-26 14:35:39.188389+05:30
52c294a0-65a0-458f-be6a-61c2b6d009f9	2026-12-26 14:35:39.280444+05:30	2026-12-26 14:35:39.280444+05:30	\N	0	9c0c365c-0768-4d9b-8557-13fc1335aac5	ENR-2026-0017	eb01a985-386c-43ce-8179-9a4373887d89	Sahil Joshi	9860000017	learner.local.17@demo.firstgear.test	\N	\N	\N	f	CAR_LICENCE	Car Learner + Licence Course	CAR	45	20	0	0	0	0	4	t	f	t	450.00	t	North Main Road, Koregaon Park, Pune 411001	Koregaon Park	\N	\N	f	{TUE,THU,SAT}	09:00:00	11:00:00	t	MH12/LL/2026/DEMO17	2027-06-14	f	\N	\N	\N	\N	\N	ACTIVE	2026-12-26 14:35:39.2539+05:30
2f53ca7b-dfe2-4f9b-9c15-78f3c2002a8e	2026-12-26 14:35:39.336153+05:30	2026-12-26 14:35:39.336153+05:30	\N	0	6c70e9cb-13b1-4290-afd2-ff54159f5860	ENR-2026-0018	a0b1c28e-55fb-4f80-a14a-a0c8cfed8cdf	Gauri Kale	9860000018	learner.local.18@demo.firstgear.test	\N	\N	\N	f	CAR_LICENCE	Car Learner + Licence Course	CAR	45	20	0	0	0	0	4	t	f	t	450.00	t	JM Road, Shivajinagar, Pune 411005	Shivajinagar	\N	\N	t	{MON,WED,FRI}	06:30:00	08:30:00	t	MH12/LL/2026/DEMO18	2026-11-10	f	\N	\N	\N	\N	\N	ACTIVE	2026-12-26 14:35:39.304031+05:30
47c90ad8-ab31-45b8-9929-f306568e2e62	2026-12-26 14:35:39.459301+05:30	2026-12-26 14:35:39.459301+05:30	\N	0	d5b5ef7a-e83b-42a0-8e6c-646604d8106a	ENR-2026-0020	b68e3c67-869d-411f-a28b-5909ce60fff4	Aarohi Patil	9860000020	learner.local.20@demo.firstgear.test	\N	\N	\N	f	TWO_WHEELER	Two Wheeler Course	SCOOTER	30	10	0	0	0	0	0	f	t	f	450.00	f	\N	\N	\N	\N	t	{MON,WED,FRI}	09:00:00	11:00:00	f	\N	\N	f	\N	\N	\N	\N	\N	ACTIVE	2026-12-26 14:35:39.429488+05:30
24504ba0-9177-44d2-8657-e8b34d379a74	2026-12-26 14:25:44.605236+05:30	2026-12-26 14:25:44.674954+05:30	\N	1	56af2e05-8883-4551-aba1-94d38dc94022	ENR-2026-0009	4f9022cd-751f-41c4-a967-67a3ebc4dec8	Pooja Rane	9860000008	learner.local.8@demo.firstgear.test	\N	\N	parent.local.8@demo.firstgear.test	t	CAR_LICENCE	Car Learner + Licence Course	CAR	45	20	1	1	0	0	4	t	f	t	450.00	t	JM Road, Shivajinagar, Pune 411005	Shivajinagar	\N	\N	t	{MON,WED,FRI}	09:00:00	11:00:00	t	MH12/LL/2026/1008	2027-05-13	f	409bd335-3175-42e7-9805-4f0d5653d26d	Rajesh Kulkarni	10000000-0000-0000-0000-000000000002	CAR-02	2026-12-26	ACTIVE	2026-12-26 14:25:44.560799+05:30
a513daa7-f2d6-4665-a52f-060fae533c3f	2026-12-26 14:25:42.767684+05:30	2026-12-26 14:25:42.894161+05:30	\N	1	cb58e87f-04b3-43e9-a293-039b57fd97ca	ENR-2026-0005	5273cc8b-2658-4f8c-a7f3-ec80a1476866	Isha Jadhav	9860000004	learner.local.4@demo.firstgear.test	\N	\N	parent.local.4@demo.firstgear.test	t	CAR_LEARNER	Car Learner Course	CAR	45	20	1	1	0	0	4	t	f	f	450.00	t	Magarpatta City Road, Hadapsar, Pune 411028	Hadapsar	\N	\N	t	{MON,WED,FRI}	09:00:00	11:00:00	t	MH12/LL/2026/1004	2027-05-17	f	409bd335-3175-42e7-9805-4f0d5653d26d	Rajesh Kulkarni	10000000-0000-0000-0000-000000000002	CAR-02	2026-12-26	ACTIVE	2026-12-26 14:25:42.726117+05:30
41d82455-763b-4095-a226-2d2c60d65bc9	2026-12-26 14:25:44.946072+05:30	2026-12-26 14:25:44.946072+05:30	\N	0	3606f0d2-427e-43c7-95a4-ce4b41448e7a	ENR-2026-0010	dd6a5a71-7315-4437-9e56-dba6d9ef0639	Karan Chavan	9860000009	learner.local.9@demo.firstgear.test	\N	\N	parent.local.9@demo.firstgear.test	f	REFRESHER	Refresher Driving Lessons	CAR	60	5	1	1	0	0	0	f	f	f	700.00	f	\N	\N	\N	\N	f	{TUE,THU,SAT}	06:30:00	08:30:00	t	\N	\N	t	38001887-90a2-4a62-ab55-fdaaf1efe32c	Sunita Deshmukh	10000000-0000-0000-0000-000000000003	CAR-03	2026-12-26	ACTIVE	2026-12-26 14:25:44.914119+05:30
98f80af2-b534-4bb5-86a3-c933067a920e	2026-12-26 14:25:43.274792+05:30	2026-12-26 14:25:43.367583+05:30	\N	1	fd2c45a9-71e7-4db2-9267-a31b14720030	ENR-2026-0006	c32189b3-8887-44f3-a66f-65ab68a79422	Arjun Thorat	9860000005	learner.local.5@demo.firstgear.test	\N	\N	parent.local.5@demo.firstgear.test	f	CAR_LICENCE	Car Learner + Licence Course	CAR	45	20	1	1	0	0	4	t	f	t	450.00	t	FC Road, Deccan Gymkhana, Pune 411004	Deccan	\N	\N	f	{TUE,THU,SAT}	09:00:00	11:00:00	t	MH12/LL/2026/1005	2027-05-16	f	38001887-90a2-4a62-ab55-fdaaf1efe32c	Sunita Deshmukh	10000000-0000-0000-0000-000000000003	CAR-03	2026-12-26	ACTIVE	2026-12-26 14:25:43.235335+05:30
571e03f4-acd3-4540-99e2-ad4493e46d91	2026-12-26 14:25:43.749484+05:30	2026-12-26 14:25:43.831319+05:30	\N	1	41b90c2a-a8bf-4bd6-9369-2ae1ef05060c	ENR-2026-0007	22321a97-db3c-4f4b-b900-662a97353116	Meera Shinde	9860000006	learner.local.6@demo.firstgear.test	\N	\N	parent.local.6@demo.firstgear.test	t	CAR_LICENCE	Car Learner + Licence Course	CAR	45	20	1	1	0	0	4	t	f	t	450.00	t	ITI Road, Aundh, Pune 411007	Aundh	\N	\N	t	{MON,WED,FRI}	06:30:00	08:30:00	t	MH12/LL/2026/1006	2027-05-15	f	7ee19bf6-1f19-413c-b7c0-ca9562bd1756	Meenakshi Joshi	10000000-0000-0000-0000-000000000004	CAR-04	2026-12-26	ACTIVE	2026-12-26 14:25:43.716071+05:30
0b717a2b-ff3e-46d0-8e73-231f9e45b482	2026-12-26 14:37:50.106813+05:30	2026-12-26 14:38:09.423928+05:30	\N	1	abaf555e-d364-4e6a-ae72-de877b42e626	ENR-2026-0029	caac6568-38c7-4b32-9715-53dbbc282e51	Saanvi Gaikwad	9860000029	learner.pune.29@demo.firstgear.test	\N	\N	\N	f	REFRESHER	Refresher Driving Lessons	CAR	60	5	0	1	0	0	0	f	f	f	700.00	f	\N	\N	\N	\N	f	{TUE,THU,SAT}	09:00:00	11:00:00	t	\N	\N	t	\N	\N	\N	\N	\N	ACTIVE	2026-12-26 14:37:50.071624+05:30
f2020320-48ca-4391-b68c-3f84fc41be0f	2026-12-26 14:37:49.170333+05:30	2026-12-26 14:38:23.340952+05:30	\N	2	d7d9187c-a7b2-4275-bbd1-1595294d64ce	ENR-2026-0026	68d1665c-b287-4a8a-a754-f66553372def	Yash More	9860000026	learner.pune.26@demo.firstgear.test	\N	\N	\N	f	CAR_LICENCE	Car Learner + Licence Course	CAR	45	20	0	2	0	0	4	t	f	t	450.00	t	ITI Road, Aundh, Pune 411007	Aundh	\N	\N	f	{MON,WED,FRI}	09:00:00	11:00:00	f	\N	\N	f	\N	\N	\N	\N	\N	ACTIVE	2026-12-26 14:37:49.138888+05:30
261d8d25-8d1b-4dcb-874f-e6894c114536	2026-12-26 14:37:49.879072+05:30	2026-12-26 14:38:23.666974+05:30	\N	2	244e0a82-a663-4f45-ac53-b77643ff8187	ENR-2026-0028	bce39c75-ba31-4f2d-8f7e-b6fae8bd4b3c	Sahil Kulkarni	9860000028	learner.pune.28@demo.firstgear.test	\N	\N	\N	f	CAR_LICENCE	Car Learner + Licence Course	CAR	45	20	0	2	0	0	4	t	f	t	450.00	t	JM Road, Shivajinagar, Pune 411005	Shivajinagar	\N	\N	f	{MON,WED,FRI}	09:00:00	11:00:00	f	\N	\N	f	\N	\N	\N	\N	\N	ACTIVE	2026-12-26 14:37:49.847267+05:30
e4685382-3fac-4caf-960c-e69c99756874	2026-12-26 14:37:50.370802+05:30	2026-12-26 14:38:23.800094+05:30	\N	2	07750562-16ee-4b7d-bc66-fcef6719e45f	ENR-2026-0030	9ae016f4-4538-48c2-8a04-3e34bfcc2856	Pranav Chavan	9860000030	learner.pune.30@demo.firstgear.test	\N	\N	\N	f	TWO_WHEELER	Two Wheeler Course	SCOOTER	30	10	0	2	0	0	0	f	t	f	450.00	f	\N	\N	\N	\N	f	{MON,WED,FRI}	06:30:00	08:30:00	t	\N	\N	f	\N	\N	\N	\N	\N	ACTIVE	2026-12-26 14:37:50.337749+05:30
89f2451c-5f0e-42b5-ad2b-003460379c77	2026-12-26 14:37:50.714215+05:30	2026-12-26 14:38:23.924531+05:30	\N	2	1f826619-e4f5-4835-b0c1-055781377c0d	ENR-2026-0031	ed0645ca-59be-4883-8c9c-5bff41bf3e15	Ananya Rane	9860000031	learner.pune.31@demo.firstgear.test	\N	\N	\N	f	TWO_WHEELER	Two Wheeler Course	SCOOTER	30	10	0	2	0	0	0	f	t	f	450.00	f	\N	\N	\N	\N	f	{TUE,THU,SAT}	09:00:00	11:00:00	f	\N	\N	f	\N	\N	\N	\N	\N	ACTIVE	2026-12-26 14:37:50.69388+05:30
9e965be9-1f39-41d1-b9b4-83c4effc6a45	2026-12-26 14:37:52.008396+05:30	2026-12-26 14:38:25.012828+05:30	\N	2	7317ef65-6051-407d-8d2d-a5f0bd29bc76	ENR-2026-0039	8bed5975-9db8-419d-af17-e6f29767721e	Sakshi Kulkarni	9860000039	learner.pune.39@demo.firstgear.test	\N	\N	\N	f	REFRESHER	Refresher Driving Lessons	CAR	60	5	0	2	0	0	0	f	f	f	700.00	f	\N	\N	\N	\N	f	{TUE,THU,SAT}	06:30:00	08:30:00	t	\N	\N	t	\N	\N	\N	\N	\N	ACTIVE	2026-12-26 14:37:51.981118+05:30
942da3fd-f41b-45d0-92e4-b02eb6cf39c4	2026-12-26 14:25:44.222494+05:30	2026-12-26 14:25:44.311021+05:30	\N	1	02b271b2-268a-4ab5-8999-3796c6b201cb	ENR-2026-0008	50f9c819-606d-4f8c-8614-631b8b808ec9	Dev Naik	9860000007	learner.local.7@demo.firstgear.test	\N	\N	parent.local.7@demo.firstgear.test	f	CAR_LICENCE	Car Learner + Licence Course	CAR	45	20	1	1	0	0	4	t	f	t	450.00	t	North Main Road, Koregaon Park, Pune 411001	Koregaon Park	\N	\N	f	{TUE,THU,SAT}	09:00:00	11:00:00	t	MH12/LL/2026/1007	2027-05-14	f	a905d331-c5d2-46a2-8d38-acb465979f6d	Mahesh Pawar	10000000-0000-0000-0000-000000000005	CAR-05	2026-12-26	ACTIVE	2026-12-26 14:25:44.182592+05:30
1e7a04a8-f92c-49d5-8f47-694b5083b6bf	2026-12-26 14:25:42.384625+05:30	2026-12-26 14:25:42.472806+05:30	\N	1	da4da793-6c99-4d0d-911c-df4a305c3e90	ENR-2026-0004	5984d517-ee21-4247-ade2-3c40d084880c	Ameya Bhosale	9860000003	learner.local.3@demo.firstgear.test	\N	\N	parent.local.3@demo.firstgear.test	f	CAR_LEARNER	Car Learner Course	CAR	45	20	1	1	0	0	4	t	f	f	450.00	t	Symbiosis Road, Viman Nagar, Pune 411014	Viman Nagar	\N	\N	f	{TUE,THU,SAT}	06:30:00	08:30:00	t	MH12/LL/2026/1003	2027-05-18	f	a905d331-c5d2-46a2-8d38-acb465979f6d	Mahesh Pawar	10000000-0000-0000-0000-000000000005	CAR-05	2026-12-26	ACTIVE	2026-12-26 14:25:42.356062+05:30
d6c00e11-f5a1-476d-9ef6-c515077a2d76	2026-12-26 14:25:40.817681+05:30	2026-12-26 14:25:40.993129+05:30	\N	1	39d28575-6c93-4d87-aee0-c6ad3b02416a	ENR-2026-0001	c1c031dc-1761-434e-b8bf-2d733ff64bc1	Aarohi Patil	9860000000	test.learner@firstgear.local	\N	\N	parent.local.0@demo.firstgear.test	t	TWO_WHEELER	Two Wheeler Course	SCOOTER	30	10	1	1	0	0	0	f	t	f	450.00	f	\N	\N	\N	\N	t	{MON,WED,FRI}	06:30:00	08:30:00	t	MH12/LL/2026/1000	2027-05-21	f	409bd335-3175-42e7-9805-4f0d5653d26d	Rajesh Kulkarni	20000000-0000-0000-0000-000000000002	SCOOTER-02	2026-12-26	ACTIVE	2026-12-26 14:25:40.469999+05:30
82cff1af-0913-4930-bb98-59a2c50a501b	2026-12-26 14:25:45.279793+05:30	2026-12-26 14:25:45.279793+05:30	\N	0	46c3ee70-5ac4-47b1-8c93-5a8d937fe1fc	ENR-2026-0011	b409f85a-e268-4ce2-ba4b-4306ce97304a	Rhea More	9860000010	learner.local.10@demo.firstgear.test	\N	\N	parent.local.10@demo.firstgear.test	t	TWO_WHEELER	Two Wheeler Course	SCOOTER	30	10	1	1	0	0	0	f	t	f	450.00	f	\N	\N	\N	\N	t	{MON,WED,FRI}	09:00:00	11:00:00	f	\N	\N	f	7ee19bf6-1f19-413c-b7c0-ca9562bd1756	Meenakshi Joshi	20000000-0000-0000-0000-000000000004	SCOOTER-04	2026-12-26	ACTIVE	2026-12-26 14:25:45.247382+05:30
87887e2d-9dcb-493c-b14c-293d95ab82a0	2026-12-26 14:25:45.598216+05:30	2026-12-26 14:25:45.598216+05:30	\N	0	bf7357d4-ab1f-419a-b6f1-332071aca1ff	ENR-2026-0012	c31ddb77-15d4-46d9-9b50-e57fbf1a7e88	Nikhil Kulkarni	9860000011	learner.local.11@demo.firstgear.test	\N	\N	parent.local.11@demo.firstgear.test	f	TWO_WHEELER	Two Wheeler Course	SCOOTER	30	10	1	1	0	0	0	f	t	f	450.00	f	\N	\N	\N	\N	f	{TUE,THU,SAT}	09:00:00	11:00:00	f	\N	\N	f	a905d331-c5d2-46a2-8d38-acb465979f6d	Mahesh Pawar	20000000-0000-0000-0000-000000000005	SCOOTER-05	2026-12-26	ACTIVE	2026-12-26 14:25:45.566539+05:30
b6394c5b-51e6-41f4-9348-b489e32f5581	2026-12-26 14:25:41.475955+05:30	2026-12-26 14:34:51.74215+05:30	\N	2	d07fce93-b84b-477d-882a-faf4df0780af	ENR-2026-0002	d3423994-4904-424f-aeec-06b9c2e47414	Aditya Pawar	9860000001	learner.local.1@demo.firstgear.test	\N	\N	parent.local.1@demo.firstgear.test	f	TWO_WHEELER	Two Wheeler Course	SCOOTER	30	10	1	1	0	0	0	f	t	f	450.00	f	\N	\N	\N	\N	f	{TUE,THU,SAT}	09:00:00	11:00:00	t	MH12/LL/2026/1001	2027-05-20	t	38001887-90a2-4a62-ab55-fdaaf1efe32c	Sunita Deshmukh	20000000-0000-0000-0000-000000000003	SCOOTER-03	2026-12-26	ACTIVE	2026-12-26 14:25:41.412877+05:30
51626334-6e78-4958-97e3-87742ce45288	2026-12-26 14:35:39.080455+05:30	2026-12-26 14:35:39.080455+05:30	\N	0	f0733e95-032d-4d83-bcea-f0a5a58df08d	ENR-2026-0014	da671fe5-d37f-4786-a09a-b5b777ee5686	Sneha Deshmukh	9860000014	learner.local.14@demo.firstgear.test	\N	\N	\N	f	CAR_LEARNER	Car Learner Course	CAR	45	20	0	0	0	0	4	t	f	f	450.00	t	Magarpatta City Road, Hadapsar, Pune 411028	Hadapsar	\N	\N	t	{MON,WED,FRI}	09:00:00	11:00:00	f	\N	\N	f	\N	\N	\N	\N	\N	ACTIVE	2026-12-26 14:35:39.047408+05:30
1454bd25-58ac-451a-abaf-82cb0de658c0	2026-12-26 14:35:39.381577+05:30	2026-12-26 14:35:39.381577+05:30	\N	0	0508b4f6-79f2-4279-81ba-2998e539b373	ENR-2026-0019	ecf3166f-aef0-4d02-bcf9-04a610b1f0bf	Siddharth Salunkhe	9860000019	learner.local.19@demo.firstgear.test	\N	\N	\N	f	REFRESHER	Refresher Driving Lessons	CAR	60	5	0	0	0	0	0	f	f	f	700.00	f	\N	\N	\N	\N	f	{TUE,THU,SAT}	09:00:00	11:00:00	t	\N	\N	t	\N	\N	\N	\N	\N	ACTIVE	2026-12-26 14:35:39.367107+05:30
f8e16752-f283-426c-8736-e55454c9b7d0	2026-12-26 14:37:48.788255+05:30	2026-12-26 14:38:09.530416+05:30	\N	1	e8ffa24f-7a21-4d11-a9d0-3efb0803f039	ENR-2026-0025	ca060d8b-bb20-4ab9-a727-a51cd7d7bf29	Pooja Kadam	9860000025	learner.pune.25@demo.firstgear.test	\N	\N	\N	f	CAR_LICENCE	Car Learner + Licence Course	CAR	45	20	0	1	0	0	4	t	f	t	450.00	t	FC Road, Deccan Gymkhana, Pune 411004	Deccan	\N	\N	f	{TUE,THU,SAT}	09:00:00	11:00:00	f	\N	\N	f	\N	\N	\N	\N	\N	ACTIVE	2026-12-26 14:37:48.755743+05:30
f9b501c1-6dbb-49db-827e-eb976cefb11d	2026-12-26 14:37:49.595219+05:30	2026-12-26 14:38:23.498346+05:30	\N	2	d29af2b4-13cc-4fa4-90b8-fc320a0a4a95	ENR-2026-0027	66d76045-d92a-4100-865c-07b5e03304be	Sahil More	9860000027	learner.pune.27@demo.firstgear.test	\N	\N	\N	f	CAR_LICENCE	Car Learner + Licence Course	CAR	45	20	0	2	0	0	4	t	f	t	450.00	t	North Main Road, Koregaon Park, Pune 411001	Koregaon Park	\N	\N	f	{TUE,THU,SAT}	06:30:00	08:30:00	f	\N	\N	f	\N	\N	\N	\N	\N	ACTIVE	2026-12-26 14:37:49.56148+05:30
76d35651-db14-4206-9a29-41619f1f0af2	2026-12-26 14:37:51.420115+05:30	2026-12-26 14:38:24.503305+05:30	\N	2	df551a8e-c83d-4e9a-8d4d-2ea0dea1e546	ENR-2026-0035	027805bf-ed9e-41e0-8895-0931412e2d2c	Akshay Joshi	9860000035	learner.pune.35@demo.firstgear.test	\N	\N	\N	f	CAR_LICENCE	Car Learner + Licence Course	CAR	45	20	0	2	0	0	4	t	f	t	450.00	t	FC Road, Deccan Gymkhana, Pune 411004	Deccan	\N	\N	f	{TUE,THU,SAT}	09:00:00	11:00:00	f	\N	\N	f	\N	\N	\N	\N	\N	ACTIVE	2026-12-26 14:37:51.384321+05:30
accfba68-db30-4c25-ad3c-09b6adc1187a	2026-12-26 14:37:52.137445+05:30	2026-12-26 14:38:25.115689+05:30	\N	2	4e6f5630-b423-487b-ae4f-0c4bac70df23	ENR-2026-0040	3784f7f8-5cb2-4d74-940b-f9768e5e7172	Atharva Sawant	9860000040	learner.pune.40@demo.firstgear.test	\N	\N	\N	f	TWO_WHEELER	Two Wheeler Course	SCOOTER	30	10	0	2	0	0	0	f	t	f	450.00	f	\N	\N	\N	\N	f	{MON,WED,FRI}	09:00:00	11:00:00	f	\N	\N	f	\N	\N	\N	\N	\N	ACTIVE	2026-12-26 14:37:52.108133+05:30
71c9b805-4860-40c2-be91-01920c03bdd5	2026-12-26 14:37:52.879089+05:30	2026-12-26 14:38:25.747364+05:30	\N	2	7f8e8d3e-67bc-47fb-ac6d-22b70bf514e5	ENR-2026-0045	fe801d30-ddb5-45e0-a748-2445a92496dc	Sakshi Patil	9860000045	learner.pune.45@demo.firstgear.test	\N	\N	\N	f	CAR_LICENCE	Car Learner + Licence Course	CAR	45	20	0	2	0	0	4	t	f	t	450.00	t	FC Road, Deccan Gymkhana, Pune 411004	Deccan	\N	\N	f	{TUE,THU,SAT}	06:30:00	08:30:00	f	\N	\N	f	\N	\N	\N	\N	\N	ACTIVE	2026-12-26 14:37:52.849905+05:30
1b928110-9acf-4400-9993-2cb936e0c5dd	2026-12-26 14:37:51.023626+05:30	2026-12-26 14:38:24.068885+05:30	\N	2	34d2426a-6a78-406e-a7f2-20633bd0b13b	ENR-2026-0032	19bc9c59-bb06-4554-9fd8-3239d1b060ec	Tejas Bhosale	9860000032	learner.pune.32@demo.firstgear.test	\N	\N	\N	f	CAR_LEARNER	Car Learner Course	CAR	45	20	0	2	0	0	4	t	f	f	450.00	t	Datta Mandir Road, Wakad, Pune 411057	Wakad	\N	\N	f	{MON,WED,FRI}	09:00:00	11:00:00	f	\N	\N	f	\N	\N	\N	\N	\N	ACTIVE	2026-12-26 14:37:50.996762+05:30
7dcd76f3-d09e-41a3-9f93-687b132a9d47	2026-12-26 14:37:51.652904+05:30	2026-12-26 14:38:24.744859+05:30	\N	2	ec8cbb8d-694d-4f86-b718-3e4f31358659	ENR-2026-0037	00e36a75-7faa-409c-9ec1-270873b80cc8	Aarav Kadam	9860000037	learner.pune.37@demo.firstgear.test	\N	\N	\N	f	CAR_LICENCE	Car Learner + Licence Course	CAR	45	20	0	2	0	0	4	t	f	t	450.00	t	North Main Road, Koregaon Park, Pune 411001	Koregaon Park	\N	\N	f	{TUE,THU,SAT}	09:00:00	11:00:00	f	\N	\N	f	\N	\N	\N	\N	\N	ACTIVE	2026-12-26 14:37:51.627884+05:30
6a8fdf7f-f4dc-40a7-b8ca-e39fa3700e98	2026-12-26 14:37:52.436577+05:30	2026-12-26 14:38:25.377563+05:30	\N	2	fd5eac84-e72d-44f5-b84e-4e56c1e81b98	ENR-2026-0042	11f7d9c8-44ee-45fd-8a36-a566266865dd	Yash Sawant	9860000042	learner.pune.42@demo.firstgear.test	\N	\N	\N	f	CAR_LEARNER	Car Learner Course	CAR	45	20	0	2	0	0	4	t	f	f	450.00	t	Datta Mandir Road, Wakad, Pune 411057	Wakad	\N	\N	f	{MON,WED,FRI}	06:30:00	08:30:00	t	\N	\N	f	\N	\N	\N	\N	\N	ACTIVE	2026-12-26 14:37:52.411592+05:30
54e73bf0-f94c-4be1-9690-49c3b5f03607	2026-12-26 14:37:53.179801+05:30	2026-12-26 14:38:25.986535+05:30	\N	2	9febe144-fd43-4c37-b5b5-3480947a4808	ENR-2026-0047	f5a8d68e-3a70-44e5-85a9-d9eddef4c85a	Ananya Gaikwad	9860000047	learner.pune.47@demo.firstgear.test	\N	\N	\N	f	CAR_LICENCE	Car Learner + Licence Course	CAR	45	20	0	2	0	0	4	t	f	t	450.00	t	North Main Road, Koregaon Park, Pune 411001	Koregaon Park	\N	\N	f	{TUE,THU,SAT}	09:00:00	11:00:00	f	\N	\N	f	\N	\N	\N	\N	\N	ACTIVE	2026-12-26 14:37:53.152921+05:30
aeedadd9-6a04-4454-ba74-28d8d0a4bab8	2026-12-26 14:37:51.134142+05:30	2026-12-26 14:38:24.229902+05:30	\N	2	e7e3a426-3042-463b-921d-226bb07a36d8	ENR-2026-0033	a27071b1-9699-4879-ac1a-d288f820800f	Shruti Sawant	9860000033	learner.pune.33@demo.firstgear.test	\N	\N	\N	f	CAR_LEARNER	Car Learner Course	CAR	45	20	0	2	0	0	4	t	f	f	450.00	t	Symbiosis Road, Viman Nagar, Pune 411014	Viman Nagar	\N	\N	f	{TUE,THU,SAT}	06:30:00	08:30:00	f	\N	\N	f	\N	\N	\N	\N	\N	ACTIVE	2026-12-26 14:37:51.10942+05:30
aeb3d93a-a7d1-4fe6-aa24-17098b1bdb1c	2026-12-26 14:37:51.80624+05:30	2026-12-26 14:38:24.848748+05:30	\N	2	0f2f543d-88b9-49bf-a7a6-be6f5eae6d94	ENR-2026-0038	d6c6c5e7-e5e0-4aa6-bdbc-d9c6ce8d06b6	Pooja Pawar	9860000038	learner.pune.38@demo.firstgear.test	\N	\N	\N	f	CAR_LICENCE	Car Learner + Licence Course	CAR	45	20	0	2	0	0	4	t	f	t	450.00	t	JM Road, Shivajinagar, Pune 411005	Shivajinagar	\N	\N	t	{MON,WED,FRI}	09:00:00	11:00:00	f	\N	\N	f	\N	\N	\N	\N	\N	ACTIVE	2026-12-26 14:37:51.768231+05:30
a3b7179d-5137-4aa5-abca-6778bdc77064	2026-12-26 14:37:52.5505+05:30	2026-12-26 14:38:25.530401+05:30	\N	2	4dab93cb-9a76-4cb1-a526-3d526d64955e	ENR-2026-0043	425f1751-a1d1-4134-a6d1-6f6009f17766	Diya Kale	9860000043	learner.pune.43@demo.firstgear.test	\N	\N	\N	f	CAR_LEARNER	Car Learner Course	CAR	45	20	0	2	0	0	4	t	f	f	450.00	t	Symbiosis Road, Viman Nagar, Pune 411014	Viman Nagar	\N	\N	f	{TUE,THU,SAT}	09:00:00	11:00:00	f	\N	\N	f	\N	\N	\N	\N	\N	ACTIVE	2026-12-26 14:37:52.530762+05:30
1556527f-9af8-4c42-b7e6-d9125234f288	2026-12-26 14:37:53.315297+05:30	2026-12-26 14:38:26.11672+05:30	\N	2	957a2031-eb10-49b6-bbb6-b69aab94976a	ENR-2026-0048	94124aa8-8a77-4307-ac76-2037f91acca4	Yash Gokhale	9860000048	learner.pune.48@demo.firstgear.test	\N	\N	\N	f	CAR_LICENCE	Car Learner + Licence Course	CAR	45	20	0	2	0	0	4	t	f	t	450.00	t	JM Road, Shivajinagar, Pune 411005	Shivajinagar	\N	\N	f	{MON,WED,FRI}	06:30:00	08:30:00	t	\N	\N	f	\N	\N	\N	\N	\N	ACTIVE	2026-12-26 14:37:53.2907+05:30
adc8a646-75f3-4133-9f13-3864f77817aa	2026-12-26 14:37:51.289076+05:30	2026-12-26 14:38:24.347959+05:30	\N	2	46ba731c-7153-46fb-94b4-355622b59d57	ENR-2026-0034	661272ce-16a8-4d27-b6d6-e1b5a8b06b7b	Nandini Rane	9860000034	learner.pune.34@demo.firstgear.test	\N	\N	\N	f	CAR_LEARNER	Car Learner Course	CAR	45	20	0	2	0	0	4	t	f	f	450.00	t	Magarpatta City Road, Hadapsar, Pune 411028	Hadapsar	\N	\N	t	{MON,WED,FRI}	09:00:00	11:00:00	f	\N	\N	f	\N	\N	\N	\N	\N	ACTIVE	2026-12-26 14:37:51.249772+05:30
df052ac8-6bf6-4910-9d0d-b9004ed700c1	2026-12-26 14:37:52.713142+05:30	2026-12-26 14:38:25.626789+05:30	\N	2	822fd3d7-c79b-4b7d-ae90-a69e9f9fe60d	ENR-2026-0044	ec5a2f1a-c4e2-4c52-b495-b39198bb1c1e	Pooja Patil	9860000044	learner.pune.44@demo.firstgear.test	\N	\N	\N	f	CAR_LEARNER	Car Learner Course	CAR	45	20	0	2	0	0	4	t	f	f	450.00	t	Magarpatta City Road, Hadapsar, Pune 411028	Hadapsar	\N	\N	t	{MON,WED,FRI}	09:00:00	11:00:00	f	\N	\N	f	\N	\N	\N	\N	\N	ACTIVE	2026-12-26 14:37:52.684161+05:30
57a55c3f-c667-44fb-98f8-1c79417732f5	2026-12-26 14:37:51.526482+05:30	2026-12-26 14:38:24.612621+05:30	\N	2	da62e760-7603-48d2-b420-79f061624a96	ENR-2026-0036	65f1b5d3-77ba-4063-a41a-7b3bf5902a4b	Nandini More	9860000036	learner.pune.36@demo.firstgear.test	\N	\N	\N	f	CAR_LICENCE	Car Learner + Licence Course	CAR	45	20	0	2	0	0	4	t	f	t	450.00	t	ITI Road, Aundh, Pune 411007	Aundh	\N	\N	t	{MON,WED,FRI}	06:30:00	08:30:00	t	\N	\N	f	\N	\N	\N	\N	\N	ACTIVE	2026-12-26 14:37:51.496415+05:30
67a498e1-8585-4f21-966c-bad4235a9848	2026-12-26 14:37:52.327622+05:30	2026-12-26 14:38:25.225612+05:30	\N	2	5bc4b03f-4f4a-4f5e-a3ee-62a3042463b6	ENR-2026-0041	082a4b00-7318-4626-b0dc-02cd8dfb2afd	Karan Sawant	9860000041	learner.pune.41@demo.firstgear.test	\N	\N	\N	f	TWO_WHEELER	Two Wheeler Course	SCOOTER	30	10	0	2	0	0	0	f	t	f	450.00	f	\N	\N	\N	\N	f	{TUE,THU,SAT}	09:00:00	11:00:00	f	\N	\N	f	\N	\N	\N	\N	\N	ACTIVE	2026-12-26 14:37:52.293864+05:30
5d9a1a04-27fb-42a9-989c-9107583216f1	2026-12-26 14:37:53.023267+05:30	2026-12-26 14:38:25.86924+05:30	\N	2	6303adf4-8b8c-4bcf-a990-27fffaece477	ENR-2026-0046	1d9350b8-1736-43c6-9c4c-8c46c9929adc	Pranav Kale	9860000046	learner.pune.46@demo.firstgear.test	\N	\N	\N	f	CAR_LICENCE	Car Learner + Licence Course	CAR	45	20	0	2	0	0	4	t	f	t	450.00	t	ITI Road, Aundh, Pune 411007	Aundh	\N	\N	f	{MON,WED,FRI}	09:00:00	11:00:00	f	\N	\N	f	\N	\N	\N	\N	\N	ACTIVE	2026-12-26 14:37:52.998749+05:30
cb4c49ca-13ab-4ff2-8c90-ae02831f10fe	2026-12-26 14:38:49.245257+05:30	2026-12-26 14:39:00.670628+05:30	\N	2	7b2acd3e-1ba3-455e-b1a7-32e3541c5094	ENR-2026-0049	40284968-4e4a-4648-bef9-f23f0f360234	Sneha Kale	9860000049	learner.pune.49@demo.firstgear.test	\N	\N	\N	f	REFRESHER	Refresher Driving Lessons	CAR	60	5	0	2	0	0	0	f	f	f	700.00	f	\N	\N	\N	\N	f	{TUE,THU,SAT}	09:00:00	11:00:00	t	\N	\N	t	\N	\N	\N	\N	\N	ACTIVE	2026-12-26 14:38:49.212492+05:30
e2aafb60-8314-4d7c-807c-2322c2ad14b9	2026-12-26 14:38:49.619762+05:30	2026-12-26 14:39:00.779897+05:30	\N	2	dc6af84a-34d7-4d29-b908-e9643803336b	ENR-2026-0050	9a07d8fe-c563-4c9b-995c-9ee12e7dc091	Varun Naik	9860000050	learner.pune.50@demo.firstgear.test	\N	\N	\N	f	TWO_WHEELER	Two Wheeler Course	SCOOTER	30	10	0	2	0	0	0	f	t	f	450.00	f	\N	\N	\N	\N	f	{MON,WED,FRI}	09:00:00	11:00:00	f	\N	\N	f	\N	\N	\N	\N	\N	ACTIVE	2026-12-26 14:38:49.591857+05:30
a8bbe58f-a1f2-4a9d-ae8c-9c302d3e5fb9	2026-12-26 14:38:49.93605+05:30	2026-12-26 14:39:00.913098+05:30	\N	2	0864c3c6-2849-41c4-be65-26ec21895582	ENR-2026-0051	99882b7d-0b1c-4238-b302-772ef279ab85	Kavya Bhosale	9860000051	learner.pune.51@demo.firstgear.test	\N	\N	\N	f	TWO_WHEELER	Two Wheeler Course	SCOOTER	30	10	0	2	0	0	0	f	t	f	450.00	f	\N	\N	\N	\N	f	{TUE,THU,SAT}	06:30:00	08:30:00	f	\N	\N	f	\N	\N	\N	\N	\N	ACTIVE	2026-12-26 14:38:49.911863+05:30
c68c0ebd-29fd-413d-8568-8f4bc8e7f550	2026-12-26 14:38:52.024159+05:30	2026-12-26 14:39:01.803988+05:30	\N	3	6b8d2f22-fd01-4740-96d3-fbb196aac69b	ENR-2026-0057	fb737881-6ede-4096-a010-16a2b4a2d9b7	Aditi More	9860000057	learner.pune.57@demo.firstgear.test	\N	\N	\N	f	CAR_LICENCE	Car Learner + Licence Course	CAR	45	20	0	2	0	0	4	t	f	t	450.00	t	North Main Road, Koregaon Park, Pune 411001	Koregaon Park	\N	\N	f	{TUE,THU,SAT}	06:30:00	08:30:00	t	MH12-LL-DEMO-200	2027-05-10	f	\N	\N	\N	\N	\N	ACTIVE	2026-12-26 14:38:51.99594+05:30
9fe0ef9f-d088-491e-b929-9cbed3d5dc4a	2026-12-26 14:38:51.675054+05:30	2026-12-26 14:39:01.831059+05:30	\N	3	cd5973ab-d32e-48e4-86a8-f49eac81500f	ENR-2026-0056	eae1e5b5-04a9-4e46-853b-e707a9c7243c	Aniket Deshmukh	9860000056	learner.pune.56@demo.firstgear.test	\N	\N	\N	f	CAR_LICENCE	Car Learner + Licence Course	CAR	45	20	0	2	0	0	4	t	f	t	450.00	t	ITI Road, Aundh, Pune 411007	Aundh	\N	\N	f	{MON,WED,FRI}	09:00:00	11:00:00	t	MH12-LL-DEMO-201	2027-05-11	f	\N	\N	\N	\N	\N	ACTIVE	2026-12-26 14:38:51.648624+05:30
9cdc0f6e-d3b9-43ab-a3ea-53c7b1093914	2026-12-26 14:38:51.259563+05:30	2026-12-26 14:39:01.869623+05:30	\N	3	9d8ff6a1-738c-4e08-93fd-f8884a887a40	ENR-2026-0055	8458e74b-b00c-48a5-99e1-c499b4f44837	Saanvi Thorat	9860000055	learner.pune.55@demo.firstgear.test	\N	\N	\N	f	CAR_LICENCE	Car Learner + Licence Course	CAR	45	20	0	2	0	0	4	t	f	t	450.00	t	FC Road, Deccan Gymkhana, Pune 411004	Deccan	\N	\N	f	{TUE,THU,SAT}	09:00:00	11:00:00	t	MH12-LL-DEMO-202	2027-05-12	f	\N	\N	\N	\N	\N	ACTIVE	2026-12-26 14:38:51.229338+05:30
5885fd13-1439-4e80-a498-61221d3aedcf	2026-12-26 14:38:50.873925+05:30	2026-12-26 14:39:01.893863+05:30	\N	3	d677a685-e49b-490c-8db7-f05fcd810f4a	ENR-2026-0054	b2305bdf-f8bc-4f6e-a438-a6b21b2de052	Karan Kadam	9860000054	learner.pune.54@demo.firstgear.test	\N	\N	\N	f	CAR_LEARNER	Car Learner Course	CAR	45	20	0	2	0	0	4	t	f	f	450.00	t	Magarpatta City Road, Hadapsar, Pune 411028	Hadapsar	\N	\N	f	{MON,WED,FRI}	06:30:00	08:30:00	t	MH12-LL-DEMO-203	2027-05-13	f	\N	\N	\N	\N	\N	ACTIVE	2026-12-26 14:38:50.842628+05:30
f788981b-b13d-45be-a6ee-4b92c56a8fbb	2026-12-26 14:38:50.561441+05:30	2026-12-26 14:39:01.9233+05:30	\N	3	f509a2e0-1168-4af6-aae8-605d0e31804f	ENR-2026-0053	b76ada6c-13be-41b7-a479-618ae5669367	Tanvi Deshmukh	9860000053	learner.pune.53@demo.firstgear.test	\N	\N	\N	f	CAR_LEARNER	Car Learner Course	CAR	45	20	0	2	0	0	4	t	f	f	450.00	t	Symbiosis Road, Viman Nagar, Pune 411014	Viman Nagar	\N	\N	f	{TUE,THU,SAT}	09:00:00	11:00:00	t	MH12-LL-DEMO-204	2027-05-14	f	\N	\N	\N	\N	\N	ACTIVE	2026-12-26 14:38:50.524833+05:30
8f895ef0-e67a-493e-9974-9161e2fb0115	2026-12-26 14:38:50.267364+05:30	2026-12-26 14:39:01.956009+05:30	\N	3	2760d8d4-0e7c-489b-9b25-1cba429cddb8	ENR-2026-0052	e114e8b0-a87f-4229-841d-f15c54b8d8ca	Tejas Salunkhe	9860000052	learner.pune.52@demo.firstgear.test	\N	\N	\N	f	CAR_LEARNER	Car Learner Course	CAR	45	20	0	2	0	0	4	t	f	f	450.00	t	Datta Mandir Road, Wakad, Pune 411057	Wakad	\N	\N	f	{MON,WED,FRI}	09:00:00	11:00:00	t	MH12-LL-DEMO-205	2027-05-15	f	\N	\N	\N	\N	\N	ACTIVE	2026-12-26 14:38:50.229339+05:30
\.


--
-- Data for Name: lesson_skill; Type: TABLE DATA; Schema: training; Owner: -
--

COPY training.lesson_skill (id, created_at, updated_at, created_by_email, version, lesson_note_id, lesson_id, lesson_on, learner_id, vehicle_type, skill_code, skill_name, rating) FROM stdin;
df86451b-4c9c-4dd8-9674-32061c3ed864	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	11a42767-5dc1-4b9c-9ad5-0ffa8e8f5e0f	32bf0a8c-bde0-493e-9475-732775c20d87	2026-12-26	4f9022cd-751f-41c4-a967-67a3ebc4dec8	CAR	CLUTCH_CONTROL	Clutch control	3
5841d930-920f-4cbb-92c8-a7b64c91a734	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	11a42767-5dc1-4b9c-9ad5-0ffa8e8f5e0f	32bf0a8c-bde0-493e-9475-732775c20d87	2026-12-26	4f9022cd-751f-41c4-a967-67a3ebc4dec8	CAR	BRAKE_CONTROL	Brake control	3
376ba224-65a9-43a1-b075-6b2eee9cebcd	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	e6d3f3eb-fdef-4256-af4d-dc71e00476fd	393801b3-637e-406a-9349-6b3b73ef619d	2026-12-26	5273cc8b-2658-4f8c-a7f3-ec80a1476866	CAR	CLUTCH_CONTROL	Clutch control	3
ec3b4bd2-f996-4c34-81ac-1bc1f4136766	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	e6d3f3eb-fdef-4256-af4d-dc71e00476fd	393801b3-637e-406a-9349-6b3b73ef619d	2026-12-26	5273cc8b-2658-4f8c-a7f3-ec80a1476866	CAR	BRAKE_CONTROL	Brake control	3
837e6f6f-355c-448b-8a52-eadd5714f6d4	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	b322ff19-6f7c-4f8b-95dc-da7a04f6b355	e4cc14b8-fee4-49b6-9011-e38f40d42c46	2026-12-26	dd6a5a71-7315-4437-9e56-dba6d9ef0639	CAR	CLUTCH_CONTROL	Clutch control	3
d7eca85e-bd15-4185-b043-d83f1b4763e7	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	b322ff19-6f7c-4f8b-95dc-da7a04f6b355	e4cc14b8-fee4-49b6-9011-e38f40d42c46	2026-12-26	dd6a5a71-7315-4437-9e56-dba6d9ef0639	CAR	BRAKE_CONTROL	Brake control	3
ec5404c8-ec64-470d-aa9b-019397137b8c	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	49d663e0-91e4-4dd7-b665-ced37093cc04	b61447d8-0d70-4b16-9117-87f88029493d	2026-12-26	c32189b3-8887-44f3-a66f-65ab68a79422	CAR	CLUTCH_CONTROL	Clutch control	3
239c4ea7-1430-44e3-9e52-f436b58d1e3f	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	49d663e0-91e4-4dd7-b665-ced37093cc04	b61447d8-0d70-4b16-9117-87f88029493d	2026-12-26	c32189b3-8887-44f3-a66f-65ab68a79422	CAR	BRAKE_CONTROL	Brake control	3
72477286-85e2-46e5-92d0-bc828eddb3c8	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	65e8ee5b-1f38-4763-8b53-a0f55a96bf75	2a901242-43db-4a82-a08c-520e3408cd61	2026-12-26	22321a97-db3c-4f4b-b900-662a97353116	CAR	CLUTCH_CONTROL	Clutch control	3
e7d07bcb-69a9-4f2a-a84c-7044578b2f8a	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	65e8ee5b-1f38-4763-8b53-a0f55a96bf75	2a901242-43db-4a82-a08c-520e3408cd61	2026-12-26	22321a97-db3c-4f4b-b900-662a97353116	CAR	BRAKE_CONTROL	Brake control	3
966467cb-798f-4343-a052-a0327a63604e	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	f61b8bdb-3e60-472f-8154-9aa34662c547	ecbdff86-c5ef-4489-ac33-c9280e849dbb	2026-12-26	97e46b81-7b94-4abc-9f42-efa8aae78e30	CAR	CLUTCH_CONTROL	Clutch control	3
f589fa9f-d333-4ccd-a027-891a94f8c62c	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	f61b8bdb-3e60-472f-8154-9aa34662c547	ecbdff86-c5ef-4489-ac33-c9280e849dbb	2026-12-26	97e46b81-7b94-4abc-9f42-efa8aae78e30	CAR	BRAKE_CONTROL	Brake control	3
20497d9f-f1b7-4d1b-8e22-60a19ac32e61	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	2e36ceb2-169b-4b09-a0df-a81fd31682d5	03c51110-3a5b-46e4-bbcf-13829f525bf3	2026-12-26	50f9c819-606d-4f8c-8614-631b8b808ec9	CAR	CLUTCH_CONTROL	Clutch control	3
3afccd37-57e8-4b1f-b449-833b5b62c1b9	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	2e36ceb2-169b-4b09-a0df-a81fd31682d5	03c51110-3a5b-46e4-bbcf-13829f525bf3	2026-12-26	50f9c819-606d-4f8c-8614-631b8b808ec9	CAR	BRAKE_CONTROL	Brake control	3
15194fb9-8551-4216-9c66-d8acef566fdb	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	e03c6e7b-bce2-405c-9715-f1baaf730eba	6999496f-3699-43d0-ab90-a4432aed44e6	2026-12-26	5984d517-ee21-4247-ade2-3c40d084880c	CAR	CLUTCH_CONTROL	Clutch control	3
2786dc72-6d8b-4f28-a11c-45543cfc74d6	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	e03c6e7b-bce2-405c-9715-f1baaf730eba	6999496f-3699-43d0-ab90-a4432aed44e6	2026-12-26	5984d517-ee21-4247-ade2-3c40d084880c	CAR	BRAKE_CONTROL	Brake control	3
f8d78a2e-49ef-47cd-bb07-874761fdd60b	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	8f5bc78b-cbc0-4d98-9f6a-97d39e4c523d	7919226b-2c1c-4f2f-a97e-c5adcf9206d6	2026-12-26	c1c031dc-1761-434e-b8bf-2d733ff64bc1	SCOOTER	BALANCE	Balance	3
52aa7e89-aab3-466e-b3e4-c56c9395f753	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	8f5bc78b-cbc0-4d98-9f6a-97d39e4c523d	7919226b-2c1c-4f2f-a97e-c5adcf9206d6	2026-12-26	c1c031dc-1761-434e-b8bf-2d733ff64bc1	SCOOTER	BRAKE_CONTROL	Brake control	3
365ece21-150d-4caa-b6d4-178e2528941b	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	057e6404-5806-48ca-946c-b0152343ef1f	f3277fb7-1b32-4006-81f2-f42ffe87a178	2026-12-26	d3423994-4904-424f-aeec-06b9c2e47414	SCOOTER	BALANCE	Balance	3
cc27c5a8-792c-4eba-94ea-bec87b82793e	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	057e6404-5806-48ca-946c-b0152343ef1f	f3277fb7-1b32-4006-81f2-f42ffe87a178	2026-12-26	d3423994-4904-424f-aeec-06b9c2e47414	SCOOTER	BRAKE_CONTROL	Brake control	3
c1cb816a-0262-40fe-8683-6a58ecc4a3e8	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	90b5e8ee-a668-4120-b540-e1111b0ef639	6bfbd9d2-fe89-4dee-a3e9-b66f2caa32a6	2026-12-26	b409f85a-e268-4ce2-ba4b-4306ce97304a	SCOOTER	BALANCE	Balance	3
18af00fb-8449-45ee-9e87-43a11a1e4a97	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	90b5e8ee-a668-4120-b540-e1111b0ef639	6bfbd9d2-fe89-4dee-a3e9-b66f2caa32a6	2026-12-26	b409f85a-e268-4ce2-ba4b-4306ce97304a	SCOOTER	BRAKE_CONTROL	Brake control	3
eea7551a-0842-4699-ada2-7ec0de5c2c11	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	916b544d-7059-4281-98c3-4c69238b33c9	ef58876e-da58-46dd-98a8-30fb65898cc9	2026-12-26	c31ddb77-15d4-46d9-9b50-e57fbf1a7e88	SCOOTER	BALANCE	Balance	3
b99a79da-3b48-4d23-9d56-99a1cb73f965	2026-12-26 14:26:29.722691+05:30	2026-12-26 14:26:29.722691+05:30	\N	0	916b544d-7059-4281-98c3-4c69238b33c9	ef58876e-da58-46dd-98a8-30fb65898cc9	2026-12-26	c31ddb77-15d4-46d9-9b50-e57fbf1a7e88	SCOOTER	BRAKE_CONTROL	Brake control	3
\.


--
-- Data for Name: mock_answer; Type: TABLE DATA; Schema: training; Owner: -
--

COPY training.mock_answer (id, created_at, updated_at, created_by_email, version, mock_test_id, question_no, question_id, question_text, picture_path, option_1, option_2, option_3, option_4, correct_option, explanation, chosen_option, is_correct) FROM stdin;
d442e2f3-e8ce-403e-8586-70d4e48a8002	2026-12-26 14:34:51.825392+05:30	2026-12-26 14:34:51.862227+05:30	test.learner@firstgear.local	1	e8b68307-9e80-4808-a501-181894b845cd	1	a540442d-bf70-4d9b-8610-c25eb974e413	At a steady red traffic light, where should you stop your vehicle?	\N	On top of the zebra crossing	Before the white stop line	Past the crossing to see better	Anywhere in the junction	2	Always stop before the stop line so pedestrians can cross safely.	1	f
80162be8-f6d7-4c9b-89b1-cc8602a82f2c	2026-12-26 14:34:51.825392+05:30	2026-12-26 14:34:51.862227+05:30	test.learner@firstgear.local	1	e8b68307-9e80-4808-a501-181894b845cd	2	a764090e-59bb-417e-b0f5-47880821a394	What does a red-bordered circular sign with a crossed-out U-turn arrow mean?	road-signs/no-u-turn.svg	U-turn compulsory	Roundabout ahead	No U-turn	Two-way traffic	3	Do not make a U-turn where this mandatory prohibition sign is posted.	2	f
409141e0-dce2-4756-ba3c-973d5cf644e9	2026-12-26 14:34:51.825392+05:30	2026-12-26 14:34:51.862227+05:30	test.learner@firstgear.local	1	e8b68307-9e80-4808-a501-181894b845cd	3	22768335-e10a-41ce-9ad2-bbe6de1df974	What does a blue rectangular sign with a bed and a red cross indicate?	road-signs/hospital.svg	Rest house ahead	Hotel ahead	Hospital ahead	First aid prohibited	3	Drive carefully and avoid honking near a hospital.	3	t
d62d3e87-8e40-4f16-ac34-37cee051b067	2026-12-26 14:34:51.825392+05:30	2026-12-26 14:34:51.862227+05:30	test.learner@firstgear.local	1	e8b68307-9e80-4808-a501-181894b845cd	4	394029c4-d4e3-4e51-9060-fbccab99c6f7	What does a red-bordered triangular sign with three curved arrows in a circle indicate?	road-signs/roundabout.svg	U-turn ahead	Roundabout ahead	Slippery road	Spiral flyover	2	Slow down and yield to traffic already inside the roundabout.	4	f
c844c378-875e-4565-bfa1-a1856fe416cd	2026-12-26 14:34:51.825392+05:30	2026-12-26 14:34:51.862227+05:30	test.learner@firstgear.local	1	e8b68307-9e80-4808-a501-181894b845cd	5	1adcf407-102d-4f01-85ff-22e51c3ded60	What does a continuous (solid) white or yellow line in the middle of the road mean?	\N	Overtake freely	Do not cross the line to overtake	Parking zone	Bus lane only	2	A solid centre line prohibits overtaking or lane changing across it.	1	f
feb54d99-494a-401f-a7b6-01e402043511	2026-12-26 14:34:51.825392+05:30	2026-12-26 14:34:51.862227+05:30	test.learner@firstgear.local	1	e8b68307-9e80-4808-a501-181894b845cd	6	ff1f3bdd-b5e8-488f-975e-1a30ce9530a1	How long is a Learner's Licence (LL) valid in India?	\N	1 month	3 months	6 months	1 year	3	An LL is valid for 6 months from the date of issue.	2	f
0f0648a2-c8f6-42c3-817e-91ea2f954d4b	2026-12-26 14:34:51.825392+05:30	2026-12-26 14:34:51.862227+05:30	test.learner@firstgear.local	1	e8b68307-9e80-4808-a501-181894b845cd	7	31eab3c4-fb15-470e-ad1f-f0563ad49b4e	What does a red-bordered triangular sign showing a person digging with a shovel mean?	road-signs/men-at-work.svg	Road construction / men at work ahead	Farm crossing	Archaeological site	Rest area ahead	1	Proceed cautiously and follow temporary lane markings or flaggers.	3	f
42c2ba63-fea3-4c7b-945a-49e0e9b9ab1b	2026-12-26 14:34:51.825392+05:30	2026-12-26 14:34:51.862227+05:30	test.learner@firstgear.local	1	e8b68307-9e80-4808-a501-181894b845cd	8	163b431b-2b85-47f1-905a-da96672b51de	What does a blue rectangular sign with a white "P" indicate?	road-signs/parking.svg	Petrol pump ahead	Parking allowed	Pedestrian zone	Police station	2	Blue rectangular signs are informatory signs.	4	f
c0358fcf-3dc9-4bca-a7d6-70bdaadbbfc7	2026-12-26 14:34:51.825392+05:30	2026-12-26 14:34:51.862227+05:30	test.learner@firstgear.local	1	e8b68307-9e80-4808-a501-181894b845cd	9	1bca29ee-1c87-4cf5-bc16-20108fe1ecec	What does an inverted red-bordered white triangle sign indicate?	road-signs/give-way.svg	Give way / yield to traffic on the main road	No entry	Two-way traffic ahead	School ahead	1	The inverted triangle is the mandatory Give Way sign.	1	t
1623510a-d029-4bbc-8c26-b20cb59756ad	2026-12-26 14:34:51.825392+05:30	2026-12-26 14:34:51.862227+05:30	test.learner@firstgear.local	1	e8b68307-9e80-4808-a501-181894b845cd	10	e3ea4c32-77fb-4418-b58d-3f4759b31939	What does a red-bordered triangular sign with a picket gate icon indicate?	road-signs/guarded-rail.svg	Park ahead	Guarded level crossing ahead	Toll plaza ahead	Road closed	2	Approach carefully and obey the crossing gates and signals.	2	t
c4cfa49e-5b47-492c-90f4-e0f6efad7cbc	2026-12-26 14:34:51.825392+05:30	2026-12-26 14:34:51.862227+05:30	test.learner@firstgear.local	1	e8b68307-9e80-4808-a501-181894b845cd	11	cfe00a70-c3ea-44ac-b5c5-dcde6a30dd85	What does a red-bordered circular sign with two cars side by side, one red, mean?	road-signs/no-overtaking.svg	Overtaking prohibited	Two-lane road	Parking for cars	Heavy vehicles prohibited	1	This sign forbids overtaking another motor vehicle.	3	f
f0cd8683-1623-4d3a-b60d-d1a6ee6a1c5d	2026-12-26 14:34:51.825392+05:30	2026-12-26 14:34:51.862634+05:30	test.learner@firstgear.local	1	e8b68307-9e80-4808-a501-181894b845cd	12	38afbc4d-d0f7-4607-a4cb-dc1d41815a5c	In India, which side of the road should you normally drive on?	road-signs/keep-left.svg	Left side	Right side	Centre of the road	Whichever side is empty	1	India follows left-hand traffic rules.	4	f
0dfca97f-8272-4a36-a85e-6f999bed823e	2026-12-26 14:34:51.825392+05:30	2026-12-26 14:34:51.862634+05:30	test.learner@firstgear.local	1	e8b68307-9e80-4808-a501-181894b845cd	13	191827f0-986e-4e67-bebe-17b1e1c6dbe3	What does a circular red-bordered sign showing "50" inside mean?	road-signs/speed-limit-50.svg	Minimum speed 50 km/h	Recommended speed 50 km/h	Maximum speed limit 50 km/h	Distance 50 km ahead	3	Red-bordered circular number signs set the maximum legal speed.	1	f
dab6c23f-0cb9-4cbf-b570-30ab0f83c220	2026-12-26 14:34:51.825392+05:30	2026-12-26 14:34:51.862634+05:30	test.learner@firstgear.local	1	e8b68307-9e80-4808-a501-181894b845cd	14	e215a0ae-9cc7-4637-8498-8c9c757db074	What does a red-bordered triangular sign showing a hump in the road indicate?	road-signs/speed-breaker.svg	Speed breaker / hump ahead	Tunnel ahead	Bridge ahead	Dip in road	1	Reduce speed smoothly before a speed breaker.	2	f
98f56a6d-bbfe-46a6-95bf-b9840297a744	2026-12-26 14:34:51.825392+05:30	2026-12-26 14:34:51.862634+05:30	test.learner@firstgear.local	1	e8b68307-9e80-4808-a501-181894b845cd	15	e00df173-03d6-4883-88a9-b700e7b91b1b	What does a red-bordered triangular sign showing a railway engine indicate?	road-signs/unguarded-rail.svg	Guarded railway crossing	Unguarded level crossing ahead	Metro station ahead	Tram stop	2	Stop before crossing, look both ways and listen carefully.	3	f
\.


--
-- Data for Name: mock_test; Type: TABLE DATA; Schema: training; Owner: -
--

COPY training.mock_test (id, created_at, updated_at, created_by_email, version, learner_id, learner_name, vehicle_type, status, started_at, expires_at, submitted_at, question_count, correct_count, score_percent, pass_percent, passed) FROM stdin;
e8b68307-9e80-4808-a501-181894b845cd	2026-12-26 14:34:51.821804+05:30	2026-12-26 14:34:51.865758+05:30	test.learner@firstgear.local	1	c1c031dc-1761-434e-b8bf-2d733ff64bc1	Aarohi Patil	SCOOTER	SUBMITTED	2026-12-26 14:34:51.818064+05:30	2026-12-26 14:49:51.818064+05:30	2026-12-26 14:34:51.859665+05:30	15	3	20	60	f
\.


--
-- Data for Name: progress_package_copy; Type: TABLE DATA; Schema: training; Owner: -
--

COPY training.progress_package_copy (id, created_at, updated_at, created_by_email, version, enrolment_id, learner_id, learner_name, learner_phone, learner_email, parent_email, parent_can_view, course_code, vehicle_type, includes_theory, includes_road_signs, simulator_sessions, status, activated_at) FROM stdin;
7898b70c-1df5-482f-948f-4121a4a8f166	2026-12-26 14:25:40.807084+05:30	2026-12-26 14:25:40.807084+05:30	\N	0	39d28575-6c93-4d87-aee0-c6ad3b02416a	c1c031dc-1761-434e-b8bf-2d733ff64bc1	Aarohi Patil	9860000000	test.learner@firstgear.local	parent.local.0@demo.firstgear.test	t	TWO_WHEELER	SCOOTER	f	t	0	ACTIVE	2026-12-26 14:25:40.469999+05:30
34da187e-d084-43f0-a83b-4b5cb7f23bb3	2026-12-26 14:25:41.468821+05:30	2026-12-26 14:25:41.468821+05:30	\N	0	d07fce93-b84b-477d-882a-faf4df0780af	d3423994-4904-424f-aeec-06b9c2e47414	Aditya Pawar	9860000001	learner.local.1@demo.firstgear.test	parent.local.1@demo.firstgear.test	f	TWO_WHEELER	SCOOTER	f	t	0	ACTIVE	2026-12-26 14:25:41.412877+05:30
3e82043a-5976-452a-ac6f-3af603ad235c	2026-12-26 14:25:41.943373+05:30	2026-12-26 14:25:41.943373+05:30	\N	0	7bfefb55-4c82-4236-aeaa-4ca1acec1dd3	97e46b81-7b94-4abc-9f42-efa8aae78e30	Aditi Sawant	9860000002	learner.local.2@demo.firstgear.test	parent.local.2@demo.firstgear.test	t	CAR_LEARNER	CAR	t	f	4	ACTIVE	2026-12-26 14:25:41.903634+05:30
e9eb1582-4231-494c-bb0b-16754985a1b1	2026-12-26 14:25:42.384625+05:30	2026-12-26 14:25:42.384625+05:30	\N	0	da4da793-6c99-4d0d-911c-df4a305c3e90	5984d517-ee21-4247-ade2-3c40d084880c	Ameya Bhosale	9860000003	learner.local.3@demo.firstgear.test	parent.local.3@demo.firstgear.test	f	CAR_LEARNER	CAR	t	f	4	ACTIVE	2026-12-26 14:25:42.356062+05:30
cb045668-500a-44b1-b961-eb3f46723362	2026-12-26 14:25:42.763624+05:30	2026-12-26 14:25:42.763624+05:30	\N	0	cb58e87f-04b3-43e9-a293-039b57fd97ca	5273cc8b-2658-4f8c-a7f3-ec80a1476866	Isha Jadhav	9860000004	learner.local.4@demo.firstgear.test	parent.local.4@demo.firstgear.test	t	CAR_LEARNER	CAR	t	f	4	ACTIVE	2026-12-26 14:25:42.726117+05:30
ea8d6844-ae76-4169-8191-f1fc929cbad5	2026-12-26 14:25:43.27258+05:30	2026-12-26 14:25:43.27258+05:30	\N	0	fd2c45a9-71e7-4db2-9267-a31b14720030	c32189b3-8887-44f3-a66f-65ab68a79422	Arjun Thorat	9860000005	learner.local.5@demo.firstgear.test	parent.local.5@demo.firstgear.test	f	CAR_LICENCE	CAR	t	f	4	ACTIVE	2026-12-26 14:25:43.235335+05:30
3ad7cfdf-f3a0-4d5f-872e-40a834a8c25f	2026-12-26 14:25:43.748959+05:30	2026-12-26 14:25:43.748959+05:30	\N	0	41b90c2a-a8bf-4bd6-9369-2ae1ef05060c	22321a97-db3c-4f4b-b900-662a97353116	Meera Shinde	9860000006	learner.local.6@demo.firstgear.test	parent.local.6@demo.firstgear.test	t	CAR_LICENCE	CAR	t	f	4	ACTIVE	2026-12-26 14:25:43.716071+05:30
8af07b67-d274-42d0-92f9-cf3095a6cf63	2026-12-26 14:25:44.215373+05:30	2026-12-26 14:25:44.215373+05:30	\N	0	02b271b2-268a-4ab5-8999-3796c6b201cb	50f9c819-606d-4f8c-8614-631b8b808ec9	Dev Naik	9860000007	learner.local.7@demo.firstgear.test	parent.local.7@demo.firstgear.test	f	CAR_LICENCE	CAR	t	f	4	ACTIVE	2026-12-26 14:25:44.182592+05:30
dc00c336-bdf8-46e9-94f0-4514239adc9b	2026-12-26 14:25:44.597932+05:30	2026-12-26 14:25:44.597932+05:30	\N	0	56af2e05-8883-4551-aba1-94d38dc94022	4f9022cd-751f-41c4-a967-67a3ebc4dec8	Pooja Rane	9860000008	learner.local.8@demo.firstgear.test	parent.local.8@demo.firstgear.test	t	CAR_LICENCE	CAR	t	f	4	ACTIVE	2026-12-26 14:25:44.560799+05:30
7cbdbea8-1b63-4705-8be2-0dcc03fd0385	2026-12-26 14:25:44.946072+05:30	2026-12-26 14:25:44.946072+05:30	\N	0	3606f0d2-427e-43c7-95a4-ce4b41448e7a	dd6a5a71-7315-4437-9e56-dba6d9ef0639	Karan Chavan	9860000009	learner.local.9@demo.firstgear.test	parent.local.9@demo.firstgear.test	f	REFRESHER	CAR	f	f	0	ACTIVE	2026-12-26 14:25:44.914119+05:30
5fc4bdb5-00b5-4642-b75c-6210e62d96c1	2026-12-26 14:25:45.27678+05:30	2026-12-26 14:25:45.27678+05:30	\N	0	46c3ee70-5ac4-47b1-8c93-5a8d937fe1fc	b409f85a-e268-4ce2-ba4b-4306ce97304a	Rhea More	9860000010	learner.local.10@demo.firstgear.test	parent.local.10@demo.firstgear.test	t	TWO_WHEELER	SCOOTER	f	t	0	ACTIVE	2026-12-26 14:25:45.247382+05:30
0783b7bb-45c8-4dd8-9783-1b1d1c1e11d8	2026-12-26 14:25:45.595213+05:30	2026-12-26 14:25:45.595213+05:30	\N	0	bf7357d4-ab1f-419a-b6f1-332071aca1ff	c31ddb77-15d4-46d9-9b50-e57fbf1a7e88	Nikhil Kulkarni	9860000011	learner.local.11@demo.firstgear.test	parent.local.11@demo.firstgear.test	f	TWO_WHEELER	SCOOTER	f	t	0	ACTIVE	2026-12-26 14:25:45.566539+05:30
f19ca60f-f2ea-4167-b89d-61e710ce424b	2026-12-26 14:35:39.015466+05:30	2026-12-26 14:35:39.015466+05:30	\N	0	843c6daa-b10a-41b3-b4c1-c355ad4fa0fa	5da934d3-dc08-4791-98e3-247822471643	Pranav Gaikwad	9860000013	learner.local.13@demo.firstgear.test	\N	f	CAR_LEARNER	CAR	t	f	4	ACTIVE	2026-12-26 14:35:38.987295+05:30
cfcde7d0-d282-43da-8648-193d0a92fdc3	2026-12-26 14:35:39.077365+05:30	2026-12-26 14:35:39.077365+05:30	\N	0	f0733e95-032d-4d83-bcea-f0a5a58df08d	da671fe5-d37f-4786-a09a-b5b777ee5686	Sneha Deshmukh	9860000014	learner.local.14@demo.firstgear.test	\N	f	CAR_LEARNER	CAR	t	f	4	ACTIVE	2026-12-26 14:35:39.047408+05:30
8e2f6ebd-ce4b-463d-801e-47c419015c5d	2026-12-26 14:35:39.140602+05:30	2026-12-26 14:35:39.140602+05:30	\N	0	26b71836-c48a-4bed-9fd5-30c3c4d8b398	6b8b9a0d-9785-4981-9c74-da7b79e8676a	Rohan Apte	9860000015	learner.local.15@demo.firstgear.test	\N	f	CAR_LICENCE	CAR	t	f	4	ACTIVE	2026-12-26 14:35:39.11776+05:30
481e1f96-5185-4295-9c00-8b439b5a2d0d	2026-12-26 14:35:39.207052+05:30	2026-12-26 14:35:39.207052+05:30	\N	0	685a6fdc-8141-4586-a897-5b1e04624696	739ee8b4-8a03-47ce-8128-a82123db8d9b	Vaishnavi Kadam	9860000016	learner.local.16@demo.firstgear.test	\N	f	CAR_LICENCE	CAR	t	f	4	ACTIVE	2026-12-26 14:35:39.188389+05:30
cee4a81c-5ca2-4de3-8250-c70c47ea5081	2026-12-26 14:35:39.279443+05:30	2026-12-26 14:35:39.279443+05:30	\N	0	9c0c365c-0768-4d9b-8557-13fc1335aac5	eb01a985-386c-43ce-8179-9a4373887d89	Sahil Joshi	9860000017	learner.local.17@demo.firstgear.test	\N	f	CAR_LICENCE	CAR	t	f	4	ACTIVE	2026-12-26 14:35:39.2539+05:30
bdccd8ac-9d5b-4e67-bcbb-de487b31a215	2026-12-26 14:35:39.336153+05:30	2026-12-26 14:35:39.336153+05:30	\N	0	6c70e9cb-13b1-4290-afd2-ff54159f5860	a0b1c28e-55fb-4f80-a14a-a0c8cfed8cdf	Gauri Kale	9860000018	learner.local.18@demo.firstgear.test	\N	f	CAR_LICENCE	CAR	t	f	4	ACTIVE	2026-12-26 14:35:39.304031+05:30
e7f57cc1-a2ec-4441-99c6-4d18341b5df4	2026-12-26 14:35:39.381577+05:30	2026-12-26 14:35:39.381577+05:30	\N	0	0508b4f6-79f2-4279-81ba-2998e539b373	ecf3166f-aef0-4d02-bcf9-04a610b1f0bf	Siddharth Salunkhe	9860000019	learner.local.19@demo.firstgear.test	\N	f	REFRESHER	CAR	f	f	0	ACTIVE	2026-12-26 14:35:39.367107+05:30
3f3912a8-5d5d-4287-a5bf-f30b93c9d09d	2026-12-26 14:35:39.45676+05:30	2026-12-26 14:35:39.45676+05:30	\N	0	d5b5ef7a-e83b-42a0-8e6c-646604d8106a	b68e3c67-869d-411f-a28b-5909ce60fff4	Aarohi Patil	9860000020	learner.local.20@demo.firstgear.test	\N	f	TWO_WHEELER	SCOOTER	f	t	0	ACTIVE	2026-12-26 14:35:39.429488+05:30
3671252c-4174-458d-b505-01b15a76f871	2026-12-26 14:37:48.783368+05:30	2026-12-26 14:37:48.783368+05:30	\N	0	e8ffa24f-7a21-4d11-a9d0-3efb0803f039	ca060d8b-bb20-4ab9-a727-a51cd7d7bf29	Pooja Kadam	9860000025	learner.pune.25@demo.firstgear.test	\N	f	CAR_LICENCE	CAR	t	f	4	ACTIVE	2026-12-26 14:37:48.755743+05:30
5d70ebc5-97b7-462b-8cde-630bac671441	2026-12-26 14:37:49.163308+05:30	2026-12-26 14:37:49.163308+05:30	\N	0	d7d9187c-a7b2-4275-bbd1-1595294d64ce	68d1665c-b287-4a8a-a754-f66553372def	Yash More	9860000026	learner.pune.26@demo.firstgear.test	\N	f	CAR_LICENCE	CAR	t	f	4	ACTIVE	2026-12-26 14:37:49.138888+05:30
0993d6e9-d5c4-4d8f-8069-d6bae6bf3164	2026-12-26 14:37:49.588537+05:30	2026-12-26 14:37:49.588537+05:30	\N	0	d29af2b4-13cc-4fa4-90b8-fc320a0a4a95	66d76045-d92a-4100-865c-07b5e03304be	Sahil More	9860000027	learner.pune.27@demo.firstgear.test	\N	f	CAR_LICENCE	CAR	t	f	4	ACTIVE	2026-12-26 14:37:49.56148+05:30
c344d19c-bd84-4093-b4df-ba618624567e	2026-12-26 14:37:49.876076+05:30	2026-12-26 14:37:49.876076+05:30	\N	0	244e0a82-a663-4f45-ac53-b77643ff8187	bce39c75-ba31-4f2d-8f7e-b6fae8bd4b3c	Sahil Kulkarni	9860000028	learner.pune.28@demo.firstgear.test	\N	f	CAR_LICENCE	CAR	t	f	4	ACTIVE	2026-12-26 14:37:49.847267+05:30
907a970d-ad4c-430e-8d5f-8a7ac09dba6c	2026-12-26 14:37:50.104594+05:30	2026-12-26 14:37:50.104594+05:30	\N	0	abaf555e-d364-4e6a-ae72-de877b42e626	caac6568-38c7-4b32-9715-53dbbc282e51	Saanvi Gaikwad	9860000029	learner.pune.29@demo.firstgear.test	\N	f	REFRESHER	CAR	f	f	0	ACTIVE	2026-12-26 14:37:50.071624+05:30
78e25360-f73f-4030-987f-f22ec664569f	2026-12-26 14:37:50.367371+05:30	2026-12-26 14:37:50.367371+05:30	\N	0	07750562-16ee-4b7d-bc66-fcef6719e45f	9ae016f4-4538-48c2-8a04-3e34bfcc2856	Pranav Chavan	9860000030	learner.pune.30@demo.firstgear.test	\N	f	TWO_WHEELER	SCOOTER	f	t	0	ACTIVE	2026-12-26 14:37:50.337749+05:30
a7493567-2b5c-4dcd-a51b-945eb48a24ed	2026-12-26 14:37:50.714215+05:30	2026-12-26 14:37:50.714215+05:30	\N	0	1f826619-e4f5-4835-b0c1-055781377c0d	ed0645ca-59be-4883-8c9c-5bff41bf3e15	Ananya Rane	9860000031	learner.pune.31@demo.firstgear.test	\N	f	TWO_WHEELER	SCOOTER	f	t	0	ACTIVE	2026-12-26 14:37:50.69388+05:30
71bf71c5-2d5b-4dbd-a2bd-4e8d7c3859a5	2026-12-26 14:37:51.021621+05:30	2026-12-26 14:37:51.021621+05:30	\N	0	34d2426a-6a78-406e-a7f2-20633bd0b13b	19bc9c59-bb06-4554-9fd8-3239d1b060ec	Tejas Bhosale	9860000032	learner.pune.32@demo.firstgear.test	\N	f	CAR_LEARNER	CAR	t	f	4	ACTIVE	2026-12-26 14:37:50.996762+05:30
511ad423-78c7-4830-8a52-6ded07bcef36	2026-12-26 14:37:51.133082+05:30	2026-12-26 14:37:51.133082+05:30	\N	0	e7e3a426-3042-463b-921d-226bb07a36d8	a27071b1-9699-4879-ac1a-d288f820800f	Shruti Sawant	9860000033	learner.pune.33@demo.firstgear.test	\N	f	CAR_LEARNER	CAR	t	f	4	ACTIVE	2026-12-26 14:37:51.10942+05:30
6161b0ac-7869-441e-b119-8065f25b6841	2026-12-26 14:37:51.286589+05:30	2026-12-26 14:37:51.286589+05:30	\N	0	46ba731c-7153-46fb-94b4-355622b59d57	661272ce-16a8-4d27-b6d6-e1b5a8b06b7b	Nandini Rane	9860000034	learner.pune.34@demo.firstgear.test	\N	f	CAR_LEARNER	CAR	t	f	4	ACTIVE	2026-12-26 14:37:51.249772+05:30
f6b7a444-23fb-437a-9c02-de13b3a3a612	2026-12-26 14:37:51.418116+05:30	2026-12-26 14:37:51.418116+05:30	\N	0	df551a8e-c83d-4e9a-8d4d-2ea0dea1e546	027805bf-ed9e-41e0-8895-0931412e2d2c	Akshay Joshi	9860000035	learner.pune.35@demo.firstgear.test	\N	f	CAR_LICENCE	CAR	t	f	4	ACTIVE	2026-12-26 14:37:51.384321+05:30
5abe6fd6-b08c-4b54-9362-5e577e4f88e1	2026-12-26 14:37:51.524483+05:30	2026-12-26 14:37:51.524483+05:30	\N	0	da62e760-7603-48d2-b420-79f061624a96	65f1b5d3-77ba-4063-a41a-7b3bf5902a4b	Nandini More	9860000036	learner.pune.36@demo.firstgear.test	\N	f	CAR_LICENCE	CAR	t	f	4	ACTIVE	2026-12-26 14:37:51.496415+05:30
6b45637b-0c4a-47c4-b94b-d33dab056d74	2026-12-26 14:37:51.652904+05:30	2026-12-26 14:37:51.652904+05:30	\N	0	ec8cbb8d-694d-4f86-b718-3e4f31358659	00e36a75-7faa-409c-9ec1-270873b80cc8	Aarav Kadam	9860000037	learner.pune.37@demo.firstgear.test	\N	f	CAR_LICENCE	CAR	t	f	4	ACTIVE	2026-12-26 14:37:51.627884+05:30
39e0175f-fa6b-49f1-a8e1-125fb67e8ad1	2026-12-26 14:37:51.80346+05:30	2026-12-26 14:37:51.80346+05:30	\N	0	0f2f543d-88b9-49bf-a7a6-be6f5eae6d94	d6c6c5e7-e5e0-4aa6-bdbc-d9c6ce8d06b6	Pooja Pawar	9860000038	learner.pune.38@demo.firstgear.test	\N	f	CAR_LICENCE	CAR	t	f	4	ACTIVE	2026-12-26 14:37:51.768231+05:30
56b95021-3e21-41e3-9f07-f361e8c81da0	2026-12-26 14:37:52.008396+05:30	2026-12-26 14:37:52.008396+05:30	\N	0	7317ef65-6051-407d-8d2d-a5f0bd29bc76	8bed5975-9db8-419d-af17-e6f29767721e	Sakshi Kulkarni	9860000039	learner.pune.39@demo.firstgear.test	\N	f	REFRESHER	CAR	f	f	0	ACTIVE	2026-12-26 14:37:51.981118+05:30
aaa67ff6-9e26-4c33-9169-b3bac2bbf960	2026-12-26 14:37:52.137445+05:30	2026-12-26 14:37:52.137445+05:30	\N	0	4e6f5630-b423-487b-ae4f-0c4bac70df23	3784f7f8-5cb2-4d74-940b-f9768e5e7172	Atharva Sawant	9860000040	learner.pune.40@demo.firstgear.test	\N	f	TWO_WHEELER	SCOOTER	f	t	0	ACTIVE	2026-12-26 14:37:52.108133+05:30
5a57f7f8-882a-4aec-a0da-511ccbcb08ab	2026-12-26 14:37:52.324864+05:30	2026-12-26 14:37:52.324864+05:30	\N	0	5bc4b03f-4f4a-4f5e-a3ee-62a3042463b6	082a4b00-7318-4626-b0dc-02cd8dfb2afd	Karan Sawant	9860000041	learner.pune.41@demo.firstgear.test	\N	f	TWO_WHEELER	SCOOTER	f	t	0	ACTIVE	2026-12-26 14:37:52.293864+05:30
61e49b0d-728f-496b-8e44-4f2da45b5360	2026-12-26 14:37:53.023267+05:30	2026-12-26 14:37:53.023267+05:30	\N	0	6303adf4-8b8c-4bcf-a990-27fffaece477	1d9350b8-1736-43c6-9c4c-8c46c9929adc	Pranav Kale	9860000046	learner.pune.46@demo.firstgear.test	\N	f	CAR_LICENCE	CAR	t	f	4	ACTIVE	2026-12-26 14:37:52.998749+05:30
59249ce7-df80-447b-9585-8d06497226ba	2026-12-26 14:38:50.87056+05:30	2026-12-26 14:38:50.87056+05:30	\N	0	d677a685-e49b-490c-8db7-f05fcd810f4a	b2305bdf-f8bc-4f6e-a438-a6b21b2de052	Karan Kadam	9860000054	learner.pune.54@demo.firstgear.test	\N	f	CAR_LEARNER	CAR	t	f	4	ACTIVE	2026-12-26 14:38:50.842628+05:30
001be37a-0076-40fe-9dd5-7c306fa37580	2026-12-26 14:37:52.433712+05:30	2026-12-26 14:37:52.433712+05:30	\N	0	fd5eac84-e72d-44f5-b84e-4e56c1e81b98	11f7d9c8-44ee-45fd-8a36-a566266865dd	Yash Sawant	9860000042	learner.pune.42@demo.firstgear.test	\N	f	CAR_LEARNER	CAR	t	f	4	ACTIVE	2026-12-26 14:37:52.411592+05:30
87cb42fc-2a03-4e25-88cc-af6de08c490d	2026-12-26 14:37:53.177708+05:30	2026-12-26 14:37:53.177708+05:30	\N	0	9febe144-fd43-4c37-b5b5-3480947a4808	f5a8d68e-3a70-44e5-85a9-d9eddef4c85a	Ananya Gaikwad	9860000047	learner.pune.47@demo.firstgear.test	\N	f	CAR_LICENCE	CAR	t	f	4	ACTIVE	2026-12-26 14:37:53.152921+05:30
4260174d-982c-4c86-a77c-17541357d1ad	2026-12-26 14:37:52.5505+05:30	2026-12-26 14:37:52.5505+05:30	\N	0	4dab93cb-9a76-4cb1-a526-3d526d64955e	425f1751-a1d1-4134-a6d1-6f6009f17766	Diya Kale	9860000043	learner.pune.43@demo.firstgear.test	\N	f	CAR_LEARNER	CAR	t	f	4	ACTIVE	2026-12-26 14:37:52.530762+05:30
e5507cfc-9162-4746-a044-168e5101630c	2026-12-26 14:37:53.313713+05:30	2026-12-26 14:37:53.313713+05:30	\N	0	957a2031-eb10-49b6-bbb6-b69aab94976a	94124aa8-8a77-4307-ac76-2037f91acca4	Yash Gokhale	9860000048	learner.pune.48@demo.firstgear.test	\N	f	CAR_LICENCE	CAR	t	f	4	ACTIVE	2026-12-26 14:37:53.2907+05:30
ccea8559-b62c-4a48-b2cf-d939b5079bef	2026-12-26 14:38:50.261805+05:30	2026-12-26 14:38:50.261805+05:30	\N	0	2760d8d4-0e7c-489b-9b25-1cba429cddb8	e114e8b0-a87f-4229-841d-f15c54b8d8ca	Tejas Salunkhe	9860000052	learner.pune.52@demo.firstgear.test	\N	f	CAR_LEARNER	CAR	t	f	4	ACTIVE	2026-12-26 14:38:50.229339+05:30
b93051c8-1c73-4e2c-a653-0fbd05fc6386	2026-12-26 14:38:52.024159+05:30	2026-12-26 14:38:52.024159+05:30	\N	0	6b8d2f22-fd01-4740-96d3-fbb196aac69b	fb737881-6ede-4096-a010-16a2b4a2d9b7	Aditi More	9860000057	learner.pune.57@demo.firstgear.test	\N	f	CAR_LICENCE	CAR	t	f	4	ACTIVE	2026-12-26 14:38:51.99594+05:30
67877510-40fa-4d63-94f1-61b4298e826c	2026-12-26 14:37:52.711093+05:30	2026-12-26 14:37:52.711093+05:30	\N	0	822fd3d7-c79b-4b7d-ae90-a69e9f9fe60d	ec5a2f1a-c4e2-4c52-b495-b39198bb1c1e	Pooja Patil	9860000044	learner.pune.44@demo.firstgear.test	\N	f	CAR_LEARNER	CAR	t	f	4	ACTIVE	2026-12-26 14:37:52.684161+05:30
7eedf7d3-b8bd-4ca4-84b6-434ab33c323a	2026-12-26 14:38:50.558914+05:30	2026-12-26 14:38:50.558914+05:30	\N	0	f509a2e0-1168-4af6-aae8-605d0e31804f	b76ada6c-13be-41b7-a479-618ae5669367	Tanvi Deshmukh	9860000053	learner.pune.53@demo.firstgear.test	\N	f	CAR_LEARNER	CAR	t	f	4	ACTIVE	2026-12-26 14:38:50.524833+05:30
1b4bdd7b-3c78-44cd-a508-e28c2041a3ee	2026-12-26 14:37:52.879089+05:30	2026-12-26 14:37:52.879089+05:30	\N	0	7f8e8d3e-67bc-47fb-ac6d-22b70bf514e5	fe801d30-ddb5-45e0-a748-2445a92496dc	Sakshi Patil	9860000045	learner.pune.45@demo.firstgear.test	\N	f	CAR_LICENCE	CAR	t	f	4	ACTIVE	2026-12-26 14:37:52.849905+05:30
270e5297-405d-4f45-9590-ffdee1c379fd	2026-12-26 14:38:49.619762+05:30	2026-12-26 14:38:49.619762+05:30	\N	0	dc6af84a-34d7-4d29-b908-e9643803336b	9a07d8fe-c563-4c9b-995c-9ee12e7dc091	Varun Naik	9860000050	learner.pune.50@demo.firstgear.test	\N	f	TWO_WHEELER	SCOOTER	f	t	0	ACTIVE	2026-12-26 14:38:49.591857+05:30
d20e19b9-8303-44fa-b81e-a8015a234a2b	2026-12-26 14:38:51.256874+05:30	2026-12-26 14:38:51.256874+05:30	\N	0	9d8ff6a1-738c-4e08-93fd-f8884a887a40	8458e74b-b00c-48a5-99e1-c499b4f44837	Saanvi Thorat	9860000055	learner.pune.55@demo.firstgear.test	\N	f	CAR_LICENCE	CAR	t	f	4	ACTIVE	2026-12-26 14:38:51.229338+05:30
67823bac-3395-40e1-b6ed-24e3abe8e019	2026-12-26 14:38:49.24425+05:30	2026-12-26 14:38:49.24425+05:30	\N	0	7b2acd3e-1ba3-455e-b1a7-32e3541c5094	40284968-4e4a-4648-bef9-f23f0f360234	Sneha Kale	9860000049	learner.pune.49@demo.firstgear.test	\N	f	REFRESHER	CAR	f	f	0	ACTIVE	2026-12-26 14:38:49.212492+05:30
ffe44918-eeb6-4048-a53f-ca0b18917462	2026-12-26 14:38:49.93605+05:30	2026-12-26 14:38:49.93605+05:30	\N	0	0864c3c6-2849-41c4-be65-26ec21895582	99882b7d-0b1c-4238-b302-772ef279ab85	Kavya Bhosale	9860000051	learner.pune.51@demo.firstgear.test	\N	f	TWO_WHEELER	SCOOTER	f	t	0	ACTIVE	2026-12-26 14:38:49.911863+05:30
6580f8c2-74bc-4b6f-b601-7443ccf321d1	2026-12-26 14:38:51.669546+05:30	2026-12-26 14:38:51.669546+05:30	\N	0	cd5973ab-d32e-48e4-86a8-f49eac81500f	eae1e5b5-04a9-4e46-853b-e707a9c7243c	Aniket Deshmukh	9860000056	learner.pune.56@demo.firstgear.test	\N	f	CAR_LICENCE	CAR	t	f	4	ACTIVE	2026-12-26 14:38:51.648624+05:30
\.


--
-- Data for Name: question; Type: TABLE DATA; Schema: training; Owner: -
--

COPY training.question (id, created_at, updated_at, created_by_email, version, code, vehicle_type, topic, question_text, picture_path, option_1, option_2, option_3, option_4, correct_option, explanation, active) FROM stdin;
cd11665c-216e-44e5-898b-06ceafb90aa8	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	RS-01	ANY	ROAD_SIGN	What does an octagonal red sign reading "STOP" mean?	road-signs/stop.svg	Slow down and proceed if clear	Come to a complete stop before the stop line and yield	Sound horn and continue	Parking is prohibited	2	STOP is a mandatory sign requiring a full halt before the stop line.	t
1bca29ee-1c87-4cf5-bc16-20108fe1ecec	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	RS-02	ANY	ROAD_SIGN	What does an inverted red-bordered white triangle sign indicate?	road-signs/give-way.svg	Give way / yield to traffic on the main road	No entry	Two-way traffic ahead	School ahead	1	The inverted triangle is the mandatory Give Way sign.	t
77e157fe-db03-448f-8278-30335e30fa01	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	RS-03	ANY	ROAD_SIGN	What does a round red sign with a solid white horizontal bar mean?	road-signs/no-entry.svg	Speed limit ends	No parking	No entry	One-way road	3	This mandatory sign strictly prohibits entry of all vehicles.	t
2fd29808-4830-4f87-b6b8-7db06de06e2f	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	RS-04	ANY	ROAD_SIGN	What does a circular sign with a red border and a crossed-out black horn indicate?	road-signs/no-horn.svg	Horn compulsory	No horn / silent zone	Danger ahead	Railway crossing	2	Silent zones near hospitals and schools prohibit blowing the horn.	t
191827f0-986e-4e67-bebe-17b1e1c6dbe3	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	RS-05	ANY	ROAD_SIGN	What does a circular red-bordered sign showing "50" inside mean?	road-signs/speed-limit-50.svg	Minimum speed 50 km/h	Recommended speed 50 km/h	Maximum speed limit 50 km/h	Distance 50 km ahead	3	Red-bordered circular number signs set the maximum legal speed.	t
04f6bf1e-bdca-4839-bd79-83b3a99776b1	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	RS-06	ANY	ROAD_SIGN	What does a circular red-bordered sign with a blue background and one red diagonal slash mean?	road-signs/no-parking.svg	No parking	No stopping or standing	Parking allowed for 15 minutes	Compulsory left turn	1	A single diagonal red slash over blue indicates No Parking.	t
a57447bc-93a0-4237-aafe-b971cb58f4b6	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	RS-07	ANY	ROAD_SIGN	What does a circular red-bordered sign with a blue background and a red X (cross) mean?	road-signs/no-stopping.svg	No parking only	No stopping or standing	Pedestrian crossing	Hospital ahead	2	A red X prohibits even brief stopping or standing.	t
6204c668-faa3-47b8-9c53-80c8c4d9826f	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	RS-08	ANY	ROAD_SIGN	What does a red-bordered circular sign with a crossed-out left-turn arrow mean?	road-signs/no-left-turn.svg	Compulsory left turn	No left turn	Left curve ahead	One-way left	2	A diagonal bar crossing the left arrow prohibits turning left.	t
a764090e-59bb-417e-b0f5-47880821a394	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	RS-09	ANY	ROAD_SIGN	What does a red-bordered circular sign with a crossed-out U-turn arrow mean?	road-signs/no-u-turn.svg	U-turn compulsory	Roundabout ahead	No U-turn	Two-way traffic	3	Do not make a U-turn where this mandatory prohibition sign is posted.	t
cfe00a70-c3ea-44ac-b5c5-dcde6a30dd85	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	RS-10	ANY	ROAD_SIGN	What does a red-bordered circular sign with two cars side by side, one red, mean?	road-signs/no-overtaking.svg	Overtaking prohibited	Two-lane road	Parking for cars	Heavy vehicles prohibited	1	This sign forbids overtaking another motor vehicle.	t
c9b68d8c-ae5d-48c4-8080-75158c27b92a	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	RS-11	ANY	ROAD_SIGN	What does a blue circular sign with a white straight arrow pointing ahead mean?	road-signs/straight-ahead.svg	No entry	Compulsory ahead only	Informatory highway sign	Steep ascent ahead	2	Blue circles with white arrows are mandatory directional signs.	t
5b5925d7-bc79-4c88-ba4e-2effc556e32b	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	RS-12	ANY	ROAD_SIGN	What does a red-bordered triangular sign showing children running indicate?	road-signs/school-ahead.svg	Playground only	Pedestrian prohibited	School ahead — slow down and watch out	Cyclists only	3	Red-bordered triangular signs are cautionary warnings.	t
18683fb4-b6b8-4ed6-a391-9e4dc898fd6f	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	RS-13	ANY	ROAD_SIGN	What does a red-bordered triangular sign showing a walking person on stripes indicate?	road-signs/pedestrian-crossing.svg	No pedestrians allowed	Pedestrian crossing ahead	Footpath ends	Men at work	2	Slow down and be ready to stop for pedestrians crossing ahead.	t
e215a0ae-9cc7-4637-8498-8c9c757db074	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	RS-14	ANY	ROAD_SIGN	What does a red-bordered triangular sign showing a hump in the road indicate?	road-signs/speed-breaker.svg	Speed breaker / hump ahead	Tunnel ahead	Bridge ahead	Dip in road	1	Reduce speed smoothly before a speed breaker.	t
e00df173-03d6-4883-88a9-b700e7b91b1b	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	RS-15	ANY	ROAD_SIGN	What does a red-bordered triangular sign showing a railway engine indicate?	road-signs/unguarded-rail.svg	Guarded railway crossing	Unguarded level crossing ahead	Metro station ahead	Tram stop	2	Stop before crossing, look both ways and listen carefully.	t
e3ea4c32-77fb-4418-b58d-3f4759b31939	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	RS-16	ANY	ROAD_SIGN	What does a red-bordered triangular sign with a picket gate icon indicate?	road-signs/guarded-rail.svg	Park ahead	Guarded level crossing ahead	Toll plaza ahead	Road closed	2	Approach carefully and obey the crossing gates and signals.	t
454cbaea-216e-40e5-ae37-77eb6360e822	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	RS-17	ANY	ROAD_SIGN	What does a red-bordered triangular sign showing a road narrowing ahead indicate?	road-signs/narrow-road.svg	Narrow road ahead	Dual carriageway starts	Roundabout ahead	One-way ends	1	Be prepared to yield or slow down as lanes narrow.	t
394029c4-d4e3-4e51-9060-fbccab99c6f7	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	RS-18	ANY	ROAD_SIGN	What does a red-bordered triangular sign with three curved arrows in a circle indicate?	road-signs/roundabout.svg	U-turn ahead	Roundabout ahead	Slippery road	Spiral flyover	2	Slow down and yield to traffic already inside the roundabout.	t
034a4272-7d63-40b5-a30e-e6c7aae067d2	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	RS-19	ANY	ROAD_SIGN	What does a red-bordered triangular sign showing a car with wavy skid marks mean?	road-signs/slippery-road.svg	Rough road	Slippery road ahead	Loose gravel only	Racing track	2	Avoid sudden braking or sharp steering on slippery surfaces.	t
31eab3c4-fb15-470e-ad1f-f0563ad49b4e	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	RS-20	ANY	ROAD_SIGN	What does a red-bordered triangular sign showing a person digging with a shovel mean?	road-signs/men-at-work.svg	Road construction / men at work ahead	Farm crossing	Archaeological site	Rest area ahead	1	Proceed cautiously and follow temporary lane markings or flaggers.	t
163b431b-2b85-47f1-905a-da96672b51de	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	RS-21	ANY	ROAD_SIGN	What does a blue rectangular sign with a white "P" indicate?	road-signs/parking.svg	Petrol pump ahead	Parking allowed	Pedestrian zone	Police station	2	Blue rectangular signs are informatory signs.	t
22768335-e10a-41ce-9ad2-bbe6de1df974	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	RS-22	ANY	ROAD_SIGN	What does a blue rectangular sign with a bed and a red cross indicate?	road-signs/hospital.svg	Rest house ahead	Hotel ahead	Hospital ahead	First aid prohibited	3	Drive carefully and avoid honking near a hospital.	t
38afbc4d-d0f7-4607-a4cb-dc1d41815a5c	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	TR-01	ANY	TRAFFIC_RULE	In India, which side of the road should you normally drive on?	road-signs/keep-left.svg	Left side	Right side	Centre of the road	Whichever side is empty	1	India follows left-hand traffic rules.	t
b65bd162-d0b7-4ceb-bdcb-0b7bd94190dd	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	TR-02	ANY	TRAFFIC_RULE	On a two-lane road, from which side must you overtake another moving vehicle?	\N	Always from the left	From the right side	On the shoulder	Either side without signalling	2	Normally overtake from the right after ensuring the road ahead is clear.	t
186c84d0-be15-4461-b48f-404f0c793aaa	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	TR-03	ANY	TRAFFIC_RULE	What does a flashing amber (yellow) traffic signal mean?	\N	Stop and do not move	Speed up to clear the junction	Slow down and proceed with caution	Turn right only	3	Flashing amber warns drivers to slow down and check for cross traffic.	t
802acc31-fbf4-48f4-a802-343e15d7f24e	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	TR-04	ANY	TRAFFIC_RULE	When approaching a roundabout, who has the right of way?	\N	Vehicles entering from the left	Vehicles already inside the roundabout (from your right)	Larger vehicles	Honking vehicles	2	Give way to traffic already circulating on the roundabout.	t
1adcf407-102d-4f01-85ff-22e51c3ded60	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	TR-05	ANY	TRAFFIC_RULE	What does a continuous (solid) white or yellow line in the middle of the road mean?	\N	Overtake freely	Do not cross the line to overtake	Parking zone	Bus lane only	2	A solid centre line prohibits overtaking or lane changing across it.	t
97298d3b-2012-46cc-b02d-498fe80c5894	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	TR-06	ANY	TRAFFIC_RULE	When a traffic police officer is directing traffic differently from the traffic light, what must you obey?	\N	The traffic light	The traffic police officer's hand signal	Wait until both agree	Follow the car ahead	2	Police officers' directions override fixed traffic signals.	t
8eb9ceec-d907-4058-a12b-825d79b15f60	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	TR-07	ANY	TRAFFIC_RULE	When you hear an ambulance or fire engine siren behind you, what should you do?	\N	Speed up to stay ahead	Stop abruptly in the middle of the lane	Safely move to the left and give way	Follow closely behind it	3	Emergency vehicles must be given clear passage immediately.	t
a540442d-bf70-4d9b-8610-c25eb974e413	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	TR-08	ANY	TRAFFIC_RULE	At a steady red traffic light, where should you stop your vehicle?	\N	On top of the zebra crossing	Before the white stop line	Past the crossing to see better	Anywhere in the junction	2	Always stop before the stop line so pedestrians can cross safely.	t
da70c028-f4d7-48fe-abc3-140d93e6634b	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	TR-09	CAR	TRAFFIC_RULE	Where is parking strictly prohibited even without a No Parking sign?	\N	In a marked parking bay	Near a junction, bend, bridge, or blocking a driveway	Along a wide straight road edge	Inside a private garage	2	Parking near junctions, bends, crossings or hydrants obstructs safety.	t
023998d5-5eed-4ff3-8a62-2ae7a2882bcc	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	TR-10	SCOOTER	TRAFFIC_RULE	How many people are legally allowed to ride on a two-wheeler scooter in India?	\N	Rider only	Rider plus one pillion passenger	Rider plus two pillion passengers	Any number if slow	2	The Motor Vehicles Act allows at most one pillion rider.	t
4121b3ee-7f12-4403-9048-43573e0f4561	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	SF-01	ANY	SAFETY	What should you do when driving at night with oncoming traffic?	\N	Keep high beam on to see better	Switch to low (dipped) beam to avoid dazzling the other driver	Turn headlights off briefly	Flash high beam continuously	2	Dip your headlights to prevent blinding oncoming drivers.	t
d773a27a-755c-4ef2-a372-15042bd3ea8b	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	SF-02	CAR	SAFETY	When driving a car on public roads, who must wear a seat belt?	\N	Only the driver	Driver and front passenger only	Driver and all passengers where seat belts are fitted	Only on highways	3	Seat belts drastically reduce injury risk in a collision.	t
860baba0-3c01-4ddf-8212-22bb421eeac1	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	SF-03	SCOOTER	SAFETY	Who must wear a BIS-certified helmet when riding a two-wheeler?	\N	Only the rider	Both the rider and the pillion passenger	Only on highways	Nobody below 40 km/h	2	Both rider and pillion must wear properly strapped protective helmets.	t
55e429bf-4af0-4de1-85ff-066e109bcdc8	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	SF-04	ANY	SAFETY	Why should you keep a safe following distance in heavy rain?	\N	To splash less water	Braking distance increases on wet roads and visibility drops	Because engines overheat	To overtake from the left	2	Wet roads reduce tyre grip and double or triple stopping distance.	t
b3753169-7716-486c-861e-f084c0991257	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	SF-05	ANY	SAFETY	What is the safest way to use a mobile phone while driving?	\N	Hold it with one hand below the steering wheel	Text only at slow speed	Stop and park safely off the road before using it	Use it only when turning	3	Using a handheld phone while driving is illegal and dangerous.	t
b3311c0b-1f56-43d9-9c58-7557315a3ea9	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	SF-06	CAR	SAFETY	Before pulling away from the kerb or changing lanes, what must you check?	\N	Only the front windshield	Mirrors, blind spot over the shoulder, and use the indicator	Just blow the horn twice	Brake hard once	2	Mirror-Signal-Manoeuvre including blind-spot check prevents side collisions.	t
914a7d08-4091-41a1-a41a-9cceebae1470	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	SF-07	ANY	SAFETY	Driving under the influence of alcohol is:	\N	Allowed after eating food	Allowed on quiet roads	Strictly prohibited and a punishable offence	Allowed for experienced drivers	3	Even small amounts of alcohol impair reaction time and judgement.	t
ff1f3bdd-b5e8-488f-975e-1a30ce9530a1	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	LR-01	ANY	LICENCE_RULE	How long is a Learner's Licence (LL) valid in India?	\N	1 month	3 months	6 months	1 year	3	An LL is valid for 6 months from the date of issue.	t
1d0d9f72-3400-4011-b616-3d02134c23e0	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	LR-02	ANY	LICENCE_RULE	After getting a Learner's Licence, how many days must you wait before taking the permanent driving test?	\N	7 days	15 days	30 days	90 days	3	You can appear for the driving test after holding the LL for at least 30 days.	t
e4659c65-85a9-40c7-900c-621218d495a4	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	LR-03	ANY	LICENCE_RULE	What letter must be prominently displayed on the front and rear of a vehicle driven by an LL holder?	\N	Red "L" on a white background	White "T" on a red background	Black "P" on a yellow background	Green "N" on a white background	1	A visible red L plate warns other road users that a learner is driving.	t
4fbdafeb-7c60-443e-9a2b-f1aa2346dcba	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	LR-04	CAR	LICENCE_RULE	When driving with a Learner's Licence, who must accompany you in the car?	\N	Any friend above 18	A person holding a valid permanent driving licence for that vehicle class	No one is required	Any family member	2	An LL holder must be accompanied by a licensed driver who can control the vehicle.	t
c119de91-feaf-49f5-8e18-ebc43d4abd39	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	LR-05	ANY	LICENCE_RULE	What is the minimum age to apply for a licence to drive a geared car (LMV, non-transport)?	\N	16 years	18 years	20 years	21 years	2	The minimum age for a private car licence (LMV) is 18 years.	t
3b169e8f-5ce2-47a2-96de-2327a20b6c55	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	LR-06	ANY	LICENCE_RULE	Which documents must you carry (physically or in DigiLocker/mParivahan) while driving?	\N	Only Aadhaar card	Driving licence, RC, valid insurance, and PUC certificate	Only fuel receipt	Only passport	2	Valid licence, RC, insurance, and PUC are mandatory while driving.	t
\.


--
-- Data for Name: readiness; Type: TABLE DATA; Schema: training; Owner: -
--

COPY training.readiness (id, created_at, updated_at, created_by_email, version, learner_id, learner_name, learner_phone, vehicle_type, mock_ready, last_score_percent, good_in_a_row, tests_taken, last_test_at) FROM stdin;
61f96cb0-7931-4d1e-85dd-ebba1cea66fc	2026-12-26 14:25:41.473053+05:30	2026-12-26 14:25:41.473053+05:30	\N	0	d3423994-4904-424f-aeec-06b9c2e47414	Aditya Pawar	9860000001	SCOOTER	f	\N	0	0	\N
9b7bf270-2b80-4cf5-b607-83e77419d073	2026-12-26 14:25:41.943373+05:30	2026-12-26 14:25:41.943373+05:30	\N	0	97e46b81-7b94-4abc-9f42-efa8aae78e30	Aditi Sawant	9860000002	CAR	f	\N	0	0	\N
6e1df64c-a3e4-4a3e-aa7c-29922429bf1b	2026-12-26 14:25:42.384625+05:30	2026-12-26 14:25:42.384625+05:30	\N	0	5984d517-ee21-4247-ade2-3c40d084880c	Ameya Bhosale	9860000003	CAR	f	\N	0	0	\N
7e8c2f2e-83de-4556-b6d1-489aa3989d47	2026-12-26 14:25:42.765683+05:30	2026-12-26 14:25:42.765683+05:30	\N	0	5273cc8b-2658-4f8c-a7f3-ec80a1476866	Isha Jadhav	9860000004	CAR	f	\N	0	0	\N
7d8a2cc7-ab93-443d-ae53-51e05daf0ede	2026-12-26 14:25:43.273789+05:30	2026-12-26 14:25:43.273789+05:30	\N	0	c32189b3-8887-44f3-a66f-65ab68a79422	Arjun Thorat	9860000005	CAR	f	\N	0	0	\N
6084bbbb-8266-4464-bb67-d6da9b569a8a	2026-12-26 14:25:43.749484+05:30	2026-12-26 14:25:43.749484+05:30	\N	0	22321a97-db3c-4f4b-b900-662a97353116	Meera Shinde	9860000006	CAR	f	\N	0	0	\N
bdd284b8-230d-4274-9f60-205f7bd9f2d6	2026-12-26 14:25:44.215373+05:30	2026-12-26 14:25:44.215373+05:30	\N	0	50f9c819-606d-4f8c-8614-631b8b808ec9	Dev Naik	9860000007	CAR	f	\N	0	0	\N
cc1a331d-5de3-408f-a00f-550f41b9db62	2026-12-26 14:25:44.597932+05:30	2026-12-26 14:25:44.597932+05:30	\N	0	4f9022cd-751f-41c4-a967-67a3ebc4dec8	Pooja Rane	9860000008	CAR	f	\N	0	0	\N
b9890c76-b6b4-422d-9390-5bc8db02b92e	2026-12-26 14:25:45.277793+05:30	2026-12-26 14:25:45.277793+05:30	\N	0	b409f85a-e268-4ce2-ba4b-4306ce97304a	Rhea More	9860000010	SCOOTER	f	\N	0	0	\N
b9266d93-d7ce-4212-a237-92eff1756623	2026-12-26 14:25:45.597211+05:30	2026-12-26 14:25:45.597211+05:30	\N	0	c31ddb77-15d4-46d9-9b50-e57fbf1a7e88	Nikhil Kulkarni	9860000011	SCOOTER	f	\N	0	0	\N
bebdf80e-a52f-4e54-8906-af5ec2706536	2026-12-26 14:25:40.812461+05:30	2026-12-26 14:34:51.874903+05:30	\N	1	c1c031dc-1761-434e-b8bf-2d733ff64bc1	Aarohi Patil	9860000000	SCOOTER	f	20	0	1	2026-12-26 14:34:51.859665+05:30
8cc06bc3-bb8b-4b03-b110-80373e1e2413	2026-12-26 14:35:39.016466+05:30	2026-12-26 14:35:39.016466+05:30	\N	0	5da934d3-dc08-4791-98e3-247822471643	Pranav Gaikwad	9860000013	CAR	f	\N	0	0	\N
1890f436-bd57-495e-a4cd-900b6a761213	2026-12-26 14:35:39.079355+05:30	2026-12-26 14:35:39.079355+05:30	\N	0	da671fe5-d37f-4786-a09a-b5b777ee5686	Sneha Deshmukh	9860000014	CAR	f	\N	0	0	\N
35e56b99-451a-472c-9cb2-f1ca5d6cb5ed	2026-12-26 14:35:39.140602+05:30	2026-12-26 14:35:39.140602+05:30	\N	0	6b8b9a0d-9785-4981-9c74-da7b79e8676a	Rohan Apte	9860000015	CAR	f	\N	0	0	\N
b9c83137-cc3c-42b7-9b07-86119c2aaf8b	2026-12-26 14:35:39.220179+05:30	2026-12-26 14:35:39.220179+05:30	\N	0	739ee8b4-8a03-47ce-8128-a82123db8d9b	Vaishnavi Kadam	9860000016	CAR	f	\N	0	0	\N
99d80d56-73fa-4c89-95d6-ce26be636d3f	2026-12-26 14:35:39.280444+05:30	2026-12-26 14:35:39.280444+05:30	\N	0	eb01a985-386c-43ce-8179-9a4373887d89	Sahil Joshi	9860000017	CAR	f	\N	0	0	\N
1df37738-b583-4f04-bb13-14b89f478db1	2026-12-26 14:35:39.336153+05:30	2026-12-26 14:35:39.336153+05:30	\N	0	a0b1c28e-55fb-4f80-a14a-a0c8cfed8cdf	Gauri Kale	9860000018	CAR	f	\N	0	0	\N
5c55d26d-ab12-4506-9935-85d8a5a76103	2026-12-26 14:35:39.459301+05:30	2026-12-26 14:35:39.459301+05:30	\N	0	b68e3c67-869d-411f-a28b-5909ce60fff4	Aarohi Patil	9860000020	SCOOTER	f	\N	0	0	\N
84556c53-2868-4f0b-a0ff-18aa6322b3b8	2026-12-26 14:37:48.783368+05:30	2026-12-26 14:37:48.783368+05:30	\N	0	ca060d8b-bb20-4ab9-a727-a51cd7d7bf29	Pooja Kadam	9860000025	CAR	f	\N	0	0	\N
b700c709-4c71-4c02-8323-a9e5c7e151a3	2026-12-26 14:37:49.170333+05:30	2026-12-26 14:37:49.170333+05:30	\N	0	68d1665c-b287-4a8a-a754-f66553372def	Yash More	9860000026	CAR	f	\N	0	0	\N
ec7338ef-d4af-492f-9cb0-db8e38d1d127	2026-12-26 14:37:49.595219+05:30	2026-12-26 14:37:49.595219+05:30	\N	0	66d76045-d92a-4100-865c-07b5e03304be	Sahil More	9860000027	CAR	f	\N	0	0	\N
e2647a5e-2d2c-4ebd-a064-1ceba2d4b682	2026-12-26 14:37:49.878073+05:30	2026-12-26 14:37:49.878073+05:30	\N	0	bce39c75-ba31-4f2d-8f7e-b6fae8bd4b3c	Sahil Kulkarni	9860000028	CAR	f	\N	0	0	\N
30323e1c-06f2-4195-992e-fe98bd4c3f5c	2026-12-26 14:37:50.369259+05:30	2026-12-26 14:37:50.369259+05:30	\N	0	9ae016f4-4538-48c2-8a04-3e34bfcc2856	Pranav Chavan	9860000030	SCOOTER	f	\N	0	0	\N
935214f5-aa5c-4662-bb3f-0119db1c9999	2026-12-26 14:37:50.714215+05:30	2026-12-26 14:37:50.714215+05:30	\N	0	ed0645ca-59be-4883-8c9c-5bff41bf3e15	Ananya Rane	9860000031	SCOOTER	f	\N	0	0	\N
e8ed6578-49df-4ab2-b941-11d5e903354f	2026-12-26 14:37:51.023626+05:30	2026-12-26 14:37:51.023626+05:30	\N	0	19bc9c59-bb06-4554-9fd8-3239d1b060ec	Tejas Bhosale	9860000032	CAR	f	\N	0	0	\N
b8c982ca-b5b2-4962-a486-f6a848c4f493	2026-12-26 14:37:51.134142+05:30	2026-12-26 14:37:51.134142+05:30	\N	0	a27071b1-9699-4879-ac1a-d288f820800f	Shruti Sawant	9860000033	CAR	f	\N	0	0	\N
f62ef5f9-babd-40ea-be73-287b2c0a96ea	2026-12-26 14:37:51.289076+05:30	2026-12-26 14:37:51.289076+05:30	\N	0	661272ce-16a8-4d27-b6d6-e1b5a8b06b7b	Nandini Rane	9860000034	CAR	f	\N	0	0	\N
7875294d-df62-48b7-b6c4-8e65262334f0	2026-12-26 14:37:51.419115+05:30	2026-12-26 14:37:51.419115+05:30	\N	0	027805bf-ed9e-41e0-8895-0931412e2d2c	Akshay Joshi	9860000035	CAR	f	\N	0	0	\N
f87a03ae-bddb-47c3-8419-b64cc51778a2	2026-12-26 14:37:51.525482+05:30	2026-12-26 14:37:51.525482+05:30	\N	0	65f1b5d3-77ba-4063-a41a-7b3bf5902a4b	Nandini More	9860000036	CAR	f	\N	0	0	\N
1b00f235-9c6b-41ce-900c-b6783e50d44f	2026-12-26 14:37:51.652904+05:30	2026-12-26 14:37:51.652904+05:30	\N	0	00e36a75-7faa-409c-9ec1-270873b80cc8	Aarav Kadam	9860000037	CAR	f	\N	0	0	\N
1285e92f-831e-484d-84bc-25fd7f8d7f9f	2026-12-26 14:37:51.80346+05:30	2026-12-26 14:37:51.80346+05:30	\N	0	d6c6c5e7-e5e0-4aa6-bdbc-d9c6ce8d06b6	Pooja Pawar	9860000038	CAR	f	\N	0	0	\N
985a08d6-7529-4b8d-a963-5abb511a8bab	2026-12-26 14:37:52.137445+05:30	2026-12-26 14:37:52.137445+05:30	\N	0	3784f7f8-5cb2-4d74-940b-f9768e5e7172	Atharva Sawant	9860000040	SCOOTER	f	\N	0	0	\N
704b8ff2-2f3d-4295-b9bb-b5115e90f3f9	2026-12-26 14:37:52.324864+05:30	2026-12-26 14:37:52.324864+05:30	\N	0	082a4b00-7318-4626-b0dc-02cd8dfb2afd	Karan Sawant	9860000041	SCOOTER	f	\N	0	0	\N
7ceb9f63-e4de-497d-a970-250e00cdfa36	2026-12-26 14:37:52.436577+05:30	2026-12-26 14:37:52.436577+05:30	\N	0	11f7d9c8-44ee-45fd-8a36-a566266865dd	Yash Sawant	9860000042	CAR	f	\N	0	0	\N
5aaba651-5a8b-46c4-9731-21eebc4d3e97	2026-12-26 14:37:52.5505+05:30	2026-12-26 14:37:52.5505+05:30	\N	0	425f1751-a1d1-4134-a6d1-6f6009f17766	Diya Kale	9860000043	CAR	f	\N	0	0	\N
d1073d46-fc16-41cc-b6b7-0b20469ee3a9	2026-12-26 14:37:52.712138+05:30	2026-12-26 14:37:52.712138+05:30	\N	0	ec5a2f1a-c4e2-4c52-b495-b39198bb1c1e	Pooja Patil	9860000044	CAR	f	\N	0	0	\N
85eb1a5c-d653-412e-b357-2c110117e5a4	2026-12-26 14:37:52.879089+05:30	2026-12-26 14:37:52.879089+05:30	\N	0	fe801d30-ddb5-45e0-a748-2445a92496dc	Sakshi Patil	9860000045	CAR	f	\N	0	0	\N
5498056a-667a-4076-b579-80fe88801ba0	2026-12-26 14:37:53.023267+05:30	2026-12-26 14:37:53.023267+05:30	\N	0	1d9350b8-1736-43c6-9c4c-8c46c9929adc	Pranav Kale	9860000046	CAR	f	\N	0	0	\N
3313fdae-4be6-4e7b-9cf5-3b95bb145608	2026-12-26 14:37:53.178703+05:30	2026-12-26 14:37:53.178703+05:30	\N	0	f5a8d68e-3a70-44e5-85a9-d9eddef4c85a	Ananya Gaikwad	9860000047	CAR	f	\N	0	0	\N
74bb6fb2-f8a0-4d5f-bda3-86fc644f55a0	2026-12-26 14:37:53.315297+05:30	2026-12-26 14:37:53.315297+05:30	\N	0	94124aa8-8a77-4307-ac76-2037f91acca4	Yash Gokhale	9860000048	CAR	f	\N	0	0	\N
9fb94257-a281-4d0b-8db1-41f4839a13cd	2026-12-26 14:38:49.619762+05:30	2026-12-26 14:38:49.619762+05:30	\N	0	9a07d8fe-c563-4c9b-995c-9ee12e7dc091	Varun Naik	9860000050	SCOOTER	f	\N	0	0	\N
1b860b0e-cea9-495b-a810-c5b5f1bf69c0	2026-12-26 14:38:49.93605+05:30	2026-12-26 14:38:49.93605+05:30	\N	0	99882b7d-0b1c-4238-b302-772ef279ab85	Kavya Bhosale	9860000051	SCOOTER	f	\N	0	0	\N
af861ffa-0dd2-4930-b21c-90a1563fb393	2026-12-26 14:38:50.267364+05:30	2026-12-26 14:38:50.267364+05:30	\N	0	e114e8b0-a87f-4229-841d-f15c54b8d8ca	Tejas Salunkhe	9860000052	CAR	f	\N	0	0	\N
d509b6d7-3d48-48d5-ad7f-1428e4003c88	2026-12-26 14:38:50.560869+05:30	2026-12-26 14:38:50.560869+05:30	\N	0	b76ada6c-13be-41b7-a479-618ae5669367	Tanvi Deshmukh	9860000053	CAR	f	\N	0	0	\N
d577088f-8aa3-40a5-9989-2416584fcbef	2026-12-26 14:38:50.87056+05:30	2026-12-26 14:38:50.87056+05:30	\N	0	b2305bdf-f8bc-4f6e-a438-a6b21b2de052	Karan Kadam	9860000054	CAR	f	\N	0	0	\N
5cad4d05-5ef1-46de-868b-639f3046d82a	2026-12-26 14:38:51.256874+05:30	2026-12-26 14:38:51.256874+05:30	\N	0	8458e74b-b00c-48a5-99e1-c499b4f44837	Saanvi Thorat	9860000055	CAR	f	\N	0	0	\N
8b28e6df-1a34-4d61-972f-372e4f9f66da	2026-12-26 14:38:51.673756+05:30	2026-12-26 14:38:51.673756+05:30	\N	0	eae1e5b5-04a9-4e46-853b-e707a9c7243c	Aniket Deshmukh	9860000056	CAR	f	\N	0	0	\N
e0edffbc-4660-4ad1-8c2c-56424cbd70de	2026-12-26 14:38:52.024159+05:30	2026-12-26 14:38:52.024159+05:30	\N	0	fb737881-6ede-4096-a010-16a2b4a2d9b7	Aditi More	9860000057	CAR	f	\N	0	0	\N
\.


--
-- Data for Name: skill; Type: TABLE DATA; Schema: training; Owner: -
--

COPY training.skill (id, created_at, updated_at, created_by_email, version, code, name, vehicle_type, sort_order, active) FROM stdin;
fd135e93-7241-45c8-a2e6-9a4c83069d34	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	CLUTCH_CONTROL	Clutch control	CAR	10	t
47256055-7084-442d-a972-05722ca9b059	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	BRAKE_CONTROL	Brake control	CAR	20	t
bc3af198-d6e6-40a2-be17-b3b25b384ccc	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	STEERING	Steering	CAR	30	t
6581f5dd-09ad-4ecd-ba59-6e7e6b443a94	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	GEAR_CHANGE	Gear change	CAR	40	t
b577373b-64aa-40a2-8b1d-eff7d2b500c1	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	HILL_START	Hill start	CAR	50	t
0bca4d72-76fe-40f2-84c2-41ca4198c594	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	REVERSE	Reverse	CAR	60	t
9c7a37d1-cb00-4a0f-8b1b-bc9c025ba4d1	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	REVERSE_PARKING	Reverse parking	CAR	70	t
d283aefd-17fe-45da-9788-574b62636a9e	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	LANE_AND_MIRRORS	Lane and mirrors	CAR	80	t
a216f4ff-4163-44e0-83ea-242dad53398a	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	DRIVING_IN_TRAFFIC	Driving in traffic	CAR	90	t
488e7bf4-a054-4e95-8ba5-def31304a74e	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	U_TURN	U-turn	CAR	100	t
2a943948-c4ef-4d25-b8da-2f9df1f6a761	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	BALANCE	Balance	SCOOTER	10	t
30b3285c-c6b6-41a8-a02c-e35d87a5f370	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	BRAKE_CONTROL	Brake control	SCOOTER	20	t
8e8b0937-9659-4507-9734-bd40c213d8dc	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	SLOW_RIDING	Slow riding	SCOOTER	30	t
6f8036c7-eac3-4aa4-be0a-3f371dca0e7b	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	TURNING	Turning	SCOOTER	40	t
1f105be8-e8ea-45f0-af14-5a87fb3ddd75	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	SIGNALS_MIRRORS	Signals and mirrors	SCOOTER	50	t
02595fb6-1b45-479d-9e8a-64e24232104a	2026-12-26 14:13:52.154639+05:30	2026-12-26 14:13:52.154639+05:30	seed@firstgear.local	0	RIDING_IN_TRAFFIC	Riding in traffic	SCOOTER	60	t
\.


--
-- Data for Name: vehicle_block; Type: TABLE DATA; Schema: training; Owner: -
--

COPY training.vehicle_block (id, created_at, updated_at, created_by_email, version, vehicle_id, vehicle_code, source_ref, reason, from_at, until_at, removed_at) FROM stdin;
4aad2e86-f381-4349-a25c-430299540e72	2026-12-26 14:25:46.343298+05:30	2026-12-26 14:25:46.411335+05:30	test.staff@firstgear.local	2	10000000-0000-0000-0000-000000000001	CAR-01	SERVICE:6850049f-b3f4-4241-b744-7da6aa73c2bb	Vehicle in garage for scheduled	2026-12-22 14:25:45+05:30	2026-12-23 14:25:45+05:30	2026-12-23 14:25:45+05:30
62c64488-eccf-427e-8f24-715aa2ffc4bb	2026-12-26 14:25:46.43334+05:30	2026-12-26 14:25:46.474422+05:30	test.staff@firstgear.local	2	10000000-0000-0000-0000-000000000003	CAR-03	SERVICE:9063a53e-6ba6-4e75-ad62-225c24dad192	Vehicle in garage for scheduled	2026-12-22 14:25:45+05:30	2026-12-23 14:25:45+05:30	2026-12-23 14:25:45+05:30
c22c62af-8490-4776-875c-81503c99d87f	2026-12-26 14:25:46.492354+05:30	2026-12-26 14:25:46.515079+05:30	test.staff@firstgear.local	1	10000000-0000-0000-0000-000000000005	CAR-05	SERVICE:2675a249-e1f8-4a97-a1e8-673e05db91e1	Vehicle in garage for repair	2026-12-22 14:25:45+05:30	2026-12-23 14:25:45+05:30	\N
9b3eafc2-971d-4c44-8f5b-492c47ed1d05	2026-12-26 14:25:46.52771+05:30	2026-12-26 14:25:46.52771+05:30	test.staff@firstgear.local	0	10000000-0000-0000-0000-000000000009	CAR-09	SERVICE:6a442373-28d1-4624-8834-a80fcb18b8d7	Planned scheduled service at Kothrud Auto Care	2026-12-28 14:25:45+05:30	2026-12-29 14:25:45+05:30	\N
1fd54d44-9359-4149-864b-eee54608040e	2026-12-26 14:25:46.541729+05:30	2026-12-26 14:25:46.541729+05:30	test.staff@firstgear.local	0	20000000-0000-0000-0000-000000000001	SCOOTER-01	SERVICE:230c5807-ed78-4e40-a596-1eb14f5f7337	Planned scheduled service at Deccan Moto Works	2026-12-28 14:25:45+05:30	2026-12-29 14:25:45+05:30	\N
3e4f797c-7edf-4a30-a25d-76a34d629133	2026-12-26 14:25:46.644258+05:30	2026-12-26 14:25:46.752982+05:30	test.staff@firstgear.local	1	10000000-0000-0000-0000-000000000006	CAR-06	BREAKDOWN:7ad17988-575e-4432-8b5b-20128f6e3190	Breakdown BD-2026-0001: Battery weak near Baner signal	2026-12-26 14:25:46.633737+05:30	2026-12-26 20:00:00+05:30	2026-12-26 14:25:46.744792+05:30
946f1472-8922-4979-bbc5-ca6c1875df1b	2026-12-26 14:25:46.764443+05:30	2026-12-26 14:25:46.809302+05:30	test.staff@firstgear.local	1	10000000-0000-0000-0000-000000000011	CAR-11	BREAKDOWN:e1ec06ce-7ae0-4a22-83d5-bc1ef547ac8b	Breakdown BD-2026-0002: Front tyre puncture during pickup	2026-12-26 14:25:46.760586+05:30	2026-12-26 20:00:00+05:30	2026-12-26 14:25:46.800279+05:30
dd3a32ad-0ed6-41d1-bd42-a38e7186f598	2026-12-26 14:25:46.820847+05:30	2026-12-26 14:25:46.820847+05:30	test.staff@firstgear.local	0	10000000-0000-0000-0000-000000000007	CAR-07	BREAKDOWN:21db8e5d-b30f-4430-842c-ed837238c446	Breakdown BD-2026-0003: Engine won't start at 7 AM pickup (starter motor issue)	2026-12-26 14:25:46.81703+05:30	2026-12-26 20:00:00+05:30	\N
\.


--
-- Name: breakdown_no_seq; Type: SEQUENCE SET; Schema: fleet; Owner: -
--

SELECT pg_catalog.setval('fleet.breakdown_no_seq', 3, true);


--
-- Name: enquiry_no_seq; Type: SEQUENCE SET; Schema: learner; Owner: -
--

SELECT pg_catalog.setval('learner.enquiry_no_seq', 136, true);


--
-- Name: enrolment_no_seq; Type: SEQUENCE SET; Schema: learner; Owner: -
--

SELECT pg_catalog.setval('learner.enrolment_no_seq', 60, true);


--
-- Name: learner_no_seq; Type: SEQUENCE SET; Schema: learner; Owner: -
--

SELECT pg_catalog.setval('learner.learner_no_seq', 61, true);


--
-- Name: lesson_no_seq; Type: SEQUENCE SET; Schema: training; Owner: -
--

SELECT pg_catalog.setval('training.lesson_no_seq', 68, true);


--
-- Name: flyway_schema_history flyway_schema_history_pk; Type: CONSTRAINT; Schema: common; Owner: -
--

ALTER TABLE ONLY common.flyway_schema_history
    ADD CONSTRAINT flyway_schema_history_pk PRIMARY KEY (installed_rank);


--
-- Name: notification notification_pkey; Type: CONSTRAINT; Schema: common; Owner: -
--

ALTER TABLE ONLY common.notification
    ADD CONSTRAINT notification_pkey PRIMARY KEY (id);


--
-- Name: setting setting_pkey; Type: CONSTRAINT; Schema: common; Owner: -
--

ALTER TABLE ONLY common.setting
    ADD CONSTRAINT setting_pkey PRIMARY KEY (id);


--
-- Name: stored_file stored_file_pkey; Type: CONSTRAINT; Schema: common; Owner: -
--

ALTER TABLE ONLY common.stored_file
    ADD CONSTRAINT stored_file_pkey PRIMARY KEY (id);


--
-- Name: notification uq_notification_dedupe_key; Type: CONSTRAINT; Schema: common; Owner: -
--

ALTER TABLE ONLY common.notification
    ADD CONSTRAINT uq_notification_dedupe_key UNIQUE (dedupe_key);


--
-- Name: setting uq_setting_key; Type: CONSTRAINT; Schema: common; Owner: -
--

ALTER TABLE ONLY common.setting
    ADD CONSTRAINT uq_setting_key UNIQUE (setting_key);


--
-- Name: stored_file uq_stored_file_path; Type: CONSTRAINT; Schema: common; Owner: -
--

ALTER TABLE ONLY common.stored_file
    ADD CONSTRAINT uq_stored_file_path UNIQUE (file_path);


--
-- Name: credit_note credit_note_credit_note_no_key; Type: CONSTRAINT; Schema: finance; Owner: -
--

ALTER TABLE ONLY finance.credit_note
    ADD CONSTRAINT credit_note_credit_note_no_key UNIQUE (credit_note_no);


--
-- Name: credit_note credit_note_pkey; Type: CONSTRAINT; Schema: finance; Owner: -
--

ALTER TABLE ONLY finance.credit_note
    ADD CONSTRAINT credit_note_pkey PRIMARY KEY (id);


--
-- Name: daily_course_summary daily_course_summary_pkey; Type: CONSTRAINT; Schema: finance; Owner: -
--

ALTER TABLE ONLY finance.daily_course_summary
    ADD CONSTRAINT daily_course_summary_pkey PRIMARY KEY (id);


--
-- Name: daily_summary daily_summary_pkey; Type: CONSTRAINT; Schema: finance; Owner: -
--

ALTER TABLE ONLY finance.daily_summary
    ADD CONSTRAINT daily_summary_pkey PRIMARY KEY (id);


--
-- Name: daily_summary daily_summary_summary_on_key; Type: CONSTRAINT; Schema: finance; Owner: -
--

ALTER TABLE ONLY finance.daily_summary
    ADD CONSTRAINT daily_summary_summary_on_key UNIQUE (summary_on);


--
-- Name: expense expense_pkey; Type: CONSTRAINT; Schema: finance; Owner: -
--

ALTER TABLE ONLY finance.expense
    ADD CONSTRAINT expense_pkey PRIMARY KEY (id);


--
-- Name: instalment instalment_pkey; Type: CONSTRAINT; Schema: finance; Owner: -
--

ALTER TABLE ONLY finance.instalment
    ADD CONSTRAINT instalment_pkey PRIMARY KEY (id);


--
-- Name: invoice invoice_invoice_no_key; Type: CONSTRAINT; Schema: finance; Owner: -
--

ALTER TABLE ONLY finance.invoice
    ADD CONSTRAINT invoice_invoice_no_key UNIQUE (invoice_no);


--
-- Name: invoice_line invoice_line_pkey; Type: CONSTRAINT; Schema: finance; Owner: -
--

ALTER TABLE ONLY finance.invoice_line
    ADD CONSTRAINT invoice_line_pkey PRIMARY KEY (id);


--
-- Name: invoice invoice_pkey; Type: CONSTRAINT; Schema: finance; Owner: -
--

ALTER TABLE ONLY finance.invoice
    ADD CONSTRAINT invoice_pkey PRIMARY KEY (id);


--
-- Name: learner_account learner_account_learner_id_key; Type: CONSTRAINT; Schema: finance; Owner: -
--

ALTER TABLE ONLY finance.learner_account
    ADD CONSTRAINT learner_account_learner_id_key UNIQUE (learner_id);


--
-- Name: learner_account learner_account_pkey; Type: CONSTRAINT; Schema: finance; Owner: -
--

ALTER TABLE ONLY finance.learner_account
    ADD CONSTRAINT learner_account_pkey PRIMARY KEY (id);


--
-- Name: number_series number_series_pkey; Type: CONSTRAINT; Schema: finance; Owner: -
--

ALTER TABLE ONLY finance.number_series
    ADD CONSTRAINT number_series_pkey PRIMARY KEY (id);


--
-- Name: number_series number_series_series_key_key; Type: CONSTRAINT; Schema: finance; Owner: -
--

ALTER TABLE ONLY finance.number_series
    ADD CONSTRAINT number_series_series_key_key UNIQUE (series_key);


--
-- Name: payment payment_pkey; Type: CONSTRAINT; Schema: finance; Owner: -
--

ALTER TABLE ONLY finance.payment
    ADD CONSTRAINT payment_pkey PRIMARY KEY (id);


--
-- Name: payment payment_receipt_no_key; Type: CONSTRAINT; Schema: finance; Owner: -
--

ALTER TABLE ONLY finance.payment
    ADD CONSTRAINT payment_receipt_no_key UNIQUE (receipt_no);


--
-- Name: payment payment_request_key_key; Type: CONSTRAINT; Schema: finance; Owner: -
--

ALTER TABLE ONLY finance.payment
    ADD CONSTRAINT payment_request_key_key UNIQUE (request_key);


--
-- Name: payroll payroll_pkey; Type: CONSTRAINT; Schema: finance; Owner: -
--

ALTER TABLE ONLY finance.payroll
    ADD CONSTRAINT payroll_pkey PRIMARY KEY (id);


--
-- Name: processed_lesson processed_lesson_pkey; Type: CONSTRAINT; Schema: finance; Owner: -
--

ALTER TABLE ONLY finance.processed_lesson
    ADD CONSTRAINT processed_lesson_pkey PRIMARY KEY (lesson_id);


--
-- Name: report_share report_share_pkey; Type: CONSTRAINT; Schema: finance; Owner: -
--

ALTER TABLE ONLY finance.report_share
    ADD CONSTRAINT report_share_pkey PRIMARY KEY (id);


--
-- Name: report_share report_share_token_hash_key; Type: CONSTRAINT; Schema: finance; Owner: -
--

ALTER TABLE ONLY finance.report_share
    ADD CONSTRAINT report_share_token_hash_key UNIQUE (token_hash);


--
-- Name: teaching_entry teaching_entry_lesson_id_key; Type: CONSTRAINT; Schema: finance; Owner: -
--

ALTER TABLE ONLY finance.teaching_entry
    ADD CONSTRAINT teaching_entry_lesson_id_key UNIQUE (lesson_id);


--
-- Name: teaching_entry teaching_entry_pkey; Type: CONSTRAINT; Schema: finance; Owner: -
--

ALTER TABLE ONLY finance.teaching_entry
    ADD CONSTRAINT teaching_entry_pkey PRIMARY KEY (id);


--
-- Name: daily_course_summary uq_daily_course_summary; Type: CONSTRAINT; Schema: finance; Owner: -
--

ALTER TABLE ONLY finance.daily_course_summary
    ADD CONSTRAINT uq_daily_course_summary UNIQUE (summary_on, course_code, income_type);


--
-- Name: instalment uq_instalment_invoice_no; Type: CONSTRAINT; Schema: finance; Owner: -
--

ALTER TABLE ONLY finance.instalment
    ADD CONSTRAINT uq_instalment_invoice_no UNIQUE (invoice_id, instalment_no);


--
-- Name: payroll uq_payroll_instructor_month; Type: CONSTRAINT; Schema: finance; Owner: -
--

ALTER TABLE ONLY finance.payroll
    ADD CONSTRAINT uq_payroll_instructor_month UNIQUE (instructor_id, month);


--
-- Name: breakdown breakdown_breakdown_no_key; Type: CONSTRAINT; Schema: fleet; Owner: -
--

ALTER TABLE ONLY fleet.breakdown
    ADD CONSTRAINT breakdown_breakdown_no_key UNIQUE (breakdown_no);


--
-- Name: breakdown breakdown_pkey; Type: CONSTRAINT; Schema: fleet; Owner: -
--

ALTER TABLE ONLY fleet.breakdown
    ADD CONSTRAINT breakdown_pkey PRIMARY KEY (id);


--
-- Name: vehicle_usage_log ex_vehicle_usage_log_manual_no_overlap; Type: CONSTRAINT; Schema: fleet; Owner: -
--

ALTER TABLE ONLY fleet.vehicle_usage_log
    ADD CONSTRAINT ex_vehicle_usage_log_manual_no_overlap EXCLUDE USING gist (vehicle_id WITH =, tstzrange(from_at, COALESCE(to_at, 'infinity'::timestamp with time zone), '[)'::text) WITH &&) WHERE ((lesson_id IS NULL));


--
-- Name: fuel_log fuel_log_pkey; Type: CONSTRAINT; Schema: fleet; Owner: -
--

ALTER TABLE ONLY fleet.fuel_log
    ADD CONSTRAINT fuel_log_pkey PRIMARY KEY (id);


--
-- Name: service_record service_record_pkey; Type: CONSTRAINT; Schema: fleet; Owner: -
--

ALTER TABLE ONLY fleet.service_record
    ADD CONSTRAINT service_record_pkey PRIMARY KEY (id);


--
-- Name: traffic_fine traffic_fine_challan_no_key; Type: CONSTRAINT; Schema: fleet; Owner: -
--

ALTER TABLE ONLY fleet.traffic_fine
    ADD CONSTRAINT traffic_fine_challan_no_key UNIQUE (challan_no);


--
-- Name: traffic_fine traffic_fine_pkey; Type: CONSTRAINT; Schema: fleet; Owner: -
--

ALTER TABLE ONLY fleet.traffic_fine
    ADD CONSTRAINT traffic_fine_pkey PRIMARY KEY (id);


--
-- Name: vehicle_monthly_cost uq_vehicle_monthly_cost_vehicle_month; Type: CONSTRAINT; Schema: fleet; Owner: -
--

ALTER TABLE ONLY fleet.vehicle_monthly_cost
    ADD CONSTRAINT uq_vehicle_monthly_cost_vehicle_month UNIQUE (vehicle_id, month);


--
-- Name: vehicle vehicle_code_key; Type: CONSTRAINT; Schema: fleet; Owner: -
--

ALTER TABLE ONLY fleet.vehicle
    ADD CONSTRAINT vehicle_code_key UNIQUE (code);


--
-- Name: vehicle_document vehicle_document_pkey; Type: CONSTRAINT; Schema: fleet; Owner: -
--

ALTER TABLE ONLY fleet.vehicle_document
    ADD CONSTRAINT vehicle_document_pkey PRIMARY KEY (id);


--
-- Name: vehicle_monthly_cost vehicle_monthly_cost_pkey; Type: CONSTRAINT; Schema: fleet; Owner: -
--

ALTER TABLE ONLY fleet.vehicle_monthly_cost
    ADD CONSTRAINT vehicle_monthly_cost_pkey PRIMARY KEY (id);


--
-- Name: vehicle vehicle_pkey; Type: CONSTRAINT; Schema: fleet; Owner: -
--

ALTER TABLE ONLY fleet.vehicle
    ADD CONSTRAINT vehicle_pkey PRIMARY KEY (id);


--
-- Name: vehicle vehicle_registration_no_key; Type: CONSTRAINT; Schema: fleet; Owner: -
--

ALTER TABLE ONLY fleet.vehicle
    ADD CONSTRAINT vehicle_registration_no_key UNIQUE (registration_no);


--
-- Name: vehicle_usage_log vehicle_usage_log_pkey; Type: CONSTRAINT; Schema: fleet; Owner: -
--

ALTER TABLE ONLY fleet.vehicle_usage_log
    ADD CONSTRAINT vehicle_usage_log_pkey PRIMARY KEY (id);


--
-- Name: course course_pkey; Type: CONSTRAINT; Schema: learner; Owner: -
--

ALTER TABLE ONLY learner.course
    ADD CONSTRAINT course_pkey PRIMARY KEY (id);


--
-- Name: enquiry_follow_up enquiry_follow_up_pkey; Type: CONSTRAINT; Schema: learner; Owner: -
--

ALTER TABLE ONLY learner.enquiry_follow_up
    ADD CONSTRAINT enquiry_follow_up_pkey PRIMARY KEY (id);


--
-- Name: enquiry enquiry_pkey; Type: CONSTRAINT; Schema: learner; Owner: -
--

ALTER TABLE ONLY learner.enquiry
    ADD CONSTRAINT enquiry_pkey PRIMARY KEY (id);


--
-- Name: enrolment enrolment_pkey; Type: CONSTRAINT; Schema: learner; Owner: -
--

ALTER TABLE ONLY learner.enrolment
    ADD CONSTRAINT enrolment_pkey PRIMARY KEY (id);


--
-- Name: government_fee government_fee_pkey; Type: CONSTRAINT; Schema: learner; Owner: -
--

ALTER TABLE ONLY learner.government_fee
    ADD CONSTRAINT government_fee_pkey PRIMARY KEY (id);


--
-- Name: learner_document learner_document_pkey; Type: CONSTRAINT; Schema: learner; Owner: -
--

ALTER TABLE ONLY learner.learner_document
    ADD CONSTRAINT learner_document_pkey PRIMARY KEY (id);


--
-- Name: learner learner_pkey; Type: CONSTRAINT; Schema: learner; Owner: -
--

ALTER TABLE ONLY learner.learner
    ADD CONSTRAINT learner_pkey PRIMARY KEY (id);


--
-- Name: licence_case licence_case_pkey; Type: CONSTRAINT; Schema: learner; Owner: -
--

ALTER TABLE ONLY learner.licence_case
    ADD CONSTRAINT licence_case_pkey PRIMARY KEY (id);


--
-- Name: licence_stage_log licence_stage_log_pkey; Type: CONSTRAINT; Schema: learner; Owner: -
--

ALTER TABLE ONLY learner.licence_stage_log
    ADD CONSTRAINT licence_stage_log_pkey PRIMARY KEY (id);


--
-- Name: review review_pkey; Type: CONSTRAINT; Schema: learner; Owner: -
--

ALTER TABLE ONLY learner.review
    ADD CONSTRAINT review_pkey PRIMARY KEY (id);


--
-- Name: rto_test rto_test_pkey; Type: CONSTRAINT; Schema: learner; Owner: -
--

ALTER TABLE ONLY learner.rto_test
    ADD CONSTRAINT rto_test_pkey PRIMARY KEY (id);


--
-- Name: course uq_course_code; Type: CONSTRAINT; Schema: learner; Owner: -
--

ALTER TABLE ONLY learner.course
    ADD CONSTRAINT uq_course_code UNIQUE (code);


--
-- Name: enquiry uq_enquiry_no; Type: CONSTRAINT; Schema: learner; Owner: -
--

ALTER TABLE ONLY learner.enquiry
    ADD CONSTRAINT uq_enquiry_no UNIQUE (enquiry_no);


--
-- Name: enrolment uq_enrolment_no; Type: CONSTRAINT; Schema: learner; Owner: -
--

ALTER TABLE ONLY learner.enrolment
    ADD CONSTRAINT uq_enrolment_no UNIQUE (enrolment_no);


--
-- Name: government_fee uq_government_fee_request_key; Type: CONSTRAINT; Schema: learner; Owner: -
--

ALTER TABLE ONLY learner.government_fee
    ADD CONSTRAINT uq_government_fee_request_key UNIQUE (request_key);


--
-- Name: government_fee uq_government_fee_source_ref; Type: CONSTRAINT; Schema: learner; Owner: -
--

ALTER TABLE ONLY learner.government_fee
    ADD CONSTRAINT uq_government_fee_source_ref UNIQUE (source_ref);


--
-- Name: learner uq_learner_no; Type: CONSTRAINT; Schema: learner; Owner: -
--

ALTER TABLE ONLY learner.learner
    ADD CONSTRAINT uq_learner_no UNIQUE (learner_no);


--
-- Name: licence_case uq_licence_case_learner_vehicle; Type: CONSTRAINT; Schema: learner; Owner: -
--

ALTER TABLE ONLY learner.licence_case
    ADD CONSTRAINT uq_licence_case_learner_vehicle UNIQUE (learner_id, vehicle_type);


--
-- Name: bookable_vehicle bookable_vehicle_pkey; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.bookable_vehicle
    ADD CONSTRAINT bookable_vehicle_pkey PRIMARY KEY (id);


--
-- Name: bookable_vehicle bookable_vehicle_vehicle_id_key; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.bookable_vehicle
    ADD CONSTRAINT bookable_vehicle_vehicle_id_key UNIQUE (vehicle_id);


--
-- Name: calendar_hold calendar_hold_pkey; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.calendar_hold
    ADD CONSTRAINT calendar_hold_pkey PRIMARY KEY (id);


--
-- Name: call_log call_log_pkey; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.call_log
    ADD CONSTRAINT call_log_pkey PRIMARY KEY (id);


--
-- Name: call_log call_log_request_key_key; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.call_log
    ADD CONSTRAINT call_log_request_key_key UNIQUE (request_key);


--
-- Name: call_task call_task_pkey; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.call_task
    ADD CONSTRAINT call_task_pkey PRIMARY KEY (id);


--
-- Name: class_booking class_booking_pkey; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.class_booking
    ADD CONSTRAINT class_booking_pkey PRIMARY KEY (id);


--
-- Name: class_session class_session_pkey; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.class_session
    ADD CONSTRAINT class_session_pkey PRIMARY KEY (id);


--
-- Name: class_session ex_class_room; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.class_session
    ADD CONSTRAINT ex_class_room EXCLUDE USING gist (room WITH =, tstzrange(starts_at, ends_at, '[)'::text) WITH &&) WHERE ((status = 'SCHEDULED'::text));


--
-- Name: class_session ex_class_teacher; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.class_session
    ADD CONSTRAINT ex_class_teacher EXCLUDE USING gist (teacher_instructor_id WITH =, tstzrange(starts_at, ends_at, '[)'::text) WITH &&) WHERE (((status = 'SCHEDULED'::text) AND (teacher_instructor_id IS NOT NULL)));


--
-- Name: calendar_hold ex_hold_person; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.calendar_hold
    ADD CONSTRAINT ex_hold_person EXCLUDE USING gist (person_type WITH =, person_id WITH =, tstzrange(from_at, to_at, '[)'::text) WITH &&);


--
-- Name: lesson ex_lesson_instructor; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.lesson
    ADD CONSTRAINT ex_lesson_instructor EXCLUDE USING gist (instructor_id WITH =, tstzrange(busy_from_at, busy_to_at, '[)'::text) WITH &&) WHERE ((status = ANY (ARRAY['BOOKED'::text, 'NEEDS_REASSIGNMENT'::text, 'IN_PROGRESS'::text, 'COMPLETED'::text])));


--
-- Name: lesson ex_lesson_learner; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.lesson
    ADD CONSTRAINT ex_lesson_learner EXCLUDE USING gist (learner_id WITH =, tstzrange(from_at, to_at, '[)'::text) WITH &&) WHERE ((status = ANY (ARRAY['BOOKED'::text, 'NEEDS_REASSIGNMENT'::text, 'IN_PROGRESS'::text, 'COMPLETED'::text])));


--
-- Name: lesson ex_lesson_vehicle; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.lesson
    ADD CONSTRAINT ex_lesson_vehicle EXCLUDE USING gist (vehicle_id WITH =, tstzrange(busy_from_at, busy_to_at, '[)'::text) WITH &&) WHERE ((status = ANY (ARRAY['BOOKED'::text, 'NEEDS_REASSIGNMENT'::text, 'IN_PROGRESS'::text, 'COMPLETED'::text])));


--
-- Name: instructor instructor_code_key; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.instructor
    ADD CONSTRAINT instructor_code_key UNIQUE (code);


--
-- Name: instructor_leave instructor_leave_pkey; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.instructor_leave
    ADD CONSTRAINT instructor_leave_pkey PRIMARY KEY (id);


--
-- Name: instructor instructor_pkey; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.instructor
    ADD CONSTRAINT instructor_pkey PRIMARY KEY (id);


--
-- Name: instructor_rate instructor_rate_pkey; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.instructor_rate
    ADD CONSTRAINT instructor_rate_pkey PRIMARY KEY (id);


--
-- Name: instructor_shift instructor_shift_pkey; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.instructor_shift
    ADD CONSTRAINT instructor_shift_pkey PRIMARY KEY (id);


--
-- Name: learner_skill learner_skill_pkey; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.learner_skill
    ADD CONSTRAINT learner_skill_pkey PRIMARY KEY (id);


--
-- Name: lesson_change_log lesson_change_log_pkey; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.lesson_change_log
    ADD CONSTRAINT lesson_change_log_pkey PRIMARY KEY (id);


--
-- Name: lesson_feedback lesson_feedback_pkey; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.lesson_feedback
    ADD CONSTRAINT lesson_feedback_pkey PRIMARY KEY (id);


--
-- Name: lesson lesson_lesson_no_key; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.lesson
    ADD CONSTRAINT lesson_lesson_no_key UNIQUE (lesson_no);


--
-- Name: lesson_note lesson_note_pkey; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.lesson_note
    ADD CONSTRAINT lesson_note_pkey PRIMARY KEY (id);


--
-- Name: lesson_package lesson_package_enrolment_id_key; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.lesson_package
    ADD CONSTRAINT lesson_package_enrolment_id_key UNIQUE (enrolment_id);


--
-- Name: lesson_package lesson_package_pkey; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.lesson_package
    ADD CONSTRAINT lesson_package_pkey PRIMARY KEY (id);


--
-- Name: lesson lesson_pkey; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.lesson
    ADD CONSTRAINT lesson_pkey PRIMARY KEY (id);


--
-- Name: lesson_skill lesson_skill_pkey; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.lesson_skill
    ADD CONSTRAINT lesson_skill_pkey PRIMARY KEY (id);


--
-- Name: mock_answer mock_answer_pkey; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.mock_answer
    ADD CONSTRAINT mock_answer_pkey PRIMARY KEY (id);


--
-- Name: mock_test mock_test_pkey; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.mock_test
    ADD CONSTRAINT mock_test_pkey PRIMARY KEY (id);


--
-- Name: progress_package_copy progress_package_copy_pkey; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.progress_package_copy
    ADD CONSTRAINT progress_package_copy_pkey PRIMARY KEY (id);


--
-- Name: question question_pkey; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.question
    ADD CONSTRAINT question_pkey PRIMARY KEY (id);


--
-- Name: readiness readiness_pkey; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.readiness
    ADD CONSTRAINT readiness_pkey PRIMARY KEY (id);


--
-- Name: skill skill_pkey; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.skill
    ADD CONSTRAINT skill_pkey PRIMARY KEY (id);


--
-- Name: calendar_hold uq_calendar_hold_source; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.calendar_hold
    ADD CONSTRAINT uq_calendar_hold_source UNIQUE (source_ref, person_type, person_id);


--
-- Name: instructor_rate uq_instructor_rate_date; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.instructor_rate
    ADD CONSTRAINT uq_instructor_rate_date UNIQUE (instructor_id, from_date);


--
-- Name: learner_skill uq_learner_skill; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.learner_skill
    ADD CONSTRAINT uq_learner_skill UNIQUE (learner_id, vehicle_type, skill_code);


--
-- Name: lesson_feedback uq_lesson_feedback_lesson; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.lesson_feedback
    ADD CONSTRAINT uq_lesson_feedback_lesson UNIQUE (lesson_id);


--
-- Name: lesson_note uq_lesson_note_lesson; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.lesson_note
    ADD CONSTRAINT uq_lesson_note_lesson UNIQUE (lesson_id);


--
-- Name: lesson_skill uq_lesson_skill_note_code; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.lesson_skill
    ADD CONSTRAINT uq_lesson_skill_note_code UNIQUE (lesson_note_id, skill_code);


--
-- Name: mock_answer uq_mock_answer_no; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.mock_answer
    ADD CONSTRAINT uq_mock_answer_no UNIQUE (mock_test_id, question_no);


--
-- Name: progress_package_copy uq_progress_pkg_enrolment; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.progress_package_copy
    ADD CONSTRAINT uq_progress_pkg_enrolment UNIQUE (enrolment_id);


--
-- Name: question uq_question_code; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.question
    ADD CONSTRAINT uq_question_code UNIQUE (code);


--
-- Name: readiness uq_readiness_learner_vehicle; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.readiness
    ADD CONSTRAINT uq_readiness_learner_vehicle UNIQUE (learner_id, vehicle_type);


--
-- Name: skill uq_skill_vehicle_code; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.skill
    ADD CONSTRAINT uq_skill_vehicle_code UNIQUE (vehicle_type, code);


--
-- Name: vehicle_block uq_vehicle_block_source; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.vehicle_block
    ADD CONSTRAINT uq_vehicle_block_source UNIQUE (vehicle_id, source_ref);


--
-- Name: vehicle_block vehicle_block_pkey; Type: CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.vehicle_block
    ADD CONSTRAINT vehicle_block_pkey PRIMARY KEY (id);


--
-- Name: flyway_schema_history_s_idx; Type: INDEX; Schema: common; Owner: -
--

CREATE INDEX flyway_schema_history_s_idx ON common.flyway_schema_history USING btree (success);


--
-- Name: idx_notification_due_dispatch; Type: INDEX; Schema: common; Owner: -
--

CREATE INDEX idx_notification_due_dispatch ON common.notification USING btree (priority, scheduled_for, next_attempt_at) WHERE (status = 'PENDING'::text);


--
-- Name: idx_notification_recipient_read; Type: INDEX; Schema: common; Owner: -
--

CREATE INDEX idx_notification_recipient_read ON common.notification USING btree (recipient_email, read_at);


--
-- Name: idx_notification_status_scheduled; Type: INDEX; Schema: common; Owner: -
--

CREATE INDEX idx_notification_status_scheduled ON common.notification USING btree (status, scheduled_for);


--
-- Name: idx_stored_file_status_category; Type: INDEX; Schema: common; Owner: -
--

CREATE INDEX idx_stored_file_status_category ON common.stored_file USING btree (status, category);


--
-- Name: idx_stored_file_uploaded_by; Type: INDEX; Schema: common; Owner: -
--

CREATE INDEX idx_stored_file_uploaded_by ON common.stored_file USING btree (lower(uploaded_by_email));


--
-- Name: idx_credit_note_invoice_id; Type: INDEX; Schema: finance; Owner: -
--

CREATE INDEX idx_credit_note_invoice_id ON finance.credit_note USING btree (invoice_id);


--
-- Name: idx_credit_note_issued_on; Type: INDEX; Schema: finance; Owner: -
--

CREATE INDEX idx_credit_note_issued_on ON finance.credit_note USING btree (issued_on);


--
-- Name: idx_credit_note_learner_id; Type: INDEX; Schema: finance; Owner: -
--

CREATE INDEX idx_credit_note_learner_id ON finance.credit_note USING btree (learner_id);


--
-- Name: idx_expense_on_category; Type: INDEX; Schema: finance; Owner: -
--

CREATE INDEX idx_expense_on_category ON finance.expense USING btree (expense_on, category);


--
-- Name: idx_instalment_learner_id; Type: INDEX; Schema: finance; Owner: -
--

CREATE INDEX idx_instalment_learner_id ON finance.instalment USING btree (learner_id);


--
-- Name: idx_instalment_status_due_on; Type: INDEX; Schema: finance; Owner: -
--

CREATE INDEX idx_instalment_status_due_on ON finance.instalment USING btree (status, due_on);


--
-- Name: idx_invoice_learner_id; Type: INDEX; Schema: finance; Owner: -
--

CREATE INDEX idx_invoice_learner_id ON finance.invoice USING btree (learner_id);


--
-- Name: idx_invoice_line_invoice_id; Type: INDEX; Schema: finance; Owner: -
--

CREATE INDEX idx_invoice_line_invoice_id ON finance.invoice_line USING btree (invoice_id);


--
-- Name: idx_invoice_line_report; Type: INDEX; Schema: finance; Owner: -
--

CREATE INDEX idx_invoice_line_report ON finance.invoice_line USING btree (issued_on, income_type, course_code);


--
-- Name: idx_invoice_status_issued_on; Type: INDEX; Schema: finance; Owner: -
--

CREATE INDEX idx_invoice_status_issued_on ON finance.invoice USING btree (status, issued_on);


--
-- Name: idx_learner_account_due_positive; Type: INDEX; Schema: finance; Owner: -
--

CREATE INDEX idx_learner_account_due_positive ON finance.learner_account USING btree (total_due) WHERE (total_due > (0)::numeric);


--
-- Name: idx_learner_account_parent_email; Type: INDEX; Schema: finance; Owner: -
--

CREATE INDEX idx_learner_account_parent_email ON finance.learner_account USING btree (lower(parent_email)) WHERE (parent_email IS NOT NULL);


--
-- Name: idx_payment_invoice_id; Type: INDEX; Schema: finance; Owner: -
--

CREATE INDEX idx_payment_invoice_id ON finance.payment USING btree (invoice_id);


--
-- Name: idx_payment_learner_id; Type: INDEX; Schema: finance; Owner: -
--

CREATE INDEX idx_payment_learner_id ON finance.payment USING btree (learner_id);


--
-- Name: idx_payment_paid_at; Type: INDEX; Schema: finance; Owner: -
--

CREATE INDEX idx_payment_paid_at ON finance.payment USING btree (paid_at);


--
-- Name: idx_teaching_entry_instructor_email; Type: INDEX; Schema: finance; Owner: -
--

CREATE INDEX idx_teaching_entry_instructor_email ON finance.teaching_entry USING btree (lower(instructor_email)) WHERE (instructor_email IS NOT NULL);


--
-- Name: idx_teaching_entry_instructor_taught_on; Type: INDEX; Schema: finance; Owner: -
--

CREATE INDEX idx_teaching_entry_instructor_taught_on ON finance.teaching_entry USING btree (instructor_id, taught_on);


--
-- Name: idx_teaching_entry_taught_on; Type: INDEX; Schema: finance; Owner: -
--

CREATE INDEX idx_teaching_entry_taught_on ON finance.teaching_entry USING btree (taught_on);


--
-- Name: uq_expense_source_ref; Type: INDEX; Schema: finance; Owner: -
--

CREATE UNIQUE INDEX uq_expense_source_ref ON finance.expense USING btree (source_ref) WHERE (source_ref IS NOT NULL);


--
-- Name: uq_invoice_active_source_ref; Type: INDEX; Schema: finance; Owner: -
--

CREATE UNIQUE INDEX uq_invoice_active_source_ref ON finance.invoice USING btree (source_ref) WHERE (status <> 'CANCELLED'::text);


--
-- Name: uq_learner_account_learner_email; Type: INDEX; Schema: finance; Owner: -
--

CREATE UNIQUE INDEX uq_learner_account_learner_email ON finance.learner_account USING btree (lower(learner_email)) WHERE ((learner_email IS NOT NULL) AND (btrim(learner_email) <> ''::text));


--
-- Name: idx_breakdown_status_reported_at; Type: INDEX; Schema: fleet; Owner: -
--

CREATE INDEX idx_breakdown_status_reported_at ON fleet.breakdown USING btree (status, reported_at DESC);


--
-- Name: idx_fuel_log_vehicle_filled_at; Type: INDEX; Schema: fleet; Owner: -
--

CREATE INDEX idx_fuel_log_vehicle_filled_at ON fleet.fuel_log USING btree (vehicle_id, filled_at DESC);


--
-- Name: idx_service_record_planned_from; Type: INDEX; Schema: fleet; Owner: -
--

CREATE INDEX idx_service_record_planned_from ON fleet.service_record USING btree (planned_from DESC);


--
-- Name: idx_service_record_vehicle_status; Type: INDEX; Schema: fleet; Owner: -
--

CREATE INDEX idx_service_record_vehicle_status ON fleet.service_record USING btree (vehicle_id, status);


--
-- Name: idx_traffic_fine_payment_status; Type: INDEX; Schema: fleet; Owner: -
--

CREATE INDEX idx_traffic_fine_payment_status ON fleet.traffic_fine USING btree (payment_status);


--
-- Name: idx_traffic_fine_vehicle_offence_at; Type: INDEX; Schema: fleet; Owner: -
--

CREATE INDEX idx_traffic_fine_vehicle_offence_at ON fleet.traffic_fine USING btree (vehicle_id, offence_at DESC);


--
-- Name: idx_vehicle_document_expires_on; Type: INDEX; Schema: fleet; Owner: -
--

CREATE INDEX idx_vehicle_document_expires_on ON fleet.vehicle_document USING btree (expires_on);


--
-- Name: idx_vehicle_document_vehicle_id; Type: INDEX; Schema: fleet; Owner: -
--

CREATE INDEX idx_vehicle_document_vehicle_id ON fleet.vehicle_document USING btree (vehicle_id);


--
-- Name: idx_vehicle_monthly_cost_month; Type: INDEX; Schema: fleet; Owner: -
--

CREATE INDEX idx_vehicle_monthly_cost_month ON fleet.vehicle_monthly_cost USING btree (month);


--
-- Name: idx_vehicle_next_paper_expiry; Type: INDEX; Schema: fleet; Owner: -
--

CREATE INDEX idx_vehicle_next_paper_expiry ON fleet.vehicle USING btree (next_paper_expiry_on);


--
-- Name: idx_vehicle_next_service_on; Type: INDEX; Schema: fleet; Owner: -
--

CREATE INDEX idx_vehicle_next_service_on ON fleet.vehicle USING btree (next_service_on);


--
-- Name: idx_vehicle_type_status; Type: INDEX; Schema: fleet; Owner: -
--

CREATE INDEX idx_vehicle_type_status ON fleet.vehicle USING btree (vehicle_type, status);


--
-- Name: idx_vehicle_usage_log_vehicle_time; Type: INDEX; Schema: fleet; Owner: -
--

CREATE INDEX idx_vehicle_usage_log_vehicle_time ON fleet.vehicle_usage_log USING btree (vehicle_id, from_at, to_at);


--
-- Name: uq_breakdown_unresolved_vehicle; Type: INDEX; Schema: fleet; Owner: -
--

CREATE UNIQUE INDEX uq_breakdown_unresolved_vehicle ON fleet.breakdown USING btree (vehicle_id) WHERE (status <> 'RESOLVED'::text);


--
-- Name: uq_vehicle_document_current; Type: INDEX; Schema: fleet; Owner: -
--

CREATE UNIQUE INDEX uq_vehicle_document_current ON fleet.vehicle_document USING btree (vehicle_id, doc_type) WHERE ((is_current = true) AND (doc_type <> 'OTHER'::text));


--
-- Name: uq_vehicle_usage_log_lesson_id; Type: INDEX; Schema: fleet; Owner: -
--

CREATE UNIQUE INDEX uq_vehicle_usage_log_lesson_id ON fleet.vehicle_usage_log USING btree (lesson_id) WHERE (lesson_id IS NOT NULL);


--
-- Name: idx_enquiry_full_name_lower_trgm; Type: INDEX; Schema: learner; Owner: -
--

CREATE INDEX idx_enquiry_full_name_lower_trgm ON learner.enquiry USING gin (lower(full_name) common.gin_trgm_ops);


--
-- Name: idx_enquiry_full_name_trgm; Type: INDEX; Schema: learner; Owner: -
--

CREATE INDEX idx_enquiry_full_name_trgm ON learner.enquiry USING gin (full_name common.gin_trgm_ops);


--
-- Name: idx_enquiry_phone; Type: INDEX; Schema: learner; Owner: -
--

CREATE INDEX idx_enquiry_phone ON learner.enquiry USING btree (phone);


--
-- Name: idx_enquiry_phone_trgm; Type: INDEX; Schema: learner; Owner: -
--

CREATE INDEX idx_enquiry_phone_trgm ON learner.enquiry USING gin (phone common.gin_trgm_ops);


--
-- Name: idx_enquiry_status_follow_up; Type: INDEX; Schema: learner; Owner: -
--

CREATE INDEX idx_enquiry_status_follow_up ON learner.enquiry USING btree (status, next_follow_up_at);


--
-- Name: idx_enrolment_learner_id; Type: INDEX; Schema: learner; Owner: -
--

CREATE INDEX idx_enrolment_learner_id ON learner.enrolment USING btree (learner_id, created_at DESC);


--
-- Name: idx_follow_up_enquiry_id; Type: INDEX; Schema: learner; Owner: -
--

CREATE INDEX idx_follow_up_enquiry_id ON learner.enquiry_follow_up USING btree (enquiry_id, done_at DESC);


--
-- Name: idx_government_fee_case_id; Type: INDEX; Schema: learner; Owner: -
--

CREATE INDEX idx_government_fee_case_id ON learner.government_fee USING btree (licence_case_id, created_at DESC);


--
-- Name: idx_learner_document_learner_id; Type: INDEX; Schema: learner; Owner: -
--

CREATE INDEX idx_learner_document_learner_id ON learner.learner_document USING btree (learner_id, doc_type);


--
-- Name: idx_learner_email; Type: INDEX; Schema: learner; Owner: -
--

CREATE INDEX idx_learner_email ON learner.learner USING btree (email);


--
-- Name: idx_learner_full_name_lower_trgm; Type: INDEX; Schema: learner; Owner: -
--

CREATE INDEX idx_learner_full_name_lower_trgm ON learner.learner USING gin (lower(full_name) common.gin_trgm_ops);


--
-- Name: idx_learner_full_name_trgm; Type: INDEX; Schema: learner; Owner: -
--

CREATE INDEX idx_learner_full_name_trgm ON learner.learner USING gin (full_name common.gin_trgm_ops);


--
-- Name: idx_learner_parent_email; Type: INDEX; Schema: learner; Owner: -
--

CREATE INDEX idx_learner_parent_email ON learner.learner USING btree (parent_email);


--
-- Name: idx_learner_phone; Type: INDEX; Schema: learner; Owner: -
--

CREATE INDEX idx_learner_phone ON learner.learner USING btree (phone);


--
-- Name: idx_learner_phone_trgm; Type: INDEX; Schema: learner; Owner: -
--

CREATE INDEX idx_learner_phone_trgm ON learner.learner USING gin (phone common.gin_trgm_ops);


--
-- Name: idx_learner_status_licence_stage; Type: INDEX; Schema: learner; Owner: -
--

CREATE INDEX idx_learner_status_licence_stage ON learner.learner USING btree (status, licence_stage);


--
-- Name: idx_licence_case_dl_eligible_on; Type: INDEX; Schema: learner; Owner: -
--

CREATE INDEX idx_licence_case_dl_eligible_on ON learner.licence_case USING btree (dl_eligible_on);


--
-- Name: idx_licence_case_ll_expires_on; Type: INDEX; Schema: learner; Owner: -
--

CREATE INDEX idx_licence_case_ll_expires_on ON learner.licence_case USING btree (ll_expires_on);


--
-- Name: idx_licence_case_stage; Type: INDEX; Schema: learner; Owner: -
--

CREATE INDEX idx_licence_case_stage ON learner.licence_case USING btree (stage);


--
-- Name: idx_licence_stage_log_case_id; Type: INDEX; Schema: learner; Owner: -
--

CREATE INDEX idx_licence_stage_log_case_id ON learner.licence_stage_log USING btree (licence_case_id, created_at DESC);


--
-- Name: idx_review_learner_id; Type: INDEX; Schema: learner; Owner: -
--

CREATE INDEX idx_review_learner_id ON learner.review USING btree (learner_id, requested_at DESC);


--
-- Name: idx_rto_test_learner_type; Type: INDEX; Schema: learner; Owner: -
--

CREATE INDEX idx_rto_test_learner_type ON learner.rto_test USING btree (learner_id, test_type);


--
-- Name: idx_rto_test_slot_at; Type: INDEX; Schema: learner; Owner: -
--

CREATE INDEX idx_rto_test_slot_at ON learner.rto_test USING btree (slot_at);


--
-- Name: uq_enrolment_form_token_hash; Type: INDEX; Schema: learner; Owner: -
--

CREATE UNIQUE INDEX uq_enrolment_form_token_hash ON learner.enrolment USING btree (form_token_hash) WHERE (form_token_hash IS NOT NULL);


--
-- Name: uq_enrolment_open_learner_course; Type: INDEX; Schema: learner; Owner: -
--

CREATE UNIQUE INDEX uq_enrolment_open_learner_course ON learner.enrolment USING btree (learner_id, course_code) WHERE ((status = ANY (ARRAY['DRAFT'::text, 'AWAITING_SIGNATURE'::text, 'ACTIVE'::text])) AND (course_code <> 'REFRESHER'::text));


--
-- Name: uq_learner_email_present; Type: INDEX; Schema: learner; Owner: -
--

CREATE UNIQUE INDEX uq_learner_email_present ON learner.learner USING btree (lower(email)) WHERE (email IS NOT NULL);


--
-- Name: uq_rto_test_open_case_type; Type: INDEX; Schema: learner; Owner: -
--

CREATE UNIQUE INDEX uq_rto_test_open_case_type ON learner.rto_test USING btree (licence_case_id, test_type) WHERE (status = 'BOOKED'::text);


--
-- Name: idx_bookable_vehicle_type; Type: INDEX; Schema: training; Owner: -
--

CREATE INDEX idx_bookable_vehicle_type ON training.bookable_vehicle USING btree (vehicle_type, bookable);


--
-- Name: idx_call_log_called_at; Type: INDEX; Schema: training; Owner: -
--

CREATE INDEX idx_call_log_called_at ON training.call_log USING btree (called_at);


--
-- Name: idx_call_log_caller_at; Type: INDEX; Schema: training; Owner: -
--

CREATE INDEX idx_call_log_caller_at ON training.call_log USING btree (called_by_email, called_at);


--
-- Name: idx_call_log_lesson_id; Type: INDEX; Schema: training; Owner: -
--

CREATE INDEX idx_call_log_lesson_id ON training.call_log USING btree (lesson_id);


--
-- Name: idx_call_task_lesson_on; Type: INDEX; Schema: training; Owner: -
--

CREATE INDEX idx_call_task_lesson_on ON training.call_task USING btree (lesson_on, status);


--
-- Name: idx_call_task_phone; Type: INDEX; Schema: training; Owner: -
--

CREATE INDEX idx_call_task_phone ON training.call_task USING btree (contact_phone);


--
-- Name: idx_call_task_queue; Type: INDEX; Schema: training; Owner: -
--

CREATE INDEX idx_call_task_queue ON training.call_task USING btree (status, priority, next_call_at);


--
-- Name: idx_class_booking_learner_starts; Type: INDEX; Schema: training; Owner: -
--

CREATE INDEX idx_class_booking_learner_starts ON training.class_booking USING btree (learner_id, starts_at DESC);


--
-- Name: idx_class_booking_package_status; Type: INDEX; Schema: training; Owner: -
--

CREATE INDEX idx_class_booking_package_status ON training.class_booking USING btree (package_id, session_type, status);


--
-- Name: idx_class_session_starts_type; Type: INDEX; Schema: training; Owner: -
--

CREATE INDEX idx_class_session_starts_type ON training.class_session USING btree (starts_at, session_type);


--
-- Name: idx_instructor_active; Type: INDEX; Schema: training; Owner: -
--

CREATE INDEX idx_instructor_active ON training.instructor USING btree (active);


--
-- Name: idx_instructor_leave_active; Type: INDEX; Schema: training; Owner: -
--

CREATE INDEX idx_instructor_leave_active ON training.instructor_leave USING btree (instructor_id, from_at, to_at) WHERE (cancelled_at IS NULL);


--
-- Name: idx_instructor_shift_lookup; Type: INDEX; Schema: training; Owner: -
--

CREATE INDEX idx_instructor_shift_lookup ON training.instructor_shift USING btree (instructor_id, day_of_week);


--
-- Name: idx_lesson_attention_ref; Type: INDEX; Schema: training; Owner: -
--

CREATE INDEX idx_lesson_attention_ref ON training.lesson USING btree (attention_ref) WHERE (status = 'NEEDS_REASSIGNMENT'::text);


--
-- Name: idx_lesson_change_log_lesson; Type: INDEX; Schema: training; Owner: -
--

CREATE INDEX idx_lesson_change_log_lesson ON training.lesson_change_log USING btree (lesson_id);


--
-- Name: idx_lesson_change_log_source; Type: INDEX; Schema: training; Owner: -
--

CREATE INDEX idx_lesson_change_log_source ON training.lesson_change_log USING btree (source_ref);


--
-- Name: idx_lesson_feedback_rating_on; Type: INDEX; Schema: training; Owner: -
--

CREATE INDEX idx_lesson_feedback_rating_on ON training.lesson_feedback USING btree (rating, lesson_on DESC);


--
-- Name: idx_lesson_instructor_on; Type: INDEX; Schema: training; Owner: -
--

CREATE INDEX idx_lesson_instructor_on ON training.lesson USING btree (instructor_id, lesson_on);


--
-- Name: idx_lesson_learner_from; Type: INDEX; Schema: training; Owner: -
--

CREATE INDEX idx_lesson_learner_from ON training.lesson USING btree (learner_id, from_at);


--
-- Name: idx_lesson_note_instructor_status; Type: INDEX; Schema: training; Owner: -
--

CREATE INDEX idx_lesson_note_instructor_status ON training.lesson_note USING btree (instructor_id, status);


--
-- Name: idx_lesson_note_learner_on; Type: INDEX; Schema: training; Owner: -
--

CREATE INDEX idx_lesson_note_learner_on ON training.lesson_note USING btree (learner_id, lesson_on DESC);


--
-- Name: idx_lesson_on_confirm; Type: INDEX; Schema: training; Owner: -
--

CREATE INDEX idx_lesson_on_confirm ON training.lesson USING btree (lesson_on, confirmation_status) WHERE (status = 'BOOKED'::text);


--
-- Name: idx_lesson_on_from; Type: INDEX; Schema: training; Owner: -
--

CREATE INDEX idx_lesson_on_from ON training.lesson USING btree (lesson_on, from_at);


--
-- Name: idx_lesson_package_learner_email; Type: INDEX; Schema: training; Owner: -
--

CREATE INDEX idx_lesson_package_learner_email ON training.lesson_package USING btree (lower(learner_email));


--
-- Name: idx_lesson_package_learner_id; Type: INDEX; Schema: training; Owner: -
--

CREATE INDEX idx_lesson_package_learner_id ON training.lesson_package USING btree (learner_id);


--
-- Name: idx_lesson_package_parent_email; Type: INDEX; Schema: training; Owner: -
--

CREATE INDEX idx_lesson_package_parent_email ON training.lesson_package USING btree (lower(parent_email));


--
-- Name: idx_lesson_package_status; Type: INDEX; Schema: training; Owner: -
--

CREATE INDEX idx_lesson_package_status ON training.lesson USING btree (package_id, status);


--
-- Name: idx_lesson_package_status_booked; Type: INDEX; Schema: training; Owner: -
--

CREATE INDEX idx_lesson_package_status_booked ON training.lesson_package USING btree (status, lessons_booked);


--
-- Name: idx_lesson_skill_progress; Type: INDEX; Schema: training; Owner: -
--

CREATE INDEX idx_lesson_skill_progress ON training.lesson_skill USING btree (learner_id, vehicle_type, skill_code, lesson_on DESC);


--
-- Name: idx_lesson_vehicle_on; Type: INDEX; Schema: training; Owner: -
--

CREATE INDEX idx_lesson_vehicle_on ON training.lesson USING btree (vehicle_id, lesson_on);


--
-- Name: idx_mock_test_history; Type: INDEX; Schema: training; Owner: -
--

CREATE INDEX idx_mock_test_history ON training.mock_test USING btree (learner_id, vehicle_type, submitted_at DESC);


--
-- Name: idx_progress_pkg_learner; Type: INDEX; Schema: training; Owner: -
--

CREATE INDEX idx_progress_pkg_learner ON training.progress_package_copy USING btree (learner_id, vehicle_type);


--
-- Name: idx_progress_pkg_learner_email; Type: INDEX; Schema: training; Owner: -
--

CREATE INDEX idx_progress_pkg_learner_email ON training.progress_package_copy USING btree (lower(learner_email)) WHERE (learner_email IS NOT NULL);


--
-- Name: idx_progress_pkg_parent_email; Type: INDEX; Schema: training; Owner: -
--

CREATE INDEX idx_progress_pkg_parent_email ON training.progress_package_copy USING btree (lower(parent_email)) WHERE (parent_email IS NOT NULL);


--
-- Name: idx_readiness_status; Type: INDEX; Schema: training; Owner: -
--

CREATE INDEX idx_readiness_status ON training.readiness USING btree (mock_ready, last_test_at DESC);


--
-- Name: idx_vehicle_block_active; Type: INDEX; Schema: training; Owner: -
--

CREATE INDEX idx_vehicle_block_active ON training.vehicle_block USING btree (vehicle_id) WHERE (removed_at IS NULL);


--
-- Name: uq_call_task_open; Type: INDEX; Schema: training; Owner: -
--

CREATE UNIQUE INDEX uq_call_task_open ON training.call_task USING btree (lesson_id) WHERE (status = ANY (ARRAY['PENDING'::text, 'NO_ANSWER'::text, 'CALLBACK'::text, 'CALLED'::text]));


--
-- Name: uq_class_booking_active; Type: INDEX; Schema: training; Owner: -
--

CREATE UNIQUE INDEX uq_class_booking_active ON training.class_booking USING btree (session_id, learner_id) WHERE (status <> 'CANCELLED'::text);


--
-- Name: uq_instructor_email_lower; Type: INDEX; Schema: training; Owner: -
--

CREATE UNIQUE INDEX uq_instructor_email_lower ON training.instructor USING btree (lower(email));


--
-- Name: uq_lesson_open_test; Type: INDEX; Schema: training; Owner: -
--

CREATE UNIQUE INDEX uq_lesson_open_test ON training.lesson USING btree (rto_test_id) WHERE ((kind = 'TEST_DAY'::text) AND (status = ANY (ARRAY['BOOKED'::text, 'NEEDS_REASSIGNMENT'::text, 'IN_PROGRESS'::text])));


--
-- Name: uq_lesson_open_trial; Type: INDEX; Schema: training; Owner: -
--

CREATE UNIQUE INDEX uq_lesson_open_trial ON training.lesson USING btree (enquiry_id) WHERE ((kind = 'TRIAL'::text) AND (status = ANY (ARRAY['BOOKED'::text, 'NEEDS_REASSIGNMENT'::text, 'IN_PROGRESS'::text])));


--
-- Name: uq_mock_test_started; Type: INDEX; Schema: training; Owner: -
--

CREATE UNIQUE INDEX uq_mock_test_started ON training.mock_test USING btree (learner_id, vehicle_type) WHERE (status = 'STARTED'::text);


--
-- Name: credit_note credit_note_invoice_id_fkey; Type: FK CONSTRAINT; Schema: finance; Owner: -
--

ALTER TABLE ONLY finance.credit_note
    ADD CONSTRAINT credit_note_invoice_id_fkey FOREIGN KEY (invoice_id) REFERENCES finance.invoice(id);


--
-- Name: instalment instalment_invoice_id_fkey; Type: FK CONSTRAINT; Schema: finance; Owner: -
--

ALTER TABLE ONLY finance.instalment
    ADD CONSTRAINT instalment_invoice_id_fkey FOREIGN KEY (invoice_id) REFERENCES finance.invoice(id);


--
-- Name: invoice_line invoice_line_invoice_id_fkey; Type: FK CONSTRAINT; Schema: finance; Owner: -
--

ALTER TABLE ONLY finance.invoice_line
    ADD CONSTRAINT invoice_line_invoice_id_fkey FOREIGN KEY (invoice_id) REFERENCES finance.invoice(id);


--
-- Name: invoice invoice_replaces_invoice_id_fkey; Type: FK CONSTRAINT; Schema: finance; Owner: -
--

ALTER TABLE ONLY finance.invoice
    ADD CONSTRAINT invoice_replaces_invoice_id_fkey FOREIGN KEY (replaces_invoice_id) REFERENCES finance.invoice(id);


--
-- Name: payment payment_invoice_id_fkey; Type: FK CONSTRAINT; Schema: finance; Owner: -
--

ALTER TABLE ONLY finance.payment
    ADD CONSTRAINT payment_invoice_id_fkey FOREIGN KEY (invoice_id) REFERENCES finance.invoice(id);


--
-- Name: breakdown breakdown_vehicle_id_fkey; Type: FK CONSTRAINT; Schema: fleet; Owner: -
--

ALTER TABLE ONLY fleet.breakdown
    ADD CONSTRAINT breakdown_vehicle_id_fkey FOREIGN KEY (vehicle_id) REFERENCES fleet.vehicle(id);


--
-- Name: fuel_log fuel_log_vehicle_id_fkey; Type: FK CONSTRAINT; Schema: fleet; Owner: -
--

ALTER TABLE ONLY fleet.fuel_log
    ADD CONSTRAINT fuel_log_vehicle_id_fkey FOREIGN KEY (vehicle_id) REFERENCES fleet.vehicle(id);


--
-- Name: service_record service_record_vehicle_id_fkey; Type: FK CONSTRAINT; Schema: fleet; Owner: -
--

ALTER TABLE ONLY fleet.service_record
    ADD CONSTRAINT service_record_vehicle_id_fkey FOREIGN KEY (vehicle_id) REFERENCES fleet.vehicle(id);


--
-- Name: traffic_fine traffic_fine_vehicle_id_fkey; Type: FK CONSTRAINT; Schema: fleet; Owner: -
--

ALTER TABLE ONLY fleet.traffic_fine
    ADD CONSTRAINT traffic_fine_vehicle_id_fkey FOREIGN KEY (vehicle_id) REFERENCES fleet.vehicle(id);


--
-- Name: vehicle_document vehicle_document_vehicle_id_fkey; Type: FK CONSTRAINT; Schema: fleet; Owner: -
--

ALTER TABLE ONLY fleet.vehicle_document
    ADD CONSTRAINT vehicle_document_vehicle_id_fkey FOREIGN KEY (vehicle_id) REFERENCES fleet.vehicle(id);


--
-- Name: enrolment fk_enrolment_learner; Type: FK CONSTRAINT; Schema: learner; Owner: -
--

ALTER TABLE ONLY learner.enrolment
    ADD CONSTRAINT fk_enrolment_learner FOREIGN KEY (learner_id) REFERENCES learner.learner(id);


--
-- Name: enquiry_follow_up fk_follow_up_enquiry; Type: FK CONSTRAINT; Schema: learner; Owner: -
--

ALTER TABLE ONLY learner.enquiry_follow_up
    ADD CONSTRAINT fk_follow_up_enquiry FOREIGN KEY (enquiry_id) REFERENCES learner.enquiry(id);


--
-- Name: government_fee fk_government_fee_learner; Type: FK CONSTRAINT; Schema: learner; Owner: -
--

ALTER TABLE ONLY learner.government_fee
    ADD CONSTRAINT fk_government_fee_learner FOREIGN KEY (learner_id) REFERENCES learner.learner(id);


--
-- Name: government_fee fk_government_fee_licence_case; Type: FK CONSTRAINT; Schema: learner; Owner: -
--

ALTER TABLE ONLY learner.government_fee
    ADD CONSTRAINT fk_government_fee_licence_case FOREIGN KEY (licence_case_id) REFERENCES learner.licence_case(id);


--
-- Name: learner_document fk_learner_document_learner; Type: FK CONSTRAINT; Schema: learner; Owner: -
--

ALTER TABLE ONLY learner.learner_document
    ADD CONSTRAINT fk_learner_document_learner FOREIGN KEY (learner_id) REFERENCES learner.learner(id);


--
-- Name: learner fk_learner_enquiry; Type: FK CONSTRAINT; Schema: learner; Owner: -
--

ALTER TABLE ONLY learner.learner
    ADD CONSTRAINT fk_learner_enquiry FOREIGN KEY (enquiry_id) REFERENCES learner.enquiry(id);


--
-- Name: licence_case fk_licence_case_learner; Type: FK CONSTRAINT; Schema: learner; Owner: -
--

ALTER TABLE ONLY learner.licence_case
    ADD CONSTRAINT fk_licence_case_learner FOREIGN KEY (learner_id) REFERENCES learner.learner(id);


--
-- Name: licence_stage_log fk_licence_stage_log_case; Type: FK CONSTRAINT; Schema: learner; Owner: -
--

ALTER TABLE ONLY learner.licence_stage_log
    ADD CONSTRAINT fk_licence_stage_log_case FOREIGN KEY (licence_case_id) REFERENCES learner.licence_case(id);


--
-- Name: rto_test fk_rto_test_licence_case; Type: FK CONSTRAINT; Schema: learner; Owner: -
--

ALTER TABLE ONLY learner.rto_test
    ADD CONSTRAINT fk_rto_test_licence_case FOREIGN KEY (licence_case_id) REFERENCES learner.licence_case(id);


--
-- Name: call_log call_log_call_task_id_fkey; Type: FK CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.call_log
    ADD CONSTRAINT call_log_call_task_id_fkey FOREIGN KEY (call_task_id) REFERENCES training.call_task(id);


--
-- Name: call_task call_task_lesson_id_fkey; Type: FK CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.call_task
    ADD CONSTRAINT call_task_lesson_id_fkey FOREIGN KEY (lesson_id) REFERENCES training.lesson(id);


--
-- Name: class_booking class_booking_session_id_fkey; Type: FK CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.class_booking
    ADD CONSTRAINT class_booking_session_id_fkey FOREIGN KEY (session_id) REFERENCES training.class_session(id) ON DELETE CASCADE;


--
-- Name: instructor_leave instructor_leave_instructor_id_fkey; Type: FK CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.instructor_leave
    ADD CONSTRAINT instructor_leave_instructor_id_fkey FOREIGN KEY (instructor_id) REFERENCES training.instructor(id);


--
-- Name: instructor_rate instructor_rate_instructor_id_fkey; Type: FK CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.instructor_rate
    ADD CONSTRAINT instructor_rate_instructor_id_fkey FOREIGN KEY (instructor_id) REFERENCES training.instructor(id);


--
-- Name: instructor_shift instructor_shift_instructor_id_fkey; Type: FK CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.instructor_shift
    ADD CONSTRAINT instructor_shift_instructor_id_fkey FOREIGN KEY (instructor_id) REFERENCES training.instructor(id);


--
-- Name: lesson_change_log lesson_change_log_lesson_id_fkey; Type: FK CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.lesson_change_log
    ADD CONSTRAINT lesson_change_log_lesson_id_fkey FOREIGN KEY (lesson_id) REFERENCES training.lesson(id);


--
-- Name: lesson lesson_instructor_id_fkey; Type: FK CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.lesson
    ADD CONSTRAINT lesson_instructor_id_fkey FOREIGN KEY (instructor_id) REFERENCES training.instructor(id);


--
-- Name: lesson lesson_package_id_fkey; Type: FK CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.lesson
    ADD CONSTRAINT lesson_package_id_fkey FOREIGN KEY (package_id) REFERENCES training.lesson_package(id);


--
-- Name: lesson_skill lesson_skill_lesson_note_id_fkey; Type: FK CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.lesson_skill
    ADD CONSTRAINT lesson_skill_lesson_note_id_fkey FOREIGN KEY (lesson_note_id) REFERENCES training.lesson_note(id) ON DELETE CASCADE;


--
-- Name: mock_answer mock_answer_mock_test_id_fkey; Type: FK CONSTRAINT; Schema: training; Owner: -
--

ALTER TABLE ONLY training.mock_answer
    ADD CONSTRAINT mock_answer_mock_test_id_fkey FOREIGN KEY (mock_test_id) REFERENCES training.mock_test(id) ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

\unrestrict iKXILioxlUf8agRHAxvCLyQE7780EbifvjpRvkScafb7MGx8caIlEo4OFjgdvs0

