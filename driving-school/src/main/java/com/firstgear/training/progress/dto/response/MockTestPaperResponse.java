package com.firstgear.training.progress.dto.response;

import com.firstgear.training.progress.entity.MockTestStatus;
import com.firstgear.training.progress.entity.ProgressVehicleType;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Unsubmitted mock test paper. Intentionally omits correctOption and explanation.
 */
public record MockTestPaperResponse(
        UUID id,
        ProgressVehicleType vehicleType,
        MockTestStatus status,
        Instant startedAt,
        Instant expiresAt,
        int questionCount,
        int passPercent,
        List<PaperQuestion> questions
) {
    public record PaperQuestion(
            int questionNo,
            String questionText,
            String picturePath,
            String option1,
            String option2,
            String option3,
            String option4
    ) {
    }
}
