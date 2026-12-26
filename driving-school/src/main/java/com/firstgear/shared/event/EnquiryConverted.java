package com.firstgear.shared.event;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record EnquiryConverted(
        UUID enquiryId,
        String enquiryNo,
        UUID learnerId,
        String learnerNo,
        LocalDate enquiryCreatedOn,
        Instant convertedAt
) {
}
