package com.firstgear.finance.dto.response;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

public record TeachingEntryResponse(
        UUID id,
        UUID lessonId,
        String lessonNo,
        LocalDate taughtOn,
        Integer minutes,
        BigDecimal hourlyRate,
        BigDecimal amount,
        boolean paid
) {}
