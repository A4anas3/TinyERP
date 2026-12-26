package com.odoo.auth.auth.service;

import com.odoo.auth.auth.dto.ForgotPasswordRequest;
import com.odoo.auth.auth.dto.GoogleLoginRequest;
import com.odoo.auth.auth.dto.LoginRequest;
import com.odoo.auth.auth.dto.LogoutRequest;
import com.odoo.auth.auth.dto.MessageResponse;
import com.odoo.auth.auth.dto.RefreshTokenRequest;
import com.odoo.auth.auth.dto.ResendVerificationRequest;
import com.odoo.auth.auth.dto.ResetPasswordRequest;
import com.odoo.auth.auth.dto.SignupRequest;
import com.odoo.auth.auth.dto.TokenResponse;
import com.odoo.auth.auth.dto.UserResponse;
import com.odoo.auth.auth.dto.VerifyEmailRequest;
import com.odoo.auth.email.service.EmailSender;
import com.odoo.auth.exception.AccountDisabledException;
import com.odoo.auth.exception.BadRequestException;
import com.odoo.auth.exception.EmailAlreadyExistsException;
import com.odoo.auth.exception.EmailNotVerifiedException;
import com.odoo.auth.exception.InvalidCredentialsException;
import com.odoo.auth.security.GoogleIdTokenVerifier;
import com.odoo.auth.security.JwtTokenService;
import com.odoo.auth.token.entity.EmailTokenType;
import com.odoo.auth.token.repository.RefreshTokenRepository;
import com.odoo.auth.token.service.EmailTokenService;
import com.odoo.auth.token.service.RefreshTokenRevocationService;
import com.odoo.auth.token.service.RefreshTokenService;
import com.odoo.auth.user.entity.OAuthAccount;
import com.odoo.auth.user.entity.Role;
import com.odoo.auth.user.entity.User;
import com.odoo.auth.user.repository.OAuthAccountRepository;
import com.odoo.auth.user.repository.RoleRepository;
import com.odoo.auth.user.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.sql.SQLException;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;

@Service
public class AuthService {

    private static final Logger log = LoggerFactory.getLogger(AuthService.class);
    private static final String DEFAULT_ROLE = "USER";
    private static final String GOOGLE_PROVIDER = "google";
    private static final String TOKEN_TYPE_BEARER = "Bearer";
    private static final String POSTGRES_UNIQUE_VIOLATION = "23505";
    private static final int GOOGLE_LOGIN_MAX_ATTEMPTS = 3;
    private static final int MAX_FULL_NAME_LENGTH = 150;
    private static final int MIN_PASSWORD_CHARS = 8;
    private static final int MAX_PASSWORD_UTF8_BYTES = 72;
    private static final String INVALID_CREDENTIALS_MESSAGE = "Invalid email or password.";
    private static final String VERIFY_EMAIL_PATH = "/verify-email";
    private static final String RESET_PASSWORD_PATH = "/reset-password";
    private static final String VERIFY_EMAIL_SUCCESS_MESSAGE = "Email verified successfully.";
    private static final String RESEND_VERIFICATION_MESSAGE =
            "If an unverified account exists for that email, a verification link has been sent.";
    private static final String FORGOT_PASSWORD_MESSAGE =
            "If an account exists for that email, a password reset link has been sent.";
    private static final String RESET_PASSWORD_SUCCESS_MESSAGE = "Password has been reset successfully.";

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final OAuthAccountRepository oauthAccountRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenService jwtTokenService;
    private final GoogleIdTokenVerifier googleIdTokenVerifier;
    private final RefreshTokenService refreshTokenService;
    private final RefreshTokenRevocationService refreshTokenRevocationService;
    private final EmailTokenService emailTokenService;
    private final EmailSender emailSender;
    private final TransactionTemplate transactionTemplate;
    private final String normalizedFrontendUrl;
    private final String dummyPasswordHash;

