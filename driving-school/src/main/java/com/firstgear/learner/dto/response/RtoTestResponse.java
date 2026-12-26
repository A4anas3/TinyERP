package com.firstgear.learner.dto.response;

import com.firstgear.learner.entity.RtoTestStatus;
import com.firstgear.learner.entity.RtoTestType;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record RtoTestResponse(
        UUID id,
        UUID licenceCaseId,
        UUID learnerId,
        String learnerName,
        String learnerPhone,
        RtoTestType testType,
        Integer attemptNo,
        String rtoOffice,
        String bookingRef,
        Instant slotAt,
        RtoTestStatus status,
        UUID vehicleId,
        String vehicleCode,
        UUID testLessonId,
        String resultNote,
        String resultByEmail,
        Instant resultAt,
        String warning,
        LocalDate suggestedRetestDate,
        String extraLessonsPath
) {
}
