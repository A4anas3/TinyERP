package com.firstgear.training.progress.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CancelClassRequest(
        @NotBlank @Size(max = 500) String reason
) {
}
