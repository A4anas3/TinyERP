package com.firstgear.training.schedule.dto.request;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.LocalDate;

public record SetRateRequest(
        @NotNull @DecimalMin("0.01") BigDecimal hourlyRate,
        @NotNull LocalDate fromDate
) {
}
