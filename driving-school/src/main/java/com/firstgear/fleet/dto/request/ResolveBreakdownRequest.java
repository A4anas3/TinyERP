package com.firstgear.fleet.dto.request;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.Instant;

public record ResolveBreakdownRequest(
    Instant resolvedAt,

    @DecimalMin(value = "0.00", message = "Repair cost cannot be negative")
    BigDecimal repairCost,

    @Size(max = 1000)
    String note,

    @NotNull(message = "Version is required for optimistic locking")
    Long version
) {
}
