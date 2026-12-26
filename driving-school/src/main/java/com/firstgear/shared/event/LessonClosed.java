package com.firstgear.shared.event;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record LessonClosed(
        UUID lessonId,
        String lessonNo,
        String outcome,
        String purpose,
        UUID enrolmentId,
        UUID vehicleId,
        String vehicleCode,
        UUID instructorId,
        String instructorName,
        String instructorEmail,
        UUID learnerId,
        String learnerName,
        String learnerPhone,
        String learnerEmail,
        String courseCode,
        String courseName,
        LocalDate taughtOn,
        Instant fromAt,
        Instant toAt,
        int minutes,
        Integer endKm,
        BigDecimal hourlyRate,
        BigDecimal extraChargeAmount,
        boolean deductsPackageLesson,
        int lessonsTotal,
        int lessonsUsed,
        int lessonsRemaining,
        Instant closedAt
) {
}
