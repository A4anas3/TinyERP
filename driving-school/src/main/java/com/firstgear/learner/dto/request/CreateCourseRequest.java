package com.firstgear.learner.dto.request;

import com.firstgear.learner.entity.PricingType;
import com.firstgear.learner.entity.VehicleType;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record CreateCourseRequest(
        @NotBlank @Size(max = 50) String code,
        @NotBlank @Size(max = 120) String name,
        @NotNull VehicleType vehicleType,
        @NotNull PricingType pricingType,
        @NotNull @DecimalMin("0.00") BigDecimal price,
        @NotNull @Min(0) Integer drivingLessons,
        @NotNull @Positive Integer lessonMinutes,
        @NotNull @Min(0) Integer simulatorSessions,
        @NotNull Boolean includesTheory,
        @NotNull Boolean includesRoadSigns,
        @NotNull Boolean includesPickup,
        @NotNull Boolean includesLicenceHelp,
        @NotNull Boolean includesTestCar,
        @NotNull @DecimalMin("0.00") BigDecimal licenceServiceAmount,
        @DecimalMin("0.00") BigDecimal extraLessonPrice,
        @NotNull @Min(1) Integer minAge,
        @Size(max = 50) String nextCourseCode,
        @NotNull Boolean active
) {
}
