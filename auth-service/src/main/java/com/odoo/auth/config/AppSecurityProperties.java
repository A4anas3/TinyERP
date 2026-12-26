package com.odoo.auth.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.security")
public record AppSecurityProperties(
        boolean trustForwardedFor,
        RateLimit rateLimit
) {
    public AppSecurityProperties {
        if (rateLimit == null) {
            rateLimit = new RateLimit(5);
        }
    }

    public record RateLimit(int requestsPerMinute) {
        public RateLimit {
            if (requestsPerMinute <= 0) {
                throw new IllegalArgumentException("app.security.rate-limit.requests-per-minute must be positive");
            }
        }
    }
}
