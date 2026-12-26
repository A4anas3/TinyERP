package com.firstgear.learner.dto.response;

import java.time.Instant;

/**
 * Public confirmation returned after signing an enrolment form (L30).
 * Excludes internal ids, phone numbers, pricing, and private file links.
 */
public record SignedFormConfirmationResponse(
        String enrolmentNo,
        String learnerName,
        String courseName,
        Instant signedAt
) {
}
