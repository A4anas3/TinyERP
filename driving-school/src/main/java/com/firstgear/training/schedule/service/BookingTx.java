package com.firstgear.training.schedule.service;

import com.firstgear.shared.event.LessonClosed;
import com.firstgear.shared.exception.BadRequestException;
import com.firstgear.shared.exception.ConflictException;
import com.firstgear.shared.exception.ForbiddenException;
import com.firstgear.shared.exception.ResourceNotFoundException;
import com.firstgear.shared.util.BusinessTime;
import com.firstgear.training.schedule.entity.BookableVehicle;
import com.firstgear.training.schedule.entity.BookedVia;
import com.firstgear.training.schedule.entity.CallTask;
import com.firstgear.training.schedule.entity.CallTaskClosedReason;
import com.firstgear.training.schedule.entity.CallTaskStatus;
import com.firstgear.training.schedule.entity.CallTaskType;
import com.firstgear.training.schedule.entity.CancelledBy;
import com.firstgear.training.schedule.entity.ConfirmationStatus;
import com.firstgear.training.schedule.entity.ConfirmationVia;
import com.firstgear.training.schedule.entity.HoldPersonType;
import com.firstgear.training.schedule.entity.Instructor;
import com.firstgear.training.schedule.entity.InstructorGender;
import com.firstgear.training.schedule.entity.InstructorShift;
import com.firstgear.training.schedule.entity.Lesson;
import com.firstgear.training.schedule.entity.LessonChangeAction;
import com.firstgear.training.schedule.entity.LessonChangeLog;
import com.firstgear.training.schedule.entity.LessonKind;
import com.firstgear.training.schedule.entity.LessonPackage;
import com.firstgear.training.schedule.entity.LessonStatus;
import com.firstgear.training.schedule.entity.PackageStatus;
import com.firstgear.training.schedule.repository.BookableVehicleRepository;
import com.firstgear.training.schedule.repository.CalendarHoldRepository;
import com.firstgear.training.schedule.repository.CallTaskRepository;
import com.firstgear.training.schedule.repository.InstructorLeaveRepository;
import com.firstgear.training.schedule.repository.InstructorRateRepository;
import com.firstgear.training.schedule.repository.InstructorRepository;
import com.firstgear.training.schedule.repository.InstructorShiftRepository;
import com.firstgear.training.schedule.repository.LessonChangeLogRepository;
import com.firstgear.training.schedule.repository.LessonPackageRepository;
import com.firstgear.training.schedule.repository.LessonRepository;
import com.firstgear.training.schedule.repository.VehicleBlockRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * Transactional core for booking, moving, cancelling, reassigning, confirming, and giving back lessons.
 * Every method uses REQUIRES_NEW so BookingService can catch clashes and query alternatives cleanly (section 7.3).
 */
@Service
@RequiredArgsConstructor
public class BookingTx {

