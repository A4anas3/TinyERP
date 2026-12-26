package com.firstgear.learner.dto.response;

import com.firstgear.learner.entity.LearnerStatus;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

public record LearnerSummaryResponse(
        UUID id,
        String learnerNo,
        String fullName,
        String phone,
        String email,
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
        boolean canLogin
) {
}
