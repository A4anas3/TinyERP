package com.firstgear.shared.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record UpdateSettingRequest(
        @NotNull(message = "settingValue is required")
        @Size(max = 2000, message = "settingValue must be at most 2000 characters")
        String settingValue,

        @NotNull(message = "version is required")
        Long version
) {
}
