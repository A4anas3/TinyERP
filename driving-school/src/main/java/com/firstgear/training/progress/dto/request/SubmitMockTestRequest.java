package com.firstgear.training.progress.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

import java.util.List;

public record SubmitMockTestRequest(
        @Valid List<AnswerItem> answers
) {
    public record AnswerItem(
            @NotNull @Min(1) Integer questionNo,
            @Min(1) @Max(4) Integer chosenOption
    ) {
    }
}
