package com.firstgear.training.schedule.service;

import com.firstgear.shared.event.LessonStarted;
import com.firstgear.shared.event.TrialUpdated;
import com.firstgear.shared.exception.BadRequestException;
import com.firstgear.shared.exception.ConflictException;
import com.firstgear.shared.exception.ForbiddenException;
import com.firstgear.shared.exception.ResourceNotFoundException;
import com.firstgear.shared.security.CurrentUser;
import com.firstgear.shared.security.CurrentUserProvider;
import com.firstgear.training.schedule.dto.request.CloseLessonRequest;
import com.firstgear.training.schedule.dto.request.NoShowRequest;
import com.firstgear.training.schedule.dto.request.StartLessonRequest;
import com.firstgear.training.schedule.dto.response.LessonSummaryResponse;
import com.firstgear.training.schedule.entity.CancelledBy;
import com.firstgear.training.schedule.entity.CallTask;
import com.firstgear.training.schedule.entity.CallTaskClosedReason;
import com.firstgear.training.schedule.entity.CallTaskStatus;
import com.firstgear.training.schedule.entity.CallTaskType;
import com.firstgear.training.schedule.entity.Instructor;
import com.firstgear.training.schedule.entity.Lesson;
import com.firstgear.training.schedule.entity.LessonChangeAction;
import com.firstgear.training.schedule.entity.LessonChangeLog;
import com.firstgear.training.schedule.entity.LessonKind;
import com.firstgear.training.schedule.entity.LessonPackage;
import com.firstgear.training.schedule.entity.LessonStatus;
import com.firstgear.training.schedule.mapper.TrainingMapper;
import com.firstgear.training.schedule.repository.CallTaskRepository;
import com.firstgear.training.schedule.repository.LessonChangeLogRepository;
import com.firstgear.training.schedule.repository.LessonPackageRepository;
import com.firstgear.training.schedule.repository.LessonRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

/**
 * Handles day-of-lesson actions: start, close (completed or stopped), and no-show (rules 51-58).
 */
@Service
@RequiredArgsConstructor
public class LessonDayService {

    private final LessonRepository lessonRepository;
    private final LessonPackageRepository packageRepository;
    private final LessonChangeLogRepository changeLogRepository;
    private final CallTaskRepository callTaskRepository;
    private final InstructorService instructorService;
    private final PackageService packageService;
    private final BookingTx bookingTx;
    private final TrainingSettings settings;
    private final TrainingMapper mapper;
    private final CurrentUserProvider currentUserProvider;
    private final ApplicationEventPublisher eventPublisher;

    @Transactional
    public LessonSummaryResponse start(UUID lessonId, StartLessonRequest req) {
        CurrentUser user = currentUserProvider.require();
        Lesson lesson = lessonRepository.findByIdForUpdate(lessonId)
                .orElseThrow(() -> new ResourceNotFoundException("LESSON_NOT_FOUND", "Lesson not found."));
        verifyOwnership(user, lesson);

        if (lesson.getStatus() == LessonStatus.IN_PROGRESS) {
            throw new ConflictException("LESSON_ALREADY_STARTED", "This lesson has already started.");
        }
        if (lesson.getStatus() != LessonStatus.BOOKED) {
            throw new ConflictException("LESSON_NOT_BOOKED", "Only a booked lesson can be started.");
        }
        Instant now = Instant.now();
        if (now.isBefore(lesson.getBusyFromAt().minus(Duration.ofMinutes(60)))) {
            throw new ConflictException("TOO_EARLY", "A lesson can be started up to 60 minutes before its busy start time.");
        }

        lesson.setStatus(LessonStatus.IN_PROGRESS);
        lesson.setStartedAt(now);
        if (req != null && req.startKm() != null) {
            lesson.setStartKm(req.startKm());
        }
        lesson = lessonRepository.saveAndFlush(lesson);

        changeLogRepository.save(LessonChangeLog.builder()
                .lessonId(lesson.getId())
                .lessonNo(lesson.getLessonNo())
                .action(LessonChangeAction.STARTED)
                .newValue(req != null && req.startKm() != null ? "startKm=" + req.startKm() : null)
                .doneByEmail(user.email())
                .doneAt(now)
                .build());

        bookingTx.closeOpenCallTask(lesson.getId(), CallTaskClosedReason.LESSON_STARTED, now, user.email());

        // Rule: LessonStarted.fromAt is earlier of now and busyFromAt so fines on the way to pickup match
        Instant usageFrom = now.isBefore(lesson.getBusyFromAt()) ? now : lesson.getBusyFromAt();
        eventPublisher.publishEvent(new LessonStarted(
                lesson.getId(),
                lesson.getLessonNo(),
                lesson.purpose(),
                lesson.getVehicleId(),
                lesson.getVehicleCode(),
                lesson.getRegistrationNo(),
                lesson.getInstructorId(),
                lesson.getInstructorName(),
                lesson.getLearnerId(),
                lesson.getLearnerName(),
                usageFrom,
                lesson.getStartKm()
        ));

        return mapper.toLessonSummary(lesson);
    }

