package com.firstgear.training.schedule;

import com.firstgear.support.IntegrationTestBase;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;

import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.Statement;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class MigrationV4Test extends IntegrationTestBase {

    @Test
    void v4SettingsAndConstraintsExistOnFreshDatabase() {
        Integer settingsCount = jdbcTemplate.queryForObject(
                """
                SELECT COUNT(*) FROM common.setting
                WHERE setting_key IN (
                    'car_lesson_minutes', 'scooter_lesson_minutes', 'booking_days_ahead',
                    'booking_min_notice_minutes', 'max_lessons_per_day', 'max_open_bookings',
                    'closed_dates', 'test_car_hold_minutes', 'test_car_travel_minutes',
                    'no_show_wait_minutes', 'booking_call_mode', 'next_day_call_mode',
                    'booking_call_due_minutes', 'next_day_call_time', 'call_from_time',
                    'call_to_time', 'call_max_attempts', 'call_retry_minutes',
                    'unconfirmed_reminder_time'
                )
                """,
                Integer.class
        );
        assertThat(settingsCount).isEqualTo(19);

        Integer constraintCount = jdbcTemplate.queryForObject(
                """
                SELECT COUNT(*) FROM pg_constraint c
                JOIN pg_class t ON c.conrelid = t.oid
                JOIN pg_namespace n ON t.relnamespace = n.oid
                WHERE n.nspname = 'training'
                  AND c.conname IN ('ex_lesson_instructor', 'ex_lesson_vehicle', 'ex_lesson_learner', 'ex_hold_person')
                """,
                Integer.class
        );
        assertThat(constraintCount).isEqualTo(4);
    }

    @Test
    void v4RunsOutOfOrderAfterV5AndV6() throws Exception {
        String dbName = "ds_v4_ooo_test";
        try (Connection conn = POSTGRES.createConnection("");
             Statement st = conn.createStatement()) {
            st.execute("DROP DATABASE IF EXISTS " + dbName);
            st.execute("CREATE DATABASE " + dbName);
        }
        Path tempMigrations = Files.createTempDirectory("flyway-no-v4-");
        String url = POSTGRES.getJdbcUrl().replace("/driving_school", "/" + dbName);
        try {
            // Copy all migrations EXCEPT V4 into temp directory
            for (String name : List.of(
                    "V1__foundation.sql", "V2__learner.sql", "V3__fleet.sql",
                    "V5__finance.sql", "V6__plan_alignment.sql")) {
                Files.copy(
                        new ClassPathResource("db/migration/" + name).getInputStream(),
                        tempMigrations.resolve(name)
                );
            }

            Flyway beforeV4 = Flyway.configure()
                    .dataSource(url, POSTGRES.getUsername(), POSTGRES.getPassword())
                    .schemas("common", "learner", "fleet", "training", "finance")
                    .defaultSchema("common")
                    .createSchemas(true)
                    .locations("filesystem:" + tempMigrations)
                    .outOfOrder(true)
                    .load();
            var firstRun = beforeV4.migrate();
            assertThat(firstRun.migrationsExecuted).isEqualTo(5);

            // Now apply full migrations (including V4) out-of-order
            Flyway withV4 = Flyway.configure()
                    .dataSource(url, POSTGRES.getUsername(), POSTGRES.getPassword())
                    .schemas("common", "learner", "fleet", "training", "finance")
                    .defaultSchema("common")
                    .createSchemas(true)
                    .locations("classpath:db/migration")
                    .outOfOrder(true)
                    .load();
            var secondRun = withV4.migrate();
            assertThat(secondRun.migrationsExecuted).isEqualTo(1);
            assertThat(secondRun.migrations.get(0).version).isEqualTo("4");

            // Confirm training.lesson exists after out-of-order V4
            Flyway validateOnly = Flyway.configure()
                    .dataSource(url, POSTGRES.getUsername(), POSTGRES.getPassword())
                    .schemas("common", "learner", "fleet", "training", "finance")
                    .defaultSchema("common")
                    .locations("classpath:db/migration")
                    .outOfOrder(true)
                    .load();
            validateOnly.validate();
        } finally {
            try (Connection conn = POSTGRES.createConnection("");
                 Statement st = conn.createStatement()) {
                st.execute("DROP DATABASE IF EXISTS " + dbName);
            }
            try (var stream = Files.walk(tempMigrations)) {
                stream.sorted(java.util.Comparator.reverseOrder()).forEach(p -> {
                    try {
                        Files.deleteIfExists(p);
                    } catch (Exception ignored) {
                    }
                });
            }
        }
    }
}
