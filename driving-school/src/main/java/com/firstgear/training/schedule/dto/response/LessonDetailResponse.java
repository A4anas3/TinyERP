package com.firstgear.training.schedule.dto.response;

import com.firstgear.training.schedule.entity.BookedVia;
import com.firstgear.training.schedule.entity.CancelledBy;
import com.firstgear.training.schedule.entity.ConfirmationStatus;
import com.firstgear.training.schedule.entity.ConfirmationVia;
import com.firstgear.training.schedule.entity.LessonChangeAction;
import com.firstgear.training.schedule.entity.LessonKind;
import com.firstgear.training.schedule.entity.LessonStatus;
import com.firstgear.training.schedule.entity.TrainingVehicleType;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Staff lesson detail view with change log and call history. Never includes hourlyRate (rule 88).
 */
public record LessonDetailResponse(
        UUID id,
        String lessonNo,
        LessonKind kind,
        LessonStatus status,
        UUID packageId,
        UUID enrolmentId,
        UUID enquiryId,
        UUID rtoTestId,
        UUID learnerId,
        String learnerName,
        String learnerPhone,
        String learnerEmail,
        String courseCode,
        String courseName,
        TrainingVehicleType vehicleType,
        UUID instructorId,
        String instructorName,
        String instructorPhone,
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
        String pickupArea,
        BigDecimal pickupLat,
        BigDecimal pickupLng,
        BookedVia bookedVia,
        BigDecimal chargeAmount,
        ConfirmationStatus confirmationStatus,
        Instant confirmedAt,
        ConfirmationVia confirmedVia,
        String confirmedByEmail,
        int callAttempts,
        Instant lastCallAt,
        String lastCallOutcome,
        Instant startedAt,
        Instant endedAt,
        Integer taughtMinutes,
        Integer startKm,
        Integer endKm,
        Integer packageLessonNo,
        String trialFeedback,
        String attentionReason,
        String attentionRef,
        int reassignTries,
        Instant cancelledAt,
        CancelledBy cancelledBy,
        String cancelReason,
        boolean lateWaived,
        String waiveReason,
        UUID movedFromLessonId,
        Instant closedAt,
        String closedByEmail,
        List<ChangeLogItem> changeLogs,
        List<CallLogResponse> callLogs,
        Instant createdAt,
        Instant updatedAt,
        long version
) {
    public record ChangeLogItem(
            UUID id,
            LessonChangeAction action,
            String oldValue,
            String newValue,
            String reason,
            String sourceRef,
            String doneByEmail,
            Instant doneAt
    ) {
    }
}
