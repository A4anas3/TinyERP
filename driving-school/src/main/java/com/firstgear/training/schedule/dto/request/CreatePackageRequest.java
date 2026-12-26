package com.firstgear.training.schedule.dto.request;

import com.firstgear.training.schedule.entity.TrainingVehicleType;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;

/**
 * OWNER-only request to backfill a lesson package for an enrolment activated before Training existed (E4).
 */
public record CreatePackageRequest(
        @NotNull UUID enrolmentId,
        String enrolmentNo,
        @NotNull UUID learnerId,
        @NotBlank String learnerName,
        @NotBlank String learnerPhone,
        String learnerEmail,
        String parentName,
        String parentPhone,
        String parentEmail,
        boolean parentCanView,
        @NotBlank String courseCode,
        @NotBlank String courseName,
        @NotNull TrainingVehicleType vehicleType,
        @Min(15) int lessonMinutes,
        @Min(0) int lessonsTotal,
        @Min(0) int simulatorSessions,
        boolean includesTheory,
        boolean includesRoadSigns,
        boolean includesTestCar,
        BigDecimal extraLessonPrice,
        boolean pickupRequired,
        String pickupAddress,
        String pickupArea,
        BigDecimal pickupLat,
        BigDecimal pickupLng,
        boolean wantsWomanInstructor,
        List<String> preferredDays,
        LocalTime preferredTimeFrom,
        LocalTime preferredTimeTo,
        boolean hasLearnerLicence,
        String llNumber,
        LocalDate llExpiresOn,
        boolean hasDrivingLicence,
        Instant activatedAt
) {
}
