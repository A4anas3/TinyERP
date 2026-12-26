package com.firstgear.training.progress.dto.request;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record UpdateSkillRequest(
        @Size(max = 100) String name,
        @Min(0) Integer sortOrder,
        Boolean active,
        @NotNull Long version
) {
}
