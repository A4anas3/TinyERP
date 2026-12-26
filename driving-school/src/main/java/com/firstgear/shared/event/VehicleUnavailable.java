package com.firstgear.shared.event;

import java.time.Instant;
import java.util.UUID;

/**
 * Published by fleet when a vehicle becomes unavailable.
 * {@code untilAt} may be null for open-ended blocks (e.g. expired insurance).
 * {@code sourceRef} uniquely identifies the blocking cause (e.g. "BREAKDOWN:{id}", "INSURANCE:{id}", "SERVICE:{id}").
 */
public record VehicleUnavailable(
        UUID vehicleId,
        String vehicleCode,
        String sourceRef,
        String reason,
        Instant fromAt,
        Instant untilAt
) {
}
