package com.firstgear.fleet.dto.response;

import com.firstgear.fleet.entity.VehicleDocType;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record VehicleDocumentResponse(
    UUID id,
    UUID vehicleId,
    String vehicleCode,
    String registrationNo,
    VehicleDocType docType,
    String documentNo,
    String issuer,
    LocalDate issuedOn,
    LocalDate expiresOn,
    BigDecimal cost,
    String fileUrl,
    Instant fileUrlExpiresAt,
    Boolean isCurrent,
    Instant createdAt,
    Instant updatedAt,
    Long version
) {
}
