package com.firstgear.shared;

import com.firstgear.support.IntegrationTestBase;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Verifies V6__plan_alignment.sql runs cleanly both on a fresh database (via IntegrationTestBase)
 * and when upgrading a database that is already at V5.
 */
class MigrationV6Test extends IntegrationTestBase {

    @Test
    void v6_upgradesDatabaseFromV5AndAppliesL4AndF21() {
        String dbName = "upgrade_v5_" + UUID.randomUUID().toString().replace("-", "").substring(0, 8);
        jdbcTemplate.execute("CREATE DATABASE " + dbName);
        try {
            String upgradeUrl = POSTGRES.getJdbcUrl().replace("/driving_school", "/" + dbName);
            DriverManagerDataSource ds = new DriverManagerDataSource(
                    upgradeUrl, POSTGRES.getUsername(), POSTGRES.getPassword());
            JdbcTemplate upgradeJdbc = new JdbcTemplate(ds);

            // Step 1: Migrate only up to V5 (V1, V2, V3, V5)
            Flyway toV5 = Flyway.configure()
                    .dataSource(ds)
                    .locations("classpath:db/migration")
                    .schemas("common", "learner", "fleet", "training", "finance")
                    .defaultSchema("common")
                    .createSchemas(true)
                    .outOfOrder(true)
                    .target("5")
                    .load();
            toV5.migrate();

            String beforeVehicleType = upgradeJdbc.queryForObject(
                    "SELECT vehicle_type FROM learner.course WHERE code = 'REFRESHER'", String.class);
            assertThat(beforeVehicleType).isEqualTo("CAR");

            Integer seedDocsWithCostBefore = upgradeJdbc.queryForObject(
                    "SELECT COUNT(*) FROM fleet.vehicle_document WHERE created_by_email = 'seed@firstgear.local' AND cost IS NOT NULL",
                    Integer.class);
            assertThat(seedDocsWithCostBefore).isGreaterThan(0);

            // Step 2: Upgrade from V5 to latest (runs V6)
            Flyway toLatest = Flyway.configure()
                    .dataSource(ds)
                    .locations("classpath:db/migration")
                    .schemas("common", "learner", "fleet", "training", "finance")
                    .defaultSchema("common")
                    .createSchemas(true)
                    .outOfOrder(true)
                    .load();
            toLatest.migrate();

            String afterVehicleType = upgradeJdbc.queryForObject(
                    "SELECT vehicle_type FROM learner.course WHERE code = 'REFRESHER'", String.class);
            assertThat(afterVehicleType).isEqualTo("ANY");

            Integer seedDocsWithCostAfter = upgradeJdbc.queryForObject(
                    "SELECT COUNT(*) FROM fleet.vehicle_document WHERE created_by_email = 'seed@firstgear.local' AND cost IS NOT NULL",
                    Integer.class);
            assertThat(seedDocsWithCostAfter).isZero();
        } finally {
            jdbcTemplate.execute("DROP DATABASE IF EXISTS " + dbName + " WITH (FORCE)");
        }
    }
}
