package com.firstgear.fleet.dto.request;

import com.firstgear.fleet.entity.FuelUnit;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.Instant;

public record UpdateFuelRequest(
    @NotNull(message = "Filled timestamp is required")
    Instant filledAt,

    @NotNull(message = "Quantity is required")
    @Positive(message = "Quantity must be greater than zero")
    BigDecimal quantity,

    @NotNull(message = "Quantity unit is required")
    FuelUnit quantityUnit,

    @NotNull(message = "Amount is required")
    @DecimalMin(value = "0.00", message = "Amount cannot be negative")
    BigDecimal amount,

    @NotNull(message = "Odometer reading is required")
    @PositiveOrZero(message = "Odometer cannot be negative")
    Integer odometerKm,

    @Size(max = 120)
    String filledByName,

    @Size(max = 500)
    String receiptPath,

    @NotNull(message = "Version is required for optimistic locking")
    Long version
) {
}
