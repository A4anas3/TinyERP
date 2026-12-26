package com.odoo.auth.auth.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.Locale;

public record SignupRequest(
        @NotBlank(message = "Email is required")
        @Email(message = "Email must be valid")
        @Size(max = 255, message = "Email must not exceed 255 characters")
        String email,

        @NotBlank(message = "Password is required")
        @Size(min = 8, message = "Password must be at least 8 characters")
        @MaxUtf8Bytes(value = 72, message = "Password must not exceed 72 bytes in UTF-8")
        String password,

        @Size(max = 150, message = "Full name must not exceed 150 characters")
        String fullName
) {
    public SignupRequest {
        email = email == null ? null : email.trim().toLowerCase(Locale.ROOT);
        if (fullName != null) {
            String trimmed = fullName.trim();
            fullName = trimmed.isEmpty() ? null : trimmed;
        }
    }
}
