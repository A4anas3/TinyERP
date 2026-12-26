package com.odoo.auth.security;

/**
 * Verifies Google OIDC ID tokens and extracts the identity claims required for Google login.
 */
public interface GoogleIdTokenVerifier {

    /**
     * Verifies the signature, issuer, audience, and expiry of the supplied Google ID token.
     *
     * @throws com.odoo.auth.exception.InvalidCredentialsException if the token is invalid, expired,
     *                                                             has the wrong audience/issuer, or
     *                                                             cannot be verified
     */
    GoogleUserInfo verify(String idToken);

    record GoogleUserInfo(
            String subject,
            String email,
            boolean emailVerified,
            String name
    ) {
    }
}
