package com.firstgear.finance.dto.response;

import com.firstgear.finance.entity.PaymentEntryType;
import com.firstgear.finance.entity.PaymentMode;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;

public record PaymentResponse(
        UUID id,
        String receiptNo,
        UUID invoiceId,
        String invoiceNo,
        UUID learnerId,
        String learnerName,
        String courseCode,
        PaymentEntryType entryType,
        BigDecimal amount,
        PaymentMode mode,
        String referenceNo,
        OffsetDateTime paidAt,
        String receivedByEmail,
        UUID reversesPaymentId,
        String note,
        Long version
) {}
