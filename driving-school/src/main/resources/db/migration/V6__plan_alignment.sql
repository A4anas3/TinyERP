-- V6__plan_alignment.sql
-- Corrections found while checking the merged modules against the plan. V4 stays reserved for training.

-- The refresher course is for any licence holder, so it must accept car and scooter lessons. ANY exists for this.
-- Only the untouched seed row is changed; a course the owner has already edited is left alone.
UPDATE learner.course
SET vehicle_type = 'ANY', updated_at = now()
WHERE code = 'REFRESHER' AND vehicle_type = 'CAR' AND version = 0;

-- V3 seeded papers with a cost but without the matching monthly total and expense. Correcting such a paper would then
-- push the month's total below zero, so untouched seed papers start without a cost.
UPDATE fleet.vehicle_document
SET cost = NULL, updated_at = now()
WHERE created_by_email = 'seed@firstgear.local' AND version = 0;
