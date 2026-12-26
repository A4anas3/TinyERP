package com.firstgear.finance.dto.request;

import com.firstgear.finance.entity.PaymentMode;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;

public record RecordPaymentRequest(
        @NotNull(message = "invoiceId is required")
        UUID invoiceId,

        @NotNull(message = "amount is required")
        @DecimalMin(value = "0.01", message = "amount must be positive")
        BigDecimal amount,

        @NotNull(message = "mode is required")
        PaymentMode mode,

        @Size(max = 120)
        String referenceNo,

        OffsetDateTime paidAt,

        @NotBlank(message = "requestKey is required")
        @Size(max = 120)
        String requestKey,

        @Size(max = 500)
        String note
) {}
