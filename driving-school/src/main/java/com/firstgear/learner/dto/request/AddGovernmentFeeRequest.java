package com.firstgear.learner.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;

public record AddGovernmentFeeRequest(
        @NotBlank @Size(max = 300) String description,
        @NotNull @Positive BigDecimal amount,
        @NotNull LocalDate paidOn,
        @NotBlank(message = "requestKey is required") @Size(max = 120) String requestKey
) {
}
