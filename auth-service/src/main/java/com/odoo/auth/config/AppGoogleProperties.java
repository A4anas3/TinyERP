package com.odoo.auth.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.google")
public record AppGoogleProperties(
        String clientId
) {
}
