package com.firstgear.finance.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record CancelInvoiceRequest(
        @NotBlank(message = "reason is required")
        @Size(max = 500)
        String reason,

        @NotNull(message = "version is required")
        Long version
) {}
