package com.firstgear.learner.service;

import com.firstgear.learner.dto.request.CreateCourseRequest;
import com.firstgear.learner.dto.request.UpdateCourseRequest;
import com.firstgear.learner.dto.response.CourseResponse;
import com.firstgear.learner.entity.Course;
import com.firstgear.learner.mapper.CourseMapper;
import com.firstgear.learner.repository.CourseRepository;
import com.firstgear.shared.exception.ConflictException;
import com.firstgear.shared.exception.ResourceNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Service
public class CourseService {

    private final CourseRepository courseRepository;
    private final CourseMapper courseMapper;

    public CourseService(CourseRepository courseRepository, CourseMapper courseMapper) {
        this.courseRepository = courseRepository;
        this.courseMapper = courseMapper;
    }

    @Transactional(readOnly = true)
    public List<CourseResponse> listAll(boolean activeOnly) {
        List<Course> courses = activeOnly
                ? courseRepository.findByActiveTrueOrderByCodeAsc()
                : courseRepository.findAllByOrderByActiveDescCodeAsc();
        return courses.stream().map(courseMapper::toResponse).toList();
    }

    @Transactional
    public CourseResponse create(CreateCourseRequest req) {
        String code = req.code().trim().toUpperCase(Locale.ROOT);
        if (courseRepository.existsByCode(code)) {
            throw new ConflictException("COURSE_CODE_EXISTS", "A course with code " + code + " already exists.");
        }
        Course course = Course.builder()
                .code(code)
                .name(req.name().trim())
                .vehicleType(req.vehicleType())
                .pricingType(req.pricingType())
                .price(req.price())
                .drivingLessons(req.drivingLessons())
                .lessonMinutes(req.lessonMinutes())
                .simulatorSessions(req.simulatorSessions())
                .includesTheory(req.includesTheory())
                .includesRoadSigns(req.includesRoadSigns())
                .includesPickup(req.includesPickup())
                .includesLicenceHelp(req.includesLicenceHelp())
                .includesTestCar(req.includesTestCar())
                .licenceServiceAmount(req.licenceServiceAmount())
                .extraLessonPrice(req.extraLessonPrice())
                .minAge(req.minAge())
                .nextCourseCode(req.nextCourseCode() == null || req.nextCourseCode().isBlank()
                        ? null : req.nextCourseCode().trim().toUpperCase(Locale.ROOT))
                .active(req.active())
                .build();
        return courseMapper.toResponse(courseRepository.save(course));
    }

    @Transactional
    public CourseResponse update(UUID id, UpdateCourseRequest req) {
        Course course = courseRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("COURSE_NOT_FOUND", "Course not found."));
        if (!course.getVersion().equals(req.version())) {
            throw new ConflictException("VERSION_CONFLICT", "Course was modified by someone else. Please refresh.");
        }
        course.setName(req.name().trim());
        course.setVehicleType(req.vehicleType());
        course.setPricingType(req.pricingType());
        course.setPrice(req.price());
        course.setDrivingLessons(req.drivingLessons());
        course.setLessonMinutes(req.lessonMinutes());
        course.setSimulatorSessions(req.simulatorSessions());
        course.setIncludesTheory(req.includesTheory());
        course.setIncludesRoadSigns(req.includesRoadSigns());
        course.setIncludesPickup(req.includesPickup());
        course.setIncludesLicenceHelp(req.includesLicenceHelp());
        course.setIncludesTestCar(req.includesTestCar());
        course.setLicenceServiceAmount(req.licenceServiceAmount());
        course.setExtraLessonPrice(req.extraLessonPrice());
        course.setMinAge(req.minAge());
        course.setNextCourseCode(req.nextCourseCode() == null || req.nextCourseCode().isBlank()
                ? null : req.nextCourseCode().trim().toUpperCase(Locale.ROOT));
        course.setActive(req.active());
        return courseMapper.toResponse(courseRepository.saveAndFlush(course));
    }
}
