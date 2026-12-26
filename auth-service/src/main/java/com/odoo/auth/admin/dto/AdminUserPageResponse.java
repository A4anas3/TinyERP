package com.odoo.auth.admin.dto;

import java.util.List;

/**
 * Paginated admin listing of users. Reuses {@link UserRolesResponse} for each user item.
 */
public record AdminUserPageResponse(
        List<UserRolesResponse> items,
        int page,
        int size,
        long totalElements,
        int totalPages
) {
}
