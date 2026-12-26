package com.odoo.auth;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.crypto.RSASSAVerifier;
import com.nimbusds.jose.jwk.JWK;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import com.odoo.auth.auth.dto.TokenResponse;
import com.odoo.auth.support.AbstractIntegrationTest;
import com.odoo.auth.user.entity.Role;
import com.odoo.auth.user.entity.User;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.notNullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class AuthFlowIntegrationTest extends AbstractIntegrationTest {

    @Test
    void signupSuccessLowercasesEmailAssignsUserRoleAndSendsVerificationEmail() throws Exception {
        MvcResult result = mockMvc.perform(post("/auth/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of(
                                "email", "Alice.Smith@Example.COM",
                                "password", "StrongPassword123!",
                                "fullName", "Alice Smith"
                        )))
                        .with(req -> {
                            req.setRemoteAddr(nextClientIp());
                            return req;
                        }))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id", notNullValue()))
                .andExpect(jsonPath("$.email", is("alice.smith@example.com")))
                .andExpect(jsonPath("$.fullName", is("Alice Smith")))
                .andExpect(jsonPath("$.emailVerified", is(false)))
                .andExpect(jsonPath("$.roles", contains("USER")))
                .andExpect(jsonPath("$.passwordHash").doesNotExist())
                .andReturn();

        UUID id = UUID.fromString(objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asString());
        User saved = userRepository.findWithRolesById(id).orElseThrow();
        assertThat(saved.getEmail()).isEqualTo("alice.smith@example.com");
        assertThat(saved.isEmailVerified()).isFalse();
        assertThat(saved.getRoles()).extracting(Role::getName).containsExactly("USER");
        assertThat(saved.getPasswordHash()).startsWith("$2");

        var sent = capturingEmailSender.verificationEmailsFor("alice.smith@example.com");
        assertThat(sent).hasSize(1);
        assertThat(sent.getFirst().link()).startsWith(TEST_FRONTEND_URL + "/verify-email?token=");
    }

    @Test
    void signupDuplicateEmailReturns409CaseInsensitive() throws Exception {
        signupUser("dup@example.com", "StrongPassword123!", "Dup User");

        mockMvc.perform(post("/auth/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of(
                                "email", "DUP@example.com",
                                "password", "AnotherStrong123!",
                                "fullName", "Duplicate"
                        )))
                        .with(req -> {
                            req.setRemoteAddr(nextClientIp());
                            return req;
                        }))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status", is(409)))
                .andExpect(jsonPath("$.error", is("Conflict")))
                .andExpect(jsonPath("$.message", notNullValue()))
                .andExpect(jsonPath("$.timestamp", notNullValue()));
    }

    @Test
    void signupWeakPasswordReturns400WithFieldError() throws Exception {
        mockMvc.perform(post("/auth/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of(
                                "email", "weak@example.com",
                                "password", "short",
                                "fullName", "Weak User"
                        )))
                        .with(req -> {
                            req.setRemoteAddr(nextClientIp());
                            return req;
                        }))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status", is(400)))
                .andExpect(jsonPath("$.fieldErrors.password", notNullValue()));
    }

    @Test
    void signupOver72ByteAsciiAndMultiBytePasswordsReturn400() throws Exception {
        String ascii73 = "a".repeat(73);
        String multiByte75Bytes = "€".repeat(25); // 25 chars, 75 UTF-8 bytes
        assertThat(multiByte75Bytes.length()).isLessThanOrEqualTo(72);
        assertThat(multiByte75Bytes.getBytes(StandardCharsets.UTF_8).length).isGreaterThan(72);

        for (String password : List.of(ascii73, multiByte75Bytes)) {
            mockMvc.perform(post("/auth/signup")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(toJson(Map.of(
                                    "email", UUID.randomUUID() + "@example.com",
                                    "password", password,
                                    "fullName", "Long Password"
                            )))
                            .with(req -> {
                                req.setRemoteAddr(nextClientIp());
                                return req;
                            }))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.status", is(400)))
                    .andExpect(jsonPath("$.fieldErrors.password", notNullValue()));
        }
    }

    @Test
    void signupIgnoresRoleFieldsInRequest() throws Exception {
        String payload = """
                {
                  "email": "attacker@example.com",
                  "password": "StrongPassword123!",
                  "fullName": "Not Admin",
                  "role": "ADMIN",
                  "roles": ["ADMIN", "SUPERADMIN"]
                }
                """;

        MvcResult result = mockMvc.perform(post("/auth/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload)
                        .with(req -> {
                            req.setRemoteAddr(nextClientIp());
                            return req;
                        }))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.roles", contains("USER")))
                .andReturn();

        UUID id = UUID.fromString(objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asString());
        User saved = userRepository.findWithRolesById(id).orElseThrow();
        assertThat(saved.getRoles()).extracting(Role::getName).containsExactly("USER");
    }

    @Test
    void loginUnverifiedBlockedWrongPassword401DisabledBlockedAndVerifiedWorks() throws Exception {
        UUID userId = signupUser("login@example.com", "CorrectPass123!", "Login User");

        // Unverified blocked (403)
        mockMvc.perform(post("/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("email", "login@example.com", "password", "CorrectPass123!")))
                        .with(req -> {
                            req.setRemoteAddr(nextClientIp());
                            return req;
                        }))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status", is(403)));

        // Wrong password returns 401
        mockMvc.perform(post("/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("email", "login@example.com", "password", "WrongPass123!")))
                        .with(req -> {
                            req.setRemoteAddr(nextClientIp());
                            return req;
                        }))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status", is(401)));

        // Unknown email returns 401
        mockMvc.perform(post("/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("email", "nobody@example.com", "password", "CorrectPass123!")))
                        .with(req -> {
                            req.setRemoteAddr(nextClientIp());
                            return req;
                        }))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status", is(401)));

        // Verify email -> login works
        String verifyToken = capturingEmailSender.latestVerificationToken("login@example.com");
        mockMvc.perform(post("/auth/verify-email")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("token", verifyToken))))
                .andExpect(status().isOk());

        TokenResponse tokens = loginUser("LOGIN@example.com", "CorrectPass123!");
        assertThat(tokens.accessToken()).isNotBlank();
        assertThat(tokens.refreshToken()).isNotBlank();
        assertThat(tokens.tokenType()).isEqualTo("Bearer");
        assertThat(tokens.expiresIn()).isEqualTo(900L);

        // Disable user -> login blocked (403)
        User user = userRepository.findById(userId).orElseThrow();
        user.setEnabled(false);
        userRepository.saveAndFlush(user);

        mockMvc.perform(post("/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("email", "login@example.com", "password", "CorrectPass123!")))
                        .with(req -> {
                            req.setRemoteAddr(nextClientIp());
                            return req;
                        }))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status", is(403)));
    }

    @Test
    void jwtContainsExpectedClaimsKidHeaderAndMatchesPublicJwksEndpoint() throws Exception {
        UUID userId = signupAndVerifyUser("jwt@example.com", "StrongPassword123!", "JWT User");
        grantRoleDirectly(userId, "ADMIN");

        TokenResponse tokens = loginUser("jwt@example.com", "StrongPassword123!");
        SignedJWT signedJwt = SignedJWT.parse(tokens.accessToken());

        // Header checks
        assertThat(signedJwt.getHeader().getAlgorithm()).isEqualTo(JWSAlgorithm.RS256);
        assertThat(signedJwt.getHeader().getKeyID()).isEqualTo(TEST_KID);

        // Claims checks
        JWTClaimsSet claims = signedJwt.getJWTClaimsSet();
        assertThat(claims.getIssuer()).isEqualTo(TEST_ISSUER);
        assertThat(claims.getSubject()).isEqualTo(userId.toString());
        assertThat(claims.getStringClaim("email")).isEqualTo("jwt@example.com");
        assertThat(claims.getStringListClaim("roles")).containsExactly("ADMIN", "USER");
        Instant iat = claims.getIssueTime().toInstant();
        Instant exp = claims.getExpirationTime().toInstant();
        assertThat(Duration.between(iat, exp).getSeconds()).isEqualTo(900L);

        // JWKS endpoint checks (matches public key, no private key parameters, verifies signature)
        String jwksJson = mockMvc.perform(get("/.well-known/jwks.json"))
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString();

        JWKSet jwkSet = JWKSet.parse(jwksJson);
        JWK jwk = jwkSet.getKeyByKeyId(TEST_KID);
        assertThat(jwk).isInstanceOf(RSAKey.class);
        assertThat(jwk.isPrivate()).isFalse();

        RSAKey publishedKey = (RSAKey) jwk;
        assertThat(publishedKey.toRSAPublicKey().getModulus()).isEqualTo(testPublicKey().getModulus());
        assertThat(publishedKey.toRSAPublicKey().getPublicExponent()).isEqualTo(testPublicKey().getPublicExponent());
        assertThat(signedJwt.verify(new RSASSAVerifier(publishedKey.toRSAPublicKey()))).isTrue();

        // /auth/me works with Bearer token and rejects missing/tampered token
        mockMvc.perform(get("/auth/me")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokens.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id", is(userId.toString())))
                .andExpect(jsonPath("$.email", is("jwt@example.com")))
                .andExpect(jsonPath("$.roles", contains("ADMIN", "USER")));

        mockMvc.perform(get("/auth/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status", is(401)));

        mockMvc.perform(get("/auth/me")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokens.accessToken() + "tampered"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status", is(401)));
    }
}
