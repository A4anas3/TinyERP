package com.firstgear.fleet.dto.response;

import com.firstgear.fleet.entity.ServiceStatus;
import com.firstgear.fleet.entity.ServiceType;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record ServiceResponse(
    UUID id,
    UUID vehicleId,
    String vehicleCode,
    ServiceType serviceType,
    UUID breakdownId,
    ServiceStatus status,
    String garageName,
    String garagePhone,
    Instant plannedFrom,
    Instant plannedTo,
    Instant actualInAt,
    Instant actualOutAt,
    Integer odometerKm,
    String workDone,
    BigDecimal cost,
    String billUrl,
    Instant billUrlExpiresAt,
    LocalDate nextServiceOn,
    Integer nextServiceKm,
    Instant createdAt,
    Instant updatedAt,
    Long version
) {
}
