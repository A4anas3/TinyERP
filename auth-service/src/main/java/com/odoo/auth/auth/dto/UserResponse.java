package com.odoo.auth.auth.dto;

import com.odoo.auth.user.entity.Role;
import com.odoo.auth.user.entity.User;

import java.util.List;
import java.util.UUID;

public record UserResponse(
        UUID id,
        String email,
        String fullName,
        boolean emailVerified,
        List<String> roles
) {
    public static UserResponse from(User user) {
        List<String> roleNames = user.getRoles().stream()
                .map(Role::getName)
                .sorted()
                .toList();
        return new UserResponse(
                user.getId(),
                user.getEmail(),
                user.getFullName(),
                user.isEmailVerified(),
                roleNames
        );
    }
}
