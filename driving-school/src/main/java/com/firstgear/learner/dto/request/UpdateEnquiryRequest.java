package com.firstgear.learner.dto.request;

import com.firstgear.learner.entity.EnquirySource;
import com.firstgear.learner.entity.VehicleType;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

public record UpdateEnquiryRequest(
        @NotBlank @Size(max = 120) String fullName,
        @NotBlank @Pattern(regexp = "^[0-9+\\-() ]{7,20}$", message = "Invalid phone number") String phone,
        @Email @Size(max = 150) String email,
        LocalDate dateOfBirth,
        @Size(max = 120) String enquirerName,
        @Size(max = 60) String enquirerRelation,
        @Pattern(regexp = "^$|^[0-9+\\-() ]{7,20}$", message = "Invalid enquirer phone number") String enquirerPhone,
        @NotNull EnquirySource source,
        @NotNull VehicleType vehicleType,
        @Size(max = 50) String courseCode,
        @NotNull Boolean hasLearnerLicence,
        List<String> preferredDays,
        LocalTime preferredTimeFrom,
        LocalTime preferredTimeTo,
        @NotNull Boolean pickupRequired,
        @Size(max = 300) String pickupAddress,
        @Size(max = 120) String pickupArea,
        BigDecimal pickupLat,
        BigDecimal pickupLng,
        @NotNull Boolean wantsWomanInstructor,
        @NotNull Boolean trialRequested,
        Instant nextFollowUpAt,
        @Email @Size(max = 150) String assignedToEmail,
        @NotNull Long version
) {
}
