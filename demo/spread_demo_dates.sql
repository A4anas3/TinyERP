-- =============================================================================
-- demo/spread_demo_dates.sql
-- WARNING: DEMO DATABASE ONLY. NEVER run this against a real school database!
--
-- Why this exists (WP12 step 2 / M34):
--   Loading demo data via the API stamps every record with today's date, so the
--   owner dashboard shows one giant spike on today and zeros on the prior 29 days.
--   This script deterministically spreads dates across the last 30 days
--   (CURRENT_DATE - 29 .. CURRENT_DATE) and rebuilds finance.daily_summary and
--   finance.daily_course_summary — INCLUDING non-money counts (enquiries,
--   enquiries_converted, enrolments, breakdowns, first_tests_taken,
--   first_tests_passed, and lesson counts) that SummaryReconciliationService
--   does not rebuild (M34).
--
-- Safe before AND after WP5 merges: training.lesson updates are guarded by
-- to_regclass('training.lesson') IS NOT NULL.
-- =============================================================================

BEGIN;

-- 1. Spread learner.enquiry dates across the last 30 days
WITH ranked AS (
    SELECT id,
           ((ROW_NUMBER() OVER (ORDER BY created_at, id) - 1) % 30)::int AS day_offset
    FROM learner.enquiry
)
UPDATE learner.enquiry e
SET created_at = ((CURRENT_DATE - (29 - r.day_offset))::timestamp AT TIME ZONE 'Asia/Kolkata')
                 + make_interval(hours => 9 + (r.day_offset % 8), mins => (r.day_offset * 7) % 60),
    updated_at = ((CURRENT_DATE - (29 - r.day_offset))::timestamp AT TIME ZONE 'Asia/Kolkata')
                 + make_interval(hours => 10 + (r.day_offset % 8)),
    converted_at = CASE
        WHEN e.converted_at IS NOT NULL THEN
            LEAST(
                now(),
                ((CURRENT_DATE - (29 - r.day_offset))::timestamp AT TIME ZONE 'Asia/Kolkata')
                + make_interval(days => (r.day_offset % 3), hours => 11)
            )
        ELSE NULL
    END
FROM ranked r
WHERE e.id = r.id;

-- Keep enquiry follow-ups aligned near their parent enquiry
UPDATE learner.enquiry_follow_up f
SET done_at = LEAST(now(), e.created_at + INTERVAL '2 hours'),
    created_at = LEAST(now(), e.created_at + INTERVAL '2 hours'),
    updated_at = LEAST(now(), e.created_at + INTERVAL '2 hours')
FROM learner.enquiry e
WHERE f.enquiry_id = e.id;

-- 2. Spread learner.learner & learner.enrolment dates to match their enquiry
UPDATE learner.learner l
SET created_at = COALESCE(e.converted_at, e.created_at, l.created_at),
    updated_at = COALESCE(e.converted_at, e.created_at, l.updated_at)
FROM learner.enquiry e
WHERE l.enquiry_id = e.id;

UPDATE learner.enrolment en
SET created_at = l.created_at,
    signed_at = CASE WHEN en.signed_at IS NOT NULL THEN LEAST(now(), l.created_at + INTERVAL '1 hour') ELSE NULL END,
    activated_at = CASE WHEN en.activated_at IS NOT NULL THEN LEAST(now(), l.created_at + INTERVAL '1 hour') ELSE NULL END,
    updated_at = LEAST(now(), l.created_at + INTERVAL '1 hour')
FROM learner.learner l
WHERE en.learner_id = l.id;

-- 3. Spread RTO test dates for completed tests across the last 30 days
WITH ranked_tests AS (
    SELECT id,
           ((ROW_NUMBER() OVER (ORDER BY slot_at, id) - 1) % 25)::int AS day_offset
    FROM learner.rto_test
    WHERE status IN ('PASSED', 'FAILED', 'ABSENT')
)
UPDATE learner.rto_test t
SET slot_at = ((CURRENT_DATE - (24 - r.day_offset))::timestamp AT TIME ZONE 'Asia/Kolkata')
              + INTERVAL '10 hours',
    result_at = ((CURRENT_DATE - (24 - r.day_offset))::timestamp AT TIME ZONE 'Asia/Kolkata')
                + INTERVAL '13 hours',
    updated_at = ((CURRENT_DATE - (24 - r.day_offset))::timestamp AT TIME ZONE 'Asia/Kolkata')
                 + INTERVAL '13 hours'
