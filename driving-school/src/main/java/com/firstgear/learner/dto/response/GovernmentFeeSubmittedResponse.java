package com.firstgear.learner.dto.response;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

public record GovernmentFeeSubmittedResponse(
        UUID feeId,
        UUID licenceCaseId,
        UUID learnerId,
        String description,
        BigDecimal amount,
        LocalDate paidOn,
        String sourceRef
) {
}
