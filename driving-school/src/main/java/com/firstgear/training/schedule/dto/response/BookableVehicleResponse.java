package com.firstgear.training.schedule.dto.response;

import com.firstgear.training.schedule.entity.TrainingVehicleType;

import java.time.Instant;
import java.util.UUID;

public record BookableVehicleResponse(
        UUID vehicleId,
        String code,
        String registrationNo,
        TrainingVehicleType vehicleType,
        String make,
        String model,
        String transmission,
        boolean dualControl,
        String status,
        boolean bookable,
        boolean blocked,
        String blockReason,
        Instant blockedUntil
) {
}
