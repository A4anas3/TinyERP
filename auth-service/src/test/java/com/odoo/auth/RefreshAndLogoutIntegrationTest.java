package com.odoo.auth;

import com.nimbusds.jwt.SignedJWT;
import com.odoo.auth.auth.dto.TokenResponse;
import com.odoo.auth.support.AbstractIntegrationTest;
import com.odoo.auth.token.service.RefreshTokenService;
import com.odoo.auth.user.entity.User;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.is;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class RefreshAndLogoutIntegrationTest extends AbstractIntegrationTest {

    @Test
    void refreshRotatesTokenAndReloadsRolesFromDatabase() throws Exception {
        UUID userId = signupAndVerifyUser("rotate@example.com", "StrongPassword123!", "Rotate User");
        TokenResponse initial = loginUser("rotate@example.com", "StrongPassword123!");

        // Grant ADMIN directly in DB after login; refresh must pick up the new role.
        grantRoleDirectly(userId, "ADMIN");

        MvcResult result = mockMvc.perform(post("/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("refreshToken", initial.refreshToken()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tokenType", is("Bearer")))
                .andExpect(jsonPath("$.expiresIn", is(900)))
                .andReturn();

        TokenResponse rotated = objectMapper.readValue(result.getResponse().getContentAsString(), TokenResponse.class);
        assertThat(rotated.refreshToken()).isNotBlank().isNotEqualTo(initial.refreshToken());
        assertThat(SignedJWT.parse(rotated.accessToken()).getJWTClaimsSet().getStringListClaim("roles"))
                .containsExactly("ADMIN", "USER");

        // Old token is marked revoked in DB (stored only as SHA-256 hash).
        Boolean oldRevoked = jdbcTemplate.queryForObject(
                "SELECT revoked FROM refresh_tokens WHERE token_hash = ?",
                Boolean.class,
                RefreshTokenService.sha256Hex(initial.refreshToken())
        );
        assertThat(oldRevoked).isTrue();
    }

    @Test
    void reusingRevokedRefreshTokenRevokesAllTokensForUserAndCommitsDespite401() throws Exception {
        UUID userId = signupAndVerifyUser("reuse@example.com", "StrongPassword123!", "Reuse User");
        TokenResponse session1 = loginUser("reuse@example.com", "StrongPassword123!");
        TokenResponse session2 = loginUser("reuse@example.com", "StrongPassword123!");

        // Rotate session1 -> produces rotated1; session1.refreshToken is now revoked.
        MvcResult rotateResult = mockMvc.perform(post("/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("refreshToken", session1.refreshToken()))))
                .andExpect(status().isOk())
                .andReturn();
        TokenResponse rotated1 = objectMapper.readValue(rotateResult.getResponse().getContentAsString(), TokenResponse.class);

        // Reuse revoked token -> 401 and ALL tokens for the user must be revoked (including rotated1 and session2).
        mockMvc.perform(post("/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("refreshToken", session1.refreshToken()))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status", is(401)));

        Integer activeCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM refresh_tokens WHERE user_id = ? AND revoked = false",
                Integer.class,
                userId
        );
        assertThat(activeCount).isZero();

        // Newest rotated token must also fail with 401.
        mockMvc.perform(post("/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("refreshToken", rotated1.refreshToken()))))
                .andExpect(status().isUnauthorized());

        // Second independent session token must also fail with 401.
        mockMvc.perform(post("/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("refreshToken", session2.refreshToken()))))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void logoutRevokesRefreshTokenAndIsIdempotent() throws Exception {
        signupAndVerifyUser("logout@example.com", "StrongPassword123!", "Logout User");
        TokenResponse tokens = loginUser("logout@example.com", "StrongPassword123!");

        mockMvc.perform(post("/auth/logout")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("refreshToken", tokens.refreshToken()))))
                .andExpect(status().isNoContent());

        // Subsequent refresh fails with 401.
        mockMvc.perform(post("/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("refreshToken", tokens.refreshToken()))))
                .andExpect(status().isUnauthorized());

        // Unknown / already-revoked token still returns 204.
        mockMvc.perform(post("/auth/logout")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("refreshToken", "unknown-token-value"))))
                .andExpect(status().isNoContent());
    }

    @Test
    void expiredRefreshTokenIsRejectedWith401() throws Exception {
        signupAndVerifyUser("expired@example.com", "StrongPassword123!", "Expired User");
        TokenResponse tokens = loginUser("expired@example.com", "StrongPassword123!");

        jdbcTemplate.update(
                "UPDATE refresh_tokens SET expires_at = ? WHERE token_hash = ?",
                Timestamp.from(Instant.now().minusSeconds(60)),
                RefreshTokenService.sha256Hex(tokens.refreshToken())
        );

        mockMvc.perform(post("/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("refreshToken", tokens.refreshToken()))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status", is(401)));
    }

    @Test
    void disabledUserRefreshTokenIsRejectedWith403() throws Exception {
        UUID userId = signupAndVerifyUser("disabled-rt@example.com", "StrongPassword123!", "Disabled User");
        TokenResponse tokens = loginUser("disabled-rt@example.com", "StrongPassword123!");

        User user = userRepository.findById(userId).orElseThrow();
        user.setEnabled(false);
        userRepository.saveAndFlush(user);

        mockMvc.perform(post("/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("refreshToken", tokens.refreshToken()))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status", is(403)));
    }
}
