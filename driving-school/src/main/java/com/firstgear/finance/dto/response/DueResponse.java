package com.firstgear.finance.dto.response;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;

public record DueResponse(
        UUID learnerId,
        String learnerName,
        String learnerPhone,
        String courseName,
        BigDecimal totalBilled,
        BigDecimal totalPaid,
        BigDecimal totalDue,
        BigDecimal overdueAmount,
        LocalDate nextDueOn,
        OffsetDateTime lastPaymentAt,
        Boolean needsSettlement
) {}
