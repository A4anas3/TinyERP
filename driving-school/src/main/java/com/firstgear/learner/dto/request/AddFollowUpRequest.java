package com.firstgear.learner.dto.request;

import com.firstgear.learner.entity.FollowUpChannel;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;

public record AddFollowUpRequest(
        @NotNull FollowUpChannel channel,
        @NotBlank @Size(max = 2000) String note,
        Instant nextFollowUpAt
) {
}
