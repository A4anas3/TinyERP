package com.firstgear.support;

import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.containers.PostgreSQLContainer;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Base class for integration tests backed by a single shared PostgreSQL 18 container.
 * Mutable tables are cleaned before each test while preserving migration seed data.
 */
@SpringBootTest
@AutoConfigureMockMvc
public abstract class IntegrationTestBase {

    protected static final String TEST_ISSUER = "http://firstgear.test";
    protected static final String TEST_HMAC_SECRET = "test-hmac-secret-at-least-32-bytes-long-for-hs256";
    protected static final String TEST_STORAGE_SECRET = "test-storage-secret-at-least-32-bytes-long";

    private static final Set<String> SEED_TABLES = Set.of(
            "common.setting",
            "learner.course",
            "fleet.vehicle",
            "fleet.vehicle_document",
            "finance.number_series"
    );

    protected static final PostgreSQLContainer<?> POSTGRES =
            new PostgreSQLContainer<>("postgres:18-alpine")
                    .withDatabaseName("driving_school")
                    .withUsername("postgres")
                    .withPassword("postgres");

    protected static final Path STORAGE_DIR;

    static {
        POSTGRES.start();
        try {
            STORAGE_DIR = Files.createTempDirectory("firstgear-test-storage-");
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to create temp storage directory for tests", ex);
        }
    }

    @DynamicPropertySource
    static void registerProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("app.security.jwks-uri", () -> "");
        registry.add("app.security.hmac-secret", () -> TEST_HMAC_SECRET);
        registry.add("app.security.issuer", () -> TEST_ISSUER);
        registry.add("app.storage.root-dir", () -> STORAGE_DIR.toString());
        registry.add("app.storage.signing-secret", () -> TEST_STORAGE_SECRET);
        registry.add("app.notifications.poll-interval-ms", () -> "3600000");
        registry.add("app.frontend-url", () -> "http://localhost:3000");
    }

    @Autowired
    protected MockMvc mockMvc;

    @Autowired
    protected JdbcTemplate jdbcTemplate;

    @BeforeEach
    void cleanDatabase() {
        List<String> tables = jdbcTemplate.queryForList(
                """
                SELECT table_schema || '.' || table_name
                FROM information_schema.tables
                WHERE table_type = 'BASE TABLE'
                  AND table_schema IN ('common', 'learner', 'fleet', 'training', 'finance')
                  AND table_name <> 'flyway_schema_history'
                ORDER BY table_schema, table_name
                """,
                String.class
        );
        List<String> toTruncate = tables.stream()
                .filter(t -> !SEED_TABLES.contains(t))
                .collect(Collectors.toList());
        if (!toTruncate.isEmpty()) {
            jdbcTemplate.execute("TRUNCATE TABLE " + String.join(", ", toTruncate) + " RESTART IDENTITY CASCADE");
        }
        // Remove non-seed fleet docs and vehicles created by tests while preserving V3 seed data
        jdbcTemplate.update("DELETE FROM fleet.vehicle_document WHERE created_by_email IS DISTINCT FROM 'seed@firstgear.local'");
        jdbcTemplate.update("DELETE FROM fleet.vehicle WHERE created_by_email IS DISTINCT FROM 'seed@firstgear.local'");
        // Restore common.setting school_name to blank (default from V1) in case a test changed it
        jdbcTemplate.update("UPDATE common.setting SET setting_value = '' WHERE setting_key = 'school_name'");
    }
}
