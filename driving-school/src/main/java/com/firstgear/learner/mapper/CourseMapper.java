package com.firstgear.learner.mapper;

import com.firstgear.learner.dto.response.CourseResponse;
import com.firstgear.learner.entity.Course;
import org.springframework.stereotype.Component;

@Component
public class CourseMapper {
    public CourseResponse toResponse(Course c) {
        return new CourseResponse(
                c.getId(),
                c.getCode(),
                c.getName(),
                c.getVehicleType(),
                c.getPricingType(),
                c.getPrice(),
                c.getDrivingLessons(),
                c.getLessonMinutes(),
                c.getSimulatorSessions(),
                c.getIncludesTheory(),
                c.getIncludesRoadSigns(),
                c.getIncludesPickup(),
                c.getIncludesLicenceHelp(),
                c.getIncludesTestCar(),
                c.getLicenceServiceAmount(),
                c.getExtraLessonPrice(),
                c.getMinAge(),
                c.getNextCourseCode(),
                c.getActive(),
                c.getUpdatedAt(),
                c.getVersion()
        );
    }
}
