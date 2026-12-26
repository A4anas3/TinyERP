package com.firstgear.shared.event;

import java.time.Instant;
import java.util.UUID;

public record LessonStarted(
        UUID lessonId,
        String lessonNo,
        String purpose,
        UUID vehicleId,
        String vehicleCode,
        String registrationNo,
        UUID instructorId,
        String instructorName,
        UUID learnerId,
        String learnerName,
        Instant fromAt,
        Integer startKm
) {
}
