package com.firstgear.finance.dto.request;

import com.firstgear.finance.entity.ReportType;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public record CreateReportShareRequest(
        @Size(max = 200)
        String title,

        @NotNull(message = "reportType is required")
        ReportType reportType,

        @NotNull(message = "periodFrom is required")
        LocalDate periodFrom,

        @NotNull(message = "periodTo is required")
        LocalDate periodTo,

        @Min(value = 1, message = "daysValid must be at least 1")
        @Max(value = 90, message = "daysValid cannot exceed 90")
        Integer daysValid
) {}
