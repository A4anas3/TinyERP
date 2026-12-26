package com.firstgear.finance.dto.request;

import com.firstgear.finance.entity.PaymentMode;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record RefundPaymentRequest(
        @NotNull(message = "amount is required")
        @DecimalMin(value = "0.01", message = "amount must be positive")
        BigDecimal amount,

        @NotBlank(message = "reason is required")
        @Size(max = 500)
        String reason,

        @NotBlank(message = "requestKey is required")
        @Size(max = 120)
        String requestKey,

        PaymentMode mode,

        @Size(max = 120)
        String referenceNo
) {}
