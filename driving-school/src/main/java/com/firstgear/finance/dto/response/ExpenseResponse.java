package com.firstgear.finance.dto.response;

import com.firstgear.finance.entity.ExpenseCategory;
import com.firstgear.finance.entity.ExpenseMode;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;

public record ExpenseResponse(
        UUID id,
        LocalDate expenseOn,
        ExpenseCategory category,
        String description,
        BigDecimal amount,
        UUID vehicleId,
        String vehicleCode,
        ExpenseMode mode,
        String sourceRef,
        String billPath,
        Long version,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt
) {}
