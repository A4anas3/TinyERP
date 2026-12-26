package com.firstgear.shared.event;

import java.time.Instant;
import java.util.UUID;

public record EnrolmentCancelled(
        UUID enrolmentId,
        String enrolmentNo,
        UUID learnerId,
        String learnerName,
        String courseCode,
        String cancelReason,
        Instant cancelledAt
) {
}
