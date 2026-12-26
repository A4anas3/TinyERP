package com.odoo.auth.token.service;

import com.odoo.auth.exception.BadRequestException;
import com.odoo.auth.token.entity.EmailToken;
import com.odoo.auth.token.entity.EmailTokenType;
import com.odoo.auth.token.repository.EmailTokenRepository;
import com.odoo.auth.user.entity.User;
import com.odoo.auth.user.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Optional;
import java.util.UUID;

/**
 * Issues and atomically consumes single-use email verification and password-reset tokens.
 * Tokens are 32 random bytes encoded as Base64URL without padding; only the SHA-256 hex digest
 * is stored in {@code email_tokens}.
 */
@Service
public class EmailTokenService {

    public static final Duration VERIFY_EMAIL_TTL = Duration.ofHours(24);
    public static final Duration RESET_PASSWORD_TTL = Duration.ofMinutes(15);
    public static final String INVALID_EMAIL_TOKEN_MESSAGE = "Invalid or expired token.";

    private static final int TOKEN_BYTE_LENGTH = 32;
    private static final int MAX_TOKEN_LENGTH = 512;
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();
    private static final Base64.Encoder BASE64_URL = Base64.getUrlEncoder().withoutPadding();

    private final EmailTokenRepository emailTokenRepository;
    private final UserRepository userRepository;

    public EmailTokenService(
            EmailTokenRepository emailTokenRepository,
            UserRepository userRepository
    ) {
        this.emailTokenRepository = emailTokenRepository;
        this.userRepository = userRepository;
    }

    /**
     * Cancels any older unused tokens of the same type for the given user, persists a new
     * SHA-256-hashed token with the appropriate TTL, and returns the raw Base64URL token.
     */
    @Transactional
    public String createToken(UUID userId, EmailTokenType type) {
        Instant now = Instant.now();
        emailTokenRepository.invalidateUnusedTokensByUserIdAndType(userId, type, now);

        byte[] randomBytes = new byte[TOKEN_BYTE_LENGTH];
        SECURE_RANDOM.nextBytes(randomBytes);
        String rawToken = BASE64_URL.encodeToString(randomBytes);
        String tokenHash = RefreshTokenService.sha256Hex(rawToken);
        Instant expiresAt = now.plus(ttlFor(type));

        User userRef = userRepository.getReferenceById(userId);
        emailTokenRepository.saveAndFlush(new EmailToken(userRef, tokenHash, type, expiresAt));
        return rawToken;
    }

    /**
     * Atomically locks and consumes a single-use token of the expected type.
     * Throws a generic 400 error if the token is missing, wrong type, expired, or already used.
     */
    @Transactional
    public UUID consumeToken(String rawToken, EmailTokenType expectedType) {
        if (!isPlausibleToken(rawToken)) {
            throw new BadRequestException(INVALID_EMAIL_TOKEN_MESSAGE);
        }

        String tokenHash = RefreshTokenService.sha256Hex(rawToken);
        Optional<EmailToken> maybeToken = emailTokenRepository.findByTokenHashAndTypeForUpdate(tokenHash, expectedType);
        if (maybeToken.isEmpty()) {
            throw new BadRequestException(INVALID_EMAIL_TOKEN_MESSAGE);
        }

        EmailToken token = maybeToken.get();
        Instant now = Instant.now();
        if (token.getUsedAt() != null || !token.getExpiresAt().isAfter(now)) {
            throw new BadRequestException(INVALID_EMAIL_TOKEN_MESSAGE);
        }

        token.setUsedAt(now);
        emailTokenRepository.saveAndFlush(token);
        return token.getUser().getId();
    }

    private static Duration ttlFor(EmailTokenType type) {
        return switch (type) {
            case VERIFY_EMAIL -> VERIFY_EMAIL_TTL;
            case RESET_PASSWORD -> RESET_PASSWORD_TTL;
        };
    }

    private static boolean isPlausibleToken(String rawToken) {
        return rawToken != null && !rawToken.isBlank() && rawToken.length() <= MAX_TOKEN_LENGTH;
    }
}
