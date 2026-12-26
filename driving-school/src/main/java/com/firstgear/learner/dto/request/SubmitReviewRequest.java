package com.firstgear.learner.dto.request;

import com.firstgear.learner.entity.ReviewOfferStatus;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record SubmitReviewRequest(
        @NotNull @Min(1) @Max(5) Integer rating,
        @Size(max = 1500) String comment,
        ReviewOfferStatus offerStatus
) {
}
