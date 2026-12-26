package com.firstgear.training.progress;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.firstgear.shared.security.CurrentUserProvider;
import com.firstgear.support.IntegrationTestBase;
import com.firstgear.training.api.LessonQuery;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;

import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Base class for WP6 integration tests.
 * Provides a controllable LessonQuery test double and restores V11 seed rows
 * (since IntegrationTestBase truncates non-SEED_TABLES before each test).
 */
@Import(ProgressIntegrationTestBase.TestLessonQueryConfig.class)
public abstract class ProgressIntegrationTestBase extends IntegrationTestBase {

    @Autowired
    protected ObjectMapper objectMapper;

    @Autowired
    protected FakeLessonQuery fakeLessonQuery;

    @BeforeEach
    void seedProgressReferenceData() {
        fakeLessonQuery.clear();

        jdbcTemplate.execute("""
                INSERT INTO common.setting (setting_key, setting_value, description) VALUES
                    ('mock_time_limit_minutes', '15', 'Time limit for one mock learner licence test (minutes)'),
                    ('simulator_minutes',       '30', 'Default duration of a simulator session (minutes)'),
                    ('note_edit_hours',         '48', 'Hours after lesson completion during which the instructor can edit the note')
                ON CONFLICT (setting_key) DO NOTHING
                """);
        jdbcTemplate.update("UPDATE common.setting SET setting_value = '15' WHERE setting_key IN ('mock_time_limit_minutes', 'mock_question_count')");
        jdbcTemplate.update("UPDATE common.setting SET setting_value = '60' WHERE setting_key = 'mock_pass_percent'");
        jdbcTemplate.update("UPDATE common.setting SET setting_value = '80' WHERE setting_key = 'mock_ready_percent'");
        jdbcTemplate.update("UPDATE common.setting SET setting_value = '3' WHERE setting_key = 'mock_ready_attempts'");
        jdbcTemplate.update("UPDATE common.setting SET setting_value = '48' WHERE setting_key = 'note_edit_hours'");
        jdbcTemplate.update("UPDATE common.setting SET setting_value = '3' WHERE setting_key = 'late_cancel_hours'");

        jdbcTemplate.execute("""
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
                ON CONFLICT (vehicle_type, code) DO NOTHING
                """);

        // Seed 20 questions for mock test randomization & variety
        jdbcTemplate.execute("""
                INSERT INTO training.question (code, vehicle_type, topic, question_text, picture_path, option_1, option_2, option_3, option_4, correct_option, explanation, active, created_by_email)
                SELECT
                    'SEED-' || lpad(i::text, 2, '0'),
                    CASE WHEN i <= 16 THEN 'ANY' WHEN i <= 18 THEN 'CAR' ELSE 'SCOOTER' END,
                    CASE WHEN i <= 10 THEN 'ROAD_SIGN' WHEN i <= 15 THEN 'TRAFFIC_RULE' ELSE 'SAFETY' END,
                    'Sample question ' || i,
                    CASE WHEN i <= 10 THEN 'road-signs/s' || i || '.svg' ELSE NULL END,
                    'Option A', 'Option B', 'Option C', 'Option D',
                    ((i - 1) % 4) + 1,
                    'Explanation for question ' || i,
                    true,
                    'seed@firstgear.local'
                FROM generate_series(1, 20) AS s(i)
                ON CONFLICT (code) DO NOTHING
                """);
    }

    @TestConfiguration
    public static class TestLessonQueryConfig {
        @Bean
        @Primary
        public FakeLessonQuery fakeLessonQuery(CurrentUserProvider currentUserProvider) {
            return new FakeLessonQuery(currentUserProvider);
        }
    }

    public static class FakeLessonQuery implements LessonQuery {
        private final CurrentUserProvider currentUserProvider;
        private final Map<UUID, LessonRef> lessons = new ConcurrentHashMap<>();
        private final Map<String, InstructorRef> instructorsByEmail = new ConcurrentHashMap<>();
        private final Map<String, PackageRef> packagesByLearnerVehicle = new ConcurrentHashMap<>();

        public FakeLessonQuery(CurrentUserProvider currentUserProvider) {
            this.currentUserProvider = currentUserProvider;
        }

        public void clear() {
            lessons.clear();
            instructorsByEmail.clear();
            packagesByLearnerVehicle.clear();
        }

        public void putLesson(LessonRef ref) {
            lessons.put(ref.id(), ref);
        }

        public void putInstructor(InstructorRef ref) {
            instructorsByEmail.put(ref.email().toLowerCase(), ref);
        }

        public void putPackage(PackageRef ref) {
            packagesByLearnerVehicle.put(ref.learnerId() + ":" + ref.vehicleType(), ref);
        }

        @Override
        public Optional<LessonRef> findLesson(UUID lessonId) {
            return Optional.ofNullable(lessons.get(lessonId));
        }

        @Override
        public Optional<InstructorRef> currentInstructor() {
            String email = currentUserProvider.currentEmailOrNull();
            if (email == null) {
                return Optional.empty();
            }
            return Optional.ofNullable(instructorsByEmail.get(email.toLowerCase()));
        }

        @Override
        public Optional<PackageRef> findActivePackage(UUID learnerId, String vehicleType) {
            return Optional.ofNullable(packagesByLearnerVehicle.get(learnerId + ":" + vehicleType));
        }
    }
}
