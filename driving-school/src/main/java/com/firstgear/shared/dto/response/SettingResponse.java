package com.firstgear.shared.dto.response;

import java.time.Instant;
import java.util.UUID;

public record SettingResponse(
        UUID id,
        String settingKey,
        String settingValue,
        String description,
        Instant updatedAt,
        Long version
) {
}
