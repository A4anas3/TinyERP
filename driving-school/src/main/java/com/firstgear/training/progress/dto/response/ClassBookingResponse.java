package com.firstgear.training.progress.dto.response;

import com.firstgear.training.progress.entity.ClassBookingStatus;

import java.time.Instant;
import java.util.UUID;

/**
 * Staff/teacher attendance row. Never returned to learners.
 */
public record ClassBookingResponse(
        UUID id,
        UUID sessionId,
        UUID packageId,
        UUID learnerId,
        String learnerName,
        String learnerPhone,
        String learnerEmail,
        ClassBookingStatus status,
        String bookedVia,
        String markedByEmail,
        Instant markedAt
) {
}
