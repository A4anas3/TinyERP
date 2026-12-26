package com.firstgear.training.schedule.dto.response;

import com.firstgear.training.schedule.entity.BookedVia;
import com.firstgear.training.schedule.entity.ConfirmationStatus;
import com.firstgear.training.schedule.entity.ConfirmationVia;
import com.firstgear.training.schedule.entity.LessonKind;
import com.firstgear.training.schedule.entity.LessonStatus;
import com.firstgear.training.schedule.entity.TrainingVehicleType;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Staff lesson list item. Never includes hourlyRate (rule 88).
 */
public record LessonSummaryResponse(
        UUID id,
        String lessonNo,
        LessonKind kind,
        LessonStatus status,
        UUID packageId,
        UUID learnerId,
        String learnerName,
        String learnerPhone,
        String courseCode,
        TrainingVehicleType vehicleType,
        UUID instructorId,
        String instructorName,
        UUID vehicleId,
        String vehicleCode,
        String registrationNo,
        LocalDate lessonOn,
        Instant fromAt,
        Instant toAt,
        Instant busyFromAt,
        Instant busyToAt,
        int lessonMinutes,
        boolean pickupRequired,
        String pickupAddress,
        BookedVia bookedVia,
        BigDecimal chargeAmount,
        ConfirmationStatus confirmationStatus,
        Instant confirmedAt,
        ConfirmationVia confirmedVia,
        int callAttempts,
        Instant lastCallAt,
        String lastCallOutcome,
        Integer packageLessonNo,
        String attentionReason,
        String attentionRef,
        int reassignTries,
        long version
) {
}
