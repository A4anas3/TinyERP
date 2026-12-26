package com.firstgear.training.progress.dto.request;

import com.firstgear.training.progress.entity.QuestionTopic;
import com.firstgear.training.progress.entity.QuestionVehicleType;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record CreateQuestionRequest(
        @NotBlank @Size(max = 30) @Pattern(regexp = "^[A-Z0-9_-]+$", message = "Code must use uppercase letters, digits, _ or -.")
        String code,
        @NotNull QuestionVehicleType vehicleType,
        @NotNull QuestionTopic topic,
        @NotBlank @Size(max = 500) String questionText,
        @Size(max = 200) String picturePath,
        @NotBlank @Size(max = 250) String option1,
        @NotBlank @Size(max = 250) String option2,
        @Size(max = 250) String option3,
        @Size(max = 250) String option4,
        @NotNull @Min(1) @Max(4) Integer correctOption,
        @Size(max = 500) String explanation
) {
}