FROM ranked_tests r
WHERE t.id = r.id;

-- 4. Spread fleet activity dates across the last 30 days
WITH ranked_fuel AS (
    SELECT id, ((ROW_NUMBER() OVER (ORDER BY filled_at, id) - 1) % 30)::int AS day_offset
    FROM fleet.fuel_log
)
UPDATE fleet.fuel_log f
SET filled_at = ((CURRENT_DATE - (29 - r.day_offset))::timestamp AT TIME ZONE 'Asia/Kolkata')
                + make_interval(hours => 7 + (r.day_offset % 10)),
    created_at = ((CURRENT_DATE - (29 - r.day_offset))::timestamp AT TIME ZONE 'Asia/Kolkata')
                 + make_interval(hours => 8 + (r.day_offset % 10))
FROM ranked_fuel r
WHERE f.id = r.id;

WITH ranked_bd AS (
    SELECT id, ((ROW_NUMBER() OVER (ORDER BY reported_at, id) - 1) % 28)::int AS day_offset
    FROM fleet.breakdown
)
UPDATE fleet.breakdown b
SET reported_at = ((CURRENT_DATE - (27 - r.day_offset))::timestamp AT TIME ZONE 'Asia/Kolkata')
                  + INTERVAL '8 hours',
    acknowledged_at = CASE
        WHEN b.acknowledged_at IS NOT NULL THEN
            ((CURRENT_DATE - (27 - r.day_offset))::timestamp AT TIME ZONE 'Asia/Kolkata') + INTERVAL '8 hours 20 minutes'
        ELSE NULL
    END,
    resolved_at = CASE
        WHEN b.resolved_at IS NOT NULL THEN
            ((CURRENT_DATE - (27 - r.day_offset))::timestamp AT TIME ZONE 'Asia/Kolkata') + INTERVAL '17 hours'
        ELSE NULL
    END,
    created_at = ((CURRENT_DATE - (27 - r.day_offset))::timestamp AT TIME ZONE 'Asia/Kolkata') + INTERVAL '8 hours'
FROM ranked_bd r
WHERE b.id = r.id;

WITH ranked_svc AS (
    SELECT id, ((ROW_NUMBER() OVER (ORDER BY planned_from, id) - 1) % 25)::int AS day_offset
    FROM fleet.service_record
    WHERE status = 'DONE'
)
UPDATE fleet.service_record s
SET planned_from = ((CURRENT_DATE - (24 - r.day_offset))::timestamp AT TIME ZONE 'Asia/Kolkata') + INTERVAL '9 hours',
    planned_to = ((CURRENT_DATE - (24 - r.day_offset))::timestamp AT TIME ZONE 'Asia/Kolkata') + INTERVAL '18 hours',
    actual_in_at = ((CURRENT_DATE - (24 - r.day_offset))::timestamp AT TIME ZONE 'Asia/Kolkata') + INTERVAL '9 hours',
    actual_out_at = ((CURRENT_DATE - (24 - r.day_offset))::timestamp AT TIME ZONE 'Asia/Kolkata') + INTERVAL '18 hours'
FROM ranked_svc r
WHERE s.id = r.id;

-- 5. Spread finance invoice, line, instalment, payment, expense & teaching entry dates
WITH ranked_inv AS (
    SELECT id,
           ((ROW_NUMBER() OVER (ORDER BY created_at, id) - 1) % 30)::int AS day_offset
    FROM finance.invoice
)
UPDATE finance.invoice i
SET issued_on = CURRENT_DATE - (29 - r.day_offset),
    created_at = ((CURRENT_DATE - (29 - r.day_offset))::timestamp AT TIME ZONE 'Asia/Kolkata') + INTERVAL '11 hours',
    updated_at = ((CURRENT_DATE - (29 - r.day_offset))::timestamp AT TIME ZONE 'Asia/Kolkata') + INTERVAL '11 hours'
