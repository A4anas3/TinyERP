package com.firstgear.learner.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record MarkEnquiryLostRequest(
        @NotBlank @Size(max = 500) String lostReason
) {
}
