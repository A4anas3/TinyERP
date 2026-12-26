package com.firstgear.learner.dto.response;

import com.firstgear.learner.entity.VehicleType;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * Public one-time signature form DTO: shows only what the signer needs to review and sign.
 */
public record EnrolmentFormResponse(
        String enrolmentNo,
        String schoolName,
        String learnerName,
        String learnerPhone,
        String courseName,
        VehicleType vehicleType,
        Integer lessonsCount,
        Integer lessonMinutes,
        Integer simulatorSessions,
        Boolean includesLicenceHelp,
        Boolean includesTestCar,
        BigDecimal listPrice,
        BigDecimal discountAmount,
        BigDecimal agreedPrice,
        String formVersion,
        Instant expiresAt,
        boolean alreadySigned
) {
}
