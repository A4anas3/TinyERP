package com.firstgear.learner.dto.request;

import com.firstgear.learner.entity.EnquirySource;
import com.firstgear.learner.entity.VehicleType;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

/**
 * Partial PATCH request for enquiries (L35): only non-null fields are updated.
 */
public record UpdateEnquiryRequest(
        @Size(min = 1, max = 120) String fullName,
        @Pattern(regexp = "^[0-9+\\-() ]{7,20}$", message = "Invalid phone number") String phone,
        @Email @Size(max = 150) String email,
        LocalDate dateOfBirth,
        @Size(max = 120) String enquirerName,
        @Size(max = 60) String enquirerRelation,
        @Pattern(regexp = "^$|^[0-9+\\-() ]{7,20}$", message = "Invalid enquirer phone number") String enquirerPhone,
        EnquirySource source,
        VehicleType vehicleType,
        @Size(max = 50) String courseCode,
        Boolean hasLearnerLicence,
        List<String> preferredDays,
        LocalTime preferredTimeFrom,
        LocalTime preferredTimeTo,
        Boolean pickupRequired,
        @Size(max = 300) String pickupAddress,
        @Size(max = 120) String pickupArea,
        BigDecimal pickupLat,
        BigDecimal pickupLng,
        Boolean wantsWomanInstructor,
        Boolean trialRequested,
        Instant nextFollowUpAt,
        @Email @Size(max = 150) String assignedToEmail,
        @NotNull Long version
) {
}
