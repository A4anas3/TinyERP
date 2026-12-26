-- V11__training_progress.sql
-- FirstGear Driving School ERP - Training Progress module (WP6):
-- skills, lesson notes, skill progress, learner feedback, classes/simulator/attendance,
-- question bank, mock tests, readiness, and WP6's local package copy for /me & parent lookup.

CREATE EXTENSION IF NOT EXISTS btree_gist;

-- ============================================================================
-- New settings owned by training progress (idempotent)
-- ============================================================================
INSERT INTO common.setting (setting_key, setting_value, description) VALUES
    ('mock_time_limit_minutes', '15', 'Time limit for one mock learner licence test (minutes)'),
    ('simulator_minutes',       '30', 'Default duration of a simulator session (minutes)'),
    ('note_edit_hours',         '48', 'Hours after lesson completion during which the instructor can edit the note')
ON CONFLICT (setting_key) DO NOTHING;

-- ============================================================================
-- training.progress_package_copy
-- Local copy populated from EnrolmentActivated / LearnerContactChanged /
-- EnrolmentCancelled because training.api.LessonQuery does not yet expose
-- lookup by learnerEmail / parentEmail.
-- ============================================================================
CREATE TABLE training.progress_package_copy (
    id                  uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at          timestamptz  NOT NULL DEFAULT now(),
    updated_at          timestamptz  NOT NULL DEFAULT now(),
    created_by_email    text,
    version             bigint       NOT NULL DEFAULT 0,
    enrolment_id        uuid         NOT NULL,
    learner_id          uuid         NOT NULL,
    learner_name        text         NOT NULL,
    learner_phone       text,
    learner_email       text,
    parent_email        text,
    parent_can_view     boolean      NOT NULL DEFAULT false,
    course_code         text,
    vehicle_type        text         NOT NULL,
    includes_theory     boolean      NOT NULL DEFAULT false,
    includes_road_signs boolean      NOT NULL DEFAULT false,
    simulator_sessions  integer      NOT NULL DEFAULT 0,
    status              text         NOT NULL DEFAULT 'ACTIVE',
    activated_at        timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT uq_progress_pkg_enrolment UNIQUE (enrolment_id),
    CONSTRAINT chk_progress_pkg_vehicle CHECK (vehicle_type IN ('CAR', 'SCOOTER')),
    CONSTRAINT chk_progress_pkg_status CHECK (status IN ('ACTIVE', 'COMPLETED', 'CANCELLED')),
    CONSTRAINT chk_progress_pkg_sim CHECK (simulator_sessions >= 0)
);

CREATE INDEX idx_progress_pkg_learner ON training.progress_package_copy (learner_id, vehicle_type);
CREATE INDEX idx_progress_pkg_learner_email ON training.progress_package_copy (lower(learner_email)) WHERE learner_email IS NOT NULL;
CREATE INDEX idx_progress_pkg_parent_email ON training.progress_package_copy (lower(parent_email)) WHERE parent_email IS NOT NULL;

-- ============================================================================
-- training.skill
-- ============================================================================
CREATE TABLE training.skill (
    id                uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at        timestamptz  NOT NULL DEFAULT now(),
    updated_at        timestamptz  NOT NULL DEFAULT now(),
    created_by_email  text,
    version           bigint       NOT NULL DEFAULT 0,
    code              text         NOT NULL,
    name              text         NOT NULL,
    vehicle_type      text         NOT NULL,
    sort_order        integer      NOT NULL,
    active            boolean      NOT NULL DEFAULT true,
    CONSTRAINT uq_skill_vehicle_code UNIQUE (vehicle_type, code),
    CONSTRAINT chk_skill_vehicle CHECK (vehicle_type IN ('CAR', 'SCOOTER'))
);

