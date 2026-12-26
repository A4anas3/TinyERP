package com.firstgear.training.schedule.dto.response;

import com.firstgear.training.schedule.entity.InstructorGender;

import java.time.LocalDate;
import java.util.UUID;

public record InstructorSummaryResponse(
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
        long version
) {
}
