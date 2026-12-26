package com.firstgear.fleet.dto.response;

import com.firstgear.fleet.entity.FuelType;
import com.firstgear.fleet.entity.TransmissionType;
import com.firstgear.fleet.entity.VehicleStatus;
import com.firstgear.fleet.entity.VehicleType;

import java.time.LocalDate;
import java.util.UUID;

/**
 * List-row DTO for vehicles. Intentionally omits chassisNo and engineNo
 * (exposed only in VehicleDetailResponse).
 */
public record VehicleSummaryResponse(
    UUID id,
    String code,
    String registrationNo,
    VehicleType vehicleType,
    String make,
    String model,
    Integer manufactureYear,
    FuelType fuelType,
    TransmissionType transmission,
    Boolean dualControl,
    Integer odometerKm,
    VehicleStatus status,
    String statusNote,
    LocalDate nextPaperExpiryOn,
    LocalDate nextServiceOn,
    Integer nextServiceKm,
    Integer breakdownCount,
    String blockedReason,
    Long version
) {
}
