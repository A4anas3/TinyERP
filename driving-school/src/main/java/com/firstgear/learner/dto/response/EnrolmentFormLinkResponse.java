package com.firstgear.learner.dto.response;

import java.time.Instant;
import java.util.UUID;

public record EnrolmentFormLinkResponse(
        UUID enrolmentId,
        String formPath,
        Instant expiresAt
) {
}
