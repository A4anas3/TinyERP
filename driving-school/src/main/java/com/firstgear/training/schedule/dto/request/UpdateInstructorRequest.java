package com.firstgear.training.schedule.dto.request;

import com.firstgear.training.schedule.entity.InstructorGender;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public record UpdateInstructorRequest(
        @Size(max = 120) String fullName,
        @Size(max = 30) String phone,
        @Email @Size(max = 160) String email,
        InstructorGender gender,
        Boolean canTeachCar,
        Boolean canTeachScooter,
        @Min(60) @Max(960) Integer maxMinutesPerDay,
        LocalDate joinedOn,
        Boolean active,
        @NotNull Long version
) {
}
