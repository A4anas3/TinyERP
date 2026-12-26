package com.odoo.auth.admin.dto;

import jakarta.validation.constraints.NotNull;

/**
 * Request body for activating or deactivating a user account.
 */
public record UserStatusRequest(
        @NotNull(message = "enabled is required.")
        Boolean enabled
) {
}
