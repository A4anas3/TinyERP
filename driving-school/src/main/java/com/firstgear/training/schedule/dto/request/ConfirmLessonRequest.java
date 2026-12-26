package com.firstgear.training.schedule.dto.request;

import com.firstgear.training.schedule.entity.ConfirmationVia;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record ConfirmLessonRequest(
        @NotNull ConfirmationVia via,
        @Size(max = 300) String note
) {
}
