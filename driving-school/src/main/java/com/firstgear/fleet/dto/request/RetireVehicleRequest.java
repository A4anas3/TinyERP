package com.firstgear.fleet.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record RetireVehicleRequest(
    @Size(max = 500)
    String reason,

    @NotNull(message = "Version is required for optimistic locking")
    Long version
) {
}
