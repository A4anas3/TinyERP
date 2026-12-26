package com.firstgear.fleet.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.UUID;

public record ReportBreakdownRequest(
    @NotNull(message = "Vehicle id is required")
    UUID vehicleId,

    UUID lessonId,

    @NotBlank(message = "Problem description is required")
    @Size(max = 1000)
    String problem,

    @Size(max = 250)
    String location,

    @Size(max = 500)
    String photoPath,

    @Size(max = 120)
    String reportedByName,

    @Size(max = 25)
    String reportedByPhone,

    Instant blockedUntil
) {
}
