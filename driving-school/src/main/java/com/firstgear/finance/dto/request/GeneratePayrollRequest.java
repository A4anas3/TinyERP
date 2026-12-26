package com.firstgear.finance.dto.request;

import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;

public record GeneratePayrollRequest(
        @NotNull(message = "month is required (e.g. 2026-12 or 2026-12-01)")
        @JsonDeserialize(using = FlexYearMonthDeserializer.class)
        LocalDate month
) {}
