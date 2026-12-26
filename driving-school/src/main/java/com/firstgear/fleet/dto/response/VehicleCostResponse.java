package com.firstgear.fleet.dto.response;

import com.firstgear.fleet.entity.VehicleType;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

/**
 * OWNER-only monthly running cost report row.
 */
public record VehicleCostResponse(
    UUID id,
    UUID vehicleId,
    String vehicleCode,
    VehicleType vehicleType,
    LocalDate month,
    BigDecimal fuelCost,
    BigDecimal serviceCost,
    BigDecimal paperCost,
    BigDecimal fineCost,
    BigDecimal totalCost,
    Integer kmRun,
    Integer lessonsCount,
    Integer breakdownCount,
    Integer downtimeMinutes
) {
}
