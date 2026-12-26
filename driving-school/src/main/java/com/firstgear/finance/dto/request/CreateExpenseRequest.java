package com.firstgear.finance.dto.request;

import com.firstgear.finance.entity.ExpenseCategory;
import com.firstgear.finance.entity.ExpenseMode;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

public record CreateExpenseRequest(
        @NotNull(message = "expenseOn is required")
        LocalDate expenseOn,

        @NotNull(message = "category is required")
        ExpenseCategory category,

        @NotNull(message = "amount is required")
        @DecimalMin(value = "0.01", message = "amount must be positive")
        BigDecimal amount,

        @Size(max = 500)
        String description,

        UUID vehicleId,

        @Size(max = 40)
        String vehicleCode,

        ExpenseMode mode,

        @Size(max = 500)
        String billPath
) {}
