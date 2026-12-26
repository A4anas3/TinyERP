package com.firstgear.training.schedule.dto.response;

import com.firstgear.training.schedule.entity.PackageStatus;
import com.firstgear.training.schedule.entity.TrainingVehicleType;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;

public record MyPackageResponse(
        UUID id,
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
        int simulatorSessions,
        boolean includesTheory,
        boolean includesRoadSigns,
        boolean includesTestCar,
        BigDecimal extraLessonPrice,
        boolean pickupRequired,
        String pickupAddress,
        boolean wantsWomanInstructor,
        List<String> preferredDays,
        LocalTime preferredTimeFrom,
        LocalTime preferredTimeTo,
        boolean hasLearnerLicence,
        LocalDate llExpiresOn,
        String usualInstructorName,
        String usualVehicleCode,
        PackageStatus status,
        long version
) {
}