INSERT INTO training.skill (code, name, vehicle_type, sort_order, active, created_by_email) VALUES
    ('CLUTCH_CONTROL',    'Clutch control',    'CAR',     10,  true, 'seed@firstgear.local'),
    ('BRAKE_CONTROL',     'Brake control',     'CAR',     20,  true, 'seed@firstgear.local'),
    ('STEERING',          'Steering',          'CAR',     30,  true, 'seed@firstgear.local'),
    ('GEAR_CHANGE',       'Gear change',       'CAR',     40,  true, 'seed@firstgear.local'),
    ('HILL_START',        'Hill start',        'CAR',     50,  true, 'seed@firstgear.local'),
    ('REVERSE',           'Reverse',           'CAR',     60,  true, 'seed@firstgear.local'),
    ('REVERSE_PARKING',   'Reverse parking',   'CAR',     70,  true, 'seed@firstgear.local'),
    ('LANE_AND_MIRRORS',  'Lane and mirrors',  'CAR',     80,  true, 'seed@firstgear.local'),
    ('DRIVING_IN_TRAFFIC','Driving in traffic','CAR',     90,  true, 'seed@firstgear.local'),
    ('U_TURN',            'U-turn',            'CAR',     100, true, 'seed@firstgear.local'),
    ('BALANCE',           'Balance',           'SCOOTER', 10,  true, 'seed@firstgear.local'),
    ('BRAKE_CONTROL',     'Brake control',     'SCOOTER', 20,  true, 'seed@firstgear.local'),
    ('SLOW_RIDING',       'Slow riding',       'SCOOTER', 30,  true, 'seed@firstgear.local'),
    ('TURNING',           'Turning',           'SCOOTER', 40,  true, 'seed@firstgear.local'),
    ('SIGNALS_MIRRORS',   'Signals and mirrors','SCOOTER',50,  true, 'seed@firstgear.local'),
    ('RIDING_IN_TRAFFIC', 'Riding in traffic', 'SCOOTER', 60,  true, 'seed@firstgear.local')
ON CONFLICT (vehicle_type, code) DO NOTHING;

-- ============================================================================
-- training.lesson_note
-- ============================================================================
CREATE TABLE training.lesson_note (
    id                uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at        timestamptz  NOT NULL DEFAULT now(),
    updated_at        timestamptz  NOT NULL DEFAULT now(),
    created_by_email  text,
    version           bigint       NOT NULL DEFAULT 0,
    lesson_id         uuid         NOT NULL,
    lesson_no         text         NOT NULL,
    lesson_on         date         NOT NULL,
    package_lesson_no integer,
    learner_id        uuid         NOT NULL,
    learner_name      text         NOT NULL,
    vehicle_type      text         NOT NULL,
    instructor_id     uuid         NOT NULL,
    instructor_name   text         NOT NULL,
    instructor_email  text,
    status            text         NOT NULL DEFAULT 'PENDING',
    practised         text,
    overall_rating    integer,
    next_focus        text,
    staff_note        text,
    written_at        timestamptz,
    written_by_email  text,
    lesson_closed_at  timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT uq_lesson_note_lesson UNIQUE (lesson_id),
    CONSTRAINT chk_lesson_note_vehicle CHECK (vehicle_type IN ('CAR', 'SCOOTER')),
    CONSTRAINT chk_lesson_note_status CHECK (status IN ('PENDING', 'WRITTEN')),
    CONSTRAINT chk_lesson_note_rating CHECK (overall_rating IS NULL OR overall_rating BETWEEN 1 AND 4)
);

CREATE INDEX idx_lesson_note_learner_on ON training.lesson_note (learner_id, lesson_on DESC);
CREATE INDEX idx_lesson_note_instructor_status ON training.lesson_note (instructor_id, status);

-- ============================================================================
-- training.lesson_skill
-- ============================================================================
CREATE TABLE training.lesson_skill (
    id                uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at        timestamptz  NOT NULL DEFAULT now(),
    updated_at        timestamptz  NOT NULL DEFAULT now(),
    created_by_email  text,
    version           bigint       NOT NULL DEFAULT 0,
    lesson_note_id    uuid         NOT NULL REFERENCES training.lesson_note (id) ON DELETE CASCADE,
    lesson_id         uuid         NOT NULL,
    lesson_on         date         NOT NULL,
    learner_id        uuid         NOT NULL,
    vehicle_type      text         NOT NULL,
    skill_code        text         NOT NULL,
    skill_name        text         NOT NULL,
    rating            integer      NOT NULL,
    CONSTRAINT uq_lesson_skill_note_code UNIQUE (lesson_note_id, skill_code),
    CONSTRAINT chk_lesson_skill_vehicle CHECK (vehicle_type IN ('CAR', 'SCOOTER')),
    CONSTRAINT chk_lesson_skill_rating CHECK (rating BETWEEN 1 AND 4)
);

CREATE INDEX idx_lesson_skill_progress ON training.lesson_skill (learner_id, vehicle_type, skill_code, lesson_on DESC);

