package com.firstgear.learner.dto.request;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Partial PATCH request for learners (L3, L35): only non-null fields are updated.
 */
public record UpdateLearnerRequest(
        @Size(min = 1, max = 120) String fullName,
        @Pattern(regexp = "^[0-9+\\-() ]{7,20}$", message = "Invalid phone number") String phone,
        @Email @Size(max = 150) String email,
        LocalDate dateOfBirth,
        @Size(max = 30) String gender,
        @Size(max = 300) String address,
        Boolean pickupRequired,
        @Size(max = 300) String pickupAddress,
        @Size(max = 120) String pickupArea,
        BigDecimal pickupLat,
        BigDecimal pickupLng,
        Boolean wantsWomanInstructor,
        @Size(max = 120) String parentName,
        @Pattern(regexp = "^$|^[0-9+\\-() ]{7,20}$", message = "Invalid parent phone number") String parentPhone,
        @Email @Size(max = 150) String parentEmail,
        Boolean parentCanView,
        @NotNull Long version
) {
}
