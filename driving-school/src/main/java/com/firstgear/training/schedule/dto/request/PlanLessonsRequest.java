package com.firstgear.training.schedule.dto.request;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;

public record PlanLessonsRequest(
        @NotNull UUID packageId,
        @NotNull LocalDate startOn,
        @NotEmpty List<Integer> daysOfWeek,
        @NotNull LocalTime preferredTime,
        @Min(1) @Max(30) int count,
        UUID instructorId,
        Boolean womanOnly
) {
}