    @Transactional
    public LessonSummaryResponse close(UUID lessonId, CloseLessonRequest req) {
        CurrentUser user = currentUserProvider.require();
        Lesson hint = lessonRepository.findById(lessonId)
                .orElseThrow(() -> new ResourceNotFoundException("LESSON_NOT_FOUND", "Lesson not found."));
        verifyOwnership(user, hint);

        if (hint.isClosed()) {
            throw new ConflictException("LESSON_ALREADY_CLOSED", "This lesson is already closed.");
        }
        if (hint.getStatus() != LessonStatus.IN_PROGRESS && hint.getStatus() != LessonStatus.BOOKED) {
            throw new ConflictException("LESSON_NOT_CLOSABLE", "Lesson cannot be closed from status " + hint.getStatus());
        }
        if (hint.getStatus() == LessonStatus.BOOKED && !user.isStaffOrOwner()) {
            throw new ConflictException("LESSON_NOT_STARTED", "Please start the lesson before closing it.");
        }

        // Strict lock order: package (level 3), then lesson (level 4)
        LessonPackage pkg = hint.getPackageId() == null ? null
                : packageRepository.findByIdForUpdate(hint.getPackageId()).orElse(null);
        Lesson lesson = lessonRepository.findByIdForUpdate(lessonId)
                .orElseThrow(() -> new ResourceNotFoundException("LESSON_NOT_FOUND", "Lesson not found."));
        if (lesson.isClosed()) {
            throw new ConflictException("LESSON_ALREADY_CLOSED", "This lesson is already closed.");
        }

        boolean stopped = req != null && "STOPPED".equalsIgnoreCase(req.closeAs());
        if (lesson.getKind() == LessonKind.TRIAL && !stopped
                && (req == null || req.trialFeedback() == null || req.trialFeedback().isBlank())) {
            throw new BadRequestException("TRIAL_FEEDBACK_REQUIRED", "Trial feedback is required to close a trial lesson.");
        }
        if (req != null && req.endKm() != null && lesson.getStartKm() != null && req.endKm() < lesson.getStartKm()) {
            throw new BadRequestException("INVALID_ODOMETER", "End km cannot be lower than start km.");
        }

        Instant now = Instant.now();
        boolean wasStarted = lesson.getStatus() == LessonStatus.IN_PROGRESS;
        if (!wasStarted) {
            // Rule 53: if staff close a lesson never started, emit LessonStarted first so Fleet opens usage log
            Instant usageFrom = lesson.getBusyFromAt();
            lesson.setStartedAt(lesson.getFromAt());
            eventPublisher.publishEvent(new LessonStarted(
                    lesson.getId(),
                    lesson.getLessonNo(),
                    lesson.purpose(),
                    lesson.getVehicleId(),
                    lesson.getVehicleCode(),
                    lesson.getRegistrationNo(),
                    lesson.getInstructorId(),
                    lesson.getInstructorName(),
                    lesson.getLearnerId(),
                    lesson.getLearnerName(),
                    usageFrom,
                    lesson.getStartKm()
            ));
        }

        Instant endedAt = (req != null && req.endedAt() != null) ? req.endedAt() : (wasStarted ? now : lesson.getToAt());
        if (lesson.getStartedAt() != null && endedAt.isBefore(lesson.getStartedAt())) {
            endedAt = lesson.getStartedAt();
        }
        lesson.setEndedAt(endedAt);
        if (req != null && req.endKm() != null) {
            lesson.setEndKm(req.endKm());
        }
        if (req != null && req.trialFeedback() != null) {
            lesson.setTrialFeedback(req.trialFeedback().trim());
        }

        int taughtMinutes = calculatePaidMinutes(lesson, req, user.isStaffOrOwner(), stopped);
        lesson.setTaughtMinutes(taughtMinutes);

        // Snapshot effective hourly rate at closing (rule 2 & 52)
        if (lesson.getInstructorId() != null && taughtMinutes > 0) {
            BigDecimal rate = instructorService.findEffectiveRate(lesson.getInstructorId(), lesson.getLessonOn()).orElse(null);
            lesson.setHourlyRate(rate);
        }

        boolean deductsPackage = false;
        String outcome;
        BigDecimal extraCharge = null;

        if (stopped) {
            outcome = "STOPPED";
            lesson.setStatus(LessonStatus.CANCELLED);
            lesson.setCancelledAt(now);
            lesson.setCancelledBy(CancelledBy.SCHOOL);
            lesson.setCancelReason(req.stopReason() != null ? req.stopReason() : "Stopped by school");
            if (pkg != null && lesson.getKind() == LessonKind.PACKAGE && pkg.getLessonsBooked() > 0) {
                pkg.setLessonsBooked(pkg.getLessonsBooked() - 1);
                bookingTx.promoteEarliestExtraToPackage(pkg);
                packageRepository.save(pkg);
            }
            // Create NEW_TIME_NEEDED call task (rule 57)
            createNewTimeNeededTask(lesson, pkg, lesson.getCancelReason(), now);
        } else {
            outcome = "COMPLETED";
            lesson.setStatus(LessonStatus.COMPLETED);
            if (pkg != null) {
                if (lesson.getKind() == LessonKind.PACKAGE) {
                    pkg.setLessonsUsed(pkg.getLessonsUsed() + 1);
                    pkg.setLessonsBooked(Math.max(0, pkg.getLessonsBooked() - 1));
                    deductsPackage = true;
                } else if (lesson.getKind() == LessonKind.EXTRA) {
                    extraCharge = lesson.getChargeAmount();
                }
                if (lesson.getKind() == LessonKind.PACKAGE || lesson.getKind() == LessonKind.EXTRA) {
                    lesson.setPackageLessonNo((int) lessonRepository.countCompletedLessonsInPackage(pkg.getId()) + 1);
                    pkg.setLastLessonOn(lesson.getLessonOn());
                }
                packageRepository.save(pkg);
            }
        }

        lesson.setClosedAt(now);
        lesson.setClosedByEmail(user.email());
        lesson = lessonRepository.saveAndFlush(lesson);

        // Rule 58: refresh usual instructor & car after completed lesson
        if (!stopped && pkg != null && (lesson.getKind() == LessonKind.PACKAGE || lesson.getKind() == LessonKind.EXTRA)) {
            packageService.refreshUsualAssignments(pkg);
            packageRepository.save(pkg);
        }

        changeLogRepository.save(LessonChangeLog.builder()
                .lessonId(lesson.getId())
                .lessonNo(lesson.getLessonNo())
                .action(stopped ? LessonChangeAction.STOPPED : LessonChangeAction.COMPLETED)
                .newValue("minutes=" + taughtMinutes)
                .reason(stopped && req != null ? req.stopReason() : null)
                .doneByEmail(user.email())
                .doneAt(now)
                .build());

        bookingTx.closeOpenCallTask(lesson.getId(), CallTaskClosedReason.LESSON_STARTED, now, user.email());

        // Publish LessonClosed (exactly once!)
        bookingTx.publishLessonClosedEvent(lesson, pkg, outcome, taughtMinutes, extraCharge, deductsPackage, now);

        // Rule 60: TrialUpdated on trial close
        if (lesson.getKind() == LessonKind.TRIAL && lesson.getEnquiryId() != null) {
            eventPublisher.publishEvent(new TrialUpdated(
                    lesson.getId(),
                    lesson.getEnquiryId(),
                    lesson.getFromAt(),
                    lesson.getInstructorName(),
                    stopped ? "CANCELLED" : "COMPLETED",
                    stopped ? lesson.getCancelReason() : lesson.getTrialFeedback(),
                    now
            ));
        }
        return mapper.toLessonSummary(lesson);
    }

