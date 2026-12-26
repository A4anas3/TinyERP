package com.firstgear.shared.event;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record EnquiryCreated(
        UUID enquiryId,
        String enquiryNo,
        LocalDate createdOn,
        String source,
        String vehicleType,
        String courseCode,
        Instant createdAt
) {
}
