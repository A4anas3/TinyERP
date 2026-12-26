package com.firstgear.shared.event;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record EnrolmentActivated(
        UUID enrolmentId,
        String enrolmentNo,
        UUID learnerId,
        String learnerNo,
        String learnerName,
        String learnerPhone,
        String learnerEmail,
        String learnerAddress,
        String parentEmail,
        boolean parentCanView,
        String courseCode,
        String courseName,
        String vehicleType,
        int lessonsCount,
        int lessonMinutes,
        int simulatorSessions,
        boolean includesPickup,
        boolean includesTheory,
        boolean includesRoadSigns,
        boolean includesLicenceHelp,
        boolean includesTestCar,
        BigDecimal licenceServiceAmount,
        BigDecimal extraLessonPrice,
        BigDecimal listPrice,
        BigDecimal discountAmount,
        BigDecimal agreedPrice,
        boolean pickupRequired,
        String pickupAddress,
        String pickupArea,
        BigDecimal pickupLat,
        BigDecimal pickupLng,
        boolean wantsWomanInstructor,
        String llNumber,
        LocalDate llIssuedOn,
        LocalDate llExpiresOn,
        Instant activatedAt
) {
}
