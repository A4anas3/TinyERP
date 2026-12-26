package com.odoo.auth.admin.dto;

import jakarta.validation.constraints.NotBlank;

/**
 * Request body for granting a role to a user.
 * Accepted values for {@code role} are {@code USER}, {@code ADMIN}, {@code OWNER}, {@code STAFF},
 * {@code INSTRUCTOR}, {@code LEARNER}, and {@code PARENT}
 * (case-insensitive input, stored uppercase, without the {@code ROLE_} prefix).
 */
public record RoleAssignmentRequest(
        @NotBlank(message = "Role is required.")
        String role
) {
}