    public AuthService(
            UserRepository userRepository,
            RoleRepository roleRepository,
            OAuthAccountRepository oauthAccountRepository,
            RefreshTokenRepository refreshTokenRepository,
            PasswordEncoder passwordEncoder,
            JwtTokenService jwtTokenService,
            GoogleIdTokenVerifier googleIdTokenVerifier,
            RefreshTokenService refreshTokenService,
            RefreshTokenRevocationService refreshTokenRevocationService,
            EmailTokenService emailTokenService,
            EmailSender emailSender,
            PlatformTransactionManager transactionManager,
            @Value("${app.frontend-url}") String frontendUrl
    ) {
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.oauthAccountRepository = oauthAccountRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtTokenService = jwtTokenService;
        this.googleIdTokenVerifier = googleIdTokenVerifier;
        this.refreshTokenService = refreshTokenService;
        this.refreshTokenRevocationService = refreshTokenRevocationService;
        this.emailTokenService = emailTokenService;
        this.emailSender = emailSender;
        this.transactionTemplate = new TransactionTemplate(transactionManager);
        this.normalizedFrontendUrl = normalizeFrontendUrl(frontendUrl);
        // Precomputed once to keep BCrypt cost comparable when an account is missing or passwordless.
        this.dummyPasswordHash = passwordEncoder.encode(UUID.randomUUID().toString());
    }

    @Transactional
    public UserResponse signup(SignupRequest request) {
        String email = normalizeEmail(request.email());
        String fullName = normalizeFullName(request.fullName());
        validatePasswordRules(request.password());

        if (userRepository.existsByEmail(email)) {
            throw new EmailAlreadyExistsException("An account with this email already exists.");
        }

        Role userRole = roleRepository.findByName(DEFAULT_ROLE)
                .orElseThrow(() -> new IllegalStateException("Required role '" + DEFAULT_ROLE + "' is missing from database."));

        String passwordHash = passwordEncoder.encode(request.password());
        User user = new User(email, passwordHash, fullName);
        user.setEmailVerified(false);
        user.setEnabled(true);
        user.addRole(userRole);

        User saved = userRepository.saveAndFlush(user);
        UserResponse response = UserResponse.from(saved);

        String rawToken = emailTokenService.createToken(saved.getId(), EmailTokenType.VERIFY_EMAIL);
        String verificationLink = buildEmailLink(VERIFY_EMAIL_PATH, rawToken);
        dispatchAfterCommit(
                () -> emailSender.sendVerificationEmail(email, fullName, verificationLink),
                "verification"
        );
        return response;
    }

