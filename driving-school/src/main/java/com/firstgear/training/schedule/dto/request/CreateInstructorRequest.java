package com.firstgear.training.schedule.dto.request;

import com.firstgear.training.schedule.entity.InstructorGender;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public record CreateInstructorRequest(
        @NotBlank @Size(max = 30) String code,
        @NotBlank @Size(max = 120) String fullName,
        @NotBlank @Size(max = 30) String phone,
        @NotBlank @Email @Size(max = 160) String email,
        @NotNull InstructorGender gender,
        boolean canTeachCar,
        boolean canTeachScooter,
        @Min(60) @Max(960) Integer maxMinutesPerDay,
        LocalDate joinedOn
) {
}
