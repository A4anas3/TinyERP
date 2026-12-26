package com.odoo.auth.admin.service;

import com.odoo.auth.admin.dto.AdminUserPageResponse;
import com.odoo.auth.admin.dto.CreateUserRequest;
import com.odoo.auth.user.repository.RoleRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import java.util.Locale;
import com.odoo.auth.admin.dto.UserRolesResponse;
import com.odoo.auth.exception.BadRequestException;
import com.odoo.auth.exception.ConflictException;
import com.odoo.auth.exception.InvalidCredentialsException;
import com.odoo.auth.exception.ResourceNotFoundException;
import com.odoo.auth.token.repository.RefreshTokenRepository;
import com.odoo.auth.user.entity.User;
import com.odoo.auth.user.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Administrative user lifecycle service for listing, inspecting, activating/deactivating,
 * and permanently deleting user accounts.
 *
 * <p>Deactivation is reversible and revokes all refresh tokens in the same transaction;
 * reactivation leaves old refresh tokens revoked so the user must sign in again.
 * Deletion is a permanent hard delete that cascades to {@code user_roles}, {@code oauth_accounts},
 * {@code refresh_tokens}, and {@code email_tokens}.
 */
@Service
@PreAuthorize("hasAnyRole('ADMIN', 'OWNER', 'STAFF')")
public class AdminUserService {

    public static final int DEFAULT_PAGE_SIZE = 20;
    public static final int MAX_PAGE_SIZE = 100;

    private static final Logger log = LoggerFactory.getLogger(AdminUserService.class);
    private static final Sort USERS_SORT = Sort.by(Sort.Direction.ASC, "createdAt")
            .and(Sort.by(Sort.Direction.ASC, "id"));

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final PasswordEncoder passwordEncoder;
    private final RefreshTokenRepository refreshTokenRepository;

    public AdminUserService(
            UserRepository userRepository,
            RoleRepository roleRepository,
            PasswordEncoder passwordEncoder,
            RefreshTokenRepository refreshTokenRepository
    ) {
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.passwordEncoder = passwordEncoder;
        this.refreshTokenRepository = refreshTokenRepository;
    }

    @Transactional
    public UserRolesResponse createUser(CreateUserRequest request) {
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        if (userRepository.existsByEmail(email)) {
            throw new ConflictException("A user with this email already exists.");
        }
        var role = roleRepository.findByName(request.role())
                .orElseThrow(() -> new BadRequestException("Unknown school role."));
        User user = new User(email, passwordEncoder.encode(request.password()), request.fullName().trim());
        user.setEmailVerified(request.emailConfirmed());
        user.addRole(role);
        return UserRolesResponse.from(userRepository.saveAndFlush(user));
    }

    /**
     * Returns a paginated list of users sorted by {@code createdAt} ascending (with {@code id}
     * tie-breaker), optionally filtered by {@code enabled}. Uses a two-step ID-then-fetch query
     * so Hibernate paginates in PostgreSQL rather than in memory while still eagerly loading roles.
     */
    @Transactional(readOnly = true)
    public AdminUserPageResponse listUsers(Boolean enabled, int page, int size) {
        return listUsers(enabled, false, null, page, size);
    }

    /**
     * Returns a paginated list of users sorted by {@code createdAt} ascending (with {@code id}
     * tie-breaker), optionally filtered at the database level by {@code enabled}, users missing a
     * school role ({@code pendingRole}), and case-insensitive email/name search ({@code query}).
     */
    @Transactional(readOnly = true)
    public AdminUserPageResponse listUsers(Boolean enabled, boolean pendingRole, String query, int page, int size) {
        if (page < 0) {
            throw new BadRequestException("Page index must be 0 or greater.");
        }
        if (size < 1 || size > MAX_PAGE_SIZE) {
            throw new BadRequestException("Page size must be between 1 and " + MAX_PAGE_SIZE + ".");
        }

        String searchPattern = toLikePattern(query);
        Pageable pageable = PageRequest.of(page, size, USERS_SORT);
        Page<UUID> idPage = (!pendingRole && searchPattern.isEmpty())
                ? ((enabled == null)
                        ? userRepository.findAllIds(pageable)
                        : userRepository.findIdsByEnabled(enabled, pageable))
                : userRepository.findFilteredIds(
                        enabled != null,
                        Boolean.TRUE.equals(enabled),
                        pendingRole,
                        searchPattern,
                        pageable
                );

        if (idPage.isEmpty()) {
            return new AdminUserPageResponse(
                    List.of(),
                    idPage.getNumber(),
                    idPage.getSize(),
                    idPage.getTotalElements(),
                    idPage.getTotalPages()
            );
        }

        Map<UUID, User> usersById = userRepository.findWithRolesByIdIn(idPage.getContent()).stream()
                .collect(Collectors.toMap(User::getId, Function.identity()));

        List<UserRolesResponse> items = idPage.getContent().stream()
                .map(usersById::get)
                .filter(java.util.Objects::nonNull)
                .map(UserRolesResponse::from)
                .toList();

        return new AdminUserPageResponse(
                items,
                idPage.getNumber(),
                idPage.getSize(),
                idPage.getTotalElements(),
                idPage.getTotalPages()
        );
    }

