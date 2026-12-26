package com.firstgear.fleet.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record ConfirmDriverRequest(
    @NotBlank(message = "Confirmed driver name is required")
    @Size(max = 120)
    String driverName,

    @Size(max = 500)
    String note,

    @NotNull(message = "Version is required for optimistic locking")
    Long version
) {
}
