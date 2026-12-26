package com.firstgear.training.schedule.dto.response;

import com.firstgear.training.schedule.entity.CallTaskStatus;
import com.firstgear.training.schedule.entity.CallTaskType;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record CallTaskSummaryResponse(
        UUID id,
        UUID lessonId,
        String lessonNo,
        String lessonKind,
        LocalDate lessonOn,
        Instant lessonFromAt,
        String contactName,
        String contactPhone,
        String otherContactName,
        String otherContactPhone,
        String instructorName,
        String vehicleCode,
        String pickupAddress,
        CallTaskType taskType,
        String reasonText,
        int priority,
        CallTaskStatus status,
        Instant dueAt,
        Instant nextCallAt,
        boolean overdue,
        int attempts,
        boolean wrongNumber,
        String claimedByEmail,
        Instant claimedUntil,
        Instant lastCalledAt,
        String lastOutcome,
        String lastNote,
        long version
) {
}
