package com.firstgear.shared.event;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record LearnerBalanceChanged(
        UUID learnerId,
        BigDecimal totalBilled,
        BigDecimal totalPaid,
        BigDecimal totalDue,
        BigDecimal overdueAmount,
        LocalDate nextDueOn,
        Instant changedAt
) {
}
