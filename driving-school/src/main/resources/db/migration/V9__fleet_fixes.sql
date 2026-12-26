-- =============================================================================
-- V9__fleet_fixes.sql
-- WP3 fleet fixes:
--   F10: Save breakdown resolve note in fleet.breakdown.resolve_note
--   F26: Prevent overlapping manual trips in fleet.vehicle_usage_log
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE fleet.breakdown
    ADD COLUMN IF NOT EXISTS resolve_note text;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'ex_vehicle_usage_log_manual_no_overlap'
          AND conrelid = 'fleet.vehicle_usage_log'::regclass
    ) THEN
        ALTER TABLE fleet.vehicle_usage_log
            ADD CONSTRAINT ex_vehicle_usage_log_manual_no_overlap
            EXCLUDE USING gist (
                vehicle_id WITH =,
                tstzrange(from_at, COALESCE(to_at, 'infinity'::timestamptz), '[)') WITH &&
            )
            WHERE (lesson_id IS NULL);
    END IF;
END $$;
