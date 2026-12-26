package com.firstgear.fleet.dto.response;

import com.firstgear.fleet.entity.FuelType;
import com.firstgear.fleet.entity.TransmissionType;
import com.firstgear.fleet.entity.VehicleStatus;
import com.firstgear.fleet.entity.VehicleType;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public record VehicleDetailResponse(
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
    String chassisNo,
    String engineNo,
    LocalDate registeredOn,
    Integer odometerKm,
    VehicleStatus status,
    String statusNote,
    LocalDate insuranceExpiresOn,
    LocalDate pucExpiresOn,
    LocalDate fitnessExpiresOn,
    LocalDate nextPaperExpiryOn,
    LocalDate nextServiceOn,
    Integer nextServiceKm,
    LocalDate lastServiceOn,
    Integer breakdownCount,
    String photoUrl,
    Instant photoUrlExpiresAt,
    boolean blocked,
    List<String> activeBlockReasons,
    Instant createdAt,
    Instant updatedAt,
    String createdByEmail,
    Long version
) {
}
