package com.firstgear.fleet.dto.response;

import com.firstgear.fleet.entity.FinePaymentStatus;
import com.firstgear.fleet.entity.FineTraceStatus;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public record FineResponse(
    UUID id,
    String challanNo,
    UUID vehicleId,
    String vehicleCode,
    String registrationNo,
    String offence,
    Instant offenceAt,
    String location,
    BigDecimal amount,
    LocalDate dueOn,
    FineTraceStatus traceStatus,
    UUID usageLogId,
    String lessonNo,
    UUID instructorId,
    String instructorName,
    UUID learnerId,
    String learnerName,
    String suggestedPerson,
    String driverName,
    String confirmedByEmail,
    String confirmNote,
    FinePaymentStatus paymentStatus,
    LocalDate paidOn,
    String fileUrl,
    Instant fileUrlExpiresAt,
    List<NearbyTripResponse> nearbyTrips,
    Instant createdAt,
    Instant updatedAt,
    Long version
) {
}
