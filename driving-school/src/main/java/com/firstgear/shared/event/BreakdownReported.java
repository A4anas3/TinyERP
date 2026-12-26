package com.firstgear.shared.event;

import java.time.Instant;
import java.util.UUID;

public record BreakdownReported(
        UUID breakdownId,
        String breakdownNo,
        UUID vehicleId,
        String vehicleCode,
        UUID lessonId,
        String reportedByName,
        String reportedByEmail,
        String problem,
        String location,
        Instant reportedAt,
        Instant blockedUntil
) {
}
