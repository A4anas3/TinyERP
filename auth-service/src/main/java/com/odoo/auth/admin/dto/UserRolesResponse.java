package com.odoo.auth.admin.dto;

import com.odoo.auth.user.entity.Role;
import com.odoo.auth.user.entity.User;

import java.util.List;
import java.util.UUID;

/**
 * Shared admin response containing a user's profile, status flags, and assigned role names.
 * Reused across role-management, status, get, and list endpoints.
 * Never includes credentials or password hashes.
 */
public record UserRolesResponse(
        UUID id,
        String email,
        String fullName,
        boolean emailVerified,
        boolean enabled,
        List<String> roles
) {
    public static UserRolesResponse from(User user) {
        List<String> roleNames = user.getRoles().stream()
                .map(Role::getName)
                .sorted()
                .toList();
        return new UserRolesResponse(
                user.getId(),
                user.getEmail(),
                user.getFullName(),
                user.isEmailVerified(),
                user.isEnabled(),
                roleNames
        );
    }
}
