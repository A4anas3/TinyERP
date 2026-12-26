package com.firstgear.learner.dto.request;

import jakarta.validation.constraints.NotNull;

import java.time.Instant;

public record ReopenEnquiryRequest(
        @NotNull Instant nextFollowUpAt
) {
}
