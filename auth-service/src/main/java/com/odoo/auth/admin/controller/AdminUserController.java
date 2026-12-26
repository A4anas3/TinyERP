package com.odoo.auth.admin.controller;

import com.odoo.auth.admin.dto.AdminUserPageResponse;
import com.odoo.auth.admin.dto.CreateUserRequest;
import org.springframework.web.bind.annotation.PostMapping;
import com.odoo.auth.admin.dto.UserRolesResponse;
import com.odoo.auth.admin.dto.UserStatusRequest;
import com.odoo.auth.admin.service.AdminUserService;
import com.odoo.auth.exception.InvalidCredentialsException;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/**
 * ADMIN-only endpoints for listing, inspecting, activating/deactivating, and deleting users.
 * Protected both by the security filter chain ({@code /admin/**}) and method security.
 *
 * <p>Deactivation ({@code enabled=false}) is reversible and immediately revokes all refresh
 * tokens for the user; already-issued stateless access tokens remain valid until expiry (15 min)
 * on downstream resource servers. Deletion is a permanent hard delete with no undo.
 */
@RestController
@RequestMapping("/admin/users")
@PreAuthorize("hasAnyRole('ADMIN', 'OWNER', 'STAFF')")
public class AdminUserController {

    private final AdminUserService adminUserService;

    public AdminUserController(AdminUserService adminUserService) {
        this.adminUserService = adminUserService;
    }

    @PostMapping
    public ResponseEntity<UserRolesResponse> createUser(@Valid @RequestBody CreateUserRequest request) {
        return ResponseEntity.status(201).body(adminUserService.createUser(request));
    }

    @GetMapping
    public ResponseEntity<AdminUserPageResponse> listUsers(
            @RequestParam(required = false) Boolean enabled,
            @RequestParam(defaultValue = "false") boolean pendingRole,
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "" + AdminUserService.DEFAULT_PAGE_SIZE) int size
    ) {
        return ResponseEntity.ok(adminUserService.listUsers(enabled, pendingRole, q, page, size));
    }

    @GetMapping("/{id}")
    public ResponseEntity<UserRolesResponse> getUser(@PathVariable UUID id) {
        return ResponseEntity.ok(adminUserService.getUser(id));
    }

    @PatchMapping("/{id}/status")
    public ResponseEntity<UserRolesResponse> updateStatus(
            @PathVariable UUID id,
            @Valid @RequestBody UserStatusRequest request,
            @AuthenticationPrincipal Jwt jwt
    ) {
        UUID actingAdminId = extractUserId(jwt);
        return ResponseEntity.ok(adminUserService.updateUserStatus(id, request.enabled(), actingAdminId));
    }

    @PatchMapping("/{id}/verify-email")
    public ResponseEntity<UserRolesResponse> verifyEmail(
            @PathVariable UUID id,
            @AuthenticationPrincipal Jwt jwt
    ) {
        UUID actingAdminId = extractUserId(jwt);
        return ResponseEntity.ok(adminUserService.verifyUserEmail(id, actingAdminId));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteUser(
            @PathVariable UUID id,
            @AuthenticationPrincipal Jwt jwt
    ) {
        UUID actingAdminId = extractUserId(jwt);
        adminUserService.deleteUser(id, actingAdminId);
        return ResponseEntity.noContent().build();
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
