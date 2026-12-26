package com.firstgear.training.schedule.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.UUID;

public record CreateCallTaskRequest(
        @NotNull UUID lessonId,
        @NotBlank @Size(max = 500) String reasonText,
        Instant dueAt
) {
}
