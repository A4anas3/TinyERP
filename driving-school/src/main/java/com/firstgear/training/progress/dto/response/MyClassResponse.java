package com.firstgear.training.progress.dto.response;

import com.firstgear.training.progress.entity.ClassBookingStatus;
import com.firstgear.training.progress.entity.ClassSessionStatus;
import com.firstgear.training.progress.entity.ClassSessionType;
import com.firstgear.training.progress.entity.ProgressVehicleType;

import java.time.Instant;
import java.util.UUID;

/**
 * Learner-safe class listing DTO. Never reveals names or details of other learners.
 */
public record MyClassResponse(
        UUID id,
        ClassSessionType sessionType,
        String title,
        String room,
        ProgressVehicleType vehicleType,
        Instant startsAt,
        Instant endsAt,
        String teacherName,
        int capacity,
        int placesLeft,
        ClassSessionStatus status,
        UUID myBookingId,
        ClassBookingStatus myBookingStatus,
        boolean canCancelFree
) {
}
