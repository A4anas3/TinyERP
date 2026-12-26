package com.firstgear.finance.dto.response;

import com.firstgear.finance.entity.PaymentEntryType;
import com.firstgear.finance.entity.PaymentMode;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;

public record ReceiptResponse(
        UUID paymentId,
        String receiptNo,
        String schoolName,
        String schoolAddress,
        String schoolGstin,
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
        BigDecimal invoiceGrandTotal,
        BigDecimal invoicePaidTotal,
        BigDecimal invoiceDueRemaining,
        String note,
        String receivedByEmail
) {}
