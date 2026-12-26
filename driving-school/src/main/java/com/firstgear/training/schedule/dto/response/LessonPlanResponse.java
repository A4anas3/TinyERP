package com.firstgear.training.schedule.dto.response;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public record LessonPlanResponse(
        UUID packageId,
        List<PlannedDay> days
) {
    public record PlannedDay(
            LocalDate date,
            boolean available,
            Instant fromAt,
            Instant toAt,
            UUID instructorId,
            String instructorName,
            UUID vehicleId,
            String vehicleCode,
            String reason,
            UUID bookedLessonId,
            String bookedLessonNo
    ) {
    }
}
