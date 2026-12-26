package com.firstgear.training.schedule.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record BookPlanRequest(
        @NotNull UUID packageId,
        boolean confirmedWithLearner,
        boolean acceptExtraCharge,
        @NotEmpty @Valid List<SlotChoice> slots
) {
    public record SlotChoice(
            @NotNull Instant fromAt,
            UUID instructorId,
            UUID vehicleId
    ) {
    }
}
