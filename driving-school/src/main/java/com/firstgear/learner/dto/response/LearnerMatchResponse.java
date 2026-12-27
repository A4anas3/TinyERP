package com.firstgear.learner.dto.response;

import java.time.LocalDate;
import java.util.UUID;

public record LearnerMatchResponse(
        UUID id,
        String learnerNo,
        String fullName,
        String phone,
        String email,
        LocalDate dateOfBirth,
        boolean emailMatch
) {}
