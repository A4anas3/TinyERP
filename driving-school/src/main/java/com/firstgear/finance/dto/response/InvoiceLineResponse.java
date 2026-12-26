package com.firstgear.finance.dto.response;

import com.firstgear.finance.entity.IncomeType;

import java.math.BigDecimal;
import java.util.UUID;

public record InvoiceLineResponse(
        UUID id,
        IncomeType incomeType,
        String description,
        String taxCode,
        Integer quantity,
        BigDecimal unitPrice,
        BigDecimal taxableAmount,
        BigDecimal gstRatePercent,
        BigDecimal gstAmount,
        BigDecimal cgstAmount,
        BigDecimal sgstAmount,
        BigDecimal lineTotal,
        UUID lessonId
) {}
