package com.firstgear.training.progress.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

public record WriteLessonNoteRequest(
        @NotBlank @Size(max = 1000) String practised,
        @NotNull @Min(1) @Max(4) Integer overallRating,
        @Size(max = 1000) String nextFocus,
        @Size(max = 1000) String staffNote,
        @NotEmpty @Valid List<SkillRatingItem> skills,
        @NotNull Long version
) {
    public record SkillRatingItem(
            @NotBlank @Size(max = 50) String skillCode,
            @NotNull @Min(1) @Max(4) Integer rating
    ) {
    }
}
