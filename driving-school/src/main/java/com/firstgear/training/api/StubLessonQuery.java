package com.firstgear.training.api;

import org.springframework.context.annotation.Fallback;
import org.springframework.stereotype.Component;

import java.util.Optional;
import java.util.UUID;

/**
 * Fallback LessonQuery implementation used until training/schedule provides its own bean.
 */
@Component
@Fallback
public class StubLessonQuery implements LessonQuery {

    @Override
    public Optional<LessonRef> findLesson(UUID lessonId) {
        return Optional.empty();
    }

    @Override
    public Optional<InstructorRef> currentInstructor() {
        return Optional.empty();
    }

    @Override
    public Optional<PackageRef> findActivePackage(UUID learnerId, String vehicleType) {
        return Optional.empty();
    }
}
