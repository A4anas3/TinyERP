package com.firstgear.finance.dto.response;

import com.firstgear.finance.entity.ExpenseMode;
import com.firstgear.finance.entity.PayrollStatus;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

public record PayrollResponse(
        UUID id,
        UUID instructorId,
        String instructorName,
        LocalDate month,
        Integer lessonsCount,
        Integer totalMinutes,
        BigDecimal grossAmount,
        BigDecimal additionAmount,
        BigDecimal deductionAmount,
        String adjustmentNote,
        BigDecimal netAmount,
        PayrollStatus status,
        LocalDate paidOn,
        ExpenseMode paymentMode,
        String paymentRef,
        Long version
) {}
