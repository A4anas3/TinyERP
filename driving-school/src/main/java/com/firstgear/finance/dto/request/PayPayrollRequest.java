package com.firstgear.finance.dto.request;

import com.firstgear.finance.entity.ExpenseMode;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public record PayPayrollRequest(
        @NotNull(message = "version is required")
        Long version,

        @NotNull(message = "paidOn is required")
        LocalDate paidOn,

        @NotNull(message = "paymentMode is required")
        ExpenseMode paymentMode,

        @Size(max = 120)
        String paymentRef
) {}
