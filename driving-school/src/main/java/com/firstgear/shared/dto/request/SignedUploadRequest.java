package com.firstgear.shared.dto.request;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

public record SignedUploadRequest(
        @NotBlank(message = "category is required")
        @Size(max = 64)
        String category,

        @NotBlank(message = "fileName is required")
        @Size(max = 255)
        String fileName,

        @NotBlank(message = "mimeType is required")
        String mimeType,

        @NotNull(message = "sizeBytes is required")
        @Positive(message = "sizeBytes must be positive")
        @Max(value = 10485760, message = "File size must not exceed 10 MB")
        Long sizeBytes
) {
}
