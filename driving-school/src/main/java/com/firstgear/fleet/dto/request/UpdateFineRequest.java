package com.firstgear.fleet.dto.request;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

public record UpdateFineRequest(
    @NotBlank(message = "Offence description is required")
    @Size(max = 500)
    String offence,

    @NotNull(message = "Offence timestamp is required")
    Instant offenceAt,

    @Size(max = 250)
    String location,

    @NotNull(message = "Fine amount is required")
    @DecimalMin(value = "0.00", message = "Fine amount cannot be negative")
    BigDecimal amount,

    LocalDate dueOn,

    @Size(max = 500)
    String filePath,

    @NotNull(message = "Version is required for optimistic locking")
    Long version
) {
}
