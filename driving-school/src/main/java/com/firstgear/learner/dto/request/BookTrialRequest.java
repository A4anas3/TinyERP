package com.firstgear.learner.dto.request;

import jakarta.validation.constraints.Future;
import jakarta.validation.constraints.NotNull;

import java.time.Instant;
import java.util.UUID;

public record BookTrialRequest(
        @NotNull @Future(message = "Trial start time must be in the future") Instant startsAt,
        UUID instructorId,
        UUID vehicleId
) {
    public BookTrialRequest(Instant startsAt) {
        this(startsAt, null, null);
    }
}