-- ============================================================================
-- training.learner_skill
-- ============================================================================
CREATE TABLE training.learner_skill (
    id                   uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at           timestamptz  NOT NULL DEFAULT now(),
    updated_at           timestamptz  NOT NULL DEFAULT now(),
    created_by_email     text,
    version              bigint       NOT NULL DEFAULT 0,
    learner_id           uuid         NOT NULL,
    vehicle_type         text         NOT NULL,
    skill_code           text         NOT NULL,
    skill_name           text         NOT NULL,
    sort_order           integer      NOT NULL,
    latest_rating        integer      NOT NULL,
    previous_rating      integer,
    times_practised      integer      NOT NULL,
    last_practised_on    date         NOT NULL,
    last_instructor_name text,
    CONSTRAINT uq_learner_skill UNIQUE (learner_id, vehicle_type, skill_code),
    CONSTRAINT chk_learner_skill_vehicle CHECK (vehicle_type IN ('CAR', 'SCOOTER')),
    CONSTRAINT chk_learner_skill_latest CHECK (latest_rating BETWEEN 1 AND 4),
    CONSTRAINT chk_learner_skill_prev CHECK (previous_rating IS NULL OR previous_rating BETWEEN 1 AND 4),
    CONSTRAINT chk_learner_skill_times CHECK (times_practised >= 1)
);

-- ============================================================================
-- training.lesson_feedback
-- ============================================================================
CREATE TABLE training.lesson_feedback (
    id                uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at        timestamptz  NOT NULL DEFAULT now(),
    updated_at        timestamptz  NOT NULL DEFAULT now(),
    created_by_email  text,
    version           bigint       NOT NULL DEFAULT 0,
    lesson_id         uuid         NOT NULL,
    lesson_no         text         NOT NULL,
    lesson_on         date         NOT NULL,
    learner_id        uuid         NOT NULL,
    learner_name      text         NOT NULL,
    instructor_id     uuid         NOT NULL,
    instructor_name   text         NOT NULL,
    rating            integer      NOT NULL,
    comment           text,
    handled_by_email  text,
    handled_note      text,
    handled_at        timestamptz,
    CONSTRAINT uq_lesson_feedback_lesson UNIQUE (lesson_id),
    CONSTRAINT chk_lesson_feedback_rating CHECK (rating BETWEEN 1 AND 5)
);

CREATE INDEX idx_lesson_feedback_rating_on ON training.lesson_feedback (rating, lesson_on DESC);

-- ============================================================================
-- training.class_session
-- ============================================================================
CREATE TABLE training.class_session (
    id                    uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at            timestamptz  NOT NULL DEFAULT now(),
    updated_at            timestamptz  NOT NULL DEFAULT now(),
    created_by_email      text,
    version               bigint       NOT NULL DEFAULT 0,
    session_type          text         NOT NULL,
    title                 text         NOT NULL,
    room                  text         NOT NULL,
    vehicle_type          text,
    starts_at             timestamptz  NOT NULL,
    ends_at               timestamptz  NOT NULL,
    teacher_instructor_id uuid,
    teacher_name          text         NOT NULL,
    capacity              integer      NOT NULL,
    booked_count          integer      NOT NULL DEFAULT 0,
    status                text         NOT NULL DEFAULT 'SCHEDULED',
    cancel_reason         text,
    CONSTRAINT chk_class_session_type CHECK (session_type IN ('THEORY', 'ROAD_SIGNS', 'SIMULATOR')),
    CONSTRAINT chk_class_session_vehicle CHECK (vehicle_type IS NULL OR vehicle_type IN ('CAR', 'SCOOTER')),
    CONSTRAINT chk_class_session_status CHECK (status IN ('SCHEDULED', 'DONE', 'CANCELLED')),
    CONSTRAINT chk_class_session_time CHECK (ends_at > starts_at),
    CONSTRAINT chk_class_session_capacity CHECK (capacity > 0),
    CONSTRAINT chk_class_session_booked CHECK (booked_count BETWEEN 0 AND capacity),
    CONSTRAINT ex_class_room EXCLUDE USING gist
        (room WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&)
        WHERE (status = 'SCHEDULED'),
    CONSTRAINT ex_class_teacher EXCLUDE USING gist
        (teacher_instructor_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&)
        WHERE (status = 'SCHEDULED' AND teacher_instructor_id IS NOT NULL)
);

CREATE INDEX idx_class_session_starts_type ON training.class_session (starts_at, session_type);

-- ============================================================================
-- training.class_booking
-- ============================================================================
CREATE TABLE training.class_booking (
    id                uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at        timestamptz  NOT NULL DEFAULT now(),
    updated_at        timestamptz  NOT NULL DEFAULT now(),
    created_by_email  text,
    version           bigint       NOT NULL DEFAULT 0,
    session_id        uuid         NOT NULL REFERENCES training.class_session (id) ON DELETE CASCADE,
    session_type      text         NOT NULL,
    title             text         NOT NULL,
    room              text         NOT NULL,
    starts_at         timestamptz  NOT NULL,
    ends_at           timestamptz  NOT NULL,
    package_id        uuid         NOT NULL,
    learner_id        uuid         NOT NULL,
    learner_name      text         NOT NULL,
    learner_phone     text,
    learner_email     text,
    status            text         NOT NULL DEFAULT 'BOOKED',
    booked_via        text         NOT NULL DEFAULT 'APP',
    marked_by_email   text,
    marked_at         timestamptz,
    CONSTRAINT chk_class_booking_type CHECK (session_type IN ('THEORY', 'ROAD_SIGNS', 'SIMULATOR')),
    CONSTRAINT chk_class_booking_status CHECK (status IN ('BOOKED', 'ATTENDED', 'MISSED', 'CANCELLED')),
    CONSTRAINT chk_class_booking_via CHECK (booked_via IN ('APP', 'STAFF'))
);

