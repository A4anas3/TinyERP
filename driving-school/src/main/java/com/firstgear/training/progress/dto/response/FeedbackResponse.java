package com.firstgear.training.progress.dto.response;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Staff-only view of learner lesson feedback.
 */
public record FeedbackResponse(
        UUID id,
        UUID lessonId,
        String lessonNo,
        LocalDate lessonOn,
        UUID learnerId,
        String learnerName,
        UUID instructorId,
        String instructorName,
        int rating,
        String comment,
        String handledByEmail,
        String handledNote,
        Instant handledAt,
        Instant createdAt
) {
}