    @Transactional
    public LessonSummaryResponse noShow(UUID lessonId, NoShowRequest req) {
        CurrentUser user = currentUserProvider.require();
        Lesson hint = lessonRepository.findById(lessonId)
                .orElseThrow(() -> new ResourceNotFoundException("LESSON_NOT_FOUND", "Lesson not found."));
        verifyOwnership(user, hint);
        if (hint.isClosed()) {
            throw new ConflictException("LESSON_ALREADY_CLOSED", "This lesson is already closed.");
        }
        if (hint.getStatus() != LessonStatus.BOOKED && hint.getStatus() != LessonStatus.IN_PROGRESS) {
            throw new ConflictException("LESSON_NOT_CLOSABLE", "Lesson cannot be marked no-show from status " + hint.getStatus());
        }

        Instant now = Instant.now();
        int waitMin = settings.noShowWaitMinutes();
        if (now.isBefore(hint.getFromAt().plus(Duration.ofMinutes(waitMin)))) {
            throw new ConflictException("TOO_EARLY_FOR_NO_SHOW",
                    "Please wait at least " + waitMin + " minutes after lesson start before marking no-show.");
        }

        LessonPackage pkg = hint.getPackageId() == null ? null
                : packageRepository.findByIdForUpdate(hint.getPackageId()).orElse(null);
        Lesson lesson = lessonRepository.findByIdForUpdate(lessonId)
                .orElseThrow(() -> new ResourceNotFoundException("LESSON_NOT_FOUND", "Lesson not found."));
        if (lesson.isClosed()) {
            throw new ConflictException("LESSON_ALREADY_CLOSED", "This lesson is already closed.");
        }

        lesson.setStatus(LessonStatus.NO_SHOW);
        lesson.setTaughtMinutes(0);
        if (req != null && req.endKm() != null) {
            if (lesson.getStartKm() != null && req.endKm() < lesson.getStartKm()) {
                throw new BadRequestException("INVALID_ODOMETER", "End km cannot be lower than start km.");
            }
            lesson.setEndKm(req.endKm());
        }
        lesson.setClosedAt(now);
        lesson.setClosedByEmail(user.email());
        lesson.setCancelReason(req != null ? req.note() : "Learner no-show");
        lesson = lessonRepository.saveAndFlush(lesson);

        boolean deductsPackage = false;
        BigDecimal extraCharge = null;
        if (pkg != null) {
            if (lesson.getKind() == LessonKind.PACKAGE) {
                pkg.setLessonsUsed(pkg.getLessonsUsed() + 1);
                pkg.setLessonsBooked(Math.max(0, pkg.getLessonsBooked() - 1));
                pkg.setNoShowCount(pkg.getNoShowCount() + 1);
                deductsPackage = true;
            } else if (lesson.getKind() == LessonKind.EXTRA) {
                extraCharge = lesson.getChargeAmount();
            }
            packageRepository.save(pkg);
        }

        changeLogRepository.save(LessonChangeLog.builder()
                .lessonId(lesson.getId())
                .lessonNo(lesson.getLessonNo())
                .action(LessonChangeAction.NO_SHOW)
                .reason(req != null ? req.note() : null)
                .doneByEmail(user.email())
                .doneAt(now)
                .build());

        bookingTx.closeOpenCallTask(lesson.getId(), CallTaskClosedReason.TIME_PASSED, now, user.email());

        // Rule 56 / Decision 1: instructor is NOT paid for no-show (minutes = 0)
        bookingTx.publishLessonClosedEvent(lesson, pkg, "NO_SHOW", 0, extraCharge, deductsPackage, now);

        // Rule 60: for trial no-show, send CANCELLED with "Did not come"
        if (lesson.getKind() == LessonKind.TRIAL && lesson.getEnquiryId() != null) {
            eventPublisher.publishEvent(new TrialUpdated(
                    lesson.getId(), lesson.getEnquiryId(), lesson.getFromAt(),
                    lesson.getInstructorName(), "CANCELLED", "Did not come", now
            ));
        }
        return mapper.toLessonSummary(lesson);
    }

