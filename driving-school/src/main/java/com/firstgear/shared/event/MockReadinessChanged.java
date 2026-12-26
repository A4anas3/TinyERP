package com.firstgear.shared.event;

import java.time.Instant;
import java.util.UUID;

public record MockReadinessChanged(
        UUID learnerId,
        String vehicleType,
        boolean mockReady,
        Integer lastScorePercent,
        int passedAttempts,
        Instant changedAt
) {
}
