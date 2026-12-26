package com.firstgear.training.schedule.dto.response;

import com.firstgear.training.schedule.entity.CallTaskClosedReason;
import com.firstgear.training.schedule.entity.CallTaskStatus;
import com.firstgear.training.schedule.entity.CallTaskType;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public record CallTaskDetailResponse(
        UUID id,
        UUID lessonId,
        String lessonNo,
        String lessonKind,
        LocalDate lessonOn,
        Instant lessonFromAt,
        Instant lessonToAt,
        UUID learnerId,
        UUID enquiryId,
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
        Instant closedAt,
        String closedByEmail,
        CallTaskClosedReason closedReason,
        Integer lessonsLeftToBook,
        String licenceWarning,
        boolean countsIfCancelled,
        long lessonVersion,
        List<CallLogResponse> earlierCalls,
        List<CallTaskSummaryResponse> otherOpenTasksForPhone,
        List<FreeSlotResponse> alternativeMoveSlots,
        long version
) {
}
