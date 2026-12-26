package com.firstgear.learner.dto.response;

import com.firstgear.learner.entity.PricingType;
import com.firstgear.learner.entity.VehicleType;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record CourseResponse(
        UUID id,
        String code,
        String name,
        VehicleType vehicleType,
        PricingType pricingType,
        BigDecimal price,
        Integer drivingLessons,
        Integer lessonMinutes,
        Integer simulatorSessions,
        Boolean includesTheory,
        Boolean includesRoadSigns,
        Boolean includesPickup,
        Boolean includesLicenceHelp,
        Boolean includesTestCar,
        BigDecimal licenceServiceAmount,
        BigDecimal extraLessonPrice,
        Integer minAge,
        String nextCourseCode,
        Boolean active,
        Instant updatedAt,
        Long version
) {
}
