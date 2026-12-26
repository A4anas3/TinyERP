package com.firstgear.finance.dto.request;

import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;

public record GeneratePayrollRequest(
        @NotNull(message = "month is required (first day of month, e.g. 2026-12-01)")
        LocalDate month
) {}
