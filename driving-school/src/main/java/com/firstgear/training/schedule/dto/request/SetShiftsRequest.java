package com.firstgear.training.schedule.dto.request;

import com.firstgear.training.schedule.entity.ShiftName;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

public record SetShiftsRequest(
        @NotNull @Valid List<ShiftItem> shifts
) {
    public record ShiftItem(
            @Min(1) @Max(7) int dayOfWeek,
            @NotNull ShiftName shiftName,
            @NotNull LocalTime fromTime,
            @NotNull LocalTime toTime,
            @NotNull LocalDate validFrom,
            LocalDate validTo
    ) {
    }
}
