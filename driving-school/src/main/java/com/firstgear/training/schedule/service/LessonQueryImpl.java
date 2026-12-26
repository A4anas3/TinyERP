package com.firstgear.training.schedule.service;

import com.firstgear.shared.security.CurrentUserProvider;
import com.firstgear.training.api.LessonQuery;
import com.firstgear.training.schedule.entity.Instructor;
import com.firstgear.training.schedule.entity.LessonPackage;
import com.firstgear.training.schedule.entity.TrainingVehicleType;
import com.firstgear.training.schedule.repository.InstructorRepository;
import com.firstgear.training.schedule.repository.LessonPackageRepository;
import com.firstgear.training.schedule.repository.LessonRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;

/**
 * Real implementation of the frozen {@link LessonQuery} contract.
 * Includes {@link #findPackagesByLearnerEmail} and {@link #findPackagesByParentEmail} ready to expose
 * when the coordinator adds them to {@code LessonQuery}.
 */
@Service
@RequiredArgsConstructor
public class LessonQueryImpl implements LessonQuery {

    private final LessonRepository lessonRepository;
    private final InstructorRepository instructorRepository;
    private final LessonPackageRepository packageRepository;
    private final CurrentUserProvider currentUserProvider;

    @Override
    @Transactional(readOnly = true)
    public Optional<LessonRef> findLesson(UUID lessonId) {
        if (lessonId == null) {
            return Optional.empty();
        }
        return lessonRepository.findById(lessonId)
                .map(l -> new LessonRef(
                        l.getId(),
                        l.getLearnerId(),
                        l.getInstructorId(),
                        l.getInstructorName(),
                        l.getVehicleType().name(),
                        l.getStatus().name(),
                        l.getFromAt(),
                        l.getToAt()
                ));
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<InstructorRef> currentInstructor() {
        String email = currentUserProvider.currentEmailOrNull();
        if (email == null || email.isBlank()) {
            return Optional.empty();
        }
        return instructorRepository.findByEmailIgnoreCase(email)
                .filter(Instructor::isActive)
                .map(i -> new InstructorRef(i.getId(), i.getFullName(), i.getEmail()));
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<PackageRef> findActivePackage(UUID learnerId, String vehicleType) {
        if (learnerId == null || vehicleType == null) {
            return Optional.empty();
        }
        TrainingVehicleType type = PackageService.parseVehicleType(vehicleType);
        return packageRepository.findActiveOrCompletedByLearnerAndType(learnerId, type).stream()
                .findFirst()
                .map(LessonQueryImpl::toPackageRef);
    }

    @Transactional(readOnly = true)
    public List<PackageRef> findPackagesByLearnerEmail(String email) {
        if (email == null || email.isBlank()) {
            return List.of();
        }
        return packageRepository.findByLearnerEmailIgnoreCase(email.trim().toLowerCase(Locale.ROOT)).stream()
                .map(LessonQueryImpl::toPackageRef)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<PackageRef> findPackagesByParentEmail(String email) {
        if (email == null || email.isBlank()) {
            return List.of();
        }
        return packageRepository.findByParentEmailIgnoreCase(email.trim().toLowerCase(Locale.ROOT)).stream()
                .map(LessonQueryImpl::toPackageRef)
                .toList();
    }

    private static PackageRef toPackageRef(LessonPackage p) {
        return new PackageRef(
                p.getId(),
                p.getEnrolmentId(),
                p.getLearnerId(),
                p.getLearnerName(),
                p.getLearnerEmail(),
                p.getParentEmail(),
                p.isParentCanView(),
                p.getVehicleType().name(),
                p.isIncludesTheory(),
                p.isIncludesRoadSigns(),
                p.getSimulatorSessions()
        );
    }
}
