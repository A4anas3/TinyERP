package com.firstgear.learner.dto.response;

import com.firstgear.learner.entity.LearnerStatus;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Parent read-only view (PARENT role): excludes ID documents and internal notes.
 */
public record ChildSummaryResponse(
        UUID learnerId,
        String learnerNo,
        String fullName,
        LearnerStatus status,
        String currentCourseName,
        Integer lessonsTotal,
        Integer lessonsUsed,
        Integer lessonsRemaining,
        BigDecimal feeDue,
        String licenceStage,
        LocalDate llExpiresOn,
        Instant nextTestAt,
        String nextTestType,
        Boolean mockReady,
        Integer mockLastScore
) {
}
