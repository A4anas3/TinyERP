package com.firstgear.shared.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.storage")
public record StorageProperties(
        String rootDir,
        String signingSecret,
        long uploadUrlTtlSeconds,
        long downloadUrlTtlSeconds,
        long maxFileSizeBytes
) {
    public StorageProperties {
        if (rootDir == null || rootDir.isBlank()) {
            rootDir = "./data/private-storage";
        }
        if (uploadUrlTtlSeconds <= 0) {
            uploadUrlTtlSeconds = 900;
        }
        if (downloadUrlTtlSeconds <= 0) {
            downloadUrlTtlSeconds = 300;
        }
        if (maxFileSizeBytes <= 0) {
            maxFileSizeBytes = 10L * 1024L * 1024L;
        }
    }
}
