package com.firstgear.fleet.dto.request;

import com.firstgear.fleet.entity.UsagePurpose;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

import java.time.Instant;

public record AddUsageRequest(
    @NotNull(message = "Usage purpose is required")
    UsagePurpose purpose,

    @NotNull(message = "Start time is required")
    Instant fromAt,

    Instant toAt,

    @Size(max = 120)
    String otherDriverName,

    @PositiveOrZero(message = "Start km cannot be negative")
    Integer startKm,

    @PositiveOrZero(message = "End km cannot be negative")
    Integer endKm
) {
}