CREATE UNIQUE INDEX uq_class_booking_active ON training.class_booking (session_id, learner_id)
    WHERE status <> 'CANCELLED';
CREATE INDEX idx_class_booking_learner_starts ON training.class_booking (learner_id, starts_at DESC);
CREATE INDEX idx_class_booking_package_status ON training.class_booking (package_id, session_type, status);

-- ============================================================================
-- training.question
-- ============================================================================
CREATE TABLE training.question (
    id                uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at        timestamptz  NOT NULL DEFAULT now(),
    updated_at        timestamptz  NOT NULL DEFAULT now(),
    created_by_email  text,
    version           bigint       NOT NULL DEFAULT 0,
    code              text         NOT NULL,
    vehicle_type      text         NOT NULL DEFAULT 'ANY',
    topic             text         NOT NULL,
    question_text     text         NOT NULL,
    picture_path      text,
    option_1          text         NOT NULL,
    option_2          text         NOT NULL,
    option_3          text,
    option_4          text,
    correct_option    integer      NOT NULL,
    explanation       text,
    active            boolean      NOT NULL DEFAULT true,
    CONSTRAINT uq_question_code UNIQUE (code),
    CONSTRAINT chk_question_vehicle CHECK (vehicle_type IN ('ANY', 'CAR', 'SCOOTER')),
    CONSTRAINT chk_question_topic CHECK (topic IN ('ROAD_SIGN', 'TRAFFIC_RULE', 'SAFETY', 'LICENCE_RULE')),
    CONSTRAINT chk_question_correct CHECK (correct_option BETWEEN 1 AND 4)
);

