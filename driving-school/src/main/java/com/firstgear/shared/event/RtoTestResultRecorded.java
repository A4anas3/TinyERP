package com.firstgear.shared.event;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record RtoTestResultRecorded(
        UUID rtoTestId,
        UUID licenceCaseId,
        UUID learnerId,
        String learnerName,
        String vehicleType,
        String testType,
        int attemptNo,
        String status,
        boolean passedFirstTry,
        LocalDate testOn,
        Instant resultAt
) {
}
