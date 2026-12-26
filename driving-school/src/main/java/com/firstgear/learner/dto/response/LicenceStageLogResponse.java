package com.firstgear.learner.dto.response;

import java.time.Instant;
import java.util.UUID;

public record LicenceStageLogResponse(
        UUID id,
        UUID licenceCaseId,
        String fromStage,
        String toStage,
        String note,
        String changedByEmail,
        Instant createdAt
) {
}
