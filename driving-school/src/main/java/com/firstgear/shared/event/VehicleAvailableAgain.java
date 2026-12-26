package com.firstgear.shared.event;

import java.time.Instant;
import java.util.UUID;

public record VehicleAvailableAgain(
        UUID vehicleId,
        String vehicleCode,
        String sourceRef,
        Instant availableFromAt
) {
}
