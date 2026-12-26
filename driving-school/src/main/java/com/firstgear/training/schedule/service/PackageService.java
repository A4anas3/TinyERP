package com.firstgear.training.schedule.service;

import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.shared.event.EnrolmentActivated;
import com.firstgear.shared.event.EnrolmentCancelled;
import com.firstgear.shared.event.LearnerContactChanged;
import com.firstgear.shared.event.LearnerLicenceChanged;
import com.firstgear.shared.exception.ConflictException;
import com.firstgear.shared.exception.ForbiddenException;
import com.firstgear.shared.exception.ResourceNotFoundException;
import com.firstgear.shared.security.CurrentUser;
import com.firstgear.shared.security.CurrentUserProvider;
import com.firstgear.training.schedule.dto.request.CreatePackageRequest;
import com.firstgear.training.schedule.dto.request.UpdatePreferencesRequest;
import com.firstgear.training.schedule.dto.response.MyPackageResponse;
import com.firstgear.training.schedule.dto.response.PackageDetailResponse;
import com.firstgear.training.schedule.dto.response.PackageSummaryResponse;
import com.firstgear.training.schedule.entity.CallTask;
import com.firstgear.training.schedule.entity.CallTaskClosedReason;
import com.firstgear.training.schedule.entity.CallTaskStatus;
import com.firstgear.training.schedule.entity.Lesson;
import com.firstgear.training.schedule.entity.LessonChangeAction;
import com.firstgear.training.schedule.entity.LessonChangeLog;
import com.firstgear.training.schedule.entity.LessonKind;
import com.firstgear.training.schedule.entity.LessonPackage;
import com.firstgear.training.schedule.entity.LessonStatus;
import com.firstgear.training.schedule.entity.PackageStatus;
import com.firstgear.training.schedule.entity.TrainingVehicleType;
import com.firstgear.training.schedule.mapper.TrainingMapper;
import com.firstgear.training.schedule.repository.CallTaskRepository;
import com.firstgear.training.schedule.repository.InstructorRepository;
import com.firstgear.training.schedule.repository.LessonChangeLogRepository;
import com.firstgear.training.schedule.repository.LessonPackageRepository;
import com.firstgear.training.schedule.repository.LessonRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class PackageService {

    private static final Set<String> ALLOWED_SORT_FIELDS = Set.of("activatedAt", "learnerName", "status", "lastLessonOn");

    private final LessonPackageRepository packageRepository;
    private final LessonRepository lessonRepository;
    private final LessonChangeLogRepository changeLogRepository;
    private final CallTaskRepository callTaskRepository;
    private final InstructorRepository instructorRepository;
    private final TrainingMapper mapper;
    private final TrainingNotifier notifier;
    private final TrainingSettings settings;
    private final CurrentUserProvider currentUserProvider;

    @Transactional
    public void onEnrolmentActivated(EnrolmentActivated event) {
        if (event.enrolmentId() == null || packageRepository.existsByEnrolmentId(event.enrolmentId())) {
            return; // Rule 11: idempotent
        }
        TrainingVehicleType type = parseVehicleType(event.vehicleType());
        int lessonMinutes = event.lessonMinutes() > 0 ? event.lessonMinutes() : settings.defaultLessonMinutes(type);
        boolean hasDl = event.courseCode() != null && event.courseCode().toUpperCase(Locale.ROOT).contains("REFRESHER");

        LessonPackage pkg = LessonPackage.builder()
                .enrolmentId(event.enrolmentId())
                .enrolmentNo(event.enrolmentNo())
                .learnerId(event.learnerId())
                .learnerName(event.learnerName())
                .learnerPhone(event.learnerPhone() == null ? "" : event.learnerPhone())
                .learnerEmail(normalizeEmail(event.learnerEmail()))
                .parentEmail(normalizeEmail(event.parentEmail()))
                .parentCanView(event.parentCanView())
                .courseCode(event.courseCode())
                .courseName(event.courseName())
                .vehicleType(type)
                .lessonMinutes(lessonMinutes)
                .lessonsTotal(Math.max(0, event.lessonsCount()))
                .lessonsUsed(0)
                .lessonsBooked(0)
                .lateCancelCount(0)
                .noShowCount(0)
                .simulatorSessions(Math.max(0, event.simulatorSessions()))
                .includesTheory(event.includesTheory())
                .includesRoadSigns(event.includesRoadSigns())
                .includesTestCar(event.includesTestCar())
                .extraLessonPrice(event.extraLessonPrice())
                .pickupRequired(event.pickupRequired())
                .pickupAddress(event.pickupAddress())
                .pickupArea(event.pickupArea())
                .pickupLat(event.pickupLat())
                .pickupLng(event.pickupLng())
                .wantsWomanInstructor(event.wantsWomanInstructor())
                .preferredDays(toArray(event.preferredDays()))
                .preferredTimeFrom(event.preferredTimeFrom())
                .preferredTimeTo(event.preferredTimeTo())
                .hasLearnerLicence(event.hasLearnerLicence() || (event.llNumber() != null && !event.llNumber().isBlank()))
                .llNumber(event.llNumber())
                .llExpiresOn(event.llExpiresOn())
                .hasDrivingLicence(hasDl)
                .status(PackageStatus.ACTIVE)
                .activatedAt(event.activatedAt() != null ? event.activatedAt() : Instant.now())
                .build();
        packageRepository.save(pkg);
    }

    @Transactional
    public PackageDetailResponse createManual(CreatePackageRequest req) {
        if (packageRepository.existsByEnrolmentId(req.enrolmentId())) {
            throw new ConflictException("PACKAGE_EXISTS", "A lesson package already exists for this enrolment.");
        }
        boolean hasDl = req.hasDrivingLicence()
                || (req.courseCode() != null && req.courseCode().toUpperCase(Locale.ROOT).contains("REFRESHER"));
        LessonPackage pkg = LessonPackage.builder()
                .enrolmentId(req.enrolmentId())
                .enrolmentNo(req.enrolmentNo())
                .learnerId(req.learnerId())
                .learnerName(req.learnerName().trim())
                .learnerPhone(req.learnerPhone().trim())
                .learnerEmail(normalizeEmail(req.learnerEmail()))
                .parentName(req.parentName())
                .parentPhone(req.parentPhone())
                .parentEmail(normalizeEmail(req.parentEmail()))
                .parentCanView(req.parentCanView())
                .courseCode(req.courseCode().trim())
                .courseName(req.courseName().trim())
                .vehicleType(req.vehicleType())
                .lessonMinutes(req.lessonMinutes())
                .lessonsTotal(req.lessonsTotal())
                .lessonsUsed(0)
                .lessonsBooked(0)
                .simulatorSessions(req.simulatorSessions())
                .includesTheory(req.includesTheory())
                .includesRoadSigns(req.includesRoadSigns())
                .includesTestCar(req.includesTestCar())
                .extraLessonPrice(req.extraLessonPrice())
                .pickupRequired(req.pickupRequired())
                .pickupAddress(req.pickupAddress())
                .pickupArea(req.pickupArea())
                .pickupLat(req.pickupLat())
                .pickupLng(req.pickupLng())
                .wantsWomanInstructor(req.wantsWomanInstructor())
                .preferredDays(toArray(req.preferredDays()))
                .preferredTimeFrom(req.preferredTimeFrom())
                .preferredTimeTo(req.preferredTimeTo())
                .hasLearnerLicence(req.hasLearnerLicence())
                .llNumber(req.llNumber())
                .llExpiresOn(req.llExpiresOn())
                .hasDrivingLicence(hasDl)
                .status(PackageStatus.ACTIVE)
                .activatedAt(req.activatedAt() != null ? req.activatedAt() : Instant.now())
                .build();
        return mapper.toPackageDetail(packageRepository.saveAndFlush(pkg));
    }

    /**
     * Rule 17: cancels all future open lessons without charge, closes their call tasks, sets package CANCELLED.
     */
    @Transactional
    public void onEnrolmentCancelled(EnrolmentCancelled event) {
        if (event.enrolmentId() == null) {
            return;
        }
        LessonPackage pkg = packageRepository.findByEnrolmentId(event.enrolmentId()).orElse(null);
        if (pkg == null) {
            return;
        }
        pkg = packageRepository.findByIdForUpdate(pkg.getId()).orElse(pkg);
        Instant now = event.cancelledAt() != null ? event.cancelledAt() : Instant.now();

        List<Lesson> futureLessons = lessonRepository.findFutureOpenLessonsForPackage(pkg.getId(), now);
        for (Lesson lesson : futureLessons) {
            String oldStatus = lesson.getStatus().name();
            lesson.setStatus(LessonStatus.CANCELLED);
            lesson.setCancelledAt(now);
            lesson.setCancelledBy(com.firstgear.training.schedule.entity.CancelledBy.SCHOOL);
            lesson.setCancelReason(event.cancelReason() != null ? event.cancelReason() : "Enrolment cancelled");
            lesson.setClosedAt(now);
            lessonRepository.save(lesson);

            if (lesson.getKind() == LessonKind.PACKAGE && pkg.getLessonsBooked() > 0) {
                pkg.setLessonsBooked(pkg.getLessonsBooked() - 1);
            }
            changeLogRepository.save(LessonChangeLog.builder()
                    .lessonId(lesson.getId())
                    .lessonNo(lesson.getLessonNo())
                    .action(LessonChangeAction.CANCELLED)
                    .oldValue(oldStatus)
                    .newValue(LessonStatus.CANCELLED.name())
                    .reason(lesson.getCancelReason())
                    .sourceRef("ENROLMENT_CANCELLED:" + event.enrolmentId())
                    .doneAt(now)
                    .build());

            closeOpenCallTaskForLesson(lesson.getId(), CallTaskClosedReason.LESSON_CANCELLED, now, null);

            if (lesson.getInstructorEmail() != null) {
                notifier.notifyInstructor(
                        lesson.getInstructorName(), lesson.getInstructorPhone(), lesson.getInstructorEmail(),
                        "LESSON_CANCELLED", "Lesson cancelled",
                        "Lesson " + lesson.getLessonNo() + " on " + notifier.formatIst(lesson.getFromAt())
                                + " was cancelled (enrolment cancelled).",
                        "LESSON", lesson.getId(), "LESSON_CANCELLED:" + lesson.getId() + ":INS", false
                );
            }
        }
        pkg.setStatus(PackageStatus.CANCELLED);
        packageRepository.save(pkg);
    }

    /**
     * Rules 14 and 15: updates contact copies on packages, future open lessons, and open call tasks.
     * Never modifies closed lessons.
     */
    @Transactional
    public void onLearnerContactChanged(LearnerContactChanged event) {
        if (event.learnerId() == null) {
            return;
        }
        List<LessonPackage> packages = packageRepository.findByLearnerIdForUpdate(event.learnerId());
        if (packages.isEmpty()) {
            return;
        }
        boolean pickupChanged = false;
        boolean womanChanged = false;
        int affectedFutureLessons = 0;
        Instant now = event.changedAt() != null ? event.changedAt() : Instant.now();

        for (LessonPackage pkg : packages) {
            if (pkg.isPickupRequired() != event.pickupRequired()) {
                pickupChanged = true;
            }
            if (pkg.isWantsWomanInstructor() != event.wantsWomanInstructor()) {
                womanChanged = true;
            }
            pkg.setLearnerName(event.fullName());
            pkg.setLearnerPhone(event.phone() == null ? "" : event.phone());
            pkg.setLearnerEmail(normalizeEmail(event.email()));
            pkg.setParentName(event.parentName());
            pkg.setParentPhone(event.parentPhone());
            pkg.setParentEmail(normalizeEmail(event.parentEmail()));
            pkg.setParentCanView(event.parentCanView());
            pkg.setPickupRequired(event.pickupRequired());
            pkg.setPickupAddress(event.pickupAddress());
            pkg.setPickupArea(event.pickupArea());
            pkg.setPickupLat(event.pickupLat());
            pkg.setPickupLng(event.pickupLng());
            pkg.setWantsWomanInstructor(event.wantsWomanInstructor());
            packageRepository.save(pkg);

            List<Lesson> future = lessonRepository.findFutureOpenLessonsForPackage(pkg.getId(), now);
            affectedFutureLessons += future.size();
            for (Lesson l : future) {
                l.setLearnerName(event.fullName());
                l.setLearnerPhone(event.phone());
                l.setLearnerEmail(normalizeEmail(event.email()));
                lessonRepository.save(l);
            }
        }

        // Update open call tasks (rule 14 & C16)
        List<CallTask> openTasks = callTaskRepository.findOpenByLearnerId(event.learnerId());
        for (CallTask task : openTasks) {
            task.setContactName(event.fullName());
            task.setContactPhone(event.phone() == null ? "" : event.phone());
            if (event.parentCanView()) {
                task.setOtherContactName(event.parentName());
                task.setOtherContactPhone(event.parentPhone());
            } else {
                task.setOtherContactName(null);
                task.setOtherContactPhone(null);
            }
            if (task.isWrongNumber()) {
                task.setWrongNumber(false);
                task.setStatus(CallTaskStatus.PENDING);
                task.setNextCallAt(settings.clampToCallingHours(now, task.getPriority() == 1));
            }
            callTaskRepository.save(task);
        }

        // Rule 15: warn staff if pickup or woman instructor preference changed with booked lessons
        if ((pickupChanged || womanChanged) && affectedFutureLessons > 0) {
            notifier.notifyStaff(
                    "LEARNER_PREF_CHANGED",
                    "Learner preference changed",
                    event.fullName() + " updated pick-up / woman-instructor preference. "
                            + affectedFutureLessons + " booked lesson(s) may need review.",
                    "LEARNER",
                    event.learnerId(),
                    "PREF_CHANGED:" + event.learnerId() + ":" + now.getEpochSecond(),
                    false
            );
        }
    }

    /**
     * Rule 16: updates learner licence copies on packages with matching vehicle type.
     */
    @Transactional
    public void onLearnerLicenceChanged(LearnerLicenceChanged event) {
        if (event.learnerId() == null || event.vehicleType() == null) {
            return;
        }
        TrainingVehicleType type = parseVehicleType(event.vehicleType());
        List<LessonPackage> packages = packageRepository.findByLearnerIdForUpdate(event.learnerId());
        for (LessonPackage pkg : packages) {
            if (pkg.getVehicleType() == type) {
                boolean hasLl = event.llNumber() != null && !event.llNumber().isBlank();
                pkg.setHasLearnerLicence(hasLl || pkg.isHasLearnerLicence());
                pkg.setLlNumber(event.llNumber());
                pkg.setLlExpiresOn(event.llExpiresOn());
                if (event.dlNumber() != null && !event.dlNumber().isBlank()) {
                    pkg.setHasDrivingLicence(true);
                }
                packageRepository.save(pkg);
            }
        }
    }

    @Transactional(readOnly = true)
    public PageResponse<PackageSummaryResponse> list(UUID learnerId, PackageStatus status, boolean withoutBooking, Pageable pageable) {
        Pageable sanitized = SortSupport.sanitize(pageable, ALLOWED_SORT_FIELDS, Sort.by("activatedAt").descending());
        Page<PackageSummaryResponse> page = packageRepository
                .search(learnerId != null, learnerId, status != null, status, withoutBooking, sanitized)
                .map(mapper::toPackageSummary);
        return PageResponse.from(page);
    }

    @Transactional(readOnly = true)
    public PackageDetailResponse get(UUID id) {
        return mapper.toPackageDetail(packageRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("PACKAGE_NOT_FOUND", "Lesson package not found.")));
    }

    @Transactional(readOnly = true)
    public List<MyPackageResponse> listMyPackages() {
        CurrentUser user = currentUserProvider.require();
        if (user.email() == null || user.email().isBlank()) {
            throw new ForbiddenException("LEARNER_NOT_FOUND", "No email on authenticated token.");
        }
        List<LessonPackage> packages = packageRepository.findByLearnerEmailIgnoreCase(user.email());
        if (packages.isEmpty()) {
            throw new ForbiddenException("LEARNER_NOT_FOUND", "No learner package matches your login.");
        }
        return packages.stream().map(mapper::toMyPackage).toList();
    }

    @Transactional
    public PackageDetailResponse updatePreferences(UUID id, UpdatePreferencesRequest req) {
        LessonPackage pkg = packageRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new ResourceNotFoundException("PACKAGE_NOT_FOUND", "Lesson package not found."));
        return applyPreferences(pkg, req);
    }

    @Transactional
    public MyPackageResponse updateMyPreferences(UUID id, UpdatePreferencesRequest req) {
        CurrentUser user = currentUserProvider.require();
        LessonPackage pkg = packageRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new ResourceNotFoundException("PACKAGE_NOT_FOUND", "Lesson package not found."));
        if (user.email() == null || pkg.getLearnerEmail() == null || !pkg.getLearnerEmail().equalsIgnoreCase(user.email())) {
            throw new ForbiddenException("FORBIDDEN", "You can only update your own package preferences.");
        }
        applyPreferences(pkg, req);
        return mapper.toMyPackage(pkg);
    }

    private PackageDetailResponse applyPreferences(LessonPackage pkg, UpdatePreferencesRequest req) {
        if (!pkg.getVersion().equals(req.version())) {
            throw new ConflictException("VERSION_CONFLICT", "Package was updated by someone else. Refresh and retry.");
        }
        pkg.setPreferredDays(toArray(req.preferredDays()));
        pkg.setPreferredTimeFrom(req.preferredTimeFrom());
        pkg.setPreferredTimeTo(req.preferredTimeTo());
        return mapper.toPackageDetail(packageRepository.saveAndFlush(pkg));
    }

    /**
     * Rule 58: refreshes usual instructor and usual vehicle based on completed lessons in this package.
     * Ties broken by most recent lesson.
     */
    @Transactional
    public void refreshUsualAssignments(LessonPackage pkg) {
        List<Lesson> completed = lessonRepository.findCompletedForPackage(pkg.getId());
        if (completed.isEmpty()) {
            return;
        }
        java.util.Map<UUID, Integer> instrCounts = new java.util.LinkedHashMap<>();
        java.util.Map<UUID, String> instrNames = new java.util.HashMap<>();
        java.util.Map<UUID, Integer> vehCounts = new java.util.LinkedHashMap<>();
        java.util.Map<UUID, String> vehCodes = new java.util.HashMap<>();

        // completed is ordered by closedAt DESC so LinkedHashMap preserves latest-first for tie-breaking!
        for (Lesson l : completed) {
            if (l.getInstructorId() != null) {
                instrCounts.merge(l.getInstructorId(), 1, Integer::sum);
                instrNames.putIfAbsent(l.getInstructorId(), l.getInstructorName());
            }
            if (l.getVehicleId() != null) {
                vehCounts.merge(l.getVehicleId(), 1, Integer::sum);
                vehCodes.putIfAbsent(l.getVehicleId(), l.getVehicleCode());
            }
        }
        instrCounts.entrySet().stream()
                .max(java.util.Map.Entry.comparingByValue())
                .ifPresent(e -> {
                    pkg.setUsualInstructorId(e.getKey());
                    pkg.setUsualInstructorName(instrNames.get(e.getKey()));
                });
        vehCounts.entrySet().stream()
                .max(java.util.Map.Entry.comparingByValue())
                .ifPresent(e -> {
                    pkg.setUsualVehicleId(e.getKey());
                    pkg.setUsualVehicleCode(vehCodes.get(e.getKey()));
                });
    }

    /**
     * Rule 18: nightly job marks ACTIVE packages with all lessons used and none booked as COMPLETED.
     */
    @Transactional
    public int closeFinishedPackages() {
        List<LessonPackage> finished = packageRepository.findFinishedActivePackages();
        for (LessonPackage pkg : finished) {
            pkg.setStatus(PackageStatus.COMPLETED);
            packageRepository.save(pkg);
        }
        return finished.size();
    }

    public void closeOpenCallTaskForLesson(UUID lessonId, CallTaskClosedReason reason, Instant now, String byEmail) {
        callTaskRepository.findOpenByLessonIdForUpdate(lessonId).ifPresent(task -> {
            task.setStatus(CallTaskStatus.CLOSED);
            task.setClosedAt(now);
            task.setClosedByEmail(byEmail);
            task.setClosedReason(reason);
            task.setClaimedByEmail(null);
            task.setClaimedUntil(null);
            task.setNextCallAt(null);
            callTaskRepository.save(task);
        });
    }

    public static TrainingVehicleType parseVehicleType(String raw) {
        if (raw == null) {
            return TrainingVehicleType.CAR;
        }
        return "SCOOTER".equalsIgnoreCase(raw.trim()) || "TWO_WHEELER".equalsIgnoreCase(raw.trim())
                ? TrainingVehicleType.SCOOTER
                : TrainingVehicleType.CAR;
    }

    private static String normalizeEmail(String email) {
        return (email == null || email.isBlank()) ? null : email.trim().toLowerCase(Locale.ROOT);
    }

    private static String[] toArray(List<String> list) {
        if (list == null || list.isEmpty()) {
            return null;
        }
        return list.stream()
                .filter(s -> s != null && !s.isBlank())
                .map(s -> s.trim().toUpperCase(Locale.ROOT))
                .toArray(String[]::new);
    }
}
