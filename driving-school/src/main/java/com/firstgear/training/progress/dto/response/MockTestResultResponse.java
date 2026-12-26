package com.firstgear.training.progress.dto.response;

import com.firstgear.training.progress.entity.MockTestStatus;
import com.firstgear.training.progress.entity.ProgressVehicleType;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Submitted mock test result including right answers and explanations.
 */
public record MockTestResultResponse(
        UUID id,
        ProgressVehicleType vehicleType,
        MockTestStatus status,
        Instant startedAt,
        Instant expiresAt,
        Instant submittedAt,
        int questionCount,
        Integer correctCount,
        Integer scorePercent,
        int passPercent,
        Boolean passed,
        boolean mockReady,
        int goodInARow,
        List<AnswerReview> answers
) {
    public record AnswerReview(
            int questionNo,
            String questionText,
            String picturePath,
            String option1,
            String option2,
            String option3,
            String option4,
            Integer chosenOption,
            int correctOption,
            Boolean isCorrect,
            String explanation
    ) {
    }
}
