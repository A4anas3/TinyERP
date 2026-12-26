package com.firstgear.training.schedule.dto.request;

import com.firstgear.training.schedule.entity.LeaveType;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;

public record AddLeaveRequest(
        @NotNull LeaveType leaveType,
        @NotNull Instant fromAt,
        @NotNull Instant toAt,
        @Size(max = 500) String note
) {
}
