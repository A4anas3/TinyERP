package com.firstgear.training.schedule.dto.request;

import jakarta.validation.constraints.NotNull;

import java.time.Instant;
import java.util.UUID;

public record BookMyLessonRequest(
        @NotNull UUID packageId,
        @NotNull Instant fromAt,
        UUID instructorId,
        boolean acceptExtraCharge
) {
}