-- Seed 45 active Indian road sign & driving rule questions (22 ROAD_SIGN, 10 TRAFFIC_RULE, 7 SAFETY, 6 LICENCE_RULE).
-- Must be reviewed by the driving school before real use.
INSERT INTO training.question (code, vehicle_type, topic, question_text, picture_path, option_1, option_2, option_3, option_4, correct_option, explanation, active, created_by_email) VALUES
    ('RS-01', 'ANY', 'ROAD_SIGN', 'What does an octagonal red sign reading "STOP" mean?', 'road-signs/stop.svg', 'Slow down and proceed if clear', 'Come to a complete stop before the stop line and yield', 'Sound horn and continue', 'Parking is prohibited', 2, 'STOP is a mandatory sign requiring a full halt before the stop line.', true, 'seed@firstgear.local'),
    ('RS-02', 'ANY', 'ROAD_SIGN', 'What does an inverted red-bordered white triangle sign indicate?', 'road-signs/give-way.svg', 'Give way / yield to traffic on the main road', 'No entry', 'Two-way traffic ahead', 'School ahead', 1, 'The inverted triangle is the mandatory Give Way sign.', true, 'seed@firstgear.local'),
    ('RS-03', 'ANY', 'ROAD_SIGN', 'What does a round red sign with a solid white horizontal bar mean?', 'road-signs/no-entry.svg', 'Speed limit ends', 'No parking', 'No entry', 'One-way road', 3, 'This mandatory sign strictly prohibits entry of all vehicles.', true, 'seed@firstgear.local'),
    ('RS-04', 'ANY', 'ROAD_SIGN', 'What does a circular sign with a red border and a crossed-out black horn indicate?', 'road-signs/no-horn.svg', 'Horn compulsory', 'No horn / silent zone', 'Danger ahead', 'Railway crossing', 2, 'Silent zones near hospitals and schools prohibit blowing the horn.', true, 'seed@firstgear.local'),
    ('RS-05', 'ANY', 'ROAD_SIGN', 'What does a circular red-bordered sign showing "50" inside mean?', 'road-signs/speed-limit-50.svg', 'Minimum speed 50 km/h', 'Recommended speed 50 km/h', 'Maximum speed limit 50 km/h', 'Distance 50 km ahead', 3, 'Red-bordered circular number signs set the maximum legal speed.', true, 'seed@firstgear.local'),
    ('RS-06', 'ANY', 'ROAD_SIGN', 'What does a circular red-bordered sign with a blue background and one red diagonal slash mean?', 'road-signs/no-parking.svg', 'No parking', 'No stopping or standing', 'Parking allowed for 15 minutes', 'Compulsory left turn', 1, 'A single diagonal red slash over blue indicates No Parking.', true, 'seed@firstgear.local'),
    ('RS-07', 'ANY', 'ROAD_SIGN', 'What does a circular red-bordered sign with a blue background and a red X (cross) mean?', 'road-signs/no-stopping.svg', 'No parking only', 'No stopping or standing', 'Pedestrian crossing', 'Hospital ahead', 2, 'A red X prohibits even brief stopping or standing.', true, 'seed@firstgear.local'),
    ('RS-08', 'ANY', 'ROAD_SIGN', 'What does a red-bordered circular sign with a crossed-out left-turn arrow mean?', 'road-signs/no-left-turn.svg', 'Compulsory left turn', 'No left turn', 'Left curve ahead', 'One-way left', 2, 'A diagonal bar crossing the left arrow prohibits turning left.', true, 'seed@firstgear.local'),
    ('RS-09', 'ANY', 'ROAD_SIGN', 'What does a red-bordered circular sign with a crossed-out U-turn arrow mean?', 'road-signs/no-u-turn.svg', 'U-turn compulsory', 'Roundabout ahead', 'No U-turn', 'Two-way traffic', 3, 'Do not make a U-turn where this mandatory prohibition sign is posted.', true, 'seed@firstgear.local'),
    ('RS-10', 'ANY', 'ROAD_SIGN', 'What does a red-bordered circular sign with two cars side by side, one red, mean?', 'road-signs/no-overtaking.svg', 'Overtaking prohibited', 'Two-lane road', 'Parking for cars', 'Heavy vehicles prohibited', 1, 'This sign forbids overtaking another motor vehicle.', true, 'seed@firstgear.local'),
    ('RS-11', 'ANY', 'ROAD_SIGN', 'What does a blue circular sign with a white straight arrow pointing ahead mean?', 'road-signs/straight-ahead.svg', 'No entry', 'Compulsory ahead only', 'Informatory highway sign', 'Steep ascent ahead', 2, 'Blue circles with white arrows are mandatory directional signs.', true, 'seed@firstgear.local'),
    ('RS-12', 'ANY', 'ROAD_SIGN', 'What does a red-bordered triangular sign showing children running indicate?', 'road-signs/school-ahead.svg', 'Playground only', 'Pedestrian prohibited', 'School ahead — slow down and watch out', 'Cyclists only', 3, 'Red-bordered triangular signs are cautionary warnings.', true, 'seed@firstgear.local'),
    ('RS-13', 'ANY', 'ROAD_SIGN', 'What does a red-bordered triangular sign showing a walking person on stripes indicate?', 'road-signs/pedestrian-crossing.svg', 'No pedestrians allowed', 'Pedestrian crossing ahead', 'Footpath ends', 'Men at work', 2, 'Slow down and be ready to stop for pedestrians crossing ahead.', true, 'seed@firstgear.local'),
    ('RS-14', 'ANY', 'ROAD_SIGN', 'What does a red-bordered triangular sign showing a hump in the road indicate?', 'road-signs/speed-breaker.svg', 'Speed breaker / hump ahead', 'Tunnel ahead', 'Bridge ahead', 'Dip in road', 1, 'Reduce speed smoothly before a speed breaker.', true, 'seed@firstgear.local'),
    ('RS-15', 'ANY', 'ROAD_SIGN', 'What does a red-bordered triangular sign showing a railway engine indicate?', 'road-signs/unguarded-rail.svg', 'Guarded railway crossing', 'Unguarded level crossing ahead', 'Metro station ahead', 'Tram stop', 2, 'Stop before crossing, look both ways and listen carefully.', true, 'seed@firstgear.local'),
    ('RS-16', 'ANY', 'ROAD_SIGN', 'What does a red-bordered triangular sign with a picket gate icon indicate?', 'road-signs/guarded-rail.svg', 'Park ahead', 'Guarded level crossing ahead', 'Toll plaza ahead', 'Road closed', 2, 'Approach carefully and obey the crossing gates and signals.', true, 'seed@firstgear.local'),
    ('RS-17', 'ANY', 'ROAD_SIGN', 'What does a red-bordered triangular sign showing a road narrowing ahead indicate?', 'road-signs/narrow-road.svg', 'Narrow road ahead', 'Dual carriageway starts', 'Roundabout ahead', 'One-way ends', 1, 'Be prepared to yield or slow down as lanes narrow.', true, 'seed@firstgear.local'),
    ('RS-18', 'ANY', 'ROAD_SIGN', 'What does a red-bordered triangular sign with three curved arrows in a circle indicate?', 'road-signs/roundabout.svg', 'U-turn ahead', 'Roundabout ahead', 'Slippery road', 'Spiral flyover', 2, 'Slow down and yield to traffic already inside the roundabout.', true, 'seed@firstgear.local'),
    ('RS-19', 'ANY', 'ROAD_SIGN', 'What does a red-bordered triangular sign showing a car with wavy skid marks mean?', 'road-signs/slippery-road.svg', 'Rough road', 'Slippery road ahead', 'Loose gravel only', 'Racing track', 2, 'Avoid sudden braking or sharp steering on slippery surfaces.', true, 'seed@firstgear.local'),
    ('RS-20', 'ANY', 'ROAD_SIGN', 'What does a red-bordered triangular sign showing a person digging with a shovel mean?', 'road-signs/men-at-work.svg', 'Road construction / men at work ahead', 'Farm crossing', 'Archaeological site', 'Rest area ahead', 1, 'Proceed cautiously and follow temporary lane markings or flaggers.', true, 'seed@firstgear.local'),
    ('RS-21', 'ANY', 'ROAD_SIGN', 'What does a blue rectangular sign with a white "P" indicate?', 'road-signs/parking.svg', 'Petrol pump ahead', 'Parking allowed', 'Pedestrian zone', 'Police station', 2, 'Blue rectangular signs are informatory signs.', true, 'seed@firstgear.local'),
    ('RS-22', 'ANY', 'ROAD_SIGN', 'What does a blue rectangular sign with a bed and a red cross indicate?', 'road-signs/hospital.svg', 'Rest house ahead', 'Hotel ahead', 'Hospital ahead', 'First aid prohibited', 3, 'Drive carefully and avoid honking near a hospital.', true, 'seed@firstgear.local'),
    ('TR-01', 'ANY', 'TRAFFIC_RULE', 'In India, which side of the road should you normally drive on?', 'road-signs/keep-left.svg', 'Left side', 'Right side', 'Centre of the road', 'Whichever side is empty', 1, 'India follows left-hand traffic rules.', true, 'seed@firstgear.local'),
    ('TR-02', 'ANY', 'TRAFFIC_RULE', 'On a two-lane road, from which side must you overtake another moving vehicle?', null, 'Always from the left', 'From the right side', 'On the shoulder', 'Either side without signalling', 2, 'Normally overtake from the right after ensuring the road ahead is clear.', true, 'seed@firstgear.local'),
    ('TR-03', 'ANY', 'TRAFFIC_RULE', 'What does a flashing amber (yellow) traffic signal mean?', null, 'Stop and do not move', 'Speed up to clear the junction', 'Slow down and proceed with caution', 'Turn right only', 3, 'Flashing amber warns drivers to slow down and check for cross traffic.', true, 'seed@firstgear.local'),
    ('TR-04', 'ANY', 'TRAFFIC_RULE', 'When approaching a roundabout, who has the right of way?', null, 'Vehicles entering from the left', 'Vehicles already inside the roundabout (from your right)', 'Larger vehicles', 'Honking vehicles', 2, 'Give way to traffic already circulating on the roundabout.', true, 'seed@firstgear.local'),
    ('TR-05', 'ANY', 'TRAFFIC_RULE', 'What does a continuous (solid) white or yellow line in the middle of the road mean?', null, 'Overtake freely', 'Do not cross the line to overtake', 'Parking zone', 'Bus lane only', 2, 'A solid centre line prohibits overtaking or lane changing across it.', true, 'seed@firstgear.local'),
    ('TR-06', 'ANY', 'TRAFFIC_RULE', 'When a traffic police officer is directing traffic differently from the traffic light, what must you obey?', null, 'The traffic light', 'The traffic police officer''s hand signal', 'Wait until both agree', 'Follow the car ahead', 2, 'Police officers'' directions override fixed traffic signals.', true, 'seed@firstgear.local'),
    ('TR-07', 'ANY', 'TRAFFIC_RULE', 'When you hear an ambulance or fire engine siren behind you, what should you do?', null, 'Speed up to stay ahead', 'Stop abruptly in the middle of the lane', 'Safely move to the left and give way', 'Follow closely behind it', 3, 'Emergency vehicles must be given clear passage immediately.', true, 'seed@firstgear.local'),
    ('TR-08', 'ANY', 'TRAFFIC_RULE', 'At a steady red traffic light, where should you stop your vehicle?', null, 'On top of the zebra crossing', 'Before the white stop line', 'Past the crossing to see better', 'Anywhere in the junction', 2, 'Always stop before the stop line so pedestrians can cross safely.', true, 'seed@firstgear.local'),
    ('TR-09', 'CAR', 'TRAFFIC_RULE', 'Where is parking strictly prohibited even without a No Parking sign?', null, 'In a marked parking bay', 'Near a junction, bend, bridge, or blocking a driveway', 'Along a wide straight road edge', 'Inside a private garage', 2, 'Parking near junctions, bends, crossings or hydrants obstructs safety.', true, 'seed@firstgear.local'),
    ('TR-10', 'SCOOTER', 'TRAFFIC_RULE', 'How many people are legally allowed to ride on a two-wheeler scooter in India?', null, 'Rider only', 'Rider plus one pillion passenger', 'Rider plus two pillion passengers', 'Any number if slow', 2, 'The Motor Vehicles Act allows at most one pillion rider.', true, 'seed@firstgear.local'),
    ('SF-01', 'ANY', 'SAFETY', 'What should you do when driving at night with oncoming traffic?', null, 'Keep high beam on to see better', 'Switch to low (dipped) beam to avoid dazzling the other driver', 'Turn headlights off briefly', 'Flash high beam continuously', 2, 'Dip your headlights to prevent blinding oncoming drivers.', true, 'seed@firstgear.local'),
    ('SF-02', 'CAR', 'SAFETY', 'When driving a car on public roads, who must wear a seat belt?', null, 'Only the driver', 'Driver and front passenger only', 'Driver and all passengers where seat belts are fitted', 'Only on highways', 3, 'Seat belts drastically reduce injury risk in a collision.', true, 'seed@firstgear.local'),
    ('SF-03', 'SCOOTER', 'SAFETY', 'Who must wear a BIS-certified helmet when riding a two-wheeler?', null, 'Only the rider', 'Both the rider and the pillion passenger', 'Only on highways', 'Nobody below 40 km/h', 2, 'Both rider and pillion must wear properly strapped protective helmets.', true, 'seed@firstgear.local'),
    ('SF-04', 'ANY', 'SAFETY', 'Why should you keep a safe following distance in heavy rain?', null, 'To splash less water', 'Braking distance increases on wet roads and visibility drops', 'Because engines overheat', 'To overtake from the left', 2, 'Wet roads reduce tyre grip and double or triple stopping distance.', true, 'seed@firstgear.local'),
    ('SF-05', 'ANY', 'SAFETY', 'What is the safest way to use a mobile phone while driving?', null, 'Hold it with one hand below the steering wheel', 'Text only at slow speed', 'Stop and park safely off the road before using it', 'Use it only when turning', 3, 'Using a handheld phone while driving is illegal and dangerous.', true, 'seed@firstgear.local'),
    ('SF-06', 'CAR', 'SAFETY', 'Before pulling away from the kerb or changing lanes, what must you check?', null, 'Only the front windshield', 'Mirrors, blind spot over the shoulder, and use the indicator', 'Just blow the horn twice', 'Brake hard once', 2, 'Mirror-Signal-Manoeuvre including blind-spot check prevents side collisions.', true, 'seed@firstgear.local'),
    ('SF-07', 'ANY', 'SAFETY', 'Driving under the influence of alcohol is:', null, 'Allowed after eating food', 'Allowed on quiet roads', 'Strictly prohibited and a punishable offence', 'Allowed for experienced drivers', 3, 'Even small amounts of alcohol impair reaction time and judgement.', true, 'seed@firstgear.local'),
    ('LR-01', 'ANY', 'LICENCE_RULE', 'How long is a Learner''s Licence (LL) valid in India?', null, '1 month', '3 months', '6 months', '1 year', 3, 'An LL is valid for 6 months from the date of issue.', true, 'seed@firstgear.local'),
    ('LR-02', 'ANY', 'LICENCE_RULE', 'After getting a Learner''s Licence, how many days must you wait before taking the permanent driving test?', null, '7 days', '15 days', '30 days', '90 days', 3, 'You can appear for the driving test after holding the LL for at least 30 days.', true, 'seed@firstgear.local'),
    ('LR-03', 'ANY', 'LICENCE_RULE', 'What letter must be prominently displayed on the front and rear of a vehicle driven by an LL holder?', null, 'Red "L" on a white background', 'White "T" on a red background', 'Black "P" on a yellow background', 'Green "N" on a white background', 1, 'A visible red L plate warns other road users that a learner is driving.', true, 'seed@firstgear.local'),
    ('LR-04', 'CAR', 'LICENCE_RULE', 'When driving with a Learner''s Licence, who must accompany you in the car?', null, 'Any friend above 18', 'A person holding a valid permanent driving licence for that vehicle class', 'No one is required', 'Any family member', 2, 'An LL holder must be accompanied by a licensed driver who can control the vehicle.', true, 'seed@firstgear.local'),
    ('LR-05', 'ANY', 'LICENCE_RULE', 'What is the minimum age to apply for a licence to drive a geared car (LMV, non-transport)?', null, '16 years', '18 years', '20 years', '21 years', 2, 'The minimum age for a private car licence (LMV) is 18 years.', true, 'seed@firstgear.local'),
    ('LR-06', 'ANY', 'LICENCE_RULE', 'Which documents must you carry (physically or in DigiLocker/mParivahan) while driving?', null, 'Only Aadhaar card', 'Driving licence, RC, valid insurance, and PUC certificate', 'Only fuel receipt', 'Only passport', 2, 'Valid licence, RC, insurance, and PUC are mandatory while driving.', true, 'seed@firstgear.local')
