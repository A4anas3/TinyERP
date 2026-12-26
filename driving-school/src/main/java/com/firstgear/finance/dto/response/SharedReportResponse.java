package com.firstgear.finance.dto.response;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.Map;

/**
 * Public read-only shared report snapshot. Contains aggregate figures only — NO personal details.
 */
public record SharedReportResponse(
        String title,
        String reportType,
        LocalDate periodFrom,
        LocalDate periodTo,
        Map<String, Object> data,
        OffsetDateTime expiresAt,
        Integer viewCount
) {}
