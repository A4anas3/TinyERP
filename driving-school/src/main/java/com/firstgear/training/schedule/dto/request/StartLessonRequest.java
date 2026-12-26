package com.firstgear.training.schedule.dto.request;

import jakarta.validation.constraints.Min;

public record StartLessonRequest(
        @Min(0) Integer startKm
) {
}
