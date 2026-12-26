package com.firstgear.finance.dto.response;

import com.firstgear.finance.entity.PayrollStatus;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public record MyEarningsResponse(
        UUID instructorId,
        String instructorName,
        LocalDate month,
        Integer lessonsCount,
        Integer totalMinutes,
        BigDecimal totalHours,
        BigDecimal grossAmount,
        BigDecimal additionAmount,
        BigDecimal deductionAmount,
        BigDecimal netAmount,
        PayrollStatus payrollStatus,
        LocalDate paidOn,
        List<TeachingEntryResponse> entries
) {}
