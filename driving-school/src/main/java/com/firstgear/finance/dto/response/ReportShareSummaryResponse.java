package com.firstgear.finance.dto.response;

import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;

public record ReportShareSummaryResponse(
        UUID id,
        String title,
        String reportType,
        LocalDate periodFrom,
        LocalDate periodTo,
        OffsetDateTime expiresAt,
        OffsetDateTime revokedAt,
        Integer viewCount,
        String createdByEmail,
        Instant createdAt
) {}
