package com.firstgear.learner.dto.response;

import com.firstgear.learner.entity.ReviewOfferStatus;

import java.time.Instant;
import java.util.UUID;

public record ReviewResponse(
        UUID id,
        UUID learnerId,
        String learnerName,
        String courseName,
        Instant requestedAt,
        Integer rating,
        String comment,
        Instant submittedAt,
        String offeredCourseCode,
        String offeredCourseName,
        ReviewOfferStatus offerStatus
) {
}
