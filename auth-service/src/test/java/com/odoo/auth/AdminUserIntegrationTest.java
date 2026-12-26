package com.odoo.auth;

import com.odoo.auth.auth.dto.TokenResponse;
import com.odoo.auth.security.GoogleIdTokenVerifier.GoogleUserInfo;
import com.odoo.auth.support.AbstractIntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.notNullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class AdminUserIntegrationTest extends AbstractIntegrationTest {

    @Test
    void nonAdminGets403AndUnauthenticatedGets401OnAllAdminUserEndpoints() throws Exception {
        UUID targetId = signupAndVerifyUser("user@example.com", "StrongPassword123!", "Regular User");
        TokenResponse userTokens = loginUser("user@example.com", "StrongPassword123!");

        // Unauthenticated -> 401
        mockMvc.perform(get("/admin/users"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/admin/users/{id}", targetId))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(patch("/admin/users/{id}/status", targetId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("enabled", false))))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(delete("/admin/users/{id}", targetId))
                .andExpect(status().isUnauthorized());

        // Non-admin USER -> 403
        mockMvc.perform(get("/admin/users")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + userTokens.accessToken()))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status", is(403)));

        mockMvc.perform(get("/admin/users/{id}", targetId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + userTokens.accessToken()))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status", is(403)));

        mockMvc.perform(patch("/admin/users/{id}/status", targetId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + userTokens.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("enabled", false))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status", is(403)));

        mockMvc.perform(delete("/admin/users/{id}", targetId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + userTokens.accessToken()))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status", is(403)));
    }

    @Test
    void adminDeactivatesAndReactivatesUserBlockingAllLoginsAndRevokingRefreshTokens() throws Exception {
        UUID adminId = createAdmin("admin@example.com", "StrongPassword123!", "Admin User");
        TokenResponse adminTokens = loginUser("admin@example.com", "StrongPassword123!");

        UUID targetId = signupAndVerifyUser("alice@example.com", "StrongPassword123!", "Alice User");
        // Link a Google identity while active so we can verify both sub and email lookup paths later.
        stubGoogleIdTokenVerifier.stub("google-alice",
                new GoogleUserInfo("sub-alice-1", "alice@example.com", true, "Alice User"));
        mockMvc.perform(post("/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("idToken", "google-alice"))))
                .andExpect(status().isOk());

        // Create two active password sessions for the target user.
        TokenResponse session1 = loginUser("alice@example.com", "StrongPassword123!");
        TokenResponse session2 = loginUser("alice@example.com", "StrongPassword123!");

        // Admin deactivates target user -> response DTO contains required fields, never passwordHash.
        mockMvc.perform(patch("/admin/users/{id}/status", targetId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminTokens.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("enabled", false))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id", is(targetId.toString())))
                .andExpect(jsonPath("$.email", is("alice@example.com")))
                .andExpect(jsonPath("$.fullName", is("Alice User")))
                .andExpect(jsonPath("$.emailVerified", is(true)))
                .andExpect(jsonPath("$.enabled", is(false)))
                .andExpect(jsonPath("$.roles", contains("USER")))
                .andExpect(jsonPath("$.passwordHash").doesNotExist());

        // Idempotent repeat deactivate succeeds.
        mockMvc.perform(patch("/admin/users/{id}/status", targetId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminTokens.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("enabled", false))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.enabled", is(false)));

        // All refresh tokens revoked in the same transaction.
        Integer activeRefreshCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM refresh_tokens WHERE user_id = ? AND revoked = false",
                Integer.class,
                targetId
        );
        assertThat(activeRefreshCount).isZero();

        // Password login blocked (403).
        mockMvc.perform(post("/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("email", "alice@example.com", "password", "StrongPassword123!")))
                        .with(req -> {
                            req.setRemoteAddr(nextClientIp());
                            return req;
                        }))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status", is(403)));

        // Both refresh tokens blocked (401, revoked).
        mockMvc.perform(post("/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("refreshToken", session1.refreshToken()))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status", is(401)));

        mockMvc.perform(post("/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("refreshToken", session2.refreshToken()))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status", is(401)));

        // Google login blocked (403) when matched by linked sub.
        mockMvc.perform(post("/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("idToken", "google-alice"))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status", is(403)));

        // Google login blocked (403) when matched by email with a different unlinked sub.
        stubGoogleIdTokenVerifier.stub("google-alice-email-match",
                new GoogleUserInfo("sub-alice-other", "alice@example.com", true, "Alice User"));
        mockMvc.perform(post("/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("idToken", "google-alice-email-match"))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status", is(403)));

        // Admin reactivates user.
        mockMvc.perform(patch("/admin/users/{id}/status", targetId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminTokens.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("enabled", true))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id", is(targetId.toString())))
                .andExpect(jsonPath("$.enabled", is(true)));

        // Idempotent repeat activate succeeds.
        mockMvc.perform(patch("/admin/users/{id}/status", targetId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminTokens.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("enabled", true))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.enabled", is(true)));

        // Old refresh tokens remain revoked even after reactivation.
        mockMvc.perform(post("/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("refreshToken", session1.refreshToken()))))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("refreshToken", session2.refreshToken()))))
                .andExpect(status().isUnauthorized());

        // Fresh login works again.
        TokenResponse freshTokens = loginUser("alice@example.com", "StrongPassword123!");
        assertThat(freshTokens.accessToken()).isNotBlank();
        assertThat(freshTokens.refreshToken()).isNotBlank();

        // Admin self-deactivation blocked (409); account stays enabled and session stays active.
        mockMvc.perform(patch("/admin/users/{id}/status", adminId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminTokens.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("enabled", false))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status", is(409)));

        assertThat(userRepository.findById(adminId).orElseThrow().isEnabled()).isTrue();
        mockMvc.perform(post("/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("refreshToken", adminTokens.refreshToken()))))
                .andExpect(status().isOk());

        // Self-activate (enabled=true on own account) is idempotently allowed.
        mockMvc.perform(patch("/admin/users/{id}/status", adminId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminTokens.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("enabled", true))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.enabled", is(true)));
    }

    @Test
    void statusValidationAndUnknownUserErrors() throws Exception {
        createAdmin("admin-val@example.com", "StrongPassword123!", "Admin Val");
        TokenResponse adminTokens = loginUser("admin-val@example.com", "StrongPassword123!");
        UUID targetId = signupAndVerifyUser("bob@example.com", "StrongPassword123!", "Bob");

        // Missing enabled field -> 400 validation error
        mockMvc.perform(patch("/admin/users/{id}/status", targetId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminTokens.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status", is(400)))
                .andExpect(jsonPath("$.fieldErrors.enabled", notNullValue()));

        // Null enabled value -> 400 validation error
        mockMvc.perform(patch("/admin/users/{id}/status", targetId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminTokens.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"enabled\":null}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status", is(400)))
                .andExpect(jsonPath("$.fieldErrors.enabled", notNullValue()));

        // Invalid non-boolean enabled value -> 400
        mockMvc.perform(patch("/admin/users/{id}/status", targetId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminTokens.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"enabled\":\"not-a-boolean\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status", is(400)));

        // Unknown user on status and get -> 404
        UUID unknownId = UUID.randomUUID();
        mockMvc.perform(patch("/admin/users/{id}/status", unknownId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminTokens.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("enabled", false))))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status", is(404)));

        mockMvc.perform(get("/admin/users/{id}", unknownId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminTokens.accessToken()))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status", is(404)));
    }

    @Test
    void adminListUsersSupportsEnabledFilterPaginationSortingAndGetById() throws Exception {
        UUID adminId = createAdmin("admin-list@example.com", "StrongPassword123!", "Admin List");
        TokenResponse adminTokens = loginUser("admin-list@example.com", "StrongPassword123!");

        UUID active1 = signupAndVerifyUser("active1@example.com", "StrongPassword123!", "Active One");
        UUID inactive1 = signupAndVerifyUser("inactive1@example.com", "StrongPassword123!", "Inactive One");
        UUID inactive2 = signupAndVerifyUser("inactive2@example.com", "StrongPassword123!", "Inactive Two");

        // Assign deterministic created_at order across all 4 users.
        Instant base = Instant.parse("2026-01-01T00:00:00Z");
        setCreatedAt(adminId, base);
        setCreatedAt(active1, base.plusSeconds(10));
        setCreatedAt(inactive1, base.plusSeconds(20));
        setCreatedAt(inactive2, base.plusSeconds(30));

        // Deactivate inactive1 and inactive2.
        mockMvc.perform(patch("/admin/users/{id}/status", inactive1)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminTokens.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("enabled", false))))
                .andExpect(status().isOk());
        mockMvc.perform(patch("/admin/users/{id}/status", inactive2)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminTokens.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("enabled", false))))
                .andExpect(status().isOk());

        // Get by ID returns full DTO without passwordHash.
        mockMvc.perform(get("/admin/users/{id}", inactive1)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminTokens.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id", is(inactive1.toString())))
                .andExpect(jsonPath("$.email", is("inactive1@example.com")))
                .andExpect(jsonPath("$.fullName", is("Inactive One")))
                .andExpect(jsonPath("$.emailVerified", is(true)))
                .andExpect(jsonPath("$.enabled", is(false)))
                .andExpect(jsonPath("$.roles", contains("USER")))
                .andExpect(jsonPath("$.passwordHash").doesNotExist());

        // Unfiltered pagination sorted by createdAt ascending.
        mockMvc.perform(get("/admin/users")
                        .param("page", "0")
                        .param("size", "2")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminTokens.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(2)))
                .andExpect(jsonPath("$.items[0].email", is("admin-list@example.com")))
                .andExpect(jsonPath("$.items[1].email", is("active1@example.com")))
                .andExpect(jsonPath("$.items[0].passwordHash").doesNotExist())
                .andExpect(jsonPath("$.page", is(0)))
                .andExpect(jsonPath("$.size", is(2)))
                .andExpect(jsonPath("$.totalElements", is(4)))
                .andExpect(jsonPath("$.totalPages", is(2)));

        mockMvc.perform(get("/admin/users")
                        .param("page", "1")
                        .param("size", "2")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminTokens.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(2)))
                .andExpect(jsonPath("$.items[0].email", is("inactive1@example.com")))
                .andExpect(jsonPath("$.items[1].email", is("inactive2@example.com")))
                .andExpect(jsonPath("$.totalElements", is(4)));

        // Filter enabled=false returns only inactive users with exact total count.
        mockMvc.perform(get("/admin/users")
                        .param("enabled", "false")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminTokens.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(2)))
                .andExpect(jsonPath("$.items[0].email", is("inactive1@example.com")))
                .andExpect(jsonPath("$.items[0].enabled", is(false)))
                .andExpect(jsonPath("$.items[1].email", is("inactive2@example.com")))
                .andExpect(jsonPath("$.items[1].enabled", is(false)))
                .andExpect(jsonPath("$.totalElements", is(2)))
                .andExpect(jsonPath("$.totalPages", is(1)));

        // Filter enabled=true returns only active users.
        mockMvc.perform(get("/admin/users")
                        .param("enabled", "true")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminTokens.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(2)))
                .andExpect(jsonPath("$.items[0].email", is("admin-list@example.com")))
                .andExpect(jsonPath("$.items[1].email", is("active1@example.com")))
                .andExpect(jsonPath("$.totalElements", is(2)));

        // Invalid pagination and filter params -> 400.
        mockMvc.perform(get("/admin/users")
                        .param("page", "-1")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminTokens.accessToken()))
                .andExpect(status().isBadRequest());

        mockMvc.perform(get("/admin/users")
                        .param("size", "0")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminTokens.accessToken()))
                .andExpect(status().isBadRequest());

        mockMvc.perform(get("/admin/users")
                        .param("size", "101")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminTokens.accessToken()))
                .andExpect(status().isBadRequest());

        mockMvc.perform(get("/admin/users")
                        .param("enabled", "maybe")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminTokens.accessToken()))
                .andExpect(status().isBadRequest());
    }

    @Test
    void adminHardDeletesUserCascadingAllChildTablesAndAllowingResignup() throws Exception {
        UUID adminId = createAdmin("admin-del@example.com", "StrongPassword123!", "Admin Delete");
        TokenResponse adminTokens = loginUser("admin-del@example.com", "StrongPassword123!");

        UUID targetId = signupAndVerifyUser("delete-me@example.com", "StrongPassword123!", "Delete Me");
        // Trigger password reset so there is also a RESET_PASSWORD row alongside VERIFY_EMAIL in email_tokens.
        mockMvc.perform(post("/auth/forgot-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("email", "delete-me@example.com")))
                        .with(req -> {
                            req.setRemoteAddr(nextClientIp());
                            return req;
                        }))
                .andExpect(status().isOk());

        // Link a Google account (creates oauth_accounts row).
        stubGoogleIdTokenVerifier.stub("google-delete-me",
                new GoogleUserInfo("sub-delete-me-1", "delete-me@example.com", true, "Delete Me"));
        mockMvc.perform(post("/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("idToken", "google-delete-me"))))
                .andExpect(status().isOk());

        // Password login creates refresh_tokens row and access token.
        TokenResponse targetTokens = loginUser("delete-me@example.com", "StrongPassword123!");

        // Confirm child rows exist before delete.
        assertThat(countRows("user_roles", "user_id", targetId)).isGreaterThan(0);
        assertThat(countRows("oauth_accounts", "user_id", targetId)).isEqualTo(1);
        assertThat(countRows("refresh_tokens", "user_id", targetId)).isGreaterThan(0);
        assertThat(countRows("email_tokens", "user_id", targetId)).isGreaterThan(0);

        // Hard-delete -> 204 No Content.
        mockMvc.perform(delete("/admin/users/{id}", targetId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminTokens.accessToken()))
                .andExpect(status().isNoContent());

        // User row and all cascaded child rows are gone; roles catalog stays intact.
        assertThat(countRows("users", "id", targetId)).isZero();
        assertThat(countRows("user_roles", "user_id", targetId)).isZero();
        assertThat(countRows("oauth_accounts", "user_id", targetId)).isZero();
        assertThat(countRows("refresh_tokens", "user_id", targetId)).isZero();
        assertThat(countRows("email_tokens", "user_id", targetId)).isZero();
        assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM roles", Integer.class)).isEqualTo(2);

        // Login, refresh, /auth/me, and admin GET all fail for the deleted user.
        mockMvc.perform(post("/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("email", "delete-me@example.com", "password", "StrongPassword123!")))
                        .with(req -> {
                            req.setRemoteAddr(nextClientIp());
                            return req;
                        }))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("refreshToken", targetTokens.refreshToken()))))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/auth/me")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + targetTokens.accessToken()))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/admin/users/{id}", targetId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminTokens.accessToken()))
                .andExpect(status().isNotFound());

        // Same email can sign up again as a brand-new account with a different UUID.
        UUID recreatedId = signupAndVerifyUser("delete-me@example.com", "NewPassword123!", "Delete Me Again");
        assertThat(recreatedId).isNotEqualTo(targetId);

        // Self-delete is blocked (409) and admin remains intact.
        mockMvc.perform(delete("/admin/users/{id}", adminId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminTokens.accessToken()))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status", is(409)));
        assertThat(countRows("users", "id", adminId)).isEqualTo(1);

        // Deleting another admin is allowed; calling admin remains intact.
        UUID secondAdminId = createAdmin("admin-other@example.com", "StrongPassword123!", "Other Admin");
        mockMvc.perform(delete("/admin/users/{id}", secondAdminId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminTokens.accessToken()))
                .andExpect(status().isNoContent());
        assertThat(countRows("users", "id", secondAdminId)).isZero();
        assertThat(countRows("users", "id", adminId)).isEqualTo(1);

        // Unknown user ID -> 404.
        mockMvc.perform(delete("/admin/users/{id}", UUID.randomUUID())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminTokens.accessToken()))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status", is(404)));
    }

    private UUID createAdmin(String email, String password, String fullName) throws Exception {
        UUID userId = signupAndVerifyUser(email, password, fullName);
        grantRoleDirectly(userId, "ADMIN");
        return userId;
    }

    private void setCreatedAt(UUID userId, Instant createdAt) {
        jdbcTemplate.update(
                "UPDATE users SET created_at = ? WHERE id = ?",
                Timestamp.from(createdAt),
                userId
        );
    }

    private int countRows(String table, String idColumn, UUID id) {
        Integer count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM " + table + " WHERE " + idColumn + " = ?",
                Integer.class,
                id
        );
        return count == null ? 0 : count;
    }
}
