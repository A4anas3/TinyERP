package com.firstgear.training.progress.dto.request;

import com.firstgear.training.progress.entity.QuestionTopic;
import com.firstgear.training.progress.entity.QuestionVehicleType;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record UpdateQuestionRequest(
        QuestionVehicleType vehicleType,
        QuestionTopic topic,
        @Size(max = 500) String questionText,
        @Size(max = 200) String picturePath,
        @Size(max = 250) String option1,
        @Size(max = 250) String option2,
        @Size(max = 250) String option3,
        @Size(max = 250) String option4,
        @Min(1) @Max(4) Integer correctOption,
        @Size(max = 500) String explanation,
        Boolean active,
        @NotNull Long version
) {
}
