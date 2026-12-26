package com.firstgear.training.progress.service;

import com.firstgear.shared.entity.AppRole;
import com.firstgear.shared.exception.BadRequestException;
import com.firstgear.shared.exception.ForbiddenException;
import com.firstgear.shared.security.CurrentUser;
import com.firstgear.shared.util.BusinessTime;
import com.firstgear.training.api.LessonQuery;
import com.firstgear.training.progress.entity.ProgressPackageCopy;
import com.firstgear.training.progress.entity.ProgressVehicleType;
import com.firstgear.training.progress.repository.ProgressPackageCopyRepository;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Component
public class ProgressSupport {

    public static final int MAX_PAGE_SIZE = 100;
    private static final DateTimeFormatter IST_FORMATTER =
            DateTimeFormatter.ofPattern("EEE d MMM, h:mm a", Locale.ENGLISH).withZone(BusinessTime.ZONE_ID);

    private final LessonQuery lessonQuery;
    private final ProgressPackageCopyRepository packageCopyRepository;

    public ProgressSupport(LessonQuery lessonQuery, ProgressPackageCopyRepository packageCopyRepository) {
        this.lessonQuery = lessonQuery;
        this.packageCopyRepository = packageCopyRepository;
    }

    public static String normalizeEmail(String email) {
        if (email == null || email.isBlank()) {
            return null;
        }
        return email.trim().toLowerCase(Locale.ROOT);
    }

    public static String escapeLike(String raw) {
        return raw.replace("\\", "\\\\")
                .replace("%", "\\%")
                .replace("_", "\\_");
    }

    static <T> Specification<T> textSearch(String q, String... fields) {
        if (q == null || q.isBlank()) {
            return (root, query, cb) -> null;
        }
        String pattern = "%" + escapeLike(q.strip().toLowerCase(Locale.ROOT)) + "%";
        return (root, query, cb) -> cb.or(Arrays.stream(fields)
                .map(field -> cb.like(cb.lower(root.get(field)), pattern, '\\'))
                .toArray(Predicate[]::new));
    }

    public static String formatIst(Instant instant) {
        return instant == null ? "" : IST_FORMATTER.format(instant);
    }

    public static ProgressVehicleType parseVehicleType(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new BadRequestException("INVALID_VEHICLE_TYPE", "Vehicle type is required (CAR or SCOOTER).");
        }
        try {
            return ProgressVehicleType.valueOf(raw.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw new BadRequestException("INVALID_VEHICLE_TYPE", "Vehicle type must be CAR or SCOOTER.");
        }
    }

    public static Pageable sanitizePageable(Pageable pageable, Set<String> allowedSortFields, Sort defaultSort) {
        int page = Math.max(0, pageable.getPageNumber());
        int size = pageable.getPageSize() <= 0 ? 20 : Math.min(pageable.getPageSize(), MAX_PAGE_SIZE);
        Sort sort = pageable.getSort();
        if (sort == null || sort.isUnsorted()) {
            return PageRequest.of(page, size, defaultSort);
        }
        for (Sort.Order order : sort) {
            if (!allowedSortFields.contains(order.getProperty())) {
                throw new BadRequestException("INVALID_SORT", "Sort field is not allowed: " + order.getProperty());
            }
        }
        return PageRequest.of(page, size, sort);
    }

    public LessonQuery.InstructorRef requireCurrentInstructor() {
        return lessonQuery.currentInstructor()
                .orElseThrow(() -> new ForbiddenException(
                        "INSTRUCTOR_NOT_FOUND",
                        "No active instructor profile matches this login."
                ));
    }

    public List<LessonQuery.PackageRef> findLearnerPackagesByEmail(String email) {
        String normalized = normalizeEmail(email);
        if (normalized == null) {
            return List.of();
        }
        return packageCopyRepository.findByLearnerEmail(normalized).stream()
                .map(ProgressSupport::toRef)
                .toList();
    }

    public UUID requireCurrentLearnerId(CurrentUser user) {
        if (!user.hasRole(AppRole.LEARNER)) {
            throw new ForbiddenException("FORBIDDEN", "Only learners can access this endpoint.");
        }
        List<LessonQuery.PackageRef> packages = findLearnerPackagesByEmail(user.email());
        if (packages.isEmpty()) {
            throw new ForbiddenException("LEARNER_NOT_FOUND", "No learner enrolment matches this login.");
        }
        return packages.get(0).learnerId();
    }

    public List<LessonQuery.PackageRef> findPackagesByParentEmail(String email) {
        String normalized = normalizeEmail(email);
        if (normalized == null) {
            return List.of();
        }
        return packageCopyRepository.findByParentEmail(normalized).stream()
                .map(ProgressSupport::toRef)
                .toList();
    }

    public void requireParentAccess(CurrentUser user, UUID learnerId) {
        if (!user.hasRole(AppRole.PARENT)) {
            throw new ForbiddenException("FORBIDDEN", "Only parents can access this endpoint.");
        }
        List<LessonQuery.PackageRef> children = findPackagesByParentEmail(user.email()).stream()
                .filter(p -> p.learnerId().equals(learnerId))
                .toList();
        if (children.isEmpty()) {
            throw new ForbiddenException("FORBIDDEN", "You do not have access to this learner's progress.");
        }
        boolean allowed = children.stream().anyMatch(LessonQuery.PackageRef::parentCanView);
        if (!allowed) {
            throw new ForbiddenException("PARENT_VIEW_DISABLED", "The learner has not allowed parent access.");
        }
    }

    public Optional<LessonQuery.PackageRef> findActivePackage(UUID learnerId, ProgressVehicleType vehicleType) {
        Optional<LessonQuery.PackageRef> fromSchedule = lessonQuery.findActivePackage(learnerId, vehicleType.name());
        if (fromSchedule.isPresent()) {
            return fromSchedule;
        }
        return packageCopyRepository.findEligibleByLearnerAndVehicle(learnerId, vehicleType).stream()
                .findFirst()
                .map(ProgressSupport::toRef);
    }

    public Optional<String> resolveLearnerName(UUID learnerId, ProgressVehicleType vehicleType) {
        Optional<LessonQuery.PackageRef> pkg = findActivePackage(learnerId, vehicleType);
        if (pkg.isPresent()) {
            return Optional.of(pkg.get().learnerName());
        }
        return packageCopyRepository.findByLearnerId(learnerId).stream()
                .map(ProgressPackageCopy::getLearnerName)
                .findFirst();
    }

    public Optional<LessonQuery.LessonRef> findLesson(UUID lessonId) {
        return lessonQuery.findLesson(lessonId);
    }

    public static LessonQuery.PackageRef toRef(ProgressPackageCopy copy) {
        return new LessonQuery.PackageRef(
                copy.getEnrolmentId(),
                copy.getEnrolmentId(),
                copy.getLearnerId(),
                copy.getLearnerName(),
                copy.getLearnerEmail(),
                copy.getParentEmail(),
                copy.isParentCanView(),
                copy.getVehicleType().name(),
                copy.isIncludesTheory(),
                copy.isIncludesRoadSigns(),
                copy.getSimulatorSessions()
        );
    }
}
