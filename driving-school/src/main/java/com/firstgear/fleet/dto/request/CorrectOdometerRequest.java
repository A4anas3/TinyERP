package com.firstgear.fleet.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

public record CorrectOdometerRequest(
    @NotNull(message = "Corrected odometer reading is required")
    @PositiveOrZero(message = "Odometer cannot be negative")
    Integer odometerKm,

    @NotBlank(message = "Reason is required when correcting odometer")
    @Size(max = 500)
    String reason,

    @NotNull(message = "Version is required for optimistic locking")
    Long version
) {
}
