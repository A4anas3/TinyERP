package com.firstgear.learner.dto.request;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record SignFormRequest(
        @NotBlank @Size(max = 120) String signedByName,
        @NotBlank(message = "Signature image (base64 PNG or JPEG) is required")
        @Size(max = 700000, message = "Signature image exceeds maximum allowed size")
        String signatureImageBase64,
        @AssertTrue(message = "Terms must be accepted before signing") boolean accepted
) {
}
