package com.odoo.auth;

import com.odoo.auth.auth.dto.TokenResponse;
import com.odoo.auth.support.AbstractIntegrationTest;
import com.odoo.auth.token.service.RefreshTokenService;
import com.odoo.auth.user.entity.User;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.notNullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class EmailVerificationAndResetIntegrationTest extends AbstractIntegrationTest {

    @Test
    void verifyEmailFlowAndSingleUseEnforcement() throws Exception {
        signupUser("verify@example.com", "StrongPassword123!", "Verify User");
        String token = capturingEmailSender.latestVerificationToken("verify@example.com");

        // Stored only as SHA-256 hash.
        Integer hashMatches = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM email_tokens WHERE token_hash = ? AND type = 'VERIFY_EMAIL'",
                Integer.class,
                RefreshTokenService.sha256Hex(token)
        );
        assertThat(hashMatches).isEqualTo(1);

        // First use succeeds.
        mockMvc.perform(post("/auth/verify-email")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("token", token))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message", notNullValue()));

        // Login now succeeds.
        loginUser("verify@example.com", "StrongPassword123!");

        // Second use fails with 400 (single-use).
        mockMvc.perform(post("/auth/verify-email")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("token", token))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status", is(400)));
    }

    @Test
    void expiredVerificationTokenIsRejectedAndResendInvalidatesOlderToken() throws Exception {
        signupUser("resend@example.com", "StrongPassword123!", "Resend User");
        String firstToken = capturingEmailSender.latestVerificationToken("resend@example.com");

        // Expire first token directly in DB -> rejected with 400.
        jdbcTemplate.update(
                "UPDATE email_tokens SET expires_at = ? WHERE token_hash = ?",
                Timestamp.from(Instant.now().minusSeconds(60)),
                RefreshTokenService.sha256Hex(firstToken)
        );
        mockMvc.perform(post("/auth/verify-email")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("token", firstToken))))
                .andExpect(status().isBadRequest());

        // Resend generates a new token and invalidates any earlier unused token.
        mockMvc.perform(post("/auth/resend-verification")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("email", "resend@example.com")))
                        .with(req -> {
                            req.setRemoteAddr(nextClientIp());
                            return req;
                        }))
                .andExpect(status().isOk());

        String secondToken = capturingEmailSender.latestVerificationToken("resend@example.com");
        assertThat(secondToken).isNotEqualTo(firstToken);

        // Even if someone resurrects first token expiry, it was marked used by resend.
        jdbcTemplate.update(
                "UPDATE email_tokens SET expires_at = ? WHERE token_hash = ?",
                Timestamp.from(Instant.now().plusSeconds(3600)),
                RefreshTokenService.sha256Hex(firstToken)
        );
        mockMvc.perform(post("/auth/verify-email")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("token", firstToken))))
                .andExpect(status().isBadRequest());

        // New token works.
        mockMvc.perform(post("/auth/verify-email")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("token", secondToken))))
                .andExpect(status().isOk());
    }

    @Test
    void resendVerificationAndForgotPasswordReturnUniformResponsesForUnknownAndExistingEmails() throws Exception {
        signupUser("unverified@example.com", "StrongPassword123!", "Unverified");
        signupAndVerifyUser("verified@example.com", "StrongPassword123!", "Verified");
        capturingEmailSender.clear();

        // Resend verification: unknown vs unverified vs verified all identical 200 body.
        String resendUnknown = postAndExtractBody("/auth/resend-verification", Map.of("email", "unknown@example.com"));
        String resendUnverified = postAndExtractBody("/auth/resend-verification", Map.of("email", "unverified@example.com"));
        String resendVerified = postAndExtractBody("/auth/resend-verification", Map.of("email", "verified@example.com"));
        assertThat(resendUnknown).isEqualTo(resendUnverified).isEqualTo(resendVerified);
        assertThat(capturingEmailSender.verificationEmailsFor("unknown@example.com")).isEmpty();
        assertThat(capturingEmailSender.verificationEmailsFor("verified@example.com")).isEmpty();
        assertThat(capturingEmailSender.verificationEmailsFor("unverified@example.com")).hasSize(1);

        // Forgot password: unknown vs existing identical 200 body.
        String forgotUnknown = postAndExtractBody("/auth/forgot-password", Map.of("email", "unknown@example.com"));
        String forgotExisting = postAndExtractBody("/auth/forgot-password", Map.of("email", "verified@example.com"));
        assertThat(forgotUnknown).isEqualTo(forgotExisting);
        assertThat(capturingEmailSender.resetEmailsFor("unknown@example.com")).isEmpty();
        assertThat(capturingEmailSender.resetEmailsFor("verified@example.com")).hasSize(1);
        assertThat(capturingEmailSender.resetEmailsFor("verified@example.com").getFirst().link())
                .startsWith(TEST_FRONTEND_URL + "/reset-password?token=");
    }

    @Test
    void resetPasswordRevokesAllRefreshTokensMarksEmailVerifiedAndIsSingleUse() throws Exception {
        UUID userId = signupAndVerifyUser("reset@example.com", "OldPassword123!", "Reset User");
        TokenResponse existingSession = loginUser("reset@example.com", "OldPassword123!");

        // Simulate unverified flag before reset to confirm reset marks email_verified = true.
        User user = userRepository.findById(userId).orElseThrow();
        user.setEmailVerified(false);
        userRepository.saveAndFlush(user);

        postAndExtractBody("/auth/forgot-password", Map.of("email", "reset@example.com"));
        String resetToken = capturingEmailSender.latestResetToken("reset@example.com");

        // Over-72-byte password fails with 400 and does not consume the token.
        mockMvc.perform(post("/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("token", resetToken, "newPassword", "é".repeat(40)))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.newPassword", notNullValue()));
        assertThat("é".repeat(40).getBytes(StandardCharsets.UTF_8).length).isEqualTo(80);

        // Reset succeeds.
        mockMvc.perform(post("/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("token", resetToken, "newPassword", "NewPassword456!"))))
                .andExpect(status().isOk());

        // Email is now verified.
        assertThat(userRepository.findById(userId).orElseThrow().isEmailVerified()).isTrue();

        // Pre-existing refresh token is revoked.
        mockMvc.perform(post("/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("refreshToken", existingSession.refreshToken()))))
                .andExpect(status().isUnauthorized());

        // Old password fails, new password works.
        mockMvc.perform(post("/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("email", "reset@example.com", "password", "OldPassword123!")))
                        .with(req -> {
                            req.setRemoteAddr(nextClientIp());
                            return req;
                        }))
                .andExpect(status().isUnauthorized());

        loginUser("reset@example.com", "NewPassword456!");

        // Token cannot be reused.
        mockMvc.perform(post("/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("token", resetToken, "newPassword", "ThirdPassword789!"))))
                .andExpect(status().isBadRequest());
    }

    @Test
    void expiredResetTokenIsRejected() throws Exception {
        signupAndVerifyUser("expired-reset@example.com", "OldPassword123!", "Expired Reset");
        postAndExtractBody("/auth/forgot-password", Map.of("email", "expired-reset@example.com"));
        String resetToken = capturingEmailSender.latestResetToken("expired-reset@example.com");

        jdbcTemplate.update(
                "UPDATE email_tokens SET expires_at = ? WHERE token_hash = ?",
                Timestamp.from(Instant.now().minusSeconds(60)),
                RefreshTokenService.sha256Hex(resetToken)
        );

        mockMvc.perform(post("/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("token", resetToken, "newPassword", "NewPassword456!"))))
                .andExpect(status().isBadRequest());
    }

    @Test
    void emailSenderFailureDoesNotRollBackSignup() throws Exception {
        capturingEmailSender.failNextCallsWith(new RuntimeException("Simulated SMTP outage"));

        signupUser("smtp-down@example.com", "StrongPassword123!", "SMTP Down");
        assertThat(userRepository.findByEmail("smtp-down@example.com")).isPresent();
    }

    private String postAndExtractBody(String path, Map<String, Object> body) throws Exception {
        MvcResult result = mockMvc.perform(post(path)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(body))
                        .with(req -> {
                            req.setRemoteAddr(nextClientIp());
                            return req;
                        }))
                .andExpect(status().isOk())
                .andReturn();
        return result.getResponse().getContentAsString();
    }
}
