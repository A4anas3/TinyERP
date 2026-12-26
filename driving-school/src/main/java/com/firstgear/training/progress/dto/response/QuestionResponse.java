package com.firstgear.training.progress.dto.response;

import com.firstgear.training.progress.entity.QuestionTopic;
import com.firstgear.training.progress.entity.QuestionVehicleType;

import java.util.UUID;

/**
 * Staff-only question bank DTO (includes correctOption and explanation).
 */
public record QuestionResponse(
        UUID id,
        String code,
        QuestionVehicleType vehicleType,
        QuestionTopic topic,
        String questionText,
        String picturePath,
        String option1,
        String option2,
        String option3,
        String option4,
        int correctOption,
        String explanation,
        boolean active,
        Long version
) {
}
