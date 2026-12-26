package com.firstgear.finance.dto.response;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record CreditNoteResponse(
        UUID id,
        String creditNoteNo,
        UUID learnerId,
        UUID invoiceId,
        String invoiceNo,
        LocalDate issuedOn,
        BigDecimal amount,
        BigDecimal taxableAmount,
        BigDecimal cgstAmount,
        BigDecimal sgstAmount,
        BigDecimal governmentFeeAmount,
        String reason,
        Instant createdAt
) {}
