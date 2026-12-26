package com.firstgear.training.schedule.dto.request;

import com.firstgear.training.schedule.entity.CallOutcome;
import com.firstgear.training.schedule.entity.CallSpokeTo;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.UUID;

public record RecordCallRequest(
        @NotNull CallOutcome outcome,
        @NotNull CallSpokeTo spokeTo,
        @Size(max = 500) String note,
        Instant callbackAt,
        Instant newFromAt,
        UUID instructorId,
        @Size(max = 500) String cancelReason,
        boolean waiveLate,
        @Size(max = 300) String waiveReason,
        boolean acceptExtraCharge,
        boolean acceptLateCount,
        Long lessonVersion,
        @NotBlank @Size(max = 120) String requestKey
) {
}
