package com.firstgear.finance.dto.response;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

public record ReportResponse(
        String reportType,
        String title,
        LocalDate periodFrom,
        LocalDate periodTo,
        OffsetDateTime generatedAt,
        Map<String, Object> summary,
        List<String> columns,
        List<List<String>> rows
) {}
