package com.firstgear.learner.dto.request;

import com.firstgear.learner.entity.RtoTestStatus;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record RecordTestResultRequest(
        @NotNull RtoTestStatus status,
        @Size(max = 1000) String resultNote
) {
}
