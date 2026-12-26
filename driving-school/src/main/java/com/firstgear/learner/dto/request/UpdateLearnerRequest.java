package com.firstgear.learner.dto.request;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record UpdateLearnerRequest(
        @NotBlank @Size(max = 120) String fullName,
        @NotBlank @Pattern(regexp = "^[0-9+\\-() ]{7,20}$", message = "Invalid phone number") String phone,
        @Email @Size(max = 150) String email,
        @Size(max = 30) String gender,
        @Size(max = 300) String address,
        @NotNull Boolean pickupRequired,
        @Size(max = 300) String pickupAddress,
        @Size(max = 120) String pickupArea,
        BigDecimal pickupLat,
        BigDecimal pickupLng,
        @NotNull Boolean wantsWomanInstructor,
        @Size(max = 120) String parentName,
        @Pattern(regexp = "^$|^[0-9+\\-() ]{7,20}$", message = "Invalid parent phone number") String parentPhone,
        @Email @Size(max = 150) String parentEmail,
        @NotNull Boolean parentCanView,
        @NotNull Long version
) {
}
