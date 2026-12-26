package com.firstgear.finance.dto.request;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record SettleAccountRequest(
        @DecimalMin(value = "0.00", message = "keepAmount cannot be negative")
        BigDecimal keepAmount,

        @Size(max = 500)
        String reason
) {}
