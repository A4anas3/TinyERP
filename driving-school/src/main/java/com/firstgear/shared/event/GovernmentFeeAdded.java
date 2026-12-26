package com.firstgear.shared.event;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

public record GovernmentFeeAdded(
        UUID feeId,
        UUID licenceCaseId,
        UUID learnerId,
        String learnerName,
        String learnerPhone,
        String learnerEmail,
        String courseCode,
        String courseName,
        String description,
        BigDecimal amount,
        LocalDate paidOn,
        String sourceRef,
        String createdByEmail
) {
}
