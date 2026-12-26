package com.firstgear.training.schedule.dto.response;

import com.firstgear.training.schedule.entity.ConfirmationStatus;
import com.firstgear.training.schedule.entity.LessonKind;
import com.firstgear.training.schedule.entity.LessonStatus;
import com.firstgear.training.schedule.entity.TrainingVehicleType;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Instructor timetable view.
 * Phone and pickup address are populated ONLY for today and tomorrow (privacy rule 87).
 * Never contains hourly rate (rule 88).
 */
public record InstructorLessonResponse(
        UUID id,
        String lessonNo,
        LessonKind kind,
        LessonStatus status,
        UUID learnerId,
        String learnerName,
        String learnerPhone,
        String courseName,
        TrainingVehicleType vehicleType,
        String vehicleCode,
        String registrationNo,
        LocalDate lessonOn,
        Instant fromAt,
        Instant toAt,
        Instant busyFromAt,
        Instant busyToAt,
        int lessonMinutes,
        boolean pickupRequired,
        String pickupAddress,
        ConfirmationStatus confirmationStatus,
        Integer packageLessonNo,
        Integer packageLessonsTotal,
        Integer startKm,
        Integer endKm,
        Instant startedAt,
        Instant endedAt,
        long version
) {
}