    @Transactional(readOnly = true)
    public UserRolesResponse getUser(UUID targetUserId) {
        User user = userRepository.findWithRolesById(targetUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found."));
        return UserRolesResponse.from(user);
    }

    /**
     * Enables or disables the target user account. Idempotent when the requested state already
     * matches. Deactivating revokes all of the user's refresh tokens in the same transaction.
     * Admins cannot deactivate their own account (HTTP 409).
     */
    @Transactional
    public UserRolesResponse updateUserStatus(UUID targetUserId, boolean enabled, UUID actingAdminId) {
        requireActingAdmin(actingAdminId);

        User user = userRepository.findWithRolesById(targetUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found."));

        if (!enabled && actingAdminId.equals(targetUserId)) {
            throw new ConflictException("Admins cannot deactivate their own account.");
        }

        boolean changed = user.isEnabled() != enabled;
        if (changed) {
            user.setEnabled(enabled);
            userRepository.saveAndFlush(user);
        }

        // Materialize DTO before revokeAllByUserId clears the persistence context.
        UserRolesResponse response = UserRolesResponse.from(user);

        if (!enabled) {
            int revokedCount = refreshTokenRepository.revokeAllByUserId(targetUserId);
            if (changed || revokedCount > 0) {
                log.info("Admin {} deactivated user {} (revoked {} active refresh token(s)).",
                        actingAdminId, targetUserId, revokedCount);
            }
        } else if (changed) {
            log.info("Admin {} activated user {}.", actingAdminId, targetUserId);
        }
        return response;
    }

    /**
     * Permanently deletes the target user row; PostgreSQL {@code ON DELETE CASCADE} removes
     * {@code user_roles}, {@code oauth_accounts}, {@code refresh_tokens}, and {@code email_tokens}.
     * Admins cannot delete their own account (HTTP 409). Deleting another admin is allowed.
     */
    @Transactional
    public void deleteUser(UUID targetUserId, UUID actingAdminId) {
        requireActingAdmin(actingAdminId);

        User user = userRepository.findById(targetUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found."));

        if (actingAdminId.equals(targetUserId)) {
            throw new ConflictException("Admins cannot delete their own account.");
        }

        userRepository.delete(user);
        userRepository.flush();
        log.info("Admin {} permanently deleted user {}.", actingAdminId, targetUserId);
    }

    /**
     * Marks a user's email address as verified. Idempotent when already verified.
     */
    @Transactional
    public UserRolesResponse verifyUserEmail(UUID targetUserId, UUID actingAdminId) {
        requireActingAdmin(actingAdminId);

        User user = userRepository.findWithRolesById(targetUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found."));

        if (!user.isEmailVerified()) {
            user.setEmailVerified(true);
            userRepository.saveAndFlush(user);
            log.info("Admin {} verified email for user {}.", actingAdminId, targetUserId);
        }
        return UserRolesResponse.from(user);
    }

    private static String toLikePattern(String rawQuery) {
        if (rawQuery == null || rawQuery.isBlank()) {
            return "";
        }
        String escaped = rawQuery.trim().toLowerCase(Locale.ROOT)
                .replace("\\", "\\\\")
                .replace("%", "\\%")
                .replace("_", "\\_");
        return "%" + escaped + "%";
    }

    private static void requireActingAdmin(UUID actingAdminId) {
        if (actingAdminId == null) {
            throw new InvalidCredentialsException("Invalid or expired authentication token.");
        }
    }
}