    private final TrainingSettings settings;
    private final SlotRanker ranker;
    private final InstructorRepository instructorRepository;
    private final InstructorRateRepository rateRepository;
    private final InstructorShiftRepository shiftRepository;
    private final InstructorLeaveRepository leaveRepository;
    private final BookableVehicleRepository vehicleRepository;
    private final VehicleBlockRepository blockRepository;
    private final LessonPackageRepository packageRepository;
    private final LessonRepository lessonRepository;
    private final LessonChangeLogRepository changeLogRepository;
    private final CalendarHoldRepository holdRepository;
    private final CallTaskRepository callTaskRepository;
    private final TrainingNotifier notifier;
    private final ApplicationEventPublisher eventPublisher;

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public TxBookingResult bookLesson(UUID packageId,
                                      Instant fromAt,
                                      UUID requestedInstructorId,
                                      UUID requestedVehicleId,
                                      boolean acceptExtraCharge,
                                      boolean confirmedWithLearner,
                                      String overrideReason,
                                      BookedVia bookedVia,
                                      String callerEmail,
                                      boolean staffOverride) {
        Instant now = Instant.now();
        if (!fromAt.isAfter(now)) {
            throw new BadRequestException("TIME_IN_PAST", "Cannot book a lesson in the past.");
        }

        // Load package without lock first just to know vehicleType and learnerId for strict lock ordering
        LessonPackage pkgHint = packageRepository.findById(packageId)
                .orElseThrow(() -> new ResourceNotFoundException("PACKAGE_NOT_FOUND", "Lesson package not found."));
        if (pkgHint.getStatus() == PackageStatus.CANCELLED) {
            throw new ConflictException("NO_ACTIVE_PACKAGE", "This course enrolment has been cancelled.");
        }
        if (bookedVia == BookedVia.APP && (callerEmail == null || pkgHint.getLearnerEmail() == null
                || !pkgHint.getLearnerEmail().equalsIgnoreCase(callerEmail))) {
            throw new ForbiddenException("FORBIDDEN", "You can only book lessons for your own package.");
        }

        // Strict lock order (section 7.2): 1. instructors, 2. vehicles, 3. learner's packages, 4. lessons
        boolean isCar = pkgHint.getVehicleType() == com.firstgear.training.schedule.entity.TrainingVehicleType.CAR;
        List<Instructor> lockedInstructors = instructorRepository.findActiveForVehicleTypeForUpdate(isCar);
        List<BookableVehicle> lockedVehicles = vehicleRepository.findBookableByTypeForUpdate(pkgHint.getVehicleType());
        List<LessonPackage> lockedPackages = packageRepository.findByLearnerIdForUpdate(pkgHint.getLearnerId());
        LessonPackage pkg = lockedPackages.stream()
                .filter(p -> p.getId().equals(packageId))
                .findFirst()
                .orElseThrow(() -> new ResourceNotFoundException("PACKAGE_NOT_FOUND", "Lesson package not found."));

        // Rule 34: double-click protection
        var existingSameStart = lessonRepository.findOpenByLearnerAndStart(pkg.getLearnerId(), fromAt);
        if (existingSameStart.isPresent()) {
            return new TxBookingResult(existingSameStart.get(), List.of());
        }

        // Compute times & check open hours / closed dates (rule 20)
        int lessonMinutes = pkg.getLessonMinutes();
        int bufBefore = pkg.isPickupRequired() ? settings.pickupBufferBeforeMin() : 0;
        int bufAfter = pkg.isPickupRequired() ? settings.pickupBufferAfterMin() : 0;
        Instant toAt = fromAt.plus(Duration.ofMinutes(lessonMinutes));
        Instant busyFromAt = fromAt.minus(Duration.ofMinutes(bufBefore));
        Instant busyToAt = toAt.plus(Duration.ofMinutes(bufAfter));
        LocalDate lessonOn = BusinessTime.toBusinessDate(fromAt);
        validateOpenHoursAndClosedDates(lessonOn, busyFromAt, busyToAt, fromAt, toAt);

        // Rule 30: booking limits
        if (!staffOverride) {
            if (lessonOn.isAfter(BusinessTime.today().plusDays(settings.bookingDaysAhead()))) {
                throw new ConflictException("BOOKING_LIMIT",
                        "You can book at most " + settings.bookingDaysAhead() + " days ahead.");
            }
            if (fromAt.isBefore(now.plus(Duration.ofMinutes(settings.bookingMinNoticeMinutes())))) {
                throw new ConflictException("BOOKING_LIMIT",
                        "Lessons must be booked at least " + settings.bookingMinNoticeMinutes() + " minutes in advance.");
            }
            if (lessonRepository.countOpenLearnerLessonsOnDate(pkg.getLearnerId(), lessonOn) >= settings.maxLessonsPerDay()) {
                throw new ConflictException("BOOKING_LIMIT",
                        "You have reached the maximum of " + settings.maxLessonsPerDay() + " lesson(s) for this day.");
            }
            if (lessonRepository.countOpenFutureLearnerLessons(pkg.getLearnerId(), now) >= settings.maxOpenBookings()) {
                throw new ConflictException("BOOKING_LIMIT",
                        "You have reached the maximum of " + settings.maxOpenBookings() + " open future bookings.");
            }
        } else if (lessonOn.isAfter(BusinessTime.today().plusDays(60))) {
            throw new ConflictException("BOOKING_LIMIT", "Staff can book at most 60 days ahead.");
        }

        // Rule 33: learner's licence check
        List<String> warnings = new ArrayList<>();
        checkLearnerLicence(pkg, lessonOn, warnings);

        // Rule 31: package balance / extra charge
        LessonKind kind = LessonKind.PACKAGE;
        BigDecimal chargeAmount = null;
        if (pkg.lessonsLeftToBook() <= 0) {
            BigDecimal extraPrice = pkg.getExtraLessonPrice() != null
                    ? pkg.getExtraLessonPrice()
                    : settings.extraLessonPrice();
            if (!acceptExtraCharge) {
                throw new ConflictException("EXTRA_CHARGE_REQUIRED",
                        "All package lessons are used or booked. Extra lesson charge: Rs " + extraPrice.toPlainString());
            }
            kind = LessonKind.EXTRA;
            chargeAmount = extraPrice;
        }

        // Check learner clash or hold
        if (lessonRepository.existsLearnerClash(pkg.getLearnerId(), fromAt, toAt, null)
                || holdRepository.existsOverlap(HoldPersonType.LEARNER, pkg.getLearnerId(), fromAt, toAt, null)) {
            throw new ConflictException("SLOT_TAKEN", "You already have a lesson or class at this time.");
        }

        // Select instructor & vehicle (after locking!)
        boolean allowWomanOverride = staffOverride && overrideReason != null && !overrideReason.isBlank();
        SlotChoice choice = selectCandidate(
                lockedInstructors, lockedVehicles, pkg, lessonOn, fromAt, toAt, busyFromAt, busyToAt,
                requestedInstructorId, requestedVehicleId, allowWomanOverride, staffOverride && overrideReason != null && !overrideReason.isBlank(),
                null
        );

        String lessonNo = nextLessonNo();
        ConfirmationStatus confirmStatus = confirmedWithLearner && staffOverride
                ? ConfirmationStatus.CONFIRMED
                : ConfirmationStatus.PENDING;

        Lesson lesson = Lesson.builder()
                .lessonNo(lessonNo)
                .kind(kind)
                .status(LessonStatus.BOOKED)
                .packageId(pkg.getId())
                .enrolmentId(pkg.getEnrolmentId())
                .learnerId(pkg.getLearnerId())
                .learnerName(pkg.getLearnerName())
                .learnerPhone(pkg.getLearnerPhone())
                .learnerEmail(pkg.getLearnerEmail())
                .courseCode(pkg.getCourseCode())
                .courseName(pkg.getCourseName())
                .vehicleType(pkg.getVehicleType())
                .instructorId(choice.instructor().getId())
                .instructorName(choice.instructor().getFullName())
                .instructorPhone(choice.instructor().getPhone())
                .instructorEmail(choice.instructor().getEmail())
                .vehicleId(choice.vehicle().getVehicleId())
                .vehicleCode(choice.vehicle().getCode())
                .registrationNo(choice.vehicle().getRegistrationNo())
                .lessonOn(lessonOn)
                .fromAt(fromAt)
                .toAt(toAt)
                .busyFromAt(busyFromAt)
                .busyToAt(busyToAt)
                .lessonMinutes(lessonMinutes)
                .pickupRequired(pkg.isPickupRequired())
                .pickupAddress(pkg.getPickupAddress())
                .pickupArea(pkg.getPickupArea())
                .pickupLat(pkg.getPickupLat())
                .pickupLng(pkg.getPickupLng())
                .bookedVia(bookedVia)
                .chargeAmount(chargeAmount)
                .confirmationStatus(confirmStatus)
                .confirmedAt(confirmStatus == ConfirmationStatus.CONFIRMED ? now : null)
                .confirmedVia(confirmStatus == ConfirmationStatus.CONFIRMED ? ConfirmationVia.BOOKING : null)
                .confirmedByEmail(confirmStatus == ConfirmationStatus.CONFIRMED ? callerEmail : null)
                .build();
        lesson = lessonRepository.saveAndFlush(lesson);

        if (kind == LessonKind.PACKAGE) {
            pkg.setLessonsBooked(pkg.getLessonsBooked() + 1);
            packageRepository.save(pkg);
        }

        changeLogRepository.save(LessonChangeLog.builder()
                .lessonId(lesson.getId())
                .lessonNo(lesson.getLessonNo())
                .action(LessonChangeAction.BOOKED)
                .newValue(notifier.formatIst(fromAt) + " | " + choice.instructor().getFullName() + " | " + choice.vehicle().getCode())
                .reason(overrideReason)
                .doneByEmail(callerEmail)
                .doneAt(now)
                .build());

        // Booking confirmation call task (section 10.2 & C3)
        maybeCreateBookingCallTask(lesson, pkg, bookedVia, confirmedWithLearner && staffOverride, now);

        notifier.notifyLearner(
                lesson.getLearnerName(), lesson.getLearnerPhone(), lesson.getLearnerEmail(),
                "LESSON_BOOKED", "Lesson booked",
                "Your lesson " + lesson.getLessonNo() + " is booked for " + notifier.formatIst(fromAt)
                        + " with " + lesson.getInstructorName() + " (" + lesson.getVehicleCode() + ").",
                "LESSON", lesson.getId(), "LESSON_BOOKED:" + lesson.getId() + ":" + fromAt.getEpochSecond(), false
        );

        return new TxBookingResult(lesson, warnings);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public TxBookingResult moveLesson(UUID lessonId,
                                      Instant newFromAt,
                                      UUID requestedInstructorId,
                                      UUID requestedVehicleId,
                                      boolean acceptLateCount,
                                      boolean waiveLate,
                                      String reason,
                                      boolean confirmedWithLearner,
                                      Long expectedVersion,
                                      BookedVia movedByVia,
                                      String callerEmail,
                                      boolean staffRequest,
                                      boolean confirmNewTimeImmediately) {
        return moveLessonInCurrentTx(
                lessonId, newFromAt, requestedInstructorId, requestedVehicleId,
                acceptLateCount, waiveLate, reason, confirmedWithLearner, expectedVersion,
                movedByVia, callerEmail, staffRequest, confirmNewTimeImmediately, true
        );
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public TxBookingResult moveLessonInCurrentTx(UUID lessonId,
                                                 Instant newFromAt,
                                                 UUID requestedInstructorId,
                                                 UUID requestedVehicleId,
                                                 boolean acceptLateCount,
                                                 boolean waiveLate,
                                                 String reason,
                                                 boolean confirmedWithLearner,
                                                 Long expectedVersion,
                                                 BookedVia movedByVia,
                                                 String callerEmail,
                                                 boolean staffRequest,
                                                 boolean confirmNewTimeImmediately,
                                                 boolean closeCallTask) {
        Instant now = Instant.now();
        if (!newFromAt.isAfter(now)) {
            throw new BadRequestException("TIME_IN_PAST", "Cannot move a lesson to a past time.");
        }
        Lesson hint = lessonRepository.findById(lessonId)
                .orElseThrow(() -> new ResourceNotFoundException("LESSON_NOT_FOUND", "Lesson not found."));
        if (hint.getStatus() != LessonStatus.BOOKED && hint.getStatus() != LessonStatus.NEEDS_REASSIGNMENT) {
            throw new ConflictException("LESSON_ALREADY_CLOSED", "Only booked lessons can be moved.");
        }
        if (!staffRequest && (callerEmail == null || hint.getLearnerEmail() == null
                || !hint.getLearnerEmail().equalsIgnoreCase(callerEmail))) {
            throw new ForbiddenException("FORBIDDEN", "You can only move your own lessons.");
        }

        boolean isCar = hint.getVehicleType() == com.firstgear.training.schedule.entity.TrainingVehicleType.CAR;
        List<Instructor> lockedInstructors = instructorRepository.findActiveForVehicleTypeForUpdate(isCar);
        List<BookableVehicle> lockedVehicles = vehicleRepository.findBookableByTypeForUpdate(hint.getVehicleType());
        LessonPackage pkg = null;
        if (hint.getLearnerId() != null) {
            List<LessonPackage> pkgs = packageRepository.findByLearnerIdForUpdate(hint.getLearnerId());
            if (hint.getPackageId() != null) {
                pkg = pkgs.stream().filter(p -> p.getId().equals(hint.getPackageId())).findFirst().orElse(null);
            }
        }
        Lesson lesson = lessonRepository.findByIdForUpdate(lessonId)
                .orElseThrow(() -> new ResourceNotFoundException("LESSON_NOT_FOUND", "Lesson not found."));
        if (expectedVersion != null && !lesson.getVersion().equals(expectedVersion)) {
            throw new ConflictException("VERSION_CONFLICT", "Lesson was updated by someone else. Refresh and retry.");
        }

        int lessonMinutes = lesson.getLessonMinutes();
        int bufBefore = lesson.isPickupRequired() ? settings.pickupBufferBeforeMin() : 0;
        int bufAfter = lesson.isPickupRequired() ? settings.pickupBufferAfterMin() : 0;
        Instant newToAt = newFromAt.plus(Duration.ofMinutes(lessonMinutes));
        Instant newBusyFromAt = newFromAt.minus(Duration.ofMinutes(bufBefore));
        Instant newBusyToAt = newToAt.plus(Duration.ofMinutes(bufAfter));
        LocalDate newLessonOn = BusinessTime.toBusinessDate(newFromAt);
        validateOpenHoursAndClosedDates(newLessonOn, newBusyFromAt, newBusyToAt, newFromAt, newToAt);

        if (!staffRequest && newLessonOn.isAfter(BusinessTime.today().plusDays(settings.bookingDaysAhead()))) {
            throw new ConflictException("BOOKING_LIMIT",
                    "You can move lessons at most " + settings.bookingDaysAhead() + " days ahead.");
        }

        boolean isLate = isLateChange(lesson.getFromAt(), now) && lesson.getStatus() == LessonStatus.BOOKED
                && (lesson.getKind() == LessonKind.PACKAGE || lesson.getKind() == LessonKind.EXTRA);
        boolean schoolInitiated = lesson.getStatus() == LessonStatus.NEEDS_REASSIGNMENT;
        if (isLate && !schoolInitiated && !waiveLate && !acceptLateCount) {
            throw new ConflictException("LATE_CHANGE_COUNTS",
                    "Moving less than " + settings.lateCancelHours() + " hours before start counts as used.");
        }

        if (lesson.getLearnerId() != null) {
            if (lessonRepository.existsLearnerClash(lesson.getLearnerId(), newFromAt, newToAt, lesson.getId())
                    || holdRepository.existsOverlap(HoldPersonType.LEARNER, lesson.getLearnerId(), newFromAt, newToAt, null)) {
                throw new ConflictException("SLOT_TAKEN", "Learner already has another lesson or class at that time.");
            }
        }

        // Check candidate BEFORE modifying old lesson!
        SlotChoice choice = selectCandidate(
                lockedInstructors, lockedVehicles, pkg, newLessonOn, newFromAt, newToAt, newBusyFromAt, newBusyToAt,
                requestedInstructorId, requestedVehicleId, false, false, lesson.getId()
        );

        Instant oldFromAt = lesson.getFromAt();
        ConfirmationStatus newConfirmStatus = (confirmedWithLearner && staffRequest) || confirmNewTimeImmediately
                ? ConfirmationStatus.CONFIRMED
                : ConfirmationStatus.PENDING;

        if (isLate && !schoolInitiated && !waiveLate) {
            // Rule 38: late move marks old lesson LATE_CANCELLED and books a NEW lesson with moved_from_lesson_id
            lesson.setStatus(LessonStatus.LATE_CANCELLED);
            lesson.setCancelledAt(now);
            lesson.setCancelledBy(CancelledBy.LEARNER);
            lesson.setCancelReason(reason != null ? reason : "Late move");
            lesson.setClosedAt(now);
            lesson.setClosedByEmail(callerEmail);
            lessonRepository.saveAndFlush(lesson);

            if (pkg != null && lesson.getKind() == LessonKind.PACKAGE) {
                pkg.setLessonsUsed(pkg.getLessonsUsed() + 1);
                pkg.setLessonsBooked(Math.max(0, pkg.getLessonsBooked() - 1));
                pkg.setLateCancelCount(pkg.getLateCancelCount() + 1);
                packageRepository.save(pkg);
            }
            if (closeCallTask) {
                closeOpenCallTask(lesson.getId(), CallTaskClosedReason.LESSON_MOVED, now, callerEmail);
            }
            publishLessonClosedEvent(lesson, pkg, "LATE_CANCELLED", 0, null, lesson.getKind() == LessonKind.PACKAGE, now);

            LessonKind newKind = lesson.getKind();
            BigDecimal newCharge = lesson.getChargeAmount();
            if (pkg != null && newKind == LessonKind.PACKAGE && pkg.lessonsLeftToBook() <= 0) {
                newKind = LessonKind.EXTRA;
                newCharge = pkg.getExtraLessonPrice() != null ? pkg.getExtraLessonPrice() : settings.extraLessonPrice();
            }

            Lesson moved = Lesson.builder()
                    .lessonNo(nextLessonNo())
                    .kind(newKind)
                    .status(LessonStatus.BOOKED)
                    .packageId(lesson.getPackageId())
                    .enrolmentId(lesson.getEnrolmentId())
                    .enquiryId(lesson.getEnquiryId())
                    .rtoTestId(lesson.getRtoTestId())
                    .learnerId(lesson.getLearnerId())
                    .learnerName(lesson.getLearnerName())
                    .learnerPhone(lesson.getLearnerPhone())
                    .learnerEmail(lesson.getLearnerEmail())
                    .courseCode(lesson.getCourseCode())
                    .courseName(lesson.getCourseName())
                    .vehicleType(lesson.getVehicleType())
                    .instructorId(choice.instructor().getId())
                    .instructorName(choice.instructor().getFullName())
                    .instructorPhone(choice.instructor().getPhone())
                    .instructorEmail(choice.instructor().getEmail())
                    .vehicleId(choice.vehicle().getVehicleId())
                    .vehicleCode(choice.vehicle().getCode())
                    .registrationNo(choice.vehicle().getRegistrationNo())
                    .lessonOn(newLessonOn)
                    .fromAt(newFromAt)
                    .toAt(newToAt)
                    .busyFromAt(newBusyFromAt)
                    .busyToAt(newBusyToAt)
                    .lessonMinutes(lessonMinutes)
                    .pickupRequired(lesson.isPickupRequired())
                    .pickupAddress(lesson.getPickupAddress())
                    .pickupArea(lesson.getPickupArea())
                    .pickupLat(lesson.getPickupLat())
                    .pickupLng(lesson.getPickupLng())
                    .bookedVia(movedByVia)
                    .chargeAmount(newCharge)
                    .confirmationStatus(newConfirmStatus)
                    .confirmedAt(newConfirmStatus == ConfirmationStatus.CONFIRMED ? now : null)
                    .confirmedVia(newConfirmStatus == ConfirmationStatus.CONFIRMED
                            ? (confirmNewTimeImmediately ? ConfirmationVia.CALL : ConfirmationVia.BOOKING) : null)
                    .confirmedByEmail(newConfirmStatus == ConfirmationStatus.CONFIRMED ? callerEmail : null)
                    .movedFromLessonId(lesson.getId())
                    .build();
            moved = lessonRepository.saveAndFlush(moved);
            if (pkg != null && newKind == LessonKind.PACKAGE) {
                pkg.setLessonsBooked(pkg.getLessonsBooked() + 1);
                packageRepository.save(pkg);
            }
            LessonChangeLog logEntry = changeLogRepository.save(LessonChangeLog.builder()
                    .lessonId(moved.getId())
                    .lessonNo(moved.getLessonNo())
                    .action(LessonChangeAction.MOVED)
                    .oldValue(notifier.formatIst(oldFromAt))
                    .newValue(notifier.formatIst(newFromAt))
                    .reason(reason)
                    .doneByEmail(callerEmail)
                    .doneAt(now)
                    .build());
            if (!confirmNewTimeImmediately && pkg != null) {
                maybeCreateBookingCallTask(moved, pkg, movedByVia, confirmedWithLearner && staffRequest, now);
            }
            notifyLessonMoved(moved, oldFromAt, newFromAt, logEntry.getId());
            return new TxBookingResult(moved, List.of("Previous lesson was moved late and counted as used."));
        }

        // In-time move (or waived / school-initiated): update same row
        lesson.setStatus(LessonStatus.BOOKED);
        lesson.setInstructorId(choice.instructor().getId());
        lesson.setInstructorName(choice.instructor().getFullName());
        lesson.setInstructorPhone(choice.instructor().getPhone());
        lesson.setInstructorEmail(choice.instructor().getEmail());
        lesson.setVehicleId(choice.vehicle().getVehicleId());
        lesson.setVehicleCode(choice.vehicle().getCode());
        lesson.setRegistrationNo(choice.vehicle().getRegistrationNo());
        lesson.setLessonOn(newLessonOn);
        lesson.setFromAt(newFromAt);
        lesson.setToAt(newToAt);
        lesson.setBusyFromAt(newBusyFromAt);
        lesson.setBusyToAt(newBusyToAt);
        lesson.setAttentionReason(null);
        lesson.setAttentionRef(null);
        lesson.setConfirmationStatus(newConfirmStatus);
        lesson.setConfirmedAt(newConfirmStatus == ConfirmationStatus.CONFIRMED ? now : null);
        lesson.setConfirmedVia(newConfirmStatus == ConfirmationStatus.CONFIRMED
                ? (confirmNewTimeImmediately ? ConfirmationVia.CALL : ConfirmationVia.BOOKING) : null);
        lesson.setConfirmedByEmail(newConfirmStatus == ConfirmationStatus.CONFIRMED ? callerEmail : null);
        if (waiveLate && isLate) {
            lesson.setLateWaived(true);
            lesson.setWaiveReason(reason);
        }
        lesson = lessonRepository.saveAndFlush(lesson);

        LessonChangeLog logEntry = changeLogRepository.save(LessonChangeLog.builder()
                .lessonId(lesson.getId())
                .lessonNo(lesson.getLessonNo())
                .action(waiveLate && isLate ? LessonChangeAction.WAIVED : LessonChangeAction.MOVED)
                .oldValue(notifier.formatIst(oldFromAt))
                .newValue(notifier.formatIst(newFromAt))
                .reason(reason)
                .doneByEmail(callerEmail)
                .doneAt(now)
                .build());

        if (!confirmNewTimeImmediately) {
            if (closeCallTask) {
                closeOpenCallTask(lesson.getId(), CallTaskClosedReason.LESSON_MOVED, now, callerEmail);
            }
            if (pkg != null && movedByVia == BookedVia.APP) {
                maybeCreateBookingCallTask(lesson, pkg, BookedVia.APP, false, now);
            }
        }
        notifyLessonMoved(lesson, oldFromAt, newFromAt, logEntry.getId());
        return new TxBookingResult(lesson, List.of());
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public Lesson cancelLesson(UUID lessonId,
                               CancelledBy cancelledBy,
                               String reason,
                               boolean acceptLateCount,
                               boolean waiveLate,
                               Long expectedVersion,
                               String callerEmail,
                               boolean staffRequest,
                               boolean forceNoCount) {
        return cancelLessonInCurrentTx(
                lessonId, cancelledBy, reason, acceptLateCount, waiveLate,
                expectedVersion, callerEmail, staffRequest, forceNoCount, true
        );
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public Lesson cancelLessonInCurrentTx(UUID lessonId,
                                          CancelledBy cancelledBy,
                                          String reason,
                                          boolean acceptLateCount,
                                          boolean waiveLate,
                                          Long expectedVersion,
                                          String callerEmail,
                                          boolean staffRequest,
                                          boolean forceNoCount,
                                          boolean closeCallTask) {
        Instant now = Instant.now();
        Lesson hint = lessonRepository.findById(lessonId)
                .orElseThrow(() -> new ResourceNotFoundException("LESSON_NOT_FOUND", "Lesson not found."));
        if (hint.getStatus() != LessonStatus.BOOKED && hint.getStatus() != LessonStatus.NEEDS_REASSIGNMENT) {
            throw new ConflictException("LESSON_ALREADY_CLOSED", "This lesson cannot be cancelled.");
        }
        if (!staffRequest && (callerEmail == null || hint.getLearnerEmail() == null
                || !hint.getLearnerEmail().equalsIgnoreCase(callerEmail))) {
            throw new ForbiddenException("FORBIDDEN", "You can only cancel your own lessons.");
        }

        LessonPackage pkg = hint.getPackageId() == null ? null
                : packageRepository.findByIdForUpdate(hint.getPackageId()).orElse(null);
        Lesson lesson = lessonRepository.findByIdForUpdate(lessonId)
                .orElseThrow(() -> new ResourceNotFoundException("LESSON_NOT_FOUND", "Lesson not found."));
        if (expectedVersion != null && !lesson.getVersion().equals(expectedVersion)) {
            throw new ConflictException("VERSION_CONFLICT", "Lesson was updated by someone else. Refresh and retry.");
        }

        boolean bySchool = cancelledBy == CancelledBy.SCHOOL || forceNoCount
                || lesson.getStatus() == LessonStatus.NEEDS_REASSIGNMENT;
        boolean isLate = !bySchool && isLateChange(lesson.getFromAt(), now)
                && (lesson.getKind() == LessonKind.PACKAGE || lesson.getKind() == LessonKind.EXTRA);

        if (isLate && !waiveLate && !acceptLateCount) {
            throw new ConflictException("LATE_CHANGE_COUNTS",
                    "Cancelling less than " + settings.lateCancelHours() + " hours before start counts as used.");
        }

        boolean countsAsUsed = isLate && !waiveLate;
        lesson.setStatus(countsAsUsed ? LessonStatus.LATE_CANCELLED : LessonStatus.CANCELLED);
        lesson.setCancelledAt(now);
        lesson.setCancelledBy(bySchool ? CancelledBy.SCHOOL : CancelledBy.LEARNER);
        lesson.setCancelReason(reason);
        lesson.setClosedAt(now);
        lesson.setClosedByEmail(callerEmail);
        if (isLate && waiveLate) {
            lesson.setLateWaived(true);
            lesson.setWaiveReason(reason);
        }
        lesson = lessonRepository.saveAndFlush(lesson);

        if (pkg != null && lesson.getKind() == LessonKind.PACKAGE) {
            if (countsAsUsed) {
                pkg.setLessonsUsed(pkg.getLessonsUsed() + 1);
                pkg.setLessonsBooked(Math.max(0, pkg.getLessonsBooked() - 1));
                pkg.setLateCancelCount(pkg.getLateCancelCount() + 1);
            } else {
                pkg.setLessonsBooked(Math.max(0, pkg.getLessonsBooked() - 1));
                // Rule 32: convert earliest open EXTRA lesson to PACKAGE
                promoteEarliestExtraToPackage(pkg);
            }
            packageRepository.save(pkg);
        }

        changeLogRepository.save(LessonChangeLog.builder()
                .lessonId(lesson.getId())
                .lessonNo(lesson.getLessonNo())
                .action(countsAsUsed ? LessonChangeAction.LATE_CANCELLED : LessonChangeAction.CANCELLED)
                .oldValue(hint.getStatus().name())
                .newValue(lesson.getStatus().name())
                .reason(reason)
                .doneByEmail(callerEmail)
                .doneAt(now)
                .build());

        if (closeCallTask) {
            closeOpenCallTask(lesson.getId(), CallTaskClosedReason.LESSON_CANCELLED, now, callerEmail);
        }

        if (countsAsUsed) {
            publishLessonClosedEvent(
                    lesson, pkg, "LATE_CANCELLED", 0, lesson.getChargeAmount(),
                    lesson.getKind() == LessonKind.PACKAGE, now
            );
        } else if (lesson.getKind() == LessonKind.TRIAL && lesson.getEnquiryId() != null) {
            eventPublisher.publishEvent(new com.firstgear.shared.event.TrialUpdated(
                    lesson.getId(), lesson.getEnquiryId(), lesson.getFromAt(),
                    lesson.getInstructorName(), "CANCELLED", reason, now
            ));
        }

        notifier.notifyLearner(
                lesson.getLearnerName(), lesson.getLearnerPhone(), lesson.getLearnerEmail(),
                "LESSON_CANCELLED", "Lesson cancelled",
                "Your lesson " + lesson.getLessonNo() + " on " + notifier.formatIst(lesson.getFromAt())
                        + " was cancelled." + (countsAsUsed ? " It counts as a used lesson." : " It was not counted."),
                "LESSON", lesson.getId(), "LESSON_CANCELLED:" + lesson.getId() + ":L", false
        );
        if (lesson.getInstructorEmail() != null) {
            notifier.notifyInstructor(
                    lesson.getInstructorName(), lesson.getInstructorPhone(), lesson.getInstructorEmail(),
                    "LESSON_CANCELLED", "Lesson cancelled",
                    "Lesson " + lesson.getLessonNo() + " on " + notifier.formatIst(lesson.getFromAt()) + " was cancelled.",
                    "LESSON", lesson.getId(), "LESSON_CANCELLED:" + lesson.getId() + ":I", false
            );
        }
        return lesson;
    }

    /**
     * Rule 19: staff returns a late-cancelled or no-show PACKAGE lesson once.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public Lesson giveBackLesson(UUID lessonId, String reason, String callerEmail) {
        Lesson hint = lessonRepository.findById(lessonId)
                .orElseThrow(() -> new ResourceNotFoundException("LESSON_NOT_FOUND", "Lesson not found."));
        if (hint.getKind() != LessonKind.PACKAGE
                || (hint.getStatus() != LessonStatus.LATE_CANCELLED && hint.getStatus() != LessonStatus.NO_SHOW)) {
            throw new ConflictException("CANNOT_GIVE_BACK", "Only a late-cancelled or no-show package lesson can be given back.");
        }
        if (hint.isLateWaived()) {
            throw new ConflictException("ALREADY_GIVEN_BACK", "This lesson was already given back.");
        }
        LessonPackage pkg = packageRepository.findByIdForUpdate(hint.getPackageId())
                .orElseThrow(() -> new ResourceNotFoundException("PACKAGE_NOT_FOUND", "Package not found."));
        Lesson lesson = lessonRepository.findByIdForUpdate(lessonId)
                .orElseThrow(() -> new ResourceNotFoundException("LESSON_NOT_FOUND", "Lesson not found."));
        lesson.setLateWaived(true);
        lesson.setWaiveReason(reason);
        lesson = lessonRepository.saveAndFlush(lesson);

        if (pkg.getLessonsUsed() > 0) {
            pkg.setLessonsUsed(pkg.getLessonsUsed() - 1);
            promoteEarliestExtraToPackage(pkg);
            packageRepository.save(pkg);
        }
        changeLogRepository.save(LessonChangeLog.builder()
                .lessonId(lesson.getId())
                .lessonNo(lesson.getLessonNo())
                .action(LessonChangeAction.GIVEN_BACK)
                .reason(reason)
                .doneByEmail(callerEmail)
                .doneAt(Instant.now())
                .build());
        return lesson;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public Lesson reassignLesson(UUID lessonId,
                                 UUID instructorId,
                                 UUID vehicleId,
                                 boolean allowOffShift,
                                 ConfirmationVia agreedVia,
                                 String reason,
                                 Long expectedVersion,
                                 String callerEmail) {
        Lesson hint = lessonRepository.findById(lessonId)
                .orElseThrow(() -> new ResourceNotFoundException("LESSON_NOT_FOUND", "Lesson not found."));
        if (!hint.isOpen() || hint.getStatus() == LessonStatus.IN_PROGRESS) {
            throw new ConflictException("CANNOT_REASSIGN", "Only booked or pending lessons can be reassigned.");
        }
        boolean isCar = hint.getVehicleType() == com.firstgear.training.schedule.entity.TrainingVehicleType.CAR;
        List<Instructor> lockedInstructors = instructorRepository.findActiveForVehicleTypeForUpdate(isCar);
        List<BookableVehicle> lockedVehicles = vehicleRepository.findBookableByTypeForUpdate(hint.getVehicleType());
        Lesson lesson = lessonRepository.findByIdForUpdate(lessonId)
                .orElseThrow(() -> new ResourceNotFoundException("LESSON_NOT_FOUND", "Lesson not found."));
        if (expectedVersion != null && !lesson.getVersion().equals(expectedVersion)) {
            throw new ConflictException("VERSION_CONFLICT", "Lesson was updated by someone else. Refresh and retry.");
        }

        UUID targetInstr = instructorId != null ? instructorId : lesson.getInstructorId();
        UUID targetVeh = vehicleId != null ? vehicleId : lesson.getVehicleId();

        LessonPackage pkg = lesson.getPackageId() == null ? null : packageRepository.findById(lesson.getPackageId()).orElse(null);
        SlotChoice choice = selectCandidate(
                lockedInstructors, lockedVehicles, pkg,
                lesson.getLessonOn(), lesson.getFromAt(), lesson.getToAt(),
                lesson.getBusyFromAt(), lesson.getBusyToAt(),
                targetInstr, targetVeh, allowOffShift, allowOffShift, lesson.getId()
        );

        String oldVal = (lesson.getInstructorName() != null ? lesson.getInstructorName() : "NONE")
                + " / " + (lesson.getVehicleCode() != null ? lesson.getVehicleCode() : "NONE");
        lesson.setStatus(LessonStatus.BOOKED);
        lesson.setInstructorId(choice.instructor().getId());
        lesson.setInstructorName(choice.instructor().getFullName());
        lesson.setInstructorPhone(choice.instructor().getPhone());
        lesson.setInstructorEmail(choice.instructor().getEmail());
        lesson.setVehicleId(choice.vehicle().getVehicleId());
        lesson.setVehicleCode(choice.vehicle().getCode());
        lesson.setRegistrationNo(choice.vehicle().getRegistrationNo());
        lesson.setAttentionReason(null);
        lesson.setAttentionRef(null);
        Instant now = Instant.now();
        boolean agreed = agreedVia == ConfirmationVia.CALL || agreedVia == ConfirmationVia.WHATSAPP;
        lesson.setConfirmationStatus(agreed ? ConfirmationStatus.CONFIRMED : ConfirmationStatus.PENDING);
        lesson.setConfirmedVia(agreed ? agreedVia : null);
        lesson.setConfirmedAt(agreed ? now : null);
        lesson.setConfirmedByEmail(agreed ? callerEmail : null);
        lesson = lessonRepository.saveAndFlush(lesson);
        if (agreed) {
            closeOpenCallTask(lesson.getId(), CallTaskClosedReason.NOT_NEEDED, now, callerEmail);
        }

        String newVal = choice.instructor().getFullName() + " / " + choice.vehicle().getCode();
        changeLogRepository.save(LessonChangeLog.builder()
                .lessonId(lesson.getId())
                .lessonNo(lesson.getLessonNo())
                .action(LessonChangeAction.INSTRUCTOR_CHANGED)
                .oldValue(oldVal)
                .newValue(newVal)
                .reason(reason)
                .doneByEmail(callerEmail)
                .doneAt(now)
                .build());
        return lesson;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public Lesson confirmLesson(UUID lessonId, ConfirmationVia via, String callerEmail, boolean isLearnerSelf) {
        Lesson lesson = lessonRepository.findByIdForUpdate(lessonId)
                .orElseThrow(() -> new ResourceNotFoundException("LESSON_NOT_FOUND", "Lesson not found."));
        if (lesson.getStatus() != LessonStatus.BOOKED) {
            throw new ConflictException("LESSON_NOT_BOOKED", "Only booked lessons can be confirmed.");
        }
        if (isLearnerSelf && (callerEmail == null || lesson.getLearnerEmail() == null
                || !lesson.getLearnerEmail().equalsIgnoreCase(callerEmail))) {
            throw new ForbiddenException("FORBIDDEN", "You can only confirm your own lessons.");
        }
        Instant now = Instant.now();
        lesson.setConfirmationStatus(ConfirmationStatus.CONFIRMED);
        lesson.setConfirmedAt(now);
        lesson.setConfirmedVia(via);
        lesson.setConfirmedByEmail(callerEmail);
        lesson = lessonRepository.saveAndFlush(lesson);

        changeLogRepository.save(LessonChangeLog.builder()
                .lessonId(lesson.getId())
                .lessonNo(lesson.getLessonNo())
                .action(LessonChangeAction.CONFIRMED)
                .newValue(via.name())
                .doneByEmail(callerEmail)
                .doneAt(now)
                .build());

        // Rule C12: learner confirms in app -> close open call task
        if (via == ConfirmationVia.APP || via == ConfirmationVia.WHATSAPP || via == ConfirmationVia.IN_PERSON) {
            closeOpenCallTask(lesson.getId(),
                    via == ConfirmationVia.APP ? CallTaskClosedReason.CONFIRMED_IN_APP : CallTaskClosedReason.NOT_NEEDED,
                    now, callerEmail);
        }
        return lesson;
    }

    /**
     * Rule 32: promotes earliest open EXTRA lesson in the package to PACKAGE and removes its charge.
     */
    public void promoteEarliestExtraToPackage(LessonPackage pkg) {
        if (pkg.lessonsLeftToBook() <= 0) {
            return;
        }
        List<Lesson> extras = lessonRepository.findOpenExtraLessonsForPackage(pkg.getId());
        if (!extras.isEmpty()) {
            Lesson extra = extras.get(0);
            extra.setKind(LessonKind.PACKAGE);
            extra.setChargeAmount(null);
            lessonRepository.save(extra);
            pkg.setLessonsBooked(pkg.getLessonsBooked() + 1);
        }
    }

    public boolean isLateChange(Instant lessonFromAt, Instant now) {
        return now.plus(Duration.ofHours(settings.lateCancelHours())).isAfter(lessonFromAt);
    }

    public String nextLessonNo() {
        long seq = lessonRepository.nextLessonSequence();
        return String.format("LSN-%d-%06d", BusinessTime.currentYear(), seq);
    }

    private void validateOpenHoursAndClosedDates(LocalDate lessonOn, Instant busyFrom, Instant busyTo,
                                                 Instant fromAt, Instant toAt) {
        if (settings.closedDates().contains(lessonOn)) {
            throw new BadRequestException("SCHOOL_CLOSED", "School is closed on " + lessonOn + ".");
        }
        LocalTime open = settings.openTime();
        LocalTime close = settings.closeTime();
        LocalTime bStart = busyFrom.atZone(BusinessTime.ZONE_ID).toLocalTime();
        LocalTime bEnd = busyTo.atZone(BusinessTime.ZONE_ID).toLocalTime();
        LocalDate endDate = busyTo.atZone(BusinessTime.ZONE_ID).toLocalDate();
        if (!endDate.equals(lessonOn) || bStart.isBefore(open) || bEnd.isAfter(close)) {
            throw new BadRequestException("OUTSIDE_OPEN_HOURS",
                    "Lesson and pick-up travel must fit inside open hours " + open + " to " + close + ".");
        }
    }

    private void checkLearnerLicence(LessonPackage pkg, LocalDate lessonOn, List<String> warnings) {
        if (pkg.isRefresher() || pkg.isHasDrivingLicence()) {
            return;
        }
        String mode = settings.llCheckMode();
        if ("OFF".equals(mode)) {
            return;
        }
        boolean validLl = pkg.isHasLearnerLicence()
                && (pkg.getLlExpiresOn() == null || !pkg.getLlExpiresOn().isBefore(lessonOn));
        if (!validLl) {
            String msg = pkg.isHasLearnerLicence()
                    ? "Learner's licence expires before this lesson."
                    : "Learner does not have a valid learner's licence yet.";
            if ("BLOCK".equals(mode)) {
                throw new ConflictException("LEARNER_LICENCE_REQUIRED", msg);
            }
            warnings.add(msg);
        }
    }

    private SlotChoice selectCandidate(List<Instructor> lockedInstructors,
                                       List<BookableVehicle> lockedVehicles,
                                       LessonPackage pkg,
                                       LocalDate lessonOn,
                                       Instant fromAt,
                                       Instant toAt,
                                       Instant busyFromAt,
                                       Instant busyToAt,
                                       UUID requestedInstructorId,
                                       UUID requestedVehicleId,
                                       boolean allowWomanOverride,
                                       boolean allowOffShift,
                                       UUID excludeLessonId) {
        boolean womanOnly = pkg != null && pkg.isWantsWomanInstructor() && !allowWomanOverride;
        int busyMinutes = (int) Duration.between(busyFromAt, busyToAt).toMinutes();

        List<Instructor> instrCandidates;
        if (requestedInstructorId != null) {
            Instructor chosen = lockedInstructors.stream()
                    .filter(i -> i.getId().equals(requestedInstructorId))
                    .findFirst()
                    .orElseThrow(() -> new ConflictException("INSTRUCTOR_NOT_FREE", "Selected instructor is not available."));
            validateInstructorFree(chosen, lessonOn, busyFromAt, busyToAt, busyMinutes, womanOnly, allowOffShift, excludeLessonId, true);
            instrCandidates = List.of(chosen);
        } else {
            instrCandidates = new ArrayList<>();
            for (Instructor i : lockedInstructors) {
                if (validateInstructorFree(i, lessonOn, busyFromAt, busyToAt, busyMinutes, womanOnly, allowOffShift, excludeLessonId, false)) {
                    instrCandidates.add(i);
                }
            }
            if (instrCandidates.isEmpty()) {
                throw new ConflictException("SLOT_TAKEN", "No instructor is free at the requested time.");
            }
        }

        List<BookableVehicle> vehCandidates;
        if (requestedVehicleId != null) {
            BookableVehicle chosen = lockedVehicles.stream()
                    .filter(v -> v.getVehicleId().equals(requestedVehicleId))
                    .findFirst()
                    .orElseThrow(() -> new ConflictException("VEHICLE_NOT_FREE", "Selected vehicle is not bookable."));
            if (blockRepository.existsActiveOverlap(chosen.getVehicleId(), busyFromAt, busyToAt)) {
                throw new ConflictException("VEHICLE_NOT_FREE", chosen.getCode() + " is blocked during this time.");
            }
            if (lessonRepository.existsVehicleClash(chosen.getVehicleId(), busyFromAt, busyToAt, excludeLessonId)) {
                throw new ConflictException("VEHICLE_NOT_FREE", chosen.getCode() + " is already booked at this time.");
            }
            vehCandidates = List.of(chosen);
        } else {
            vehCandidates = new ArrayList<>();
            for (BookableVehicle v : lockedVehicles) {
                if (!blockRepository.existsActiveOverlap(v.getVehicleId(), busyFromAt, busyToAt)
                        && !lessonRepository.existsVehicleClash(v.getVehicleId(), busyFromAt, busyToAt, excludeLessonId)) {
                    vehCandidates.add(v);
                }
            }
            if (vehCandidates.isEmpty()) {
                throw new ConflictException("SLOT_TAKEN", "No vehicle is free at the requested time.");
            }
        }

        UUID usualInstr = pkg != null ? pkg.getUsualInstructorId() : null;
        UUID usualVeh = pkg != null ? pkg.getUsualVehicleId() : null;
        Set<UUID> taughtBefore = (pkg != null && pkg.getLearnerId() != null)
                ? new HashSet<>(lessonRepository.findInstructorIdsWhoTaughtLearner(pkg.getLearnerId()))
                : Set.of();

        BookableVehicle bestVehicle = vehCandidates.stream()
                .filter(v -> usualVeh != null && usualVeh.equals(v.getVehicleId()))
                .findFirst()
                .orElse(vehCandidates.get(0));

        Instructor bestInstr = instrCandidates.get(0);
        int bestScore = Integer.MIN_VALUE;
        for (Instructor i : instrCandidates) {
            int score = ranker.score(i, bestVehicle, usualInstr, usualVeh, taughtBefore, false);
            if (score > bestScore || (score == bestScore && i.getCode().compareTo(bestInstr.getCode()) < 0)) {
                bestScore = score;
                bestInstr = i;
            }
        }
        return new SlotChoice(bestInstr, bestVehicle);
    }

    private boolean validateInstructorFree(Instructor instr,
                                           LocalDate lessonOn,
                                           Instant busyFromAt,
                                           Instant busyToAt,
                                           int busyMinutes,
                                           boolean womanOnly,
                                           boolean allowOffShift,
                                           UUID excludeLessonId,
                                           boolean throwOnFail) {
        if (womanOnly && instr.getGender() != InstructorGender.FEMALE) {
            if (throwOnFail) {
                throw new ConflictException("INSTRUCTOR_NOT_FREE", "Learner requested a woman instructor.");
            }
            return false;
        }
        if (rateRepository.findEffectiveRate(instr.getId(), lessonOn).isEmpty()) {
            if (throwOnFail) {
                throw new ConflictException("INSTRUCTOR_NOT_FREE", instr.getFullName() + " has no pay rate set for " + lessonOn + ".");
            }
            return false;
        }
        if (!allowOffShift) {
            List<InstructorShift> shifts = shiftRepository.findForInstructorsInDateRange(List.of(instr.getId()), lessonOn, lessonOn);
            if (!InstructorService.fitsInShifts(shifts, lessonOn, busyFromAt, busyToAt)) {
                if (throwOnFail) {
                    throw new ConflictException("INSTRUCTOR_NOT_FREE", instr.getFullName() + " is not on shift at this time.");
                }
                return false;
            }
        }
        if (leaveRepository.existsActiveOverlap(instr.getId(), busyFromAt, busyToAt)) {
            if (throwOnFail) {
                throw new ConflictException("INSTRUCTOR_NOT_FREE", instr.getFullName() + " is on leave at this time.");
            }
            return false;
        }
        if (holdRepository.existsOverlap(HoldPersonType.INSTRUCTOR, instr.getId(), busyFromAt, busyToAt, null)) {
            if (throwOnFail) {
                throw new ConflictException("INSTRUCTOR_NOT_FREE", instr.getFullName() + " has a class or simulator session at this time.");
            }
            return false;
        }
        if (lessonRepository.existsInstructorClash(instr.getId(), busyFromAt, busyToAt, excludeLessonId)) {
            if (throwOnFail) {
                throw new ConflictException("INSTRUCTOR_NOT_FREE", instr.getFullName() + " is already booked at this time.");
            }
            return false;
        }
        int usedMin = lessonRepository.sumInstructorBusyMinutesOnDate(instr.getId(), lessonOn, excludeLessonId);
        if (!allowOffShift && usedMin + busyMinutes > instr.getMaxMinutesPerDay()) {
            if (throwOnFail) {
                throw new ConflictException("INSTRUCTOR_NOT_FREE", instr.getFullName() + " has reached the daily limit.");
            }
            return false;
        }
        return true;
    }

    public void maybeCreateBookingCallTask(Lesson lesson, LessonPackage pkg, BookedVia bookedVia,
                                           boolean confirmedWithLearner, Instant now) {
        if (confirmedWithLearner || lesson.getLearnerPhone() == null || lesson.getLearnerPhone().isBlank()) {
            return;
        }
        String mode = settings.bookingCallMode();
        boolean create = switch (mode) {
            case "ALL" -> true;
            case "ONLINE_ONLY" -> bookedVia == BookedVia.APP;
            default -> false;
        };
        if (!create) {
            return;
        }
        if (callTaskRepository.findOpenByLessonId(lesson.getId()).isPresent()) {
            return;
        }
        Instant dueCandidate = now.plus(Duration.ofMinutes(settings.bookingCallDueMinutes()));
        Instant dueAt = dueCandidate.isBefore(lesson.getFromAt()) ? dueCandidate : lesson.getFromAt();
        int priority = computePriority(lesson, pkg, CallTaskType.BOOKING_CONFIRM, now);
        boolean urgent = priority == 1;
        Instant nextCallAt = settings.clampToCallingHours(now, urgent);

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
                .taskType(CallTaskType.BOOKING_CONFIRM)
                .reasonText("Confirm new booking: time, pick-up address, and learner's licence.")
                .priority(priority)
                .status(CallTaskStatus.PENDING)
                .dueAt(dueAt)
                .nextCallAt(nextCallAt)
                .build());
    }

    public int computePriority(Lesson lesson, LessonPackage pkg, CallTaskType type, Instant now) {
        if (type == CallTaskType.NEW_TIME_NEEDED || type == CallTaskType.CHANGE_NOTICE) {
            return 1;
        }
        if (lesson.getFromAt().isBefore(now.plus(Duration.ofHours(4)))) {
            return 1;
        }
        LocalTime startLocal = lesson.getFromAt().atZone(BusinessTime.ZONE_ID).toLocalTime();
        if (lesson.getKind() == LessonKind.TRIAL || lesson.getKind() == LessonKind.TEST_DAY
                || startLocal.isBefore(LocalTime.of(9, 0))
                || (pkg != null && pkg.getLessonsUsed() == 0)) {
            return 2;
        }
        return 3;
    }

    public void closeOpenCallTask(UUID lessonId, CallTaskClosedReason reason, Instant now, String byEmail) {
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

    private void notifyLessonMoved(Lesson lesson, Instant oldFromAt, Instant newFromAt, UUID changeLogId) {
        notifier.notifyLearner(
                lesson.getLearnerName(), lesson.getLearnerPhone(), lesson.getLearnerEmail(),
                "LESSON_MOVED", "Lesson moved",
                "Your lesson " + lesson.getLessonNo() + " moved from " + notifier.formatIst(oldFromAt)
                        + " to " + notifier.formatIst(newFromAt) + ".",
                "LESSON", lesson.getId(), "LESSON_MOVED:" + changeLogId + ":L", false
        );
        if (lesson.getInstructorEmail() != null) {
            notifier.notifyInstructor(
                    lesson.getInstructorName(), lesson.getInstructorPhone(), lesson.getInstructorEmail(),
                    "LESSON_MOVED", "Lesson moved",
                    "Lesson " + lesson.getLessonNo() + " moved to " + notifier.formatIst(newFromAt) + ".",
                    "LESSON", lesson.getId(), "LESSON_MOVED:" + changeLogId + ":I", false
            );
        }
    }

    public void publishLessonClosedEvent(Lesson lesson, LessonPackage pkg, String outcome,
                                         int minutes, BigDecimal extraCharge, boolean deductsPackage, Instant closedAt) {
        int total = pkg != null ? pkg.getLessonsTotal() : 0;
        int used = pkg != null ? pkg.getLessonsUsed() : 0;
        int remaining = pkg != null ? pkg.lessonsRemaining() : 0;
        Instant evFrom = lesson.getStartedAt() != null ? lesson.getStartedAt() : lesson.getFromAt();
        Instant evTo = lesson.getEndedAt() != null ? lesson.getEndedAt() : lesson.getToAt();
        eventPublisher.publishEvent(new LessonClosed(
                lesson.getId(),
                lesson.getLessonNo(),
                outcome,
                lesson.purpose(),
                lesson.getEnrolmentId(),
                lesson.getVehicleId(),
                lesson.getVehicleCode(),
                lesson.getInstructorId(),
                lesson.getInstructorName(),
                lesson.getInstructorEmail(),
                lesson.getLearnerId(),
                lesson.getLearnerName(),
                lesson.getLearnerPhone(),
                lesson.getLearnerEmail(),
                lesson.getCourseCode(),
                lesson.getCourseName(),
                lesson.getLessonOn(),
                evFrom,
                evTo,
                minutes,
                lesson.getEndKm(),
                minutes > 0 ? lesson.getHourlyRate() : null,
                extraCharge,
                deductsPackage,
                total,
                used,
                remaining,
                closedAt
        ));
    }

    public record SlotChoice(Instructor instructor, BookableVehicle vehicle) {
    }

    public record TxBookingResult(Lesson lesson, List<String> warnings) {
    }
}
