package com.odoo.auth;

import com.nimbusds.jwt.SignedJWT;
import com.odoo.auth.auth.dto.TokenResponse;
import com.odoo.auth.security.GoogleIdTokenVerifier.GoogleUserInfo;
import com.odoo.auth.support.AbstractIntegrationTest;
import com.odoo.auth.token.service.RefreshTokenService;
import com.odoo.auth.user.entity.Role;
import com.odoo.auth.user.entity.User;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.is;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class GoogleLoginIntegrationTest extends AbstractIntegrationTest {

    @Test
    void newGoogleUserIsCreatedVerifiedWithoutPasswordAndWithUserRole() throws Exception {
        stubGoogleIdTokenVerifier.stub("id-token-new",
                new GoogleUserInfo("sub-new-1", "New.Google@Example.com", true, "Google User"));

        TokenResponse tokens = googleLogin("id-token-new");
        SignedJWT jwt = SignedJWT.parse(tokens.accessToken());
        UUID userId = UUID.fromString(jwt.getJWTClaimsSet().getSubject());

        User user = userRepository.findWithRolesById(userId).orElseThrow();
        assertThat(user.getEmail()).isEqualTo("new.google@example.com");
        assertThat(user.getPasswordHash()).isNull();
        assertThat(user.isEmailVerified()).isTrue();
        assertThat(user.getRoles()).extracting(Role::getName).containsExactly("USER");

        Integer oauthCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM oauth_accounts WHERE user_id = ? AND provider = 'google' AND provider_user_id = 'sub-new-1'",
                Integer.class,
                userId
        );
        assertThat(oauthCount).isEqualTo(1);
    }

    @Test
    void existingVerifiedUserIsLinkedKeepingPassword() throws Exception {
        UUID userId = signupAndVerifyUser("verified-link@example.com", "KeepThisPass123!", "Verified User");
        String originalHash = userRepository.findById(userId).orElseThrow().getPasswordHash();

        stubGoogleIdTokenVerifier.stub("id-token-verified",
                new GoogleUserInfo("sub-verified-1", "verified-link@example.com", true, "Verified User"));

        TokenResponse tokens = googleLogin("id-token-verified");
        UUID googleUserId = UUID.fromString(SignedJWT.parse(tokens.accessToken()).getJWTClaimsSet().getSubject());
        assertThat(googleUserId).isEqualTo(userId);

        User updated = userRepository.findById(userId).orElseThrow();
        assertThat(updated.getPasswordHash()).isEqualTo(originalHash);
        assertThat(updated.isEmailVerified()).isTrue();

        // Password login still works.
        loginUser("verified-link@example.com", "KeepThisPass123!");
    }

    @Test
    void existingUnverifiedUserIsLinkedRemovingPasswordRevokingRefreshTokensAndMarkingVerified() throws Exception {
        UUID userId = signupUser("unverified-link@example.com", "AttackerPass123!", "Unverified Victim");
        // Seed an active refresh token to simulate a pre-existing session on the unverified account.
        String seededRawToken = "seeded-preexisting-refresh-token";
        jdbcTemplate.update(
                "INSERT INTO refresh_tokens (user_id, token_hash, expires_at, revoked) VALUES (?, ?, now() + interval '7 days', false)",
                userId,
                RefreshTokenService.sha256Hex(seededRawToken)
        );

        stubGoogleIdTokenVerifier.stub("id-token-unverified",
                new GoogleUserInfo("sub-unverified-1", "unverified-link@example.com", true, "Real Owner"));

        TokenResponse tokens = googleLogin("id-token-unverified");
        UUID googleUserId = UUID.fromString(SignedJWT.parse(tokens.accessToken()).getJWTClaimsSet().getSubject());
        assertThat(googleUserId).isEqualTo(userId);

        User updated = userRepository.findById(userId).orElseThrow();
        assertThat(updated.getPasswordHash()).isNull();
        assertThat(updated.isEmailVerified()).isTrue();

        // Pre-existing refresh token is revoked in DB, while the newly issued Google refresh token works.
        Boolean seededRevoked = jdbcTemplate.queryForObject(
                "SELECT revoked FROM refresh_tokens WHERE token_hash = ?",
                Boolean.class,
                RefreshTokenService.sha256Hex(seededRawToken)
        );
        assertThat(seededRevoked).isTrue();

        // New refresh token issued by Google login works before any reuse event.
        mockMvc.perform(post("/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("refreshToken", tokens.refreshToken()))))
                .andExpect(status().isOk());

        // Presenting the revoked pre-existing refresh token is rejected with 401 (and triggers reuse revocation).
        mockMvc.perform(post("/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("refreshToken", seededRawToken))))
                .andExpect(status().isUnauthorized());

        // Old password login is rejected (password hash wiped).
        mockMvc.perform(post("/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("email", "unverified-link@example.com", "password", "AttackerPass123!")))
                        .with(req -> {
                            req.setRemoteAddr(nextClientIp());
                            return req;
                        }))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void googleTokenWithEmailVerifiedFalseIsRejected() throws Exception {
        stubGoogleIdTokenVerifier.stub("id-token-unverified-claim",
                new GoogleUserInfo("sub-unver", "unver@example.com", false, "Unverified Google"));

        mockMvc.perform(post("/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("idToken", "id-token-unverified-claim"))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status", is(403)));

        assertThat(userRepository.findByEmail("unver@example.com")).isEmpty();
    }

    @Test
    void disabledUserIsRejectedByGoogleLoginBothByEmailAndBySub() throws Exception {
        UUID userId = signupAndVerifyUser("disabled-google@example.com", "StrongPassword123!", "Disabled Google");
        User user = userRepository.findById(userId).orElseThrow();
        user.setEnabled(false);
        userRepository.saveAndFlush(user);

        stubGoogleIdTokenVerifier.stub("id-token-disabled-email",
                new GoogleUserInfo("sub-disabled-1", "disabled-google@example.com", true, "Disabled Google"));

        mockMvc.perform(post("/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("idToken", "id-token-disabled-email"))))
                .andExpect(status().isForbidden());

        // Link directly and verify lookup by sub also rejects disabled user.
        jdbcTemplate.update(
                "INSERT INTO oauth_accounts (user_id, provider, provider_user_id) VALUES (?, 'google', 'sub-disabled-1')",
                userId
        );
        stubGoogleIdTokenVerifier.stub("id-token-disabled-sub",
                new GoogleUserInfo("sub-disabled-1", "changed-email@example.com", true, "Disabled Google"));

        mockMvc.perform(post("/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("idToken", "id-token-disabled-sub"))))
                .andExpect(status().isForbidden());
    }

    @Test
    void secondGoogleLoginFindsExistingUserBySubEvenWhenEmailChanged() throws Exception {
        stubGoogleIdTokenVerifier.stub("id-token-first",
                new GoogleUserInfo("sub-stable-99", "original@example.com", true, "Stable User"));
        TokenResponse first = googleLogin("id-token-first");
        String firstUserId = SignedJWT.parse(first.accessToken()).getJWTClaimsSet().getSubject();

        stubGoogleIdTokenVerifier.stub("id-token-second",
                new GoogleUserInfo("sub-stable-99", "renamed@example.com", true, "Stable User"));
        TokenResponse second = googleLogin("id-token-second");
        SignedJWT secondJwt = SignedJWT.parse(second.accessToken());

        assertThat(secondJwt.getJWTClaimsSet().getSubject()).isEqualTo(firstUserId);
        assertThat(secondJwt.getJWTClaimsSet().getStringClaim("email")).isEqualTo("original@example.com");
        assertThat(userRepository.count()).isEqualTo(1L);
    }

    @Test
    void invalidGoogleIdTokenReturns401() throws Exception {
        mockMvc.perform(post("/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("idToken", "unknown-invalid-token"))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status", is(401)));
    }

    private TokenResponse googleLogin(String idToken) throws Exception {
        MvcResult result = mockMvc.perform(post("/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("idToken", idToken))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readValue(result.getResponse().getContentAsString(), TokenResponse.class);
    }
}
