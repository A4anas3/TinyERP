-- =============================================================================
-- V3__fleet.sql
-- FirstGear Driving School - Fleet Module Schema
-- Schema `fleet` is created by V1. This migration creates only fleet tables,
-- sequences, constraints, indexes, and development seed data.
-- =============================================================================

CREATE SEQUENCE IF NOT EXISTS fleet.breakdown_no_seq START WITH 1 INCREMENT BY 1;

-- -----------------------------------------------------------------------------
-- fleet.vehicle
-- -----------------------------------------------------------------------------
CREATE TABLE fleet.vehicle (
    id                      uuid            PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at              timestamptz     NOT NULL DEFAULT now(),
    updated_at              timestamptz     NOT NULL DEFAULT now(),
    created_by_email        text,
    version                 bigint          NOT NULL DEFAULT 0,

    code                    text            NOT NULL UNIQUE,
    registration_no         text            NOT NULL UNIQUE,
    vehicle_type            text            NOT NULL,
    make                    text,
    model                   text,
    manufacture_year        integer,
    fuel_type               text            NOT NULL,
    transmission            text,
    dual_control            boolean         NOT NULL DEFAULT false,
    chassis_no              text,
    engine_no               text,
    registered_on           date,
    odometer_km             integer         NOT NULL DEFAULT 0,
    status                  text            NOT NULL,
    status_note             text,
    insurance_expires_on    date,
    puc_expires_on          date,
    fitness_expires_on      date,
    next_paper_expiry_on    date,
    next_service_on         date,
    next_service_km         integer,
    last_service_on         date,
    breakdown_count         integer         NOT NULL DEFAULT 0,
    photo_path              text,

    CONSTRAINT chk_vehicle_registration_no_norm
        CHECK (registration_no = UPPER(REPLACE(registration_no, ' ', ''))),
    CONSTRAINT chk_vehicle_type
        CHECK (vehicle_type IN ('CAR', 'SCOOTER')),
    CONSTRAINT chk_vehicle_fuel_type
        CHECK (fuel_type IN ('PETROL', 'DIESEL', 'CNG', 'ELECTRIC')),
    CONSTRAINT chk_vehicle_transmission
        CHECK (transmission IS NULL OR transmission IN ('MANUAL', 'AUTOMATIC')),
    CONSTRAINT chk_vehicle_status
        CHECK (status IN ('AVAILABLE', 'IN_SERVICE', 'BREAKDOWN', 'RETIRED')),
    CONSTRAINT chk_vehicle_odometer_non_negative
        CHECK (odometer_km >= 0),
    CONSTRAINT chk_vehicle_breakdown_count_non_negative
        CHECK (breakdown_count >= 0),
    CONSTRAINT chk_vehicle_next_service_km_non_negative
        CHECK (next_service_km IS NULL OR next_service_km >= 0)
);

CREATE INDEX idx_vehicle_type_status
    ON fleet.vehicle (vehicle_type, status);
CREATE INDEX idx_vehicle_next_paper_expiry
    ON fleet.vehicle (next_paper_expiry_on);
CREATE INDEX idx_vehicle_next_service_on
    ON fleet.vehicle (next_service_on);

-- -----------------------------------------------------------------------------
-- fleet.vehicle_document
-- -----------------------------------------------------------------------------
CREATE TABLE fleet.vehicle_document (
    id                      uuid            PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at              timestamptz     NOT NULL DEFAULT now(),
    updated_at              timestamptz     NOT NULL DEFAULT now(),
    created_by_email        text,
    version                 bigint          NOT NULL DEFAULT 0,

    vehicle_id              uuid            NOT NULL REFERENCES fleet.vehicle (id),
    vehicle_code            text            NOT NULL,
    registration_no         text,
    doc_type                text            NOT NULL,
    document_no             text,
    issuer                  text,
    issued_on               date,
    expires_on              date,
    cost                    numeric(12, 2),
    file_path               text,
    is_current              boolean         NOT NULL DEFAULT true,

    CONSTRAINT chk_vehicle_document_type
        CHECK (doc_type IN ('RC', 'INSURANCE', 'PUC', 'FITNESS', 'PERMIT', 'ROAD_TAX', 'OTHER')),
    CONSTRAINT chk_vehicle_document_cost_non_negative
        CHECK (cost IS NULL OR cost >= 0)
);

