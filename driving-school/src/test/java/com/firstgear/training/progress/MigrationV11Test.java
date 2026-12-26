package com.firstgear.training.progress;

import com.firstgear.support.IntegrationTestBase;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Verifies V11__training_progress.sql runs cleanly on a fresh database
 * and seeds all required skills, questions, and settings.
 */
class MigrationV11Test extends IntegrationTestBase {

    @Test
    void v11RunsCleanlyOnEmptyDatabaseAndSeedsRequiredData() throws Exception {
        String checkDb = "ds_wp6_v11_check";
        try (Connection admin = DriverManager.getConnection(
                POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword());
             Statement st = admin.createStatement()) {
            st.execute("DROP DATABASE IF EXISTS " + checkDb);
            st.execute("CREATE DATABASE " + checkDb);
        }

        String checkUrl = POSTGRES.getJdbcUrl().replace("/driving_school", "/" + checkDb);
        Flyway.configure()
                .dataSource(checkUrl, POSTGRES.getUsername(), POSTGRES.getPassword())
                .locations("classpath:db/migration")
                .schemas("common", "learner", "fleet", "training", "finance")
                .defaultSchema("common")
                .createSchemas(true)
                .outOfOrder(true)
                .load()
                .migrate();

        try (Connection conn = DriverManager.getConnection(checkUrl, POSTGRES.getUsername(), POSTGRES.getPassword());
             Statement st = conn.createStatement()) {
            assertThat(queryInt(st, "SELECT count(*) FROM training.question WHERE active = true"))
                    .isGreaterThanOrEqualTo(40);
            assertThat(queryInt(st, "SELECT count(*) FROM training.question WHERE active = true AND topic = 'ROAD_SIGN'"))
                    .isGreaterThanOrEqualTo(20);
            assertThat(queryInt(st, "SELECT count(*) FROM training.skill WHERE vehicle_type = 'CAR' AND active = true"))
                    .isEqualTo(10);
            assertThat(queryInt(st, "SELECT count(*) FROM training.skill WHERE vehicle_type = 'SCOOTER' AND active = true"))
                    .isEqualTo(6);
            assertThat(queryInt(st, """
                    SELECT count(*) FROM common.setting
                    WHERE setting_key IN ('mock_time_limit_minutes', 'simulator_minutes', 'note_edit_hours')
                    """))
                    .isEqualTo(3);
        }
    }

    private static int queryInt(Statement st, String sql) throws Exception {
        try (ResultSet rs = st.executeQuery(sql)) {
            rs.next();
            return rs.getInt(1);
        }
    }
}
