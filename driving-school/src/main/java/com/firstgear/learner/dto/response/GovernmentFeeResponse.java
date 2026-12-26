package com.firstgear.learner.dto.response;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record GovernmentFeeResponse(
        UUID id,
        UUID licenceCaseId,
        UUID learnerId,
        String description,
        BigDecimal amount,
        LocalDate paidOn,
        String requestKey,
        String sourceRef,
        String createdByEmail,
        Instant createdAt
) {
}
