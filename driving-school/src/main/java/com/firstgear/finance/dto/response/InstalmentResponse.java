package com.firstgear.finance.dto.response;

import com.firstgear.finance.entity.InstalmentStatus;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

public record InstalmentResponse(
        UUID id,
        UUID invoiceId,
        String invoiceNo,
        Integer instalmentNo,
        String label,
        LocalDate dueOn,
        Boolean dueBeforeTest,
        BigDecimal amount,
        BigDecimal paidAmount,
        BigDecimal remainingAmount,
        InstalmentStatus status
) {}
