package com.odoo.auth.token.service;

import com.odoo.auth.exception.AccountDisabledException;
import com.odoo.auth.exception.InvalidCredentialsException;
import com.odoo.auth.token.entity.RefreshToken;
import com.odoo.auth.token.repository.RefreshTokenRepository;
import com.odoo.auth.user.entity.User;
import com.odoo.auth.user.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;
import java.util.UUID;

/**
 * Issues, atomically rotates, and revokes persisted refresh tokens (storing only their SHA-256 hex digest).
 *
 * <p>Logout revokes only the presented refresh token. Access tokens are stateless JWTs and remain
 * valid until they naturally expire.
 */
@Service
public class RefreshTokenService {

    public static final Duration REFRESH_TOKEN_TTL = Duration.ofDays(7);
    public static final String INVALID_REFRESH_TOKEN_MESSAGE = "Invalid or expired refresh token.";

    private static final int TOKEN_BYTE_LENGTH = 32;
    private static final int MAX_TOKEN_LENGTH = 512;
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();
    private static final Base64.Encoder BASE64_URL = Base64.getUrlEncoder().withoutPadding();
    private static final HexFormat HEX = HexFormat.of();

    private final RefreshTokenRepository refreshTokenRepository;
    private final UserRepository userRepository;

    public RefreshTokenService(
            RefreshTokenRepository refreshTokenRepository,
            UserRepository userRepository
    ) {
        this.refreshTokenRepository = refreshTokenRepository;
        this.userRepository = userRepository;
    }

    @Transactional
    public String issueRefreshToken(User user) {
        byte[] randomBytes = new byte[TOKEN_BYTE_LENGTH];
        SECURE_RANDOM.nextBytes(randomBytes);
        String rawToken = BASE64_URL.encodeToString(randomBytes);
        String tokenHash = sha256Hex(rawToken);
        Instant expiresAt = Instant.now().plus(REFRESH_TOKEN_TTL);
        refreshTokenRepository.save(new RefreshToken(user, tokenHash, expiresAt));
        return rawToken;
    }

    /**
     * Atomically locks the refresh-token row with {@code PESSIMISTIC_WRITE}, checks revocation/expiry/user
     * status, reloads roles from the database, revokes the old token, and issues a replacement.
     *
     * <p>When a revoked token is presented, returns {@link RotationResult.ReuseDetected} without throwing
     * so this transaction releases its row lock and database connection before the caller invokes
     * {@link RefreshTokenRevocationService#revokeAllForUser(UUID)} in a {@code REQUIRES_NEW} transaction.
     */
    @Transactional
    public RotationResult rotate(String rawToken) {
        if (!isPlausibleToken(rawToken)) {
            throw new InvalidCredentialsException(INVALID_REFRESH_TOKEN_MESSAGE);
        }

        String tokenHash = sha256Hex(rawToken);
        Optional<RefreshToken> maybeToken = refreshTokenRepository.findByTokenHashForUpdate(tokenHash);
        if (maybeToken.isEmpty()) {
            throw new InvalidCredentialsException(INVALID_REFRESH_TOKEN_MESSAGE);
        }

        RefreshToken existing = maybeToken.get();
        UUID userId = existing.getUser().getId();
        if (existing.isRevoked()) {
            return new RotationResult.ReuseDetected(userId);
        }

        if (!existing.getExpiresAt().isAfter(Instant.now())) {
            throw new InvalidCredentialsException(INVALID_REFRESH_TOKEN_MESSAGE);
        }

        User user = userRepository.findWithRolesById(userId)
                .orElseThrow(() -> new InvalidCredentialsException(INVALID_REFRESH_TOKEN_MESSAGE));
        if (!user.isEnabled()) {
            throw new AccountDisabledException("Account is disabled.");
        }

        existing.setRevoked(true);
        refreshTokenRepository.saveAndFlush(existing);

        String newRawToken = issueRefreshToken(user);
        return new RotationResult.Rotated(user, newRawToken);
    }

    /**
     * Idempotently revokes the presented refresh token if it exists and is not already revoked.
     * Never reveals whether the token existed or was valid.
     */
    @Transactional
    public void revoke(String rawToken) {
        if (!isPlausibleToken(rawToken)) {
            return;
        }
        String tokenHash = sha256Hex(rawToken);
        refreshTokenRepository.revokeByTokenHash(tokenHash);
    }

    public static String sha256Hex(String rawToken) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(rawToken.getBytes(StandardCharsets.UTF_8));
            return HEX.formatHex(hash);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 MessageDigest algorithm is unavailable", ex);
        }
    }

    private static boolean isPlausibleToken(String rawToken) {
        return rawToken != null && !rawToken.isBlank() && rawToken.length() <= MAX_TOKEN_LENGTH;
    }

    public sealed interface RotationResult permits RotationResult.Rotated, RotationResult.ReuseDetected {

        record Rotated(User user, String refreshToken) implements RotationResult {
        }

        record ReuseDetected(UUID userId) implements RotationResult {
        }
    }
}
