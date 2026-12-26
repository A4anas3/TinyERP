package com.odoo.auth.admin.service;

import com.odoo.auth.admin.dto.UserRolesResponse;
import com.odoo.auth.exception.BadRequestException;
import com.odoo.auth.exception.ConflictException;
import com.odoo.auth.exception.InvalidCredentialsException;
import com.odoo.auth.exception.ResourceNotFoundException;
import com.odoo.auth.user.entity.Role;
import com.odoo.auth.user.entity.User;
import com.odoo.auth.user.repository.RoleRepository;
import com.odoo.auth.user.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Locale;
import java.util.Set;
import java.util.UUID;

/**
 * Administrative role management service.
 *
 * <p>Accepted role names are {@code USER}, {@code ADMIN}, {@code OWNER}, {@code STAFF},
 * {@code INSTRUCTOR}, {@code LEARNER}, and {@code PARENT} (case-insensitive input, stored uppercase,
 * without the {@code ROLE_} prefix). Role changes take effect on the user's next login or token
 * refresh because access tokens are stateless 15-minute JWTs.
 */
@Service
@PreAuthorize("hasAnyRole('ADMIN', 'OWNER', 'STAFF')")
public class AdminRoleService {

    private static final Logger log = LoggerFactory.getLogger(AdminRoleService.class);
    private static final String USER_ROLE = "USER";
    private static final String ADMIN_ROLE = "ADMIN";
    private static final Set<String> ALLOWED_ROLES = Set.of(
            USER_ROLE,
            ADMIN_ROLE,
            "OWNER",
            "STAFF",
            "INSTRUCTOR",
            "LEARNER",
            "PARENT"
    );
    private static final String INVALID_ROLE_MESSAGE =
            "Invalid role name. Accepted values are USER, ADMIN, OWNER, STAFF, INSTRUCTOR, LEARNER, or PARENT (case-insensitive, without the ROLE_ prefix).";

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;

    public AdminRoleService(UserRepository userRepository, RoleRepository roleRepository) {
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
    }

    /**
     * Grants an allowed role to the target user. Idempotent: if the user already
     * holds the role, succeeds with the user's current roles unchanged.
     */
    @Transactional
    public UserRolesResponse grantRole(UUID targetUserId, String rawRole, UUID actingAdminId) {
        requireActingAdmin(actingAdminId);
        String normalizedRole = normalizeAndValidateRole(rawRole);

        User user = userRepository.findWithRolesById(targetUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found."));
        Role role = roleRepository.findByName(normalizedRole)
                .orElseThrow(() -> new IllegalStateException("Required role '" + normalizedRole + "' is missing from database."));

        boolean added = user.getRoles().add(role);
        if (added) {
            userRepository.saveAndFlush(user);
            log.info("Admin {} granted role {} to user {}.", actingAdminId, normalizedRole, targetUserId);
        }
        return UserRolesResponse.from(user);
    }

    /**
     * Revokes an allowed role from the target user. Idempotent: if the user does
     * not hold the role, succeeds with the user's current roles unchanged.
     *
     * <p>Self-demotion guard: an admin cannot remove their own {@code ADMIN} role (throws
     * {@link ConflictException}, HTTP 409) to prevent accidental lockout. Removing {@code USER}
     * from a user who retains {@code ADMIN} is permitted.
     */
    @Transactional
    public UserRolesResponse revokeRole(UUID targetUserId, String rawRole, UUID actingAdminId) {
        requireActingAdmin(actingAdminId);
        String normalizedRole = normalizeAndValidateRole(rawRole);

        User user = userRepository.findWithRolesById(targetUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found."));

        if (ADMIN_ROLE.equals(normalizedRole) && actingAdminId.equals(targetUserId)) {
            throw new ConflictException("Admins cannot remove their own ADMIN role.");
        }

        Role role = roleRepository.findByName(normalizedRole)
                .orElseThrow(() -> new IllegalStateException("Required role '" + normalizedRole + "' is missing from database."));

        boolean removed = user.getRoles().remove(role);
        if (removed) {
            userRepository.saveAndFlush(user);
            log.info("Admin {} revoked role {} from user {}.", actingAdminId, normalizedRole, targetUserId);
        }
        return UserRolesResponse.from(user);
    }

    private static void requireActingAdmin(UUID actingAdminId) {
        if (actingAdminId == null) {
            throw new InvalidCredentialsException("Invalid or expired authentication token.");
        }
    }

    private static String normalizeAndValidateRole(String rawRole) {
        if (rawRole == null || rawRole.isBlank()) {
            throw new BadRequestException(INVALID_ROLE_MESSAGE);
        }
        String normalized = rawRole.trim().toUpperCase(Locale.ROOT);
        if (!ALLOWED_ROLES.contains(normalized)) {
            throw new BadRequestException(INVALID_ROLE_MESSAGE);
        }
        return normalized;
    }
}
