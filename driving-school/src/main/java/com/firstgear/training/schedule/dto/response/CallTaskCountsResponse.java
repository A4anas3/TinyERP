package com.firstgear.training.schedule.dto.response;

public record CallTaskCountsResponse(
        long pending,
        long noAnswer,
        long callback,
        long called,
        long confirmed,
        long rescheduled,
        long cancelled,
        long closed,
        long overdue
) {
}
