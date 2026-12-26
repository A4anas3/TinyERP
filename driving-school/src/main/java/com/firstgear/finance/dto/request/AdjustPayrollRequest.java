package com.firstgear.finance.dto.request;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record AdjustPayrollRequest(
        @NotNull(message = "version is required")
        Long version,

        @NotNull(message = "additionAmount is required")
        @DecimalMin(value = "0.00", message = "additionAmount cannot be negative")
        BigDecimal additionAmount,

        @NotNull(message = "deductionAmount is required")
        @DecimalMin(value = "0.00", message = "deductionAmount cannot be negative")
        BigDecimal deductionAmount,

        @Size(max = 500)
        String note
) {}
