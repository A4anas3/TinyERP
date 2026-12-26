package com.firstgear.learner.dto.response;

import com.firstgear.learner.entity.EnrolmentStatus;
import com.firstgear.learner.entity.VehicleType;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record EnrolmentResponse(
        UUID id,
        String enrolmentNo,
        UUID learnerId,
        String learnerName,
        String learnerPhone,
        String courseCode,
        String courseName,
        VehicleType vehicleType,
        Integer lessonsCount,
        Integer lessonMinutes,
        Integer simulatorSessions,
        Boolean includesLicenceHelp,
        Boolean includesTestCar,
        BigDecimal licenceServiceAmount,
        BigDecimal extraLessonPrice,
        BigDecimal listPrice,
        BigDecimal discountAmount,
        BigDecimal agreedPrice,
        String formVersion,
        String formPdfDownloadUrl,
        String signedByName,
        Instant signedAt,
        EnrolmentStatus status,
        Instant activatedAt,
        Instant cancelledAt,
        String cancelReason,
        Instant createdAt,
        Long version
) {
}
