package com.firstgear.learner.dto.response;

import com.firstgear.learner.entity.FollowUpChannel;

import java.time.Instant;
import java.util.UUID;

public record FollowUpResponse(
        UUID id,
        UUID enquiryId,
        FollowUpChannel channel,
        String note,
        String doneByEmail,
        Instant doneAt,
        Instant nextFollowUpAt
) {
}
