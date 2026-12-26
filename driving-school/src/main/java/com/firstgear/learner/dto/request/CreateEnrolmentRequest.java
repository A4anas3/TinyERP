package com.firstgear.learner.dto.request;

import com.firstgear.learner.entity.VehicleType;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.util.UUID;

public record CreateEnrolmentRequest(
        @NotNull UUID learnerId,
        @NotBlank @Size(max = 50) String courseCode,
        @NotNull VehicleType vehicleType,
        @Positive(message = "lessonsCount must be positive for refresher courses") Integer lessonsCount,
        @DecimalMin("0.00") BigDecimal discountAmount
) {
}
