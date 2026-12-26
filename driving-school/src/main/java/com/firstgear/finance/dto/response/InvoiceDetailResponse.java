package com.firstgear.finance.dto.response;

import com.firstgear.finance.entity.InvoiceStatus;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public record InvoiceDetailResponse(
        UUID id,
        String invoiceNo,
        UUID learnerId,
        String learnerName,
        String learnerPhone,
        String learnerEmail,
        String learnerAddress,
        UUID enrolmentId,
        String courseCode,
        String courseName,
        String schoolName,
        String schoolAddress,
        String schoolGstin,
        LocalDate issuedOn,
        BigDecimal taxableAmount,
        BigDecimal cgstAmount,
        BigDecimal sgstAmount,
        BigDecimal schoolFeeTotal,
        BigDecimal governmentFeeTotal,
        BigDecimal grandTotal,
        BigDecimal paidAmount,
        BigDecimal dueAmount,
        InvoiceStatus status,
        String cancelReason,
        String sourceRef,
        UUID replacesInvoiceId,
        BigDecimal creditedAmount,
        String pdfPath,
        List<InvoiceLineResponse> lines,
        List<InvoiceLineResponse> governmentFeeLines,
        List<InstalmentResponse> instalments,
        Long version,
        Instant createdAt,
        Instant updatedAt
) {}
