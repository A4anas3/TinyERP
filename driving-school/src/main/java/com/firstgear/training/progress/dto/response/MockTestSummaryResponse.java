package com.firstgear.training.progress.dto.response;

import com.firstgear.training.progress.entity.MockTestStatus;
import com.firstgear.training.progress.entity.ProgressVehicleType;

import java.time.Instant;
import java.util.UUID;

public record MockTestSummaryResponse(
        UUID id,
        ProgressVehicleType vehicleType,
        MockTestStatus status,
        Instant startedAt,
        Instant expiresAt,
        Instant submittedAt,
        int questionCount,
        Integer correctCount,
        Integer scorePercent,
        int passPercent,
        Boolean passed
) {
}