ON CONFLICT (code) DO NOTHING;

-- ============================================================================
-- training.mock_test
-- ============================================================================
CREATE TABLE training.mock_test (
    id                uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at        timestamptz  NOT NULL DEFAULT now(),
    updated_at        timestamptz  NOT NULL DEFAULT now(),
    created_by_email  text,
    version           bigint       NOT NULL DEFAULT 0,
    learner_id        uuid         NOT NULL,
    learner_name      text         NOT NULL,
    vehicle_type      text         NOT NULL,
    status            text         NOT NULL DEFAULT 'STARTED',
    started_at        timestamptz  NOT NULL,
    expires_at        timestamptz  NOT NULL,
    submitted_at      timestamptz,
    question_count    integer      NOT NULL,
    correct_count     integer,
    score_percent     integer,
    pass_percent      integer      NOT NULL,
    passed            boolean,
    CONSTRAINT chk_mock_test_vehicle CHECK (vehicle_type IN ('CAR', 'SCOOTER')),
    CONSTRAINT chk_mock_test_status CHECK (status IN ('STARTED', 'SUBMITTED', 'EXPIRED')),
    CONSTRAINT chk_mock_test_count CHECK (question_count > 0)
);

CREATE UNIQUE INDEX uq_mock_test_started ON training.mock_test (learner_id, vehicle_type)
    WHERE status = 'STARTED';
