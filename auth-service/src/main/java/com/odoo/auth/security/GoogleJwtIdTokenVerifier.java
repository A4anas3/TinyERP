package com.odoo.auth.security;

import com.nimbusds.jose.KeySourceException;
import com.nimbusds.jose.jwk.source.JWKSource;
import com.nimbusds.jose.jwk.source.JWKSourceBuilder;
import com.nimbusds.jose.proc.SecurityContext;
import com.nimbusds.jose.util.DefaultResourceRetriever;
import com.odoo.auth.config.AppGoogleProperties;
import com.odoo.auth.exception.InvalidCredentialsException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtAudienceValidator;
import org.springframework.security.oauth2.jwt.JwtClaimNames;
import org.springframework.security.oauth2.jwt.JwtClaimValidator;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.jwt.JwtTimestampValidator;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.stereotype.Component;

import java.net.MalformedURLException;
import java.net.URI;
import java.net.URL;
import java.time.Duration;
import java.util.Locale;
import java.util.Set;

/**
 * Verifies Google ID tokens against Google's published JWKS using cached, rate-limited {@code kid}
 * lookup and Spring Security's {@link NimbusJwtDecoder}.
 *
 * <p>Never logs the raw ID token or its claims.
 */
@Component
public class GoogleJwtIdTokenVerifier implements GoogleIdTokenVerifier {

    public static final String GOOGLE_JWKS_URI = "https://www.googleapis.com/oauth2/v3/certs";
    public static final String INVALID_GOOGLE_TOKEN_MESSAGE = "Invalid or expired Google ID token.";

    private static final Logger log = LoggerFactory.getLogger(GoogleJwtIdTokenVerifier.class);
    private static final Set<String> ALLOWED_ISSUERS = Set.of(
            "https://accounts.google.com",
            "accounts.google.com"
    );
    private static final Duration CLOCK_SKEW = Duration.ofSeconds(30);
    private static final Duration JWKS_CACHE_TTL = Duration.ofMinutes(15);
    private static final Duration JWKS_REFRESH_TIMEOUT = Duration.ofSeconds(10);
    private static final int HTTP_CONNECT_TIMEOUT_MS = 3000;
    private static final int HTTP_READ_TIMEOUT_MS = 3000;
    private static final int MAX_JWKS_SIZE_BYTES = 51200;
    private static final int MAX_ID_TOKEN_LENGTH = 8192;
    private static final int MAX_CLAIM_LENGTH = 255;

    private static final String CLAIM_EMAIL = "email";
    private static final String CLAIM_EMAIL_VERIFIED = "email_verified";
    private static final String CLAIM_NAME = "name";

    private final JwtDecoder jwtDecoder;

    @Autowired
    public GoogleJwtIdTokenVerifier(AppGoogleProperties googleProperties) {
        this(googleProperties.clientId(), GOOGLE_JWKS_URI, CLOCK_SKEW);
    }

    public GoogleJwtIdTokenVerifier(String clientId, String jwksUri, Duration clockSkew) {
        String normalizedClientId = clientId == null ? "" : clientId.trim();
        if (normalizedClientId.isEmpty()) {
            log.warn("GOOGLE_CLIENT_ID (app.google.client-id) is not configured; Google login requests will be rejected.");
            this.jwtDecoder = null;
        } else {
            this.jwtDecoder = buildJwtDecoder(normalizedClientId, jwksUri, clockSkew);
        }
    }

    @Override
    public GoogleUserInfo verify(String idToken) {
        if (jwtDecoder == null
                || idToken == null
                || idToken.isBlank()
                || idToken.length() > MAX_ID_TOKEN_LENGTH) {
            throw new InvalidCredentialsException(INVALID_GOOGLE_TOKEN_MESSAGE);
        }

        Jwt jwt;
        try {
            jwt = jwtDecoder.decode(idToken);
        } catch (JwtException | IllegalArgumentException ex) {
            if (ex.getCause() instanceof KeySourceException cause) {
                log.warn("Failed to retrieve Google JWKS ({}).", cause.getClass().getSimpleName());
            } else {
                log.debug("Google ID token verification failed ({}).", ex.getClass().getSimpleName());
            }
            throw new InvalidCredentialsException(INVALID_GOOGLE_TOKEN_MESSAGE);
        }

        String subject = extractRequiredClaim(jwt, JwtClaimNames.SUB);
        String email = extractRequiredClaim(jwt, CLAIM_EMAIL).toLowerCase(Locale.ROOT);
        boolean emailVerified = Boolean.TRUE.equals(jwt.getClaim(CLAIM_EMAIL_VERIFIED));
        String name = extractOptionalClaim(jwt, CLAIM_NAME);

        return new GoogleUserInfo(subject, email, emailVerified, name);
    }

    private static JwtDecoder buildJwtDecoder(String clientId, String jwksUri, Duration clockSkew) {
        URL jwksUrl;
        try {
            jwksUrl = URI.create(jwksUri).toURL();
        } catch (IllegalArgumentException | MalformedURLException ex) {
            throw new IllegalStateException("Invalid Google JWKS URI configuration.", ex);
        }

        DefaultResourceRetriever resourceRetriever = new DefaultResourceRetriever(
                HTTP_CONNECT_TIMEOUT_MS,
                HTTP_READ_TIMEOUT_MS,
                MAX_JWKS_SIZE_BYTES
        );
        JWKSource<SecurityContext> jwkSource = JWKSourceBuilder.<SecurityContext>create(jwksUrl, resourceRetriever)
                .cache(JWKS_CACHE_TTL.toMillis(), JWKS_REFRESH_TIMEOUT.toMillis())
                .rateLimited(true)
                .retrying(true)
                .build();

        NimbusJwtDecoder decoder = NimbusJwtDecoder.withJwkSource(jwkSource)
                .jwsAlgorithm(SignatureAlgorithm.RS256)
                .build();

        JwtTimestampValidator timestampValidator = new JwtTimestampValidator(clockSkew);
        timestampValidator.setAllowEmptyExpiryClaim(false);

        // MappedJwtClaimSetConverter converts https:// issuers to URL while leaving host-only issuers as String.
        OAuth2TokenValidator<Jwt> issuerValidator = new JwtClaimValidator<Object>(
                JwtClaimNames.ISS,
                value -> value != null && ALLOWED_ISSUERS.contains(value.toString())
        );
        OAuth2TokenValidator<Jwt> audienceValidator = new JwtAudienceValidator(clientId);

        decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
                timestampValidator,
                issuerValidator,
                audienceValidator
        ));
        return decoder;
    }

    private static String extractRequiredClaim(Jwt jwt, String claimName) {
        Object value = jwt.getClaim(claimName);
        if (!(value instanceof String str)) {
            throw new InvalidCredentialsException(INVALID_GOOGLE_TOKEN_MESSAGE);
        }
        String trimmed = str.trim();
        if (trimmed.isEmpty() || trimmed.length() > MAX_CLAIM_LENGTH) {
            throw new InvalidCredentialsException(INVALID_GOOGLE_TOKEN_MESSAGE);
        }
        return trimmed;
    }

    private static String extractOptionalClaim(Jwt jwt, String claimName) {
        Object value = jwt.getClaim(claimName);
        if (!(value instanceof String str)) {
            return null;
        }
        String trimmed = str.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
