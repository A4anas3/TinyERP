package com.firstgear.fleet.dto.request;

import com.firstgear.fleet.entity.ServiceType;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.UUID;

public record PlanServiceRequest(
    @NotNull(message = "Service type is required")
    ServiceType serviceType,

    UUID breakdownId,

    @Size(max = 150)
    String garageName,

    @Size(max = 25)
    String garagePhone,

    @NotNull(message = "Planned start time is required")
    Instant plannedFrom,

    @NotNull(message = "Planned end time is required")
    Instant plannedTo,

    @PositiveOrZero(message = "Odometer cannot be negative")
    Integer odometerKm
) {
}
