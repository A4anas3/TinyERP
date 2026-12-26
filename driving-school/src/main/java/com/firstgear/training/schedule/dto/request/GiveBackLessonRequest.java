package com.firstgear.training.schedule.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record GiveBackLessonRequest(
        @NotBlank @Size(max = 500) String reason
) {
}