CREATE UNIQUE INDEX uq_vehicle_document_current
    ON fleet.vehicle_document (vehicle_id, doc_type)
    WHERE is_current = true AND doc_type <> 'OTHER';
CREATE INDEX idx_vehicle_document_expires_on
    ON fleet.vehicle_document (expires_on);
CREATE INDEX idx_vehicle_document_vehicle_id
    ON fleet.vehicle_document (vehicle_id);

-- -----------------------------------------------------------------------------
-- fleet.service_record
-- -----------------------------------------------------------------------------
CREATE TABLE fleet.service_record (
    id                      uuid            PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at              timestamptz     NOT NULL DEFAULT now(),
    updated_at              timestamptz     NOT NULL DEFAULT now(),
    created_by_email        text,
    version                 bigint          NOT NULL DEFAULT 0,

    vehicle_id              uuid            NOT NULL REFERENCES fleet.vehicle (id),
    vehicle_code            text            NOT NULL,
    service_type            text            NOT NULL,
    breakdown_id            uuid,
    status                  text            NOT NULL,
    garage_name             text,
    garage_phone            text,
    planned_from            timestamptz     NOT NULL,
    planned_to              timestamptz     NOT NULL,
    actual_in_at            timestamptz,
    actual_out_at           timestamptz,
    odometer_km             integer,
    work_done               text,
    cost                    numeric(12, 2),
    bill_path               text,
    next_service_on         date,
    next_service_km         integer,

    CONSTRAINT chk_service_record_type
        CHECK (service_type IN ('SCHEDULED', 'REPAIR')),
    CONSTRAINT chk_service_record_status
        CHECK (status IN ('PLANNED', 'IN_GARAGE', 'DONE', 'CANCELLED')),
    CONSTRAINT chk_service_record_planned_window
        CHECK (planned_to > planned_from),
    CONSTRAINT chk_service_record_odometer_non_negative
        CHECK (odometer_km IS NULL OR odometer_km >= 0),
    CONSTRAINT chk_service_record_cost_non_negative
        CHECK (cost IS NULL OR cost >= 0),
    CONSTRAINT chk_service_record_next_service_km_non_negative
        CHECK (next_service_km IS NULL OR next_service_km >= 0)
);

CREATE INDEX idx_service_record_vehicle_status
    ON fleet.service_record (vehicle_id, status);
CREATE INDEX idx_service_record_planned_from
    ON fleet.service_record (planned_from DESC);

-- -----------------------------------------------------------------------------
-- fleet.fuel_log
-- -----------------------------------------------------------------------------
CREATE TABLE fleet.fuel_log (
    id                      uuid            PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at              timestamptz     NOT NULL DEFAULT now(),
    updated_at              timestamptz     NOT NULL DEFAULT now(),
    created_by_email        text,
    version                 bigint          NOT NULL DEFAULT 0,

    vehicle_id              uuid            NOT NULL REFERENCES fleet.vehicle (id),
    vehicle_code            text            NOT NULL,
    filled_at               timestamptz     NOT NULL,
    quantity                numeric(8, 2)   NOT NULL,
    quantity_unit           text            NOT NULL,
    amount                  numeric(12, 2)  NOT NULL,
    odometer_km             integer         NOT NULL,
    km_since_last           integer,
    filled_by_name          text,
    filled_by_email         text,
    receipt_path            text,

    CONSTRAINT chk_fuel_log_quantity_positive
        CHECK (quantity > 0),
    CONSTRAINT chk_fuel_log_unit
        CHECK (quantity_unit IN ('LITRE', 'KG', 'KWH')),
    CONSTRAINT chk_fuel_log_amount_non_negative
        CHECK (amount >= 0),
    CONSTRAINT chk_fuel_log_odometer_non_negative
        CHECK (odometer_km >= 0),
    CONSTRAINT chk_fuel_log_km_since_last_non_negative
        CHECK (km_since_last IS NULL OR km_since_last >= 0)
);

