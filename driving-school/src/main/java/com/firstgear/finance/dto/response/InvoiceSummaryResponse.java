package com.firstgear.finance.dto.response;

import com.firstgear.finance.entity.InvoiceStatus;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

public record InvoiceSummaryResponse(
        UUID id,
        String invoiceNo,
        UUID learnerId,
        String learnerName,
        String courseCode,
        String courseName,
        LocalDate issuedOn,
        BigDecimal schoolFeeTotal,
        BigDecimal governmentFeeTotal,
        BigDecimal grandTotal,
        BigDecimal paidAmount,
        BigDecimal dueAmount,
        InvoiceStatus status,
        Long version
) {}