    /**
     * Rule 54: difference between planned and real minutes ignored up to 10 minutes.
     * Shorter lesson pays real minutes. More than planned paid only if staff overrides with reason.
     */
    private int calculatePaidMinutes(Lesson lesson, CloseLessonRequest req, boolean isStaff, boolean stopped) {
        if (req != null && req.paidMinutes() != null) {
            if (!isStaff) {
                throw new ForbiddenException("FORBIDDEN", "Only staff can override paid minutes.");
            }
            if (req.paidMinutesReason() == null || req.paidMinutesReason().isBlank()) {
                throw new BadRequestException("REASON_REQUIRED", "A reason is required when overriding paid minutes.");
            }
            return req.paidMinutes();
        }
        if (lesson.getStartedAt() == null || lesson.getEndedAt() == null) {
            return lesson.getLessonMinutes();
        }
        int real = (int) Math.max(0, Duration.between(lesson.getStartedAt(), lesson.getEndedAt()).toMinutes());
        if (stopped) {
            return real;
        }
        int planned = lesson.getLessonMinutes();
        if (Math.abs(real - planned) <= 10) {
            return planned;
        }
        return Math.min(real, planned);
    }

    private void verifyOwnership(CurrentUser user, Lesson lesson) {
        if (user.isStaffOrOwner()) {
            return;
        }
        Instructor current = instructorService.requireCurrentInstructor();
        if (lesson.getInstructorId() == null || !lesson.getInstructorId().equals(current.getId())) {
            throw new ForbiddenException("FORBIDDEN", "You can only start, close, or mark no-show for your own lessons.");
        }
    }

