package com.firstgear.training.schedule.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.UUID;

public record BookLessonRequest(
        @NotNull UUID packageId,
        @NotNull Instant fromAt,
        UUID instructorId,
        UUID vehicleId,
        boolean acceptExtraCharge,
        boolean confirmedWithLearner,
        @Size(max = 300) String overrideReason
) {
}
