package com.firstgear.training.progress.dto.response;

import com.firstgear.training.progress.entity.ClassSessionStatus;
import com.firstgear.training.progress.entity.ClassSessionType;
import com.firstgear.training.progress.entity.ProgressVehicleType;

import java.time.Instant;
import java.util.UUID;

public record ClassSummaryResponse(
        UUID id,
        ClassSessionType sessionType,
        String title,
        String room,
        ProgressVehicleType vehicleType,
        Instant startsAt,
        Instant endsAt,
        UUID teacherInstructorId,
        String teacherName,
        int capacity,
        int bookedCount,
        int placesLeft,
        ClassSessionStatus status,
        String cancelReason,
        Long version
) {
}
