package com.firstgear.shared.event;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record VehicleCostRecorded(
        UUID costId,
        UUID vehicleId,
        String vehicleCode,
        String category,
        String sourceRef,
        LocalDate costOn,
        BigDecimal amountDelta,
        BigDecimal newAmount,
        String description,
        boolean deleted,
        Instant recordedAt
) {
}
