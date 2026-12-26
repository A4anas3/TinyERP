package com.odoo.auth.admin.controller;

import com.odoo.auth.admin.dto.RoleAssignmentRequest;
import com.odoo.auth.admin.dto.UserRolesResponse;
import com.odoo.auth.admin.service.AdminRoleService;
import com.odoo.auth.exception.InvalidCredentialsException;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/**
 * ADMIN-only endpoints for granting and revoking user roles.
 * Protected both by the security filter chain ({@code /admin/**}) and method security.
 *
 * <p>Role names must be one of {@code USER}, {@code ADMIN}, {@code OWNER}, {@code STAFF},
 * {@code INSTRUCTOR}, {@code LEARNER}, or {@code PARENT} (case-insensitive input, stored uppercase,
 * without the {@code ROLE_} prefix). Admins cannot remove their own {@code ADMIN} role (409).
 * Changes take effect on the user's next login or refresh because access tokens are stateless
 * 15-minute JWTs.
 */
@RestController
@RequestMapping("/admin/users")
@PreAuthorize("hasAnyRole('ADMIN', 'OWNER', 'STAFF')")
public class AdminRoleController {

    private final AdminRoleService adminRoleService;

    public AdminRoleController(AdminRoleService adminRoleService) {
        this.adminRoleService = adminRoleService;
    }

    @PostMapping("/{id}/roles")
    public ResponseEntity<UserRolesResponse> grantRole(
            @PathVariable UUID id,
            @Valid @RequestBody RoleAssignmentRequest request,
            @AuthenticationPrincipal Jwt jwt
    ) {
        UUID actingAdminId = extractUserId(jwt);
        return ResponseEntity.ok(adminRoleService.grantRole(id, request.role(), actingAdminId));
    }

    @DeleteMapping("/{id}/roles/{role}")
    public ResponseEntity<UserRolesResponse> revokeRole(
            @PathVariable UUID id,
            @PathVariable String role,
            @AuthenticationPrincipal Jwt jwt
    ) {
        UUID actingAdminId = extractUserId(jwt);
        return ResponseEntity.ok(adminRoleService.revokeRole(id, role, actingAdminId));
    }

    private static UUID extractUserId(Jwt jwt) {
        if (jwt == null || jwt.getSubject() == null) {
            throw new InvalidCredentialsException("Invalid or expired authentication token.");
        }
        try {
            return UUID.fromString(jwt.getSubject());
        } catch (IllegalArgumentException ex) {
            throw new InvalidCredentialsException("Invalid or expired authentication token.");
        }
    }
}
