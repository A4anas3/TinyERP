package com.firstgear.training.schedule.service;

import java.util.List;
import java.util.UUID;

/**
 * Internal event fired inside training/schedule to trigger AFTER_COMMIT reassignment
 * so each affected lesson runs in its own REQUIRES_NEW transaction.
 */
public record ReassignmentRequestedEvent(
        List<UUID> lessonIds,
        String mode,
        String sourceRef,
        UUID leaveId,
        UUID breakdownId,
        UUID vehicleId,
        String reason,
        String triggeredByEmail
) {
    public static final String MODE_INSTRUCTOR_LOST = "INSTRUCTOR_LOST";
    public static final String MODE_VEHICLE_LOST = "VEHICLE_LOST";
}
