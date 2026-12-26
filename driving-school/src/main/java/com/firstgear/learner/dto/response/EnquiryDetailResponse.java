package com.firstgear.learner.dto.response;

import com.firstgear.learner.entity.EnquirySource;
import com.firstgear.learner.entity.EnquiryStatus;
import com.firstgear.learner.entity.VehicleType;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;

public record EnquiryDetailResponse(
        UUID id,
        String enquiryNo,
        String fullName,
        String phone,
        String email,
        LocalDate dateOfBirth,
        String enquirerName,
        String enquirerRelation,
        String enquirerPhone,
        EnquirySource source,
        VehicleType vehicleType,
        String courseCode,
        String courseName,
        Boolean hasLearnerLicence,
        List<String> preferredDays,
        LocalTime preferredTimeFrom,
        LocalTime preferredTimeTo,
        Boolean pickupRequired,
        String pickupAddress,
        String pickupArea,
        BigDecimal pickupLat,
        BigDecimal pickupLng,
        Boolean wantsWomanInstructor,
        Boolean trialRequested,
        UUID trialLessonId,
        Instant trialAt,
        String trialInstructorName,
        String trialStatus,
        String trialFeedback,
        EnquiryStatus status,
        String lostReason,
        Instant nextFollowUpAt,
        String lastNote,
        String assignedToEmail,
        UUID learnerId,
        Instant convertedAt,
        Instant createdAt,
        Instant updatedAt,
        Long version,
        List<FollowUpResponse> followUps
) {
}
