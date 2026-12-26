package com.firstgear.learner.dto.request;

import com.firstgear.learner.entity.RtoTestType;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;

public record BookRtoTestRequest(
        @NotNull RtoTestType testType,
        @NotNull Instant slotAt,
        @Size(max = 120) String rtoOffice,
        @Size(max = 80) String bookingRef
) {
}
