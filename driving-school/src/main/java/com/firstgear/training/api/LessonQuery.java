package com.firstgear.training.api;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

/**
 * Frozen contract between training/schedule (WP5) and training/progress (WP6).
 */
public interface LessonQuery {

    Optional<LessonRef> findLesson(UUID lessonId);

    Optional<InstructorRef> currentInstructor();

    Optional<PackageRef> findActivePackage(UUID learnerId, String vehicleType);

    record LessonRef(
            UUID id,
            UUID learnerId,
            UUID instructorId,
            String instructorName,
            String vehicleType,
            String status,
            Instant fromAt,
            Instant toAt
    ) {
    }

    record InstructorRef(
            UUID id,
            String name,
            String email
    ) {
    }

    record PackageRef(
            UUID id,
            UUID enrolmentId,
            UUID learnerId,
            String learnerName,
            String learnerEmail,
            String parentEmail,
            boolean parentCanView,
            String vehicleType,
            boolean includesTheory,
            boolean includesRoadSigns,
            int simulatorSessions
    ) {
    }
}