    private void createNewTimeNeededTask(Lesson lesson, LessonPackage pkg, String reason, Instant now) {
        if (lesson.getLearnerPhone() == null || lesson.getLearnerPhone().isBlank()) {
            return;
        }
        CallTask task = callTaskRepository.findOpenByLessonIdForUpdate(lesson.getId()).orElse(null);
        if (task == null) {
            callTaskRepository.save(CallTask.builder()
                    .lessonId(lesson.getId())
                    .lessonNo(lesson.getLessonNo())
                    .lessonKind(lesson.getKind().name())
                    .lessonOn(lesson.getLessonOn())
                    .lessonFromAt(lesson.getFromAt())
                    .learnerId(lesson.getLearnerId())
                    .enquiryId(lesson.getEnquiryId())
                    .contactName(lesson.getLearnerName())
                    .contactPhone(lesson.getLearnerPhone())
                    .otherContactName(pkg != null && pkg.isParentCanView() ? pkg.getParentName() : null)
                    .otherContactPhone(pkg != null && pkg.isParentCanView() ? pkg.getParentPhone() : null)
                    .instructorName(lesson.getInstructorName())
                    .vehicleCode(lesson.getVehicleCode())
                    .pickupAddress(lesson.getPickupAddress())
                    .taskType(CallTaskType.NEW_TIME_NEEDED)
                    .reasonText("Lesson stopped: " + reason + ". Book a new time.")
                    .priority(1)
                    .status(CallTaskStatus.PENDING)
                    .dueAt(now)
                    .nextCallAt(now)
                    .build());
        } else {
            task.setTaskType(CallTaskType.NEW_TIME_NEEDED);
            task.setPriority(1);
            task.setReasonText("Lesson stopped: " + reason + ". Book a new time.");
            task.setDueAt(now);
            task.setNextCallAt(now);
            callTaskRepository.save(task);
        }
    }
}
