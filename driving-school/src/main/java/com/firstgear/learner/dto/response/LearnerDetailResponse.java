package com.firstgear.learner.dto.response;

import com.firstgear.learner.entity.LearnerStatus;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record LearnerDetailResponse(
        UUID id,
        String learnerNo,
        UUID enquiryId,
        String fullName,
        String phone,
        String email,
        boolean canLogin,
        LocalDate dateOfBirth,
        String gender,
        String address,
        Boolean pickupRequired,
        String pickupAddress,
        String pickupArea,
        BigDecimal pickupLat,
        BigDecimal pickupLng,
        Boolean wantsWomanInstructor,
        String parentName,
        String parentPhone,
        String parentEmail,
        Boolean parentCanView,
        String photoDownloadUrl,
        LearnerStatus status,
        UUID currentEnrolmentId,
        String currentCourseCode,
        String currentCourseName,
        Integer lessonsTotal,
        Integer lessonsUsed,
        Integer lessonsRemaining,
        BigDecimal feeDue,
        String licenceStage,
        LocalDate llExpiresOn,
        Boolean documentsComplete,
        Instant createdAt,
        Instant updatedAt,
        Long version
) {
}
