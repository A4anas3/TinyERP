package com.firstgear.training.schedule.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalTime;
import java.util.List;

public record UpdatePreferencesRequest(
        @Size(max = 7) List<String> preferredDays,
        LocalTime preferredTimeFrom,
        LocalTime preferredTimeTo,
        @NotNull Long version
) {
}