CREATE INDEX idx_fuel_log_vehicle_filled_at
    ON fleet.fuel_log (vehicle_id, filled_at DESC);

-- -----------------------------------------------------------------------------
-- fleet.breakdown
-- -----------------------------------------------------------------------------
CREATE TABLE fleet.breakdown (
    id                      uuid            PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at              timestamptz     NOT NULL DEFAULT now(),
    updated_at              timestamptz     NOT NULL DEFAULT now(),
    created_by_email        text,
    version                 bigint          NOT NULL DEFAULT 0,

    breakdown_no            text            NOT NULL UNIQUE,
    vehicle_id              uuid            NOT NULL REFERENCES fleet.vehicle (id),
    vehicle_code            text            NOT NULL,
    lesson_id               uuid,
    reported_at             timestamptz     NOT NULL,
    reported_by_name        text,
    reported_by_phone       text,
    reported_by_email       text,
    location                text,
    problem                 text            NOT NULL,
    photo_path              text,
    blocked_until           timestamptz     NOT NULL,
    status                  text            NOT NULL,
    acknowledged_by_email   text,
    acknowledged_at         timestamptz,
    lessons_affected        integer         NOT NULL DEFAULT 0,
    lessons_moved           integer         NOT NULL DEFAULT 0,
    lessons_pending         integer         NOT NULL DEFAULT 0,
    resolved_at             timestamptz,
    downtime_minutes        integer,
    repair_cost             numeric(12, 2),

    CONSTRAINT chk_breakdown_status
        CHECK (status IN ('REPORTED', 'ACKNOWLEDGED', 'IN_REPAIR', 'RESOLVED')),
    CONSTRAINT chk_breakdown_lessons_affected_non_negative
        CHECK (lessons_affected >= 0),
    CONSTRAINT chk_breakdown_lessons_moved_non_negative
        CHECK (lessons_moved >= 0),
    CONSTRAINT chk_breakdown_lessons_pending_non_negative
        CHECK (lessons_pending >= 0),
    CONSTRAINT chk_breakdown_downtime_non_negative
        CHECK (downtime_minutes IS NULL OR downtime_minutes >= 0),
    CONSTRAINT chk_breakdown_repair_cost_non_negative
        CHECK (repair_cost IS NULL OR repair_cost >= 0)
);

CREATE UNIQUE INDEX uq_breakdown_unresolved_vehicle
    ON fleet.breakdown (vehicle_id)
    WHERE status <> 'RESOLVED';
CREATE INDEX idx_breakdown_status_reported_at
    ON fleet.breakdown (status, reported_at DESC);

-- -----------------------------------------------------------------------------
-- fleet.vehicle_usage_log
-- -----------------------------------------------------------------------------
CREATE TABLE fleet.vehicle_usage_log (
    id                      uuid            PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at              timestamptz     NOT NULL DEFAULT now(),
    updated_at              timestamptz     NOT NULL DEFAULT now(),
    created_by_email        text,
    version                 bigint          NOT NULL DEFAULT 0,

    vehicle_id              uuid            NOT NULL,
    vehicle_code            text            NOT NULL,
    registration_no         text            NOT NULL,
    purpose                 text            NOT NULL,
    from_at                 timestamptz     NOT NULL,
    to_at                   timestamptz,
    lesson_id               uuid,
    lesson_no               text,
    instructor_id           uuid,
    instructor_name         text,
    learner_id              uuid,
    learner_name            text,
    other_driver_name       text,
    start_km                integer,
    end_km                  integer,

    CONSTRAINT chk_vehicle_usage_log_purpose
        CHECK (purpose IN ('LESSON', 'TEST_DAY', 'GARAGE', 'OTHER')),
    CONSTRAINT chk_vehicle_usage_log_window
        CHECK (to_at IS NULL OR to_at >= from_at),
    CONSTRAINT chk_vehicle_usage_log_start_km_non_negative
        CHECK (start_km IS NULL OR start_km >= 0),
    CONSTRAINT chk_vehicle_usage_log_end_km_non_negative
        CHECK (end_km IS NULL OR end_km >= 0)
);

