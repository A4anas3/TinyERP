package com.firstgear.training.schedule.dto.response;

import com.firstgear.training.schedule.entity.LeaveType;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record LeaveResponse(
        UUID id,
        UUID instructorId,
        String instructorName,
        LeaveType leaveType,
        Instant fromAt,
        Instant toAt,
        String note,
        int lessonsAffected,
        int lessonsMoved,
        int lessonsPending,
        Instant cancelledAt,
        String cancelledByEmail,
        List<AffectedClassHold> affectedClasses,
        long version
) {
    public record AffectedClassHold(
            String sourceRef,
            Instant fromAt,
            Instant toAt,
            String reason
    ) {
    }
}
