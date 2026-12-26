package com.firstgear.training.progress.dto.request;

import com.firstgear.training.progress.entity.ProgressVehicleType;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.UUID;

public record UpdateClassRequest(
        @Size(max = 150) String title,
        @Size(max = 50) String room,
        ProgressVehicleType vehicleType,
        Instant startsAt,
        Instant endsAt,
        UUID teacherInstructorId,
        @Size(max = 120) String teacherName,
        @Min(1) @Max(200) Integer capacity,
        @NotNull Long version
) {
}
