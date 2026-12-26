package com.firstgear.fleet.dto.response;

import com.firstgear.fleet.entity.UsagePurpose;

import java.time.Instant;
import java.util.UUID;

public record NearbyTripResponse(
    UUID usageLogId,
    UsagePurpose purpose,
    Instant fromAt,
    Instant toAt,
    String lessonNo,
    String instructorName,
    String learnerName,
    String otherDriverName,
    String relation
) {
}
