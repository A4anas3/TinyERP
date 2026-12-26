package com.firstgear.training.schedule.dto.request;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;

public record NoShowRequest(
        @Size(max = 500) String note,
        @Min(0) Integer endKm
) {
}
