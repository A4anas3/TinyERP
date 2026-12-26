package com.firstgear.shared.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.List;

@ConfigurationProperties(prefix = "app.security")
public record JwtProperties(
        String jwksUri,
        String issuer,
        String audience,
        String roleClaimPath,
        String hmacSecret,
        List<String> allowedOrigins
) {
    public JwtProperties {
        if (roleClaimPath == null || roleClaimPath.isBlank()) {
            roleClaimPath = "roles";
        }
        if (allowedOrigins == null) {
            allowedOrigins = List.of();
        }
    }
}
