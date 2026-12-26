package com.firstgear.fleet.dto.request;

import com.firstgear.fleet.entity.FinePaymentStatus;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public record PayFineRequest(
    LocalDate paidOn,

    FinePaymentStatus paymentStatus,

    @Size(max = 500)
    String note,

    @NotNull(message = "Version is required for optimistic locking")
    Long version
) {
}
