package com.firstgear.training.progress.dto.request;

import com.firstgear.training.progress.entity.ClassSessionType;
import com.firstgear.training.progress.entity.ProgressVehicleType;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public record CreateClassRequest(
        @NotNull ClassSessionType sessionType,
        @NotBlank @Size(max = 150) String title,
        @NotBlank @Size(max = 50) String room,
        ProgressVehicleType vehicleType,
        @NotNull Instant startsAt,
        @NotNull Instant endsAt,
        UUID teacherInstructorId,
        @NotBlank @Size(max = 120) String teacherName,
        @Min(1) @Max(200) Integer capacity,
        List<Integer> repeatDays,
        LocalDate repeatUntil
) {
}
