package com.odoo.auth.admin.dto;

import com.odoo.auth.auth.dto.MaxUtf8Bytes;
import jakarta.validation.constraints.*;

public record CreateUserRequest(
        @NotBlank @Size(max = 150) String fullName,
        @NotBlank @Email @Size(max = 255) String email,
        @NotBlank @Size(min = 8) @MaxUtf8Bytes(72) String password,
        @NotBlank @Pattern(regexp = "OWNER|STAFF|INSTRUCTOR|LEARNER|PARENT") String role,
        @AssertTrue(message = "Confirm the user's email address before creating the login.")
        boolean emailConfirmed
) {}