    @Transactional
    public MessageResponse verifyEmail(VerifyEmailRequest request) {
        UUID userId = emailTokenService.consumeToken(request.token(), EmailTokenType.VERIFY_EMAIL);
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new BadRequestException(EmailTokenService.INVALID_EMAIL_TOKEN_MESSAGE));
        if (!user.isEmailVerified()) {
            user.setEmailVerified(true);
            userRepository.saveAndFlush(user);
        }
        return new MessageResponse(VERIFY_EMAIL_SUCCESS_MESSAGE);
    }

    /**
     * Always returns the same 200 message to avoid leaking account existence or verification state.
     * Creates a new token (invalidating older unused ones) and dispatches email asynchronously only
     * when the user exists, is enabled, and is not yet verified.
     */
    public MessageResponse resendVerification(ResendVerificationRequest request) {
        String email = normalizeEmail(request.email());
        userRepository.findByEmail(email)
                .filter(user -> user.isEnabled() && !user.isEmailVerified())
                .ifPresent(user -> {
                    String rawToken = emailTokenService.createToken(user.getId(), EmailTokenType.VERIFY_EMAIL);
                    String verificationLink = buildEmailLink(VERIFY_EMAIL_PATH, rawToken);
                    dispatchEmailSafely(
                            () -> emailSender.sendVerificationEmail(user.getEmail(), user.getFullName(), verificationLink),
                            "verification"
                    );
                });
        return new MessageResponse(RESEND_VERIFICATION_MESSAGE);
    }

    /**
     * Always returns the same 200 message to avoid leaking account existence or status.
     * Creates a new 15-minute token (invalidating older unused ones) and dispatches email
     * asynchronously only when the user exists and is enabled.
     */
    public MessageResponse forgotPassword(ForgotPasswordRequest request) {
        String email = normalizeEmail(request.email());
        userRepository.findByEmail(email)
                .filter(User::isEnabled)
                .ifPresent(user -> {
                    String rawToken = emailTokenService.createToken(user.getId(), EmailTokenType.RESET_PASSWORD);
                    String resetLink = buildEmailLink(RESET_PASSWORD_PATH, rawToken);
                    dispatchEmailSafely(
                            () -> emailSender.sendPasswordResetEmail(user.getEmail(), user.getFullName(), resetLink),
                            "password reset"
                    );
                });
        return new MessageResponse(FORGOT_PASSWORD_MESSAGE);
    }

    /**
     * Consumes a single-use password-reset token, updates the BCrypt(12) password hash, marks
     * {@code email_verified = true}, and revokes all refresh tokens for that user in one transaction.
     */
    @Transactional
    public MessageResponse resetPassword(ResetPasswordRequest request) {
        validatePasswordRules(request.newPassword());

        UUID userId = emailTokenService.consumeToken(request.token(), EmailTokenType.RESET_PASSWORD);
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new BadRequestException(EmailTokenService.INVALID_EMAIL_TOKEN_MESSAGE));
        if (!user.isEnabled()) {
            throw new BadRequestException(EmailTokenService.INVALID_EMAIL_TOKEN_MESSAGE);
        }

        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        user.setEmailVerified(true);
        userRepository.saveAndFlush(user);

        // Revoke inside the same transaction so token consumption, password update, and revocation commit atomically.
        refreshTokenRepository.revokeAllByUserId(userId);
        return new MessageResponse(RESET_PASSWORD_SUCCESS_MESSAGE);
    }

    @Transactional
    public TokenResponse login(LoginRequest request) {
        String email = normalizeEmail(request.email());
        validatePasswordByteLength(request.password());

        Optional<User> maybeUser = userRepository.findByEmail(email);
        if (maybeUser.isEmpty()) {
            passwordEncoder.matches(request.password(), dummyPasswordHash);
            throw new InvalidCredentialsException(INVALID_CREDENTIALS_MESSAGE);
        }

        User user = maybeUser.get();
        String passwordHash = user.getPasswordHash();
        if (passwordHash == null || passwordHash.isBlank()) {
            passwordEncoder.matches(request.password(), dummyPasswordHash);
            throw new InvalidCredentialsException(INVALID_CREDENTIALS_MESSAGE);
        }

        if (!passwordEncoder.matches(request.password(), passwordHash)) {
            throw new InvalidCredentialsException(INVALID_CREDENTIALS_MESSAGE);
        }

        if (!user.isEnabled()) {
            throw new AccountDisabledException("Account is disabled.");
        }

        if (!user.isEmailVerified()) {
            throw new EmailNotVerifiedException("Email address is not verified.");
        }

        String accessToken = jwtTokenService.generateAccessToken(user);
        String refreshToken = refreshTokenService.issueRefreshToken(user);
        return new TokenResponse(
                accessToken,
                refreshToken,
                TOKEN_TYPE_BEARER,
                JwtTokenService.ACCESS_TOKEN_TTL_SECONDS
        );
    }

    /**
     * Authenticates a user using a verified Google ID token. Intentionally non-transactional so
     * remote JWKS verification never holds a database connection and unique-constraint races can
     * be retried in a fresh transaction after rollback.
     */
    public TokenResponse googleLogin(GoogleLoginRequest request) {
        GoogleIdTokenVerifier.GoogleUserInfo googleUser = googleIdTokenVerifier.verify(request.idToken());
        if (googleUser == null) {
            throw new InvalidCredentialsException("Invalid or expired Google ID token.");
        }
        if (!googleUser.emailVerified()) {
            throw new EmailNotVerifiedException("Email address is not verified.");
        }

        String subject = normalizeRequiredClaim(googleUser.subject());
        String email = normalizeRequiredClaim(googleUser.email()).toLowerCase(Locale.ROOT);
        String fullName = normalizeGoogleName(googleUser.name());

        GoogleAuthResult authResult = resolveGoogleUserWithRetry(subject, email, fullName);
        String accessToken = jwtTokenService.generateAccessToken(authResult.user());
        return new TokenResponse(
                accessToken,
                authResult.refreshToken(),
                TOKEN_TYPE_BEARER,
                JwtTokenService.ACCESS_TOKEN_TTL_SECONDS
        );
    }

    /**
     * Rotates a refresh token. Intentionally non-transactional so that on reuse detection the
     * {@code PESSIMISTIC_WRITE} transaction finishes before {@link RefreshTokenRevocationService#revokeAllForUser}
     * commits in its own {@code REQUIRES_NEW} transaction without holding two pool connections.
     */
    public TokenResponse refresh(RefreshTokenRequest request) {
        RefreshTokenService.RotationResult result = refreshTokenService.rotate(request.refreshToken());
        return switch (result) {
            case RefreshTokenService.RotationResult.Rotated rotated -> {
                String accessToken = jwtTokenService.generateAccessToken(rotated.user());
                yield new TokenResponse(
                        accessToken,
                        rotated.refreshToken(),
                        TOKEN_TYPE_BEARER,
                        JwtTokenService.ACCESS_TOKEN_TTL_SECONDS
                );
            }
            case RefreshTokenService.RotationResult.ReuseDetected reuse -> {
                int revokedCount = refreshTokenRevocationService.revokeAllForUser(reuse.userId());
                log.warn("Refresh token reuse detected for user {}; revoked {} active token(s).",
                        reuse.userId(), revokedCount);
                throw new InvalidCredentialsException(RefreshTokenService.INVALID_REFRESH_TOKEN_MESSAGE);
            }
        };
    }

    /**
     * Idempotent logout: revokes the presented refresh token if it exists.
     * Access tokens are stateless JWTs and simply expire at their {@code exp} claim.
     */
    public void logout(LogoutRequest request) {
        refreshTokenService.revoke(request.refreshToken());
    }

    @Transactional(readOnly = true)
    public UserResponse getCurrentUser(UUID userId) {
        User user = userRepository.findWithRolesById(userId)
                .orElseThrow(() -> new InvalidCredentialsException("Invalid or expired authentication token."));
        if (!user.isEnabled()) {
            throw new AccountDisabledException("Account is disabled.");
        }
        return UserResponse.from(user);
    }

    private GoogleAuthResult resolveGoogleUserWithRetry(String subject, String email, String fullName) {
        for (int attempt = 1; attempt <= GOOGLE_LOGIN_MAX_ATTEMPTS; attempt++) {
            try {
                GoogleAuthResult result = transactionTemplate.execute(
                        status -> resolveOrCreateGoogleUserAndIssueRefresh(subject, email, fullName)
                );
                if (result == null) {
                    throw new IllegalStateException("Google authentication transaction returned no result.");
                }
                return result;
            } catch (DataIntegrityViolationException ex) {
                if (attempt == GOOGLE_LOGIN_MAX_ATTEMPTS || !isUniqueConstraintViolation(ex)) {
                    throw ex;
                }
                log.debug("Concurrent Google account creation/linking detected (attempt {}); retrying lookup.", attempt);
            }
        }
        throw new IllegalStateException("Exhausted retries resolving Google user.");
    }

    private GoogleAuthResult resolveOrCreateGoogleUserAndIssueRefresh(String subject, String email, String fullName) {
        // 1. Existing link by (provider = 'google', provider_user_id = sub)
        Optional<OAuthAccount> existingLink = oauthAccountRepository
                .findByProviderAndProviderUserId(GOOGLE_PROVIDER, subject);
        if (existingLink.isPresent()) {
            UUID userId = existingLink.get().getUser().getId();
            User user = userRepository.findWithRolesById(userId)
                    .orElseThrow(() -> new InvalidCredentialsException("Invalid or expired Google ID token."));
            if (!user.isEnabled()) {
                throw new AccountDisabledException("Account is disabled.");
            }
            return new GoogleAuthResult(user, refreshTokenService.issueRefreshToken(user));
        }

        // 2. Existing user by email -> link Google account (wipe password & revoke tokens if unverified)
        Optional<User> existingUser = userRepository.findByEmail(email);
        if (existingUser.isPresent()) {
            User user = existingUser.get();
            if (!user.isEnabled()) {
                throw new AccountDisabledException("Account is disabled.");
            }

            Optional<OAuthAccount> existingGoogleLink = oauthAccountRepository
                    .findByUserIdAndProvider(user.getId(), GOOGLE_PROVIDER);
            if (existingGoogleLink.isPresent()
                    && !existingGoogleLink.get().getProviderUserId().equals(subject)) {
                throw new EmailAlreadyExistsException("This account is already linked to a different Google account.");
            }

            boolean wasUnverified = !user.isEmailVerified();
            if (wasUnverified) {
                user.setPasswordHash(null);
                user.setEmailVerified(true);
                userRepository.saveAndFlush(user);
            }

            if (existingGoogleLink.isEmpty()) {
                oauthAccountRepository.saveAndFlush(new OAuthAccount(user, GOOGLE_PROVIDER, subject));
            }

            if (wasUnverified) {
                // Bulk update clears the persistence context; reload user before issuing the new refresh token.
                refreshTokenRepository.revokeAllByUserId(user.getId());
                user = userRepository.findWithRolesById(user.getId())
                        .orElseThrow(() -> new InvalidCredentialsException("Invalid or expired Google ID token."));
            }
            return new GoogleAuthResult(user, refreshTokenService.issueRefreshToken(user));
        }

        // 3. New user with verified email, no password, USER role, plus linked oauth_account
        Role userRole = roleRepository.findByName(DEFAULT_ROLE)
                .orElseThrow(() -> new IllegalStateException("Required role '" + DEFAULT_ROLE + "' is missing from database."));

        User user = new User(email, null, fullName);
        user.setEmailVerified(true);
        user.setEnabled(true);
        user.addRole(userRole);

        User saved = userRepository.saveAndFlush(user);
        oauthAccountRepository.saveAndFlush(new OAuthAccount(saved, GOOGLE_PROVIDER, subject));
        return new GoogleAuthResult(saved, refreshTokenService.issueRefreshToken(saved));
    }

    private static String normalizeRequiredClaim(String value) {
        if (value == null || value.isBlank()) {
            throw new InvalidCredentialsException("Invalid or expired Google ID token.");
        }
        return value.trim();
    }

    private static String normalizeGoogleName(String name) {
        String normalized = normalizeFullName(name);
        if (normalized == null || normalized.length() <= MAX_FULL_NAME_LENGTH) {
            return normalized;
        }
        int end = MAX_FULL_NAME_LENGTH;
        if (Character.isHighSurrogate(normalized.charAt(end - 1))) {
            end--;
        }
        String truncated = normalized.substring(0, end).trim();
        return truncated.isEmpty() ? null : truncated;
    }

    private static boolean isUniqueConstraintViolation(DataIntegrityViolationException ex) {
        if (ex instanceof DuplicateKeyException) {
            return true;
        }
        Throwable current = ex;
        while (current != null) {
            if (current instanceof SQLException sqlEx
                    && POSTGRES_UNIQUE_VIOLATION.equals(sqlEx.getSQLState())) {
                return true;
            }
            current = current.getCause();
        }
        return false;
    }

    private static String normalizeEmail(String email) {
        if (email == null || email.isBlank()) {
            throw new BadRequestException("Email is required.");
        }
        return email.trim().toLowerCase(Locale.ROOT);
    }

    private static String normalizeFullName(String fullName) {
        if (fullName == null) {
            return null;
        }
        String trimmed = fullName.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private static void validatePasswordRules(String password) {
        if (password == null || password.isBlank()) {
            throw new BadRequestException("Password is required.");
        }
        if (password.length() < MIN_PASSWORD_CHARS) {
            throw new BadRequestException("Password must be at least " + MIN_PASSWORD_CHARS + " characters.");
        }
        validatePasswordByteLength(password);
    }

    private static void validatePasswordByteLength(String password) {
        if (password == null || password.isBlank()) {
            throw new BadRequestException("Password is required.");
        }
        if (password.getBytes(StandardCharsets.UTF_8).length > MAX_PASSWORD_UTF8_BYTES) {
            throw new BadRequestException("Password must not exceed " + MAX_PASSWORD_UTF8_BYTES + " bytes in UTF-8.");
        }
    }

    private String buildEmailLink(String path, String rawToken) {
        return normalizedFrontendUrl + path + "?token=" + URLEncoder.encode(rawToken, StandardCharsets.UTF_8);
    }

    private void dispatchAfterCommit(Runnable emailTask, String emailType) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    dispatchEmailSafely(emailTask, emailType);
                }
            });
        } else {
            dispatchEmailSafely(emailTask, emailType);
        }
    }

    private void dispatchEmailSafely(Runnable emailTask, String emailType) {
        try {
            emailTask.run();
        } catch (RuntimeException ex) {
            log.error("Failed to dispatch {} email ({}).", emailType, ex.getClass().getSimpleName());
        }
    }

    private static String normalizeFrontendUrl(String frontendUrl) {
        if (frontendUrl == null || frontendUrl.isBlank()) {
            throw new IllegalStateException("Missing required configuration: FRONTEND_URL (app.frontend-url)");
        }
        String base = frontendUrl.trim();
        while (base.endsWith("/")) {
            base = base.substring(0, base.length() - 1);
        }
        if (base.isEmpty() || "*".equals(base)) {
            throw new IllegalStateException("FRONTEND_URL (app.frontend-url) must be an explicit URL, not blank or '*'");
        }
        return base;
    }

    private record GoogleAuthResult(User user, String refreshToken) {
    }
}