FROM ranked_inv r
WHERE i.id = r.id;

UPDATE finance.invoice_line il
SET issued_on = i.issued_on
FROM finance.invoice i
WHERE il.invoice_id = i.id;

UPDATE finance.instalment inst
SET due_on = CASE
    WHEN inst.instalment_no = 1 THEN i.issued_on
    ELSE inst.due_on
END
FROM finance.invoice i
WHERE inst.invoice_id = i.id;

UPDATE finance.payment p
SET paid_at = LEAST(
        now(),
        (i.issued_on::timestamp AT TIME ZONE 'Asia/Kolkata') + INTERVAL '12 hours'
    ),
    created_at = LEAST(
        now(),
        (i.issued_on::timestamp AT TIME ZONE 'Asia/Kolkata') + INTERVAL '12 hours'
    )
FROM finance.invoice i
WHERE p.invoice_id = i.id;

WITH ranked_exp AS (
    SELECT id,
           ((ROW_NUMBER() OVER (ORDER BY expense_on, id) - 1) % 30)::int AS day_offset
    FROM finance.expense
)
UPDATE finance.expense ex
SET expense_on = CURRENT_DATE - (29 - r.day_offset)
FROM ranked_exp r
WHERE ex.id = r.id;

WITH ranked_te AS (
    SELECT id,
           ((ROW_NUMBER() OVER (ORDER BY taught_on, id) - 1) % 30)::int AS day_offset
    FROM finance.teaching_entry
)
UPDATE finance.teaching_entry te
SET taught_on = CURRENT_DATE - (29 - r.day_offset)
FROM ranked_te r
WHERE te.id = r.id;

-- Optional: spread training.lesson timestamps when WP5 has been merged
DO $$
BEGIN
    IF to_regclass('training.lesson') IS NOT NULL THEN
        EXECUTE $q$
            WITH ranked_l AS (
                SELECT id,
                       ((ROW_NUMBER() OVER (ORDER BY from_at, id) - 1) % 28)::int AS day_offset
                FROM training.lesson
                WHERE status IN ('COMPLETED', 'LATE_CANCELLED', 'NO_SHOW')
            )
            UPDATE training.lesson l
            SET from_at = ((CURRENT_DATE - (27 - r.day_offset))::timestamp AT TIME ZONE 'Asia/Kolkata')
                          + make_interval(hours => 7 + (r.day_offset % 10)),
                to_at = ((CURRENT_DATE - (27 - r.day_offset))::timestamp AT TIME ZONE 'Asia/Kolkata')
                        + make_interval(hours => 7 + (r.day_offset % 10), mins => 45),
                busy_from_at = ((CURRENT_DATE - (27 - r.day_offset))::timestamp AT TIME ZONE 'Asia/Kolkata')
                               + make_interval(hours => 6 + (r.day_offset % 10), mins => 45),
                busy_to_at = ((CURRENT_DATE - (27 - r.day_offset))::timestamp AT TIME ZONE 'Asia/Kolkata')
                             + make_interval(hours => 7 + (r.day_offset % 10), mins => 45)
            FROM ranked_l r
            WHERE l.id = r.id
        $q$;
    END IF;
END $$;

-- 6. Recompute overdue amounts on learner_account for past-due open instalments
UPDATE finance.learner_account la
SET overdue_amount = COALESCE(sub.overdue_sum, 0.00),
    updated_at = now()
FROM (
    SELECT la2.learner_id,
           SUM(CASE WHEN inst.status IN ('PENDING', 'PART_PAID')
                         AND inst.due_on IS NOT NULL
                         AND inst.due_on < CURRENT_DATE
                    THEN GREATEST(inst.amount - inst.paid_amount, 0.00)
                    ELSE 0.00 END) AS overdue_sum
    FROM finance.learner_account la2
    LEFT JOIN finance.instalment inst ON inst.learner_id = la2.learner_id
    GROUP BY la2.learner_id
) sub
WHERE la.learner_id = sub.learner_id;

