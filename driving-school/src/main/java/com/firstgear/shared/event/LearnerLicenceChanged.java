package com.firstgear.shared.event;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record LearnerLicenceChanged(
        UUID learnerId,
        UUID licenceCaseId,
        String vehicleType,
        String stage,
        String llNumber,
        LocalDate llIssuedOn,
        LocalDate dlEligibleOn,
        LocalDate llExpiresOn,
        String dlNumber,
        LocalDate dlIssuedOn,
        Instant changedAt
) {
}
