package com.firstgear.shared.event;

import java.time.Instant;
import java.util.UUID;

public record TrialUpdated(
        UUID lessonId,
        UUID enquiryId,
        Instant startsAt,
        String instructorName,
        String status,
        String feedback,
        Instant updatedAt
) {
}
