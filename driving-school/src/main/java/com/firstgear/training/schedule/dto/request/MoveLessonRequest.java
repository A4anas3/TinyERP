package com.firstgear.training.schedule.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.UUID;

public record MoveLessonRequest(
        @NotNull Instant newFromAt,
        UUID instructorId,
        UUID vehicleId,
        boolean acceptLateCount,
        boolean waiveLate,
        @Size(max = 300) String reason,
        boolean confirmedWithLearner,
        @NotNull Long version
) {
}
