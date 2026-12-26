package com.firstgear.fleet.dto.response;

import com.firstgear.fleet.entity.UsagePurpose;

import java.time.Instant;
import java.util.UUID;

public record UsageResponse(
    UUID id,
    UUID vehicleId,
    String vehicleCode,
    String registrationNo,
    UsagePurpose purpose,
    Instant fromAt,
    Instant toAt,
    UUID lessonId,
    String lessonNo,
    UUID instructorId,
    String instructorName,
    UUID learnerId,
    String learnerName,
    String otherDriverName,
    Integer startKm,
    Integer endKm,
    Instant createdAt,
    Instant updatedAt,
    Long version
) {
}
