package com.firstgear.shared.security;

import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jwt.Jwt;

import java.util.List;

/**
 * Validates optional audience claim when configured, and rejects tokens missing any valid application role.
 */
public class JwtAudienceAndRoleValidator implements OAuth2TokenValidator<Jwt> {

    private final String expectedAudience;
    private final String roleClaimPath;

    public JwtAudienceAndRoleValidator(String expectedAudience, String roleClaimPath) {
        this.expectedAudience = expectedAudience == null ? "" : expectedAudience.trim();
        this.roleClaimPath = AppJwtAuthenticationConverter.validateClaimPath(roleClaimPath);
    }

    @Override
    public OAuth2TokenValidatorResult validate(Jwt token) {
        if (!expectedAudience.isEmpty()) {
            List<String> audiences = token.getAudience();
            if (audiences == null || !audiences.contains(expectedAudience)) {
                return OAuth2TokenValidatorResult.failure(
                        new OAuth2Error("invalid_token", "Token audience does not match required audience", null));
            }
        }
        if (AppJwtAuthenticationConverter.extractAppRoles(token, roleClaimPath).isEmpty()) {
            return OAuth2TokenValidatorResult.failure(
                    new OAuth2Error("invalid_token", "Token does not contain a valid application role", null));
        }
        return OAuth2TokenValidatorResult.success();
    }
}
