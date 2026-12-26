package com.firstgear.training.schedule.dto.response;

import com.firstgear.training.schedule.entity.LessonKind;
import com.firstgear.training.schedule.entity.LessonStatus;
import com.firstgear.training.schedule.entity.TrainingVehicleType;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Parent-facing lesson view. No phone numbers, no pickup address, no notes.
 */
public record ChildLessonResponse(
        UUID id,
        String lessonNo,
        LessonKind kind,
        LessonStatus status,
        String courseName,
        TrainingVehicleType vehicleType,
        String instructorName,
        LocalDate lessonOn,
        Instant fromAt,
        Instant toAt,
        int lessonMinutes,
        Integer packageLessonNo
) {
}
