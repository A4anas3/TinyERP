package com.firstgear.learner.dto.request;

import jakarta.validation.constraints.Size;

public record CancelTrialRequest(
        @Size(max = 300) String reason
) {
}