CREATE UNIQUE INDEX uq_vehicle_usage_log_lesson_id
    ON fleet.vehicle_usage_log (lesson_id)
    WHERE lesson_id IS NOT NULL;
CREATE INDEX idx_vehicle_usage_log_vehicle_time
    ON fleet.vehicle_usage_log (vehicle_id, from_at, to_at);

-- -----------------------------------------------------------------------------
-- fleet.traffic_fine
-- -----------------------------------------------------------------------------
CREATE TABLE fleet.traffic_fine (
    id                      uuid            PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at              timestamptz     NOT NULL DEFAULT now(),
    updated_at              timestamptz     NOT NULL DEFAULT now(),
    created_by_email        text,
    version                 bigint          NOT NULL DEFAULT 0,

    challan_no              text            NOT NULL UNIQUE,
    vehicle_id              uuid            NOT NULL REFERENCES fleet.vehicle (id),
    vehicle_code            text            NOT NULL,
    registration_no         text            NOT NULL,
    offence                 text            NOT NULL,
    offence_at              timestamptz     NOT NULL,
    location                text,
    amount                  numeric(12, 2)  NOT NULL,
    due_on                  date,
    trace_status            text            NOT NULL,
    usage_log_id            uuid,
    lesson_no               text,
    instructor_id           uuid,
    instructor_name         text,
    learner_id              uuid,
    learner_name            text,
    driver_name             text,
    confirmed_by_email      text,
    confirm_note            text,
    payment_status          text            NOT NULL,
    paid_on                 date,
    file_path               text,

    CONSTRAINT chk_traffic_fine_amount_non_negative
        CHECK (amount >= 0),
    CONSTRAINT chk_traffic_fine_trace_status
        CHECK (trace_status IN ('MATCHED', 'NOT_FOUND', 'CONFIRMED')),
    CONSTRAINT chk_traffic_fine_payment_status
        CHECK (payment_status IN ('UNPAID', 'PAID', 'CONTESTED'))
);

CREATE INDEX idx_traffic_fine_vehicle_offence_at
    ON fleet.traffic_fine (vehicle_id, offence_at DESC);
CREATE INDEX idx_traffic_fine_payment_status
    ON fleet.traffic_fine (payment_status);

-- -----------------------------------------------------------------------------
-- fleet.vehicle_monthly_cost
-- -----------------------------------------------------------------------------
CREATE TABLE fleet.vehicle_monthly_cost (
    id                      uuid            PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at              timestamptz     NOT NULL DEFAULT now(),
    updated_at              timestamptz     NOT NULL DEFAULT now(),
    created_by_email        text,
    version                 bigint          NOT NULL DEFAULT 0,

    vehicle_id              uuid            NOT NULL,
    vehicle_code            text            NOT NULL,
    vehicle_type            text            NOT NULL,
    month                   date            NOT NULL,
    fuel_cost               numeric(12, 2)  NOT NULL DEFAULT 0.00,
    service_cost            numeric(12, 2)  NOT NULL DEFAULT 0.00,
    paper_cost              numeric(12, 2)  NOT NULL DEFAULT 0.00,
    fine_cost               numeric(12, 2)  NOT NULL DEFAULT 0.00,
    total_cost              numeric(12, 2)  NOT NULL DEFAULT 0.00,
    km_run                  integer         NOT NULL DEFAULT 0,
    lessons_count           integer         NOT NULL DEFAULT 0,
    breakdown_count         integer         NOT NULL DEFAULT 0,
    downtime_minutes        integer         NOT NULL DEFAULT 0,

    CONSTRAINT chk_vehicle_monthly_cost_type
        CHECK (vehicle_type IN ('CAR', 'SCOOTER')),
    CONSTRAINT chk_vehicle_monthly_cost_month_first_day
        CHECK (month = date_trunc('month', month)::date),
    CONSTRAINT uq_vehicle_monthly_cost_vehicle_month
        UNIQUE (vehicle_id, month)
);

CREATE INDEX idx_vehicle_monthly_cost_month
    ON fleet.vehicle_monthly_cost (month);

