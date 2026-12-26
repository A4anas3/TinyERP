package com.firstgear.training.progress.dto.response;

import com.firstgear.training.progress.entity.ProgressVehicleType;

import java.time.Instant;
import java.util.UUID;

public record ReadinessResponse(
        UUID learnerId,
        String learnerName,
        String learnerPhone,
        ProgressVehicleType vehicleType,
        boolean mockReady,
        Integer lastScorePercent,
        int goodInARow,
        int testsTaken,
        Instant lastTestAt
) {
}
