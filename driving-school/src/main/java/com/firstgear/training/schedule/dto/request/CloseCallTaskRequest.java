package com.firstgear.training.schedule.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CloseCallTaskRequest(
        @NotBlank @Size(max = 500) String reason
) {
}
