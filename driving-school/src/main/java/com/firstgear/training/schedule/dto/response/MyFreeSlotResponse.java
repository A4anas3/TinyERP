package com.firstgear.training.schedule.dto.response;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Learner-facing free slot DTO (no car details exposed).
 */
public record MyFreeSlotResponse(
        Instant fromAt,
        Instant toAt,
        Instant pickupAt,
        boolean recommended,
        boolean matchesPreference,
        List<InstructorOption> instructors
) {
    public record InstructorOption(
            UUID instructorId,
            String instructorName,
            boolean woman
    ) {
    }
}
