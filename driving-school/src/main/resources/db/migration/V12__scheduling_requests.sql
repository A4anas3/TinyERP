CREATE TABLE learner.scheduling_request (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    learner_id uuid NOT NULL REFERENCES learner.learner(id),
    channel text NOT NULL CHECK (channel IN ('CALL', 'WHATSAPP', 'IN_PERSON')),
    request_text varchar(500) NOT NULL,
    recorded_by text NOT NULL,
    recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX scheduling_request_history ON learner.scheduling_request (learner_id, recorded_at DESC);
