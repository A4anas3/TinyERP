package com.firstgear.training.schedule.dto.response;

import com.firstgear.training.schedule.entity.PackageStatus;
import com.firstgear.training.schedule.entity.TrainingVehicleType;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

public record PackageSummaryResponse(
        UUID id,
        UUID enrolmentId,
        String enrolmentNo,
        UUID learnerId,
        String learnerName,
        String learnerPhone,
        String courseCode,
        String courseName,
        TrainingVehicleType vehicleType,
        int lessonMinutes,
        int lessonsTotal,
        int lessonsUsed,
        int lessonsBooked,
        int lessonsLeftToBook,
        int lateCancelCount,
        int noShowCount,
        boolean pickupRequired,
        boolean wantsWomanInstructor,
        boolean hasLearnerLicence,
        LocalDate llExpiresOn,
        String usualInstructorName,
        String usualVehicleCode,
        LocalDate lastLessonOn,
        BigDecimal extraLessonPrice,
        PackageStatus status,
        long version
) {
}
