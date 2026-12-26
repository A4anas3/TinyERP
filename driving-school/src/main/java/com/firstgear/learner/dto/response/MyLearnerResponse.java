package com.firstgear.learner.dto.response;

import com.firstgear.learner.entity.LearnerStatus;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Learner self-view (LEARNER role): excludes internal staff notes.
 */
public record MyLearnerResponse(
        UUID id,
        String learnerNo,
        String fullName,
        String phone,
        String email,
        LocalDate dateOfBirth,
        String address,
        Boolean pickupRequired,
        String pickupAddress,
        LearnerStatus status,
        String currentCourseCode,
        String currentCourseName,
        Integer lessonsTotal,
        Integer lessonsUsed,
        Integer lessonsRemaining,
        BigDecimal feeDue,
        String licenceStage,
        LocalDate llExpiresOn,
        Boolean documentsComplete,
        List<EnrolmentResponse> enrolments,
        List<LicenceCaseResponse> licenceCases,
        List<MyRtoTestResponse> rtoTests,
        List<ReviewResponse> reviews
) {
}
