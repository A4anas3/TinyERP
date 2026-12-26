package com.firstgear.finance.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record SetInstalmentsRequest(
        @NotNull(message = "version is required")
        Long version,

        @NotEmpty(message = "at least one instalment is required")
        @Valid
        List<InstalmentItemRequest> instalments
) {
    public record InstalmentItemRequest(
            @NotBlank(message = "label is required")
            @Size(max = 120)
            String label,

            @NotNull(message = "amount is required")
            @DecimalMin(value = "0.01", message = "amount must be positive")
            BigDecimal amount,

            LocalDate dueOn,

            boolean dueBeforeTest
    ) {}
}