-- =============================================================================
-- Seed Data: CAR-01..CAR-12 (dual-control training cars) and
--            SCOOTER-01..SCOOTER-06 (two-wheelers) for FirstGear Pune.
-- =============================================================================

INSERT INTO fleet.vehicle (
    id, code, registration_no, vehicle_type, make, model, manufacture_year,
    fuel_type, transmission, dual_control, chassis_no, engine_no, registered_on,
    odometer_km, status, insurance_expires_on, puc_expires_on, fitness_expires_on,
    next_paper_expiry_on, next_service_on, next_service_km, last_service_on,
    breakdown_count, created_by_email
) VALUES
    ('10000000-0000-0000-0000-000000000001', 'CAR-01', 'MH12FG1001', 'CAR', 'Maruti Suzuki', 'Swift', 2023, 'PETROL', 'MANUAL', true, 'MA3EJKD1S00100001', 'K12N1000001', '2023-02-15', 42500, 'AVAILABLE', '2027-02-14', '2027-05-10', '2028-02-14', '2027-02-14', '2027-01-20', 45000, '2026-07-20', 0, 'seed@firstgear.local'),
    ('10000000-0000-0000-0000-000000000002', 'CAR-02', 'MH12FG1002', 'CAR', 'Maruti Suzuki', 'Swift', 2023, 'PETROL', 'MANUAL', true, 'MA3EJKD1S00100002', 'K12N1000002', '2023-02-15', 39800, 'AVAILABLE', '2027-02-14', '2027-04-20', '2028-02-14', '2027-02-14', '2027-01-25', 42000, '2026-07-25', 0, 'seed@firstgear.local'),
    ('10000000-0000-0000-0000-000000000003', 'CAR-03', 'MH12FG1003', 'CAR', 'Hyundai', 'Grand i10 Nios', 2023, 'PETROL', 'MANUAL', true, 'MALB351CLPM100003', 'G4LA1000003', '2023-04-10', 36200, 'AVAILABLE', '2027-04-09', '2027-03-15', '2028-04-09', '2027-03-15', '2027-02-05', 40000, '2026-08-05', 0, 'seed@firstgear.local'),
    ('10000000-0000-0000-0000-000000000004', 'CAR-04', 'MH12FG1004', 'CAR', 'Hyundai', 'Grand i10 Nios', 2023, 'CNG', 'MANUAL', true, 'MALB351CLPM100004', 'G4LA1000004', '2023-04-10', 48100, 'AVAILABLE', '2027-04-09', '2027-02-01', '2028-04-09', '2027-02-01', '2027-01-10', 50000, '2026-07-10', 0, 'seed@firstgear.local'),
    ('10000000-0000-0000-0000-000000000005', 'CAR-05', 'MH12FG1005', 'CAR', 'Maruti Suzuki', 'WagonR', 2022, 'CNG', 'MANUAL', true, 'MA3JMT81S00100005', 'K10C1000005', '2022-09-01', 55400, 'AVAILABLE', '2027-08-31', '2027-01-18', '2027-08-31', '2027-01-18', '2027-01-05', 56000, '2026-07-05', 0, 'seed@firstgear.local'),
    ('10000000-0000-0000-0000-000000000006', 'CAR-06', 'MH12FG1006', 'CAR', 'Maruti Suzuki', 'WagonR', 2022, 'CNG', 'MANUAL', true, 'MA3JMT81S00100006', 'K10C1000006', '2022-09-01', 52900, 'AVAILABLE', '2027-08-31', '2027-03-01', '2027-08-31', '2027-03-01', '2027-02-15', 55000, '2026-08-15', 0, 'seed@firstgear.local'),
    ('10000000-0000-0000-0000-000000000007', 'CAR-07', 'MH12FG1007', 'CAR', 'Tata', 'Tiago', 2024, 'PETROL', 'MANUAL', true, 'MAT626261R1100007', 'REV1000007', '2024-01-20', 22400, 'AVAILABLE', '2027-01-19', '2027-06-20', '2029-01-19', '2027-01-19', '2027-03-01', 25000, '2026-09-01', 0, 'seed@firstgear.local'),
    ('10000000-0000-0000-0000-000000000008', 'CAR-08', 'MH12FG1008', 'CAR', 'Tata', 'Tiago', 2024, 'PETROL', 'MANUAL', true, 'MAT626261R1100008', 'REV1000008', '2024-01-20', 21100, 'AVAILABLE', '2027-01-19', '2027-06-25', '2029-01-19', '2027-01-19', '2027-03-05', 25000, '2026-09-05', 0, 'seed@firstgear.local'),
    ('10000000-0000-0000-0000-000000000009', 'CAR-09', 'MH12FG1009', 'CAR', 'Maruti Suzuki', 'Alto K10', 2024, 'PETROL', 'MANUAL', true, 'MA3EUA61S00100009', 'K10C1000009', '2024-05-12', 18750, 'AVAILABLE', '2027-05-11', '2027-05-11', '2029-05-11', '2027-05-11', '2027-04-10', 22000, '2026-10-10', 0, 'seed@firstgear.local'),
    ('10000000-0000-0000-0000-000000000010', 'CAR-10', 'MH12FG1010', 'CAR', 'Maruti Suzuki', 'Alto K10', 2024, 'PETROL', 'AUTOMATIC', true, 'MA3EUA61S00100010', 'K10C1000010', '2024-05-12', 16900, 'AVAILABLE', '2027-05-11', '2027-05-11', '2029-05-11', '2027-05-11', '2027-04-12', 20000, '2026-10-12', 0, 'seed@firstgear.local'),
    ('10000000-0000-0000-0000-000000000011', 'CAR-11', 'MH12FG1011', 'CAR', 'Hyundai', 'Aura', 2023, 'DIESEL', 'MANUAL', true, 'MALB541ULPM100011', 'D4FA1000011', '2023-11-05', 31200, 'AVAILABLE', '2027-11-04', '2027-04-05', '2028-11-04', '2027-04-05', '2027-02-20', 35000, '2026-08-20', 0, 'seed@firstgear.local'),
    ('10000000-0000-0000-0000-000000000012', 'CAR-12', 'MH12FG1012', 'CAR', 'Maruti Suzuki', 'Dzire', 2024, 'PETROL', 'AUTOMATIC', true, 'MA3EJKD2S00100012', 'Z12E1000012', '2024-08-18', 14300, 'AVAILABLE', '2027-08-17', '2027-08-17', '2029-08-17', '2027-08-17', '2027-05-18', 20000, '2026-11-18', 0, 'seed@firstgear.local'),
    ('20000000-0000-0000-0000-000000000001', 'SCOOTER-01', 'MH12FG2001', 'SCOOTER', 'Honda', 'Activa 6G', 2023, 'PETROL', 'AUTOMATIC', false, 'ME4JF509BP0200001', 'JF50E2000001', '2023-03-10', 18200, 'AVAILABLE', '2027-03-09', '2027-03-09', '2028-03-09', '2027-03-09', '2027-01-30', 20000, '2026-07-30', 0, 'seed@firstgear.local'),
    ('20000000-0000-0000-0000-000000000002', 'SCOOTER-02', 'MH12FG2002', 'SCOOTER', 'Honda', 'Activa 6G', 2023, 'PETROL', 'AUTOMATIC', false, 'ME4JF509BP0200002', 'JF50E2000002', '2023-03-10', 17500, 'AVAILABLE', '2027-03-09', '2027-04-15', '2028-03-09', '2027-03-09', '2027-02-10', 20000, '2026-08-10', 0, 'seed@firstgear.local'),
    ('20000000-0000-0000-0000-000000000003', 'SCOOTER-03', 'MH12FG2003', 'SCOOTER', 'TVS', 'Jupiter', 2024, 'PETROL', 'AUTOMATIC', false, 'MD626BG43R0200003', 'BG4E2000003', '2024-02-01', 11400, 'AVAILABLE', '2027-01-31', '2027-02-01', '2029-01-31', '2027-01-31', '2027-03-15', 14000, '2026-09-15', 0, 'seed@firstgear.local'),
    ('20000000-0000-0000-0000-000000000004', 'SCOOTER-04', 'MH12FG2004', 'SCOOTER', 'TVS', 'Jupiter', 2024, 'PETROL', 'AUTOMATIC', false, 'MD626BG43R0200004', 'BG4E2000004', '2024-02-01', 10900, 'AVAILABLE', '2027-01-31', '2027-02-01', '2029-01-31', '2027-01-31', '2027-03-20', 14000, '2026-09-20', 0, 'seed@firstgear.local'),
    ('20000000-0000-0000-0000-000000000005', 'SCOOTER-05', 'MH12FG2005', 'SCOOTER', 'Ather', '450S', 2024, 'ELECTRIC', 'AUTOMATIC', false, 'MYH450S24R0200005', 'ATEM2000005', '2024-06-15', 8600, 'AVAILABLE', '2027-06-14', NULL, '2029-06-14', '2027-06-14', '2027-06-01', 12000, '2026-12-01', 0, 'seed@firstgear.local'),
    ('20000000-0000-0000-0000-000000000006', 'SCOOTER-06', 'MH12FG2006', 'SCOOTER', 'Ola', 'S1 Air', 2024, 'ELECTRIC', 'AUTOMATIC', false, 'P53OLSA24R0200006', 'OLEM2000006', '2024-07-01', 7900, 'AVAILABLE', '2027-06-30', NULL, '2029-06-30', '2027-06-30', '2027-06-15', 12000, '2026-12-05', 0, 'seed@firstgear.local')
