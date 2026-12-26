package com.firstgear.learner.dto.response;

import com.firstgear.learner.entity.EnquirySource;
import com.firstgear.learner.entity.EnquiryStatus;
import com.firstgear.learner.entity.VehicleType;

import java.time.Instant;
import java.util.UUID;

public record EnquirySummaryResponse(
        UUID id,
        String enquiryNo,
        String fullName,
        String phone,
        EnquirySource source,
        VehicleType vehicleType,
        String courseCode,
        String courseName,
        EnquiryStatus status,
        Instant nextFollowUpAt,
        String lastNote,
        Instant trialAt,
        String trialStatus,
        String assignedToEmail,
        UUID learnerId,
        Instant createdAt
) {
}
