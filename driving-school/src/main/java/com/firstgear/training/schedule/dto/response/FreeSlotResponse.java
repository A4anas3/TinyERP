package com.firstgear.training.schedule.dto.response;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record FreeSlotResponse(
        Instant fromAt,
        Instant toAt,
        Instant pickupAt,
        boolean recommended,
        boolean matchesPreference,
        List<SlotOption> options
) {
    public record SlotOption(
            UUID instructorId,
            String instructorCode,
            String instructorName,
            boolean woman,
            UUID vehicleId,
            String vehicleCode,
            String registrationNo,
            int score
    ) {
    }
}
