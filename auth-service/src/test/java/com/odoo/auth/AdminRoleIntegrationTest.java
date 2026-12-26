package com.odoo.auth;

import com.nimbusds.jwt.SignedJWT;
import com.odoo.auth.auth.dto.TokenResponse;
import com.odoo.auth.support.AbstractIntegrationTest;
import com.odoo.auth.user.entity.Role;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.is;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class AdminRoleIntegrationTest extends AbstractIntegrationTest {

    @Test
    void nonAdminGets403AndUnauthenticatedGets401() throws Exception {
        UUID targetId = signupAndVerifyUser("target@example.com", "StrongPassword123!", "Target");
        TokenResponse userTokens = loginUser("target@example.com", "StrongPassword123!");

        mockMvc.perform(post("/admin/users/{id}/roles", targetId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("role", "ADMIN"))))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/admin/users/{id}/roles", targetId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + userTokens.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("role", "ADMIN"))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status", is(403)));

        mockMvc.perform(delete("/admin/users/{id}/roles/ADMIN", targetId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + userTokens.accessToken()))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status", is(403)));
    }

    @Test
    void adminCanGrantAndRevokeRolesIdempotentlyAndRefreshReflectsChanges() throws Exception {
        UUID adminId = signupAndVerifyUser("admin@example.com", "StrongPassword123!", "Admin");
        grantRoleDirectly(adminId, "ADMIN");
        TokenResponse adminTokens = loginUser("admin@example.com", "StrongPassword123!");

        UUID targetId = signupAndVerifyUser("member@example.com", "StrongPassword123!", "Member");
        TokenResponse memberTokens = loginUser("member@example.com", "StrongPassword123!");

        // Grant ADMIN (case-insensitive)
        mockMvc.perform(post("/admin/users/{id}/roles", targetId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminTokens.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("role", "admin"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id", is(targetId.toString())))
                .andExpect(jsonPath("$.email", is("member@example.com")))
                .andExpect(jsonPath("$.roles", contains("ADMIN", "USER")));

        // Idempotent re-grant
        mockMvc.perform(post("/admin/users/{id}/roles", targetId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminTokens.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("role", "ADMIN"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.roles", contains("ADMIN", "USER")));

        // Member refresh picks up ADMIN
        MvcResult refreshRes = mockMvc.perform(post("/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("refreshToken", memberTokens.refreshToken()))))
                .andExpect(status().isOk())
                .andReturn();
        TokenResponse refreshed = objectMapper.readValue(refreshRes.getResponse().getContentAsString(), TokenResponse.class);
        assertThat(SignedJWT.parse(refreshed.accessToken()).getJWTClaimsSet().getStringListClaim("roles"))
                .containsExactly("ADMIN", "USER");

        // Revoke ADMIN
        mockMvc.perform(delete("/admin/users/{id}/roles/ADMIN", targetId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminTokens.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.roles", contains("USER")));

        // Idempotent re-revoke
        mockMvc.perform(delete("/admin/users/{id}/roles/ADMIN", targetId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminTokens.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.roles", contains("USER")));

        // Invalid role name & ROLE_ prefix rejected with 400
        mockMvc.perform(post("/admin/users/{id}/roles", targetId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminTokens.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("role", "ROLE_ADMIN"))))
                .andExpect(status().isBadRequest());

        mockMvc.perform(delete("/admin/users/{id}/roles/SUPERADMIN", targetId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminTokens.accessToken()))
                .andExpect(status().isBadRequest());

        // Unknown user returns 404
        mockMvc.perform(post("/admin/users/{id}/roles", UUID.randomUUID())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminTokens.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(toJson(Map.of("role", "ADMIN"))))
                .andExpect(status().isNotFound());
    }

    @Test
    void adminCannotRemoveOwnAdminRoleButCanRemoveOwnUserRole() throws Exception {
        UUID adminId = signupAndVerifyUser("selfadmin@example.com", "StrongPassword123!", "Self Admin");
        grantRoleDirectly(adminId, "ADMIN");
        TokenResponse adminTokens = loginUser("selfadmin@example.com", "StrongPassword123!");

        mockMvc.perform(delete("/admin/users/{id}/roles/ADMIN", adminId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminTokens.accessToken()))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status", is(409)));

        assertThat(userRepository.findWithRolesById(adminId).orElseThrow().getRoles())
                .extracting(Role::getName)
                .containsExactlyInAnyOrder("ADMIN", "USER");

        // Removing own USER role while keeping ADMIN is allowed.
        mockMvc.perform(delete("/admin/users/{id}/roles/USER", adminId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminTokens.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.roles", contains("ADMIN")));
    }
}