ON CONFLICT (code) DO NOTHING;

-- Seed current INSURANCE, PUC (non-electric), and FITNESS documents matching vehicle rows
INSERT INTO fleet.vehicle_document (
    vehicle_id, vehicle_code, registration_no, doc_type, document_no, issuer,
    issued_on, expires_on, cost, is_current, created_by_email
)
SELECT
    v.id, v.code, v.registration_no, 'INSURANCE',
    'INS-' || v.registration_no || '-2026', 'ICICI Lombard',
    (v.insurance_expires_on - INTERVAL '1 year')::date, v.insurance_expires_on,
    CASE WHEN v.vehicle_type = 'CAR' THEN 12500.00 ELSE 2200.00 END,
    true, 'seed@firstgear.local'
FROM fleet.vehicle v
WHERE v.insurance_expires_on IS NOT NULL
  AND NOT EXISTS (
      SELECT 1 FROM fleet.vehicle_document d
      WHERE d.vehicle_id = v.id AND d.doc_type = 'INSURANCE' AND d.is_current = true
  );

INSERT INTO fleet.vehicle_document (
    vehicle_id, vehicle_code, registration_no, doc_type, document_no, issuer,
    issued_on, expires_on, cost, is_current, created_by_email
)
SELECT
    v.id, v.code, v.registration_no, 'PUC',
    'PUC-' || v.registration_no || '-2026', 'Pune RTO Authorized PUC Centre',
    (v.puc_expires_on - INTERVAL '6 months')::date, v.puc_expires_on,
    CASE WHEN v.vehicle_type = 'CAR' THEN 150.00 ELSE 80.00 END,
    true, 'seed@firstgear.local'
FROM fleet.vehicle v
WHERE v.puc_expires_on IS NOT NULL
  AND NOT EXISTS (
      SELECT 1 FROM fleet.vehicle_document d
      WHERE d.vehicle_id = v.id AND d.doc_type = 'PUC' AND d.is_current = true
  );

INSERT INTO fleet.vehicle_document (
    vehicle_id, vehicle_code, registration_no, doc_type, document_no, issuer,
    issued_on, expires_on, cost, is_current, created_by_email
)
SELECT
    v.id, v.code, v.registration_no, 'FITNESS',
    'FIT-' || v.registration_no, 'RTO Pune (MH-12)',
    v.registered_on, v.fitness_expires_on,
    CASE WHEN v.vehicle_type = 'CAR' THEN 1200.00 ELSE 400.00 END,
    true, 'seed@firstgear.local'
FROM fleet.vehicle v
WHERE v.fitness_expires_on IS NOT NULL
  AND NOT EXISTS (
      SELECT 1 FROM fleet.vehicle_document d
      WHERE d.vehicle_id = v.id AND d.doc_type = 'FITNESS' AND d.is_current = true
  );
