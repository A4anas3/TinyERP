package com.firstgear.training.schedule.dto.response;

import com.firstgear.training.schedule.entity.ConfirmationStatus;
import com.firstgear.training.schedule.entity.LessonKind;
import com.firstgear.training.schedule.entity.LessonStatus;
import com.firstgear.training.schedule.entity.TrainingVehicleType;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record MyLessonResponse(
        UUID id,
        String lessonNo,
        LessonKind kind,
        LessonStatus status,
        String courseName,
        TrainingVehicleType vehicleType,
        String instructorName,
        String instructorPhone,
        String vehicleCode,
        String registrationNo,
        LocalDate lessonOn,
        Instant fromAt,
        Instant toAt,
        Instant pickupAt,
        boolean pickupRequired,
        String pickupAddress,
        int lessonMinutes,
        BigDecimal chargeAmount,
        ConfirmationStatus confirmationStatus,
        Integer packageLessonNo,
        boolean canConfirm,
        boolean canCancelFree,
        boolean countsIfCancelled,
        long version
) {
}