-- 7. Rebuild finance.daily_summary for the full 30-day window
--    (includes money figures AND non-money counts that SummaryReconciliationService omits per M34)
DELETE FROM finance.daily_summary
WHERE summary_on BETWEEN CURRENT_DATE - 29 AND CURRENT_DATE;

WITH days AS (
    SELECT generate_series(CURRENT_DATE - 29, CURRENT_DATE, INTERVAL '1 day')::date AS d
),
inv_agg AS (
    SELECT issued_on AS d,
           COALESCE(SUM(taxable_amount), 0.00) AS billed_net,
           COALESCE(SUM(cgst_amount + sgst_amount), 0.00) AS gst_billed,
           COALESCE(SUM(government_fee_total), 0.00) AS government_fees_billed,
           COUNT(*) FILTER (WHERE enrolment_id IS NOT NULL) AS enrolments
    FROM finance.invoice
    WHERE status <> 'CANCELLED'
      AND issued_on BETWEEN CURRENT_DATE - 29 AND CURRENT_DATE
    GROUP BY issued_on
),
pay_agg AS (
    SELECT (paid_at AT TIME ZONE 'Asia/Kolkata')::date AS d,
           COALESCE(SUM(amount) FILTER (WHERE entry_type = 'RECEIPT' AND mode = 'CASH'), 0.00) AS received_cash,
           COALESCE(SUM(amount) FILTER (WHERE entry_type = 'RECEIPT' AND mode = 'CARD'), 0.00) AS received_card,
           COALESCE(SUM(amount) FILTER (WHERE entry_type = 'RECEIPT' AND mode = 'UPI'), 0.00) AS received_upi,
           COALESCE(SUM(amount) FILTER (WHERE entry_type = 'REFUND'), 0.00) AS refunds
    FROM finance.payment
    WHERE (paid_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN CURRENT_DATE - 29 AND CURRENT_DATE
    GROUP BY (paid_at AT TIME ZONE 'Asia/Kolkata')::date
),
exp_agg AS (
    SELECT expense_on AS d,
           COALESCE(SUM(amount), 0.00) AS expenses
    FROM finance.expense
    WHERE expense_on BETWEEN CURRENT_DATE - 29 AND CURRENT_DATE
    GROUP BY expense_on
),
enq_agg AS (
    SELECT (created_at AT TIME ZONE 'Asia/Kolkata')::date AS d,
           COUNT(*) AS enquiries,
           COUNT(*) FILTER (WHERE status = 'CONVERTED') AS enquiries_converted
    FROM learner.enquiry
    WHERE (created_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN CURRENT_DATE - 29 AND CURRENT_DATE
    GROUP BY (created_at AT TIME ZONE 'Asia/Kolkata')::date
),
bd_agg AS (
    SELECT (reported_at AT TIME ZONE 'Asia/Kolkata')::date AS d,
           COUNT(*) AS breakdowns
    FROM fleet.breakdown
    WHERE (reported_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN CURRENT_DATE - 29 AND CURRENT_DATE
    GROUP BY (reported_at AT TIME ZONE 'Asia/Kolkata')::date
),
rto_agg AS (
    SELECT (slot_at AT TIME ZONE 'Asia/Kolkata')::date AS d,
           COUNT(*) AS first_tests_taken,
           COUNT(*) FILTER (WHERE status = 'PASSED') AS first_tests_passed
    FROM learner.rto_test
    WHERE test_type = 'DRIVING'
      AND attempt_no = 1
      AND status IN ('PASSED', 'FAILED', 'ABSENT')
      AND (slot_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN CURRENT_DATE - 29 AND CURRENT_DATE
    GROUP BY (slot_at AT TIME ZONE 'Asia/Kolkata')::date
),
lesson_agg AS (
    SELECT taught_on AS d,
           COUNT(*) AS lessons_completed
    FROM finance.teaching_entry
    WHERE taught_on BETWEEN CURRENT_DATE - 29 AND CURRENT_DATE
    GROUP BY taught_on
)
INSERT INTO finance.daily_summary (
    summary_on,
    enquiries,
    enquiries_converted,
    enrolments,
    lessons_completed,
    lessons_late_cancelled,
    lessons_no_show,
    billed_net,
    gst_billed,
    government_fees_billed,
    received_cash,
    received_card,
    received_upi,
    refunds,
    expenses,
    breakdowns,
    first_tests_taken,
    first_tests_passed
)
SELECT
    days.d,
    COALESCE(enq_agg.enquiries, 0),
    COALESCE(enq_agg.enquiries_converted, 0),
    COALESCE(inv_agg.enrolments, 0),
    COALESCE(lesson_agg.lessons_completed, 0),
    0,
    0,
    COALESCE(inv_agg.billed_net, 0.00),
    COALESCE(inv_agg.gst_billed, 0.00),
    COALESCE(inv_agg.government_fees_billed, 0.00),
    COALESCE(pay_agg.received_cash, 0.00),
    COALESCE(pay_agg.received_card, 0.00),
    COALESCE(pay_agg.received_upi, 0.00),
    COALESCE(pay_agg.refunds, 0.00),
    COALESCE(exp_agg.expenses, 0.00),
    COALESCE(bd_agg.breakdowns, 0),
    COALESCE(rto_agg.first_tests_taken, 0),
    COALESCE(rto_agg.first_tests_passed, 0)
FROM days
LEFT JOIN inv_agg    ON inv_agg.d = days.d
LEFT JOIN pay_agg    ON pay_agg.d = days.d
LEFT JOIN exp_agg    ON exp_agg.d = days.d
LEFT JOIN enq_agg    ON enq_agg.d = days.d
LEFT JOIN bd_agg     ON bd_agg.d = days.d
LEFT JOIN rto_agg    ON rto_agg.d = days.d
LEFT JOIN lesson_agg ON lesson_agg.d = days.d
WHERE COALESCE(enq_agg.enquiries, 0) > 0
   OR COALESCE(inv_agg.enrolments, 0) > 0
   OR COALESCE(inv_agg.billed_net, 0) > 0
   OR COALESCE(inv_agg.government_fees_billed, 0) > 0
   OR COALESCE(pay_agg.received_cash, 0) > 0
   OR COALESCE(pay_agg.received_card, 0) > 0
   OR COALESCE(pay_agg.received_upi, 0) > 0
   OR COALESCE(pay_agg.refunds, 0) > 0
   OR COALESCE(exp_agg.expenses, 0) > 0
   OR COALESCE(bd_agg.breakdowns, 0) > 0
   OR COALESCE(rto_agg.first_tests_taken, 0) > 0
   OR COALESCE(lesson_agg.lessons_completed, 0) > 0;

-- 8. Rebuild finance.daily_course_summary for the full 30-day window
DELETE FROM finance.daily_course_summary
WHERE summary_on BETWEEN CURRENT_DATE - 29 AND CURRENT_DATE;

INSERT INTO finance.daily_course_summary (
    summary_on,
    course_code,
    course_name,
    income_type,
    enrolments,
    billed_net
)
SELECT
    il.issued_on,
    COALESCE(il.course_code, 'GENERAL'),
    COALESCE(MAX(il.course_name), 'General'),
    il.income_type,
    COUNT(*) FILTER (WHERE il.income_type = 'COURSE_FEE'),
    COALESCE(SUM(il.taxable_amount), 0.00)
FROM finance.invoice_line il
WHERE il.invoice_status <> 'CANCELLED'
  AND il.income_type <> 'GOVERNMENT_FEE'
  AND il.issued_on BETWEEN CURRENT_DATE - 29 AND CURRENT_DATE
GROUP BY il.issued_on, COALESCE(il.course_code, 'GENERAL'), il.income_type;

COMMIT;
