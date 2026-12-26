package com.firstgear.fleet.dto.response;

import com.firstgear.fleet.entity.FuelUnit;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record FuelResponse(
    UUID id,
    UUID vehicleId,
    String vehicleCode,
    Instant filledAt,
    BigDecimal quantity,
    FuelUnit quantityUnit,
    BigDecimal amount,
    Integer odometerKm,
    Integer kmSinceLast,
    String filledByName,
    String filledByEmail,
    String receiptUrl,
    Instant receiptUrlExpiresAt,
    Instant createdAt,
    Instant updatedAt,
    Long version
) {
}
