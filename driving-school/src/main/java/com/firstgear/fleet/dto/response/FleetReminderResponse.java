package com.firstgear.fleet.dto.response;

import java.time.LocalDate;
import java.util.UUID;

public record FleetReminderResponse(
    UUID vehicleId,
    String vehicleCode,
    String registrationNo,
    String category,
    String referenceType,
    UUID documentId,
    String severity,
    LocalDate dueOn,
    Integer dueKm,
    Integer currentOdometerKm,
    Long daysRemaining,
    Integer kmRemaining,
    String message
) {
}