CREATE INDEX idx_mock_test_history ON training.mock_test (learner_id, vehicle_type, submitted_at DESC);

-- ============================================================================
-- training.mock_answer
-- ============================================================================
CREATE TABLE training.mock_answer (
    id                uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at        timestamptz  NOT NULL DEFAULT now(),
    updated_at        timestamptz  NOT NULL DEFAULT now(),
    created_by_email  text,
    version           bigint       NOT NULL DEFAULT 0,
    mock_test_id      uuid         NOT NULL REFERENCES training.mock_test (id) ON DELETE CASCADE,
    question_no       integer      NOT NULL,
    question_id       uuid         NOT NULL,
    question_text     text         NOT NULL,
    picture_path      text,
    option_1          text         NOT NULL,
    option_2          text         NOT NULL,
    option_3          text,
    option_4          text,
    correct_option    integer      NOT NULL,
    explanation       text,
    chosen_option     integer,
    is_correct        boolean,
    CONSTRAINT uq_mock_answer_no UNIQUE (mock_test_id, question_no),
    CONSTRAINT chk_mock_answer_correct CHECK (correct_option BETWEEN 1 AND 4),
    CONSTRAINT chk_mock_answer_chosen CHECK (chosen_option IS NULL OR chosen_option BETWEEN 1 AND 4)
);

-- ============================================================================
-- training.readiness
-- ============================================================================
CREATE TABLE training.readiness (
    id                 uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at         timestamptz  NOT NULL DEFAULT now(),
    updated_at         timestamptz  NOT NULL DEFAULT now(),
    created_by_email   text,
    version            bigint       NOT NULL DEFAULT 0,
    learner_id         uuid         NOT NULL,
    learner_name       text         NOT NULL,
    learner_phone      text,
    vehicle_type       text         NOT NULL,
    mock_ready         boolean      NOT NULL DEFAULT false,
    last_score_percent integer,
    good_in_a_row      integer      NOT NULL DEFAULT 0,
    tests_taken        integer      NOT NULL DEFAULT 0,
    last_test_at       timestamptz,
    CONSTRAINT uq_readiness_learner_vehicle UNIQUE (learner_id, vehicle_type),
    CONSTRAINT chk_readiness_vehicle CHECK (vehicle_type IN ('CAR', 'SCOOTER'))
);

CREATE INDEX idx_readiness_status ON training.readiness (mock_ready, last_test_at DESC);
