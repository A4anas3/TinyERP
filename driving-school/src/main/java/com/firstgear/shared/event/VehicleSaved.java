package com.firstgear.shared.event;

import java.time.Instant;
import java.util.UUID;

public record VehicleSaved(
        UUID vehicleId,
        String code,
        String registrationNo,
        String vehicleType,
        String make,
        String model,
        String fuelType,
        String transmission,
        boolean dualControl,
        String status,
        Instant savedAt
) {
}
