package com.firstgear.shared.event;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record LearnerContactChanged(
        UUID learnerId,
        String fullName,
        String phone,
        String email,
        String address,
        String parentName,
        String parentPhone,
        String parentEmail,
        boolean parentCanView,
        boolean pickupRequired,
        String pickupAddress,
        String pickupArea,
        BigDecimal pickupLat,
        BigDecimal pickupLng,
        boolean wantsWomanInstructor,
        Instant changedAt
) {
}
