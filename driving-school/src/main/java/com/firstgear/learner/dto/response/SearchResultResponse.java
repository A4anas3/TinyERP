package com.firstgear.learner.dto.response;

import java.util.UUID;

public record SearchResultResponse(
        String type,
        UUID id,
        String name,
        String phone,
        String status
) {
}
