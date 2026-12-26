package com.firstgear.shared.dto.response;

import java.time.Instant;

public record SignedUrlResponse(
        String url,
        String filePath,
        Instant expiresAt,
        String method
) {
}
