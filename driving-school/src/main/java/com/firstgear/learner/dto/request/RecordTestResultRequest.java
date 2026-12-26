package com.firstgear.learner.dto.request;

import com.firstgear.learner.entity.RtoTestStatus;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public record RecordTestResultRequest(
        @NotNull RtoTestStatus status,
        @Size(max = 1000) String resultNote,
        @Size(max = 80) String llNumber,
        LocalDate llIssuedOn
) {
    public RecordTestResultRequest(RtoTestStatus status, String resultNote) {
        this(status, resultNote, null, null);
    }
}
