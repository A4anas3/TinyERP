package com.odoo.auth.auth.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record GoogleLoginRequest(
        @NotBlank(message = "ID token is required")
        @Size(max = 8192, message = "Invalid or expired Google ID token")
        String idToken
) {
}
