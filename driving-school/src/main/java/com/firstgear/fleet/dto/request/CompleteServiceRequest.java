package com.firstgear.fleet.dto.request;

import com.firstgear.fleet.entity.ServiceStatus;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

public record CompleteServiceRequest(
    ServiceStatus status,

    Instant plannedFrom,

    Instant plannedTo,

    Instant actualInAt,

    Instant actualOutAt,

    @PositiveOrZero(message = "Odometer cannot be negative")
    Integer odometerKm,

    @Size(max = 2000)
    String workDone,

    @DecimalMin(value = "0.00", message = "Cost cannot be negative")
    BigDecimal cost,

    @Size(max = 500)
    String billPath,

    LocalDate nextServiceOn,

    @PositiveOrZero(message = "Next service km cannot be negative")
    Integer nextServiceKm,

    @NotNull(message = "Version is required for optimistic locking")
    Long version
) {
}
