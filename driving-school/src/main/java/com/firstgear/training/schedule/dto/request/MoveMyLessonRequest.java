package com.firstgear.training.schedule.dto.request;

import jakarta.validation.constraints.NotNull;

import java.time.Instant;
import java.util.UUID;

public record MoveMyLessonRequest(
        @NotNull Instant newFromAt,
        UUID instructorId,
        boolean acceptLateCount,
        @NotNull Long version
) {
}
