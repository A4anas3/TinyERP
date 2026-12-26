package com.firstgear.training.schedule.dto.response;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * OWNER-only DTO for instructor pay rates.
 */
public record InstructorRateResponse(
        UUID id,
        UUID instructorId,
        String instructorName,
        BigDecimal hourlyRate,
        LocalDate fromDate,
        Instant createdAt
) {
}
