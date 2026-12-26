package com.firstgear.shared.event;

import java.time.Instant;
import java.util.UUID;

public record LessonsReassigned(
        UUID breakdownId,
        UUID vehicleId,
        int lessonsAffected,
        int lessonsMoved,
        int lessonsPending,
        Instant updatedAt
) {
}
