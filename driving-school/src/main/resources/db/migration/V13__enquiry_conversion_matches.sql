-- Keep the number as entered for display. Different people can share one phone.
CREATE FUNCTION learner.phone_key(raw_phone text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
    SELECT nullif(regexp_replace(regexp_replace(raw_phone, '[^0-9]', '', 'g'),
                                 '^(0091|91|0)(?=[0-9]{10}$)', ''), '')
$$;

CREATE INDEX idx_learner_phone_key ON learner.learner (learner.phone_key(phone));
CREATE INDEX idx_enquiry_converted_learner ON learner.enquiry (learner_id, converted_at DESC)
    WHERE learner_id IS NOT NULL;
