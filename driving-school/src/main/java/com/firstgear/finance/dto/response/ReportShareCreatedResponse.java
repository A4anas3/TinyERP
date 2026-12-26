package com.firstgear.finance.dto.response;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;

public record ReportShareCreatedResponse(
        UUID id,
        String title,
        String reportType,
        LocalDate periodFrom,
        LocalDate periodTo,
        String token,
        String shareUrl,
        OffsetDateTime expiresAt
) {}
