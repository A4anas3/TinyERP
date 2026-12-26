package com.firstgear.training.schedule.dto.response;

import com.firstgear.training.schedule.entity.HoldPersonType;
import com.firstgear.training.schedule.entity.LeaveType;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public record TimetableResponse(
        LocalDate date,
        List<LessonSummaryResponse> lessons,
        List<HoldItem> holds,
        List<LeaveItem> leaves,
        List<BlockItem> vehicleBlocks
) {
    public record HoldItem(
            UUID id,
            HoldPersonType personType,
            UUID personId,
            Instant fromAt,
            Instant toAt,
            String sourceRef,
            String reason
    ) {
    }

    public record LeaveItem(
            UUID id,
            UUID instructorId,
            String instructorName,
            LeaveType leaveType,
            Instant fromAt,
            Instant toAt,
            String note
    ) {
    }

    public record BlockItem(
            UUID id,
            UUID vehicleId,
            String vehicleCode,
            String sourceRef,
            String reason,
            Instant fromAt,
            Instant untilAt
    ) {
    }
}
