package com.firstgear.training.schedule.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record CancelMyLessonRequest(
        @Size(max = 500) String reason,
        boolean acceptLateCount,
        @NotNull Long version
) {
}
