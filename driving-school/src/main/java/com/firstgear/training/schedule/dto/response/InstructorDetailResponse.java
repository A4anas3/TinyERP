package com.firstgear.training.schedule.dto.response;

import com.firstgear.training.schedule.entity.InstructorGender;
import com.firstgear.training.schedule.entity.ShiftName;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;

public record InstructorDetailResponse(
        UUID id,
        String code,
        String fullName,
        String phone,
        String email,
        InstructorGender gender,
        boolean canTeachCar,
        boolean canTeachScooter,
        int maxMinutesPerDay,
        boolean hasRate,
        LocalDate joinedOn,
        boolean active,
        List<ShiftResponse> shifts,
        Instant createdAt,
        Instant updatedAt,
        long version
) {
    public record ShiftResponse(
            UUID id,
            int dayOfWeek,
            ShiftName shiftName,
            LocalTime fromTime,
            LocalTime toTime,
            LocalDate validFrom,
            LocalDate validTo
    ) {
    }
}
