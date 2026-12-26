package com.firstgear.training.schedule.dto.request;

import com.firstgear.training.schedule.entity.ConfirmationVia;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.UUID;

public record ReassignLessonRequest(
        UUID instructorId,
        UUID vehicleId,
        boolean allowOffShift,
        ConfirmationVia agreedVia,
        @Size(max = 300) String reason,
        @NotNull Long version
) {
}
