package com.firstgear.training.schedule.dto.request;

import com.firstgear.training.schedule.entity.CancelledBy;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record CancelLessonRequest(
        @NotNull CancelledBy cancelledBy,
        @Size(max = 500) String reason,
        boolean acceptLateCount,
        boolean waiveLate,
        @NotNull Long version
) {
}
