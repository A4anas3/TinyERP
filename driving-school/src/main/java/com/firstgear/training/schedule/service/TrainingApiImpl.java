package com.firstgear.training.schedule.service;

import com.firstgear.shared.api.TrainingApi;
import com.firstgear.shared.event.TrialUpdated;
import com.firstgear.shared.exception.ConflictException;
import com.firstgear.shared.util.BusinessTime;
import com.firstgear.training.schedule.entity.BookableVehicle;
import com.firstgear.training.schedule.entity.BookedVia;
import com.firstgear.training.schedule.entity.CallTaskClosedReason;
import com.firstgear.training.schedule.entity.CancelledBy;
import com.firstgear.training.schedule.entity.ConfirmationStatus;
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
import com.firstgear.training.schedule.entity.TrainingVehicleType;
import com.firstgear.training.schedule.repository.BookableVehicleRepository;
import com.firstgear.training.schedule.repository.CalendarHoldRepository;
import com.firstgear.training.schedule.repository.InstructorLeaveRepository;
import com.firstgear.training.schedule.repository.InstructorRateRepository;
import com.firstgear.training.schedule.repository.InstructorRepository;
import com.firstgear.training.schedule.repository.InstructorShiftRepository;
import com.firstgear.training.schedule.repository.LessonChangeLogRepository;
import com.firstgear.training.schedule.repository.LessonPackageRepository;
import com.firstgear.training.schedule.repository.LessonRepository;
import com.firstgear.training.schedule.repository.VehicleBlockRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * Real synchronous {@link TrainingApi} implementation replacing {@code StubTrainingApi} (@Fallback).
 * reserveTestCar, cancelTrial, and releaseTestCar NEVER throw so callers' transactions are never poisoned (E5, rule 62).
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class TrainingApiImpl implements TrainingApi {

    private final TrainingSettings settings;
    private final InstructorRepository instructorRepository;
    private final InstructorRateRepository rateRepository;
    private final InstructorShiftRepository shiftRepository;
    private final InstructorLeaveRepository leaveRepository;
    private final BookableVehicleRepository vehicleRepository;
    private final VehicleBlockRepository blockRepository;
    private final CalendarHoldRepository holdRepository;
    private final LessonPackageRepository packageRepository;
    private final LessonRepository lessonRepository;
    private final LessonChangeLogRepository changeLogRepository;
    private final BookingTx bookingTx;
    private final SlotFinder slotFinder;
    private final TrainingNotifier notifier;
    private final ApplicationEventPublisher eventPublisher;

    @Override
    @Transactional
    public BookedTrialResult bookTrial(BookTrialCommand cmd) {
        if (lessonRepository.findOpenTrialForEnquiry(cmd.enquiryId()).isPresent()) {
            throw new ConflictException("TRIAL_ALREADY_BOOKED", "This enquiry already has an open trial lesson.");
        }
        TrainingVehicleType type = PackageService.parseVehicleType(cmd.vehicleType());
        boolean isCar = type == TrainingVehicleType.CAR;
        List<Instructor> lockedInstructors = instructorRepository.findActiveForVehicleTypeForUpdate(isCar);
        List<BookableVehicle> lockedVehicles = vehicleRepository.findBookableByTypeForUpdate(type);

        int minutes = settings.defaultLessonMinutes(type);
        int bufBefore = cmd.pickupRequired() ? settings.pickupBufferBeforeMin() : 0;
        int bufAfter = cmd.pickupRequired() ? settings.pickupBufferAfterMin() : 0;
        Instant fromAt = cmd.startsAt();
        Instant toAt = fromAt.plus(Duration.ofMinutes(minutes));
        Instant busyFromAt = fromAt.minus(Duration.ofMinutes(bufBefore));
        Instant busyToAt = toAt.plus(Duration.ofMinutes(bufAfter));
        LocalDate lessonOn = BusinessTime.toBusinessDate(fromAt);

        Instructor chosenInstr = null;
        for (Instructor i : lockedInstructors) {
            if (cmd.instructorId() != null && !cmd.instructorId().equals(i.getId())) {
                continue;
            }
            if (cmd.wantsWomanInstructor() && i.getGender() != InstructorGender.FEMALE) {
                continue;
            }
            if (rateRepository.findEffectiveRate(i.getId(), lessonOn).isEmpty()) {
                continue;
            }
            List<InstructorShift> shifts = shiftRepository.findForInstructorsInDateRange(List.of(i.getId()), lessonOn, lessonOn);
            if (!InstructorService.fitsInShifts(shifts, lessonOn, busyFromAt, busyToAt)) {
                continue;
            }
            if (leaveRepository.existsActiveOverlap(i.getId(), busyFromAt, busyToAt)) {
                continue;
            }
            if (holdRepository.existsOverlap(HoldPersonType.INSTRUCTOR, i.getId(), busyFromAt, busyToAt, null)) {
                continue;
            }
            if (lessonRepository.existsInstructorClash(i.getId(), busyFromAt, busyToAt, null)) {
                continue;
            }
            chosenInstr = i;
            break;
        }
        BookableVehicle chosenVeh = null;
        if (cmd.vehicleId() != null) {
            for (BookableVehicle v : lockedVehicles) {
                if (cmd.vehicleId().equals(v.getVehicleId())
                        && !blockRepository.existsActiveOverlap(v.getVehicleId(), busyFromAt, busyToAt)
                        && !lessonRepository.existsVehicleClash(v.getVehicleId(), busyFromAt, busyToAt, null)) {
                    chosenVeh = v;
                    break;
                }
            }
        }
        if (chosenVeh == null) {
            for (BookableVehicle v : lockedVehicles) {
                if (!blockRepository.existsActiveOverlap(v.getVehicleId(), busyFromAt, busyToAt)
                        && !lessonRepository.existsVehicleClash(v.getVehicleId(), busyFromAt, busyToAt, null)) {
                    chosenVeh = v;
                    break;
                }
            }
        }
        if (chosenInstr == null || chosenVeh == null) {
            List<String> alts = slotFinder.findAlternativeStartTimes(null, type, fromAt, 5);
            String msg = (chosenInstr == null && cmd.instructorId() != null)
                    ? "Selected instructor is not available for that trial slot."
                    : "No instructor or vehicle is free for that trial slot.";
            throw new ConflictException("SLOT_TAKEN", msg, alts);
        }

        Instant now = Instant.now();
        Lesson trial = Lesson.builder()
                .lessonNo(bookingTx.nextLessonNo())
                .kind(LessonKind.TRIAL)
                .status(LessonStatus.BOOKED)
                .enquiryId(cmd.enquiryId())
                .learnerName(cmd.learnerName())
                .learnerPhone(cmd.learnerPhone())
                .vehicleType(type)
                .instructorId(chosenInstr.getId())
                .instructorName(chosenInstr.getFullName())
                .instructorPhone(chosenInstr.getPhone())
                .instructorEmail(chosenInstr.getEmail())
                .vehicleId(chosenVeh.getVehicleId())
                .vehicleCode(chosenVeh.getCode())
                .registrationNo(chosenVeh.getRegistrationNo())
                .lessonOn(lessonOn)
                .fromAt(fromAt)
                .toAt(toAt)
                .busyFromAt(busyFromAt)
                .busyToAt(busyToAt)
                .lessonMinutes(minutes)
                .pickupRequired(cmd.pickupRequired())
                .pickupAddress(cmd.pickupAddress())
                .bookedVia(BookedVia.STAFF)
                .confirmationStatus(ConfirmationStatus.PENDING)
                .build();
        trial = lessonRepository.saveAndFlush(trial);

        changeLogRepository.save(LessonChangeLog.builder()
                .lessonId(trial.getId())
                .lessonNo(trial.getLessonNo())
                .action(LessonChangeAction.BOOKED)
                .newValue("TRIAL at " + notifier.formatIst(fromAt))
                .doneAt(now)
                .build());

        eventPublisher.publishEvent(new TrialUpdated(
                trial.getId(), cmd.enquiryId(), trial.getFromAt(),
                trial.getInstructorName(), "BOOKED", null, now
        ));
        return new BookedTrialResult(trial.getId(), trial.getFromAt(), trial.getInstructorName(), "BOOKED");
    }

    @Override
    @Transactional
    public void cancelTrial(UUID trialLessonId, String reason) {
        if (trialLessonId == null) {
            return; // Rule 62: never throw
        }
        Lesson lesson = lessonRepository.findByIdForUpdate(trialLessonId).orElse(null);
        if (lesson == null || lesson.getKind() != LessonKind.TRIAL || lesson.isClosed()) {
            return;
        }
        Instant now = Instant.now();
        lesson.setStatus(LessonStatus.CANCELLED);
        lesson.setCancelledAt(now);
        lesson.setCancelledBy(CancelledBy.SCHOOL);
        lesson.setCancelReason(reason);
        lesson.setClosedAt(now);
        lessonRepository.saveAndFlush(lesson);
        bookingTx.closeOpenCallTask(lesson.getId(), CallTaskClosedReason.LESSON_CANCELLED, now, null);

        if (lesson.getEnquiryId() != null) {
            eventPublisher.publishEvent(new TrialUpdated(
                    lesson.getId(), lesson.getEnquiryId(), lesson.getFromAt(),
                    lesson.getInstructorName(), "CANCELLED", reason, now
            ));
        }
    }

    /**
     * Rules 63-66 & E5: holds a test-day car using FOR UPDATE locks in strict order so concurrent
     * calls never poison the learner module's transaction. NEVER throws.
     */
    @Override
    @Transactional
    public ReservedTestCarResult reserveTestCar(ReserveTestCarCommand cmd) {
        try {
            if (cmd.rtoTestId() == null || cmd.learnerId() == null || cmd.slotAt() == null) {
                return new ReservedTestCarResult(null, null, null, false, "Missing test details.");
            }
            Optional<Lesson> existing = lessonRepository.findOpenTestCarForRtoTest(cmd.rtoTestId());
            if (existing.isPresent()) {
                Lesson l = existing.get();
                return new ReservedTestCarResult(l.getVehicleId(), l.getVehicleCode(), l.getId(), true, null);
            }

            TrainingVehicleType type = PackageService.parseVehicleType(cmd.vehicleType());
            boolean isCar = type == TrainingVehicleType.CAR;
            // Strict lock order (section 7.2): 1. instructors, 2. vehicles, 3. learner's packages
            List<Instructor> lockedInstructors = instructorRepository.findActiveForVehicleTypeForUpdate(isCar);
            List<BookableVehicle> lockedVehicles = vehicleRepository.findBookableByTypeForUpdate(type);
            List<LessonPackage> learnerPkgs = packageRepository.findByLearnerIdForUpdate(cmd.learnerId());

            int travel = settings.testCarTravelMinutes();
            int hold = settings.testCarHoldMinutes();
            Instant fromAt = cmd.slotAt();
            Instant toAt = fromAt.plus(Duration.ofMinutes(hold));
            Instant busyFromAt = fromAt.minus(Duration.ofMinutes(travel));
            Instant busyToAt = toAt.plus(Duration.ofMinutes(travel));
            LocalDate lessonOn = BusinessTime.toBusinessDate(fromAt);

            // Rule 64: check learner clash first (never try to insert!)
            if (lessonRepository.existsLearnerClash(cmd.learnerId(), fromAt, toAt, null)) {
                return new ReservedTestCarResult(null, null, null, false,
                        "Learner already has a lesson booked at the test time.");
            }

            LessonPackage pkg = learnerPkgs.stream()
                    .filter(p -> p.getVehicleType() == type)
                    .findFirst()
                    .orElse(null);
            UUID usualVehicleId = pkg != null ? pkg.getUsualVehicleId() : null;
            UUID usualInstructorId = pkg != null ? pkg.getUsualInstructorId() : null;

            BookableVehicle chosenVeh = null;
            if (usualVehicleId != null) {
                BookableVehicle usual = lockedVehicles.stream()
                        .filter(v -> usualVehicleId.equals(v.getVehicleId()))
                        .findFirst()
                        .orElse(null);
                if (usual != null && !blockRepository.existsActiveOverlap(usual.getVehicleId(), busyFromAt, busyToAt)) {
                    if (!lessonRepository.existsVehicleClash(usual.getVehicleId(), busyFromAt, busyToAt, null)) {
                        chosenVeh = usual; // Step 1: usual car is free!
                    } else if (tryDisplaceNormalLessonsOffCar(usual, busyFromAt, busyToAt, lockedVehicles)) {
                        chosenVeh = usual; // Step 2: displaced normal lessons to other free cars!
                    }
                }
            }

            // Step 3: any other free car of the same type
            if (chosenVeh == null) {
                for (BookableVehicle v : lockedVehicles) {
                    if (!blockRepository.existsActiveOverlap(v.getVehicleId(), busyFromAt, busyToAt)
                            && !lessonRepository.existsVehicleClash(v.getVehicleId(), busyFromAt, busyToAt, null)) {
                        chosenVeh = v;
                        break;
                    }
                }
            }
            if (chosenVeh == null) {
                return new ReservedTestCarResult(null, null, null, false, "No vehicle is free at test time.");
            }

            // Rule 65: add usual instructor if free; otherwise leave empty
            Instructor chosenInstr = null;
            if (usualInstructorId != null) {
                Instructor ui = lockedInstructors.stream()
                        .filter(i -> usualInstructorId.equals(i.getId()))
                        .findFirst()
                        .orElse(null);
                if (ui != null && isInstructorFreeForTestDay(ui, lessonOn, busyFromAt, busyToAt)) {
                    chosenInstr = ui;
                }
            }

            Lesson testLesson = Lesson.builder()
                    .lessonNo(bookingTx.nextLessonNo())
                    .kind(LessonKind.TEST_DAY)
                    .status(LessonStatus.BOOKED)
                    .packageId(pkg != null ? pkg.getId() : null)
                    .enrolmentId(pkg != null ? pkg.getEnrolmentId() : null)
                    .rtoTestId(cmd.rtoTestId())
                    .learnerId(cmd.learnerId())
                    .learnerName(cmd.learnerName())
                    .learnerPhone(pkg != null ? pkg.getLearnerPhone() : null)
                    .learnerEmail(pkg != null ? pkg.getLearnerEmail() : null)
                    .courseCode(pkg != null ? pkg.getCourseCode() : null)
                    .courseName(pkg != null ? pkg.getCourseName() : null)
                    .vehicleType(type)
                    .instructorId(chosenInstr != null ? chosenInstr.getId() : null)
                    .instructorName(chosenInstr != null ? chosenInstr.getFullName() : null)
                    .instructorPhone(chosenInstr != null ? chosenInstr.getPhone() : null)
                    .instructorEmail(chosenInstr != null ? chosenInstr.getEmail() : null)
                    .vehicleId(chosenVeh.getVehicleId())
                    .vehicleCode(chosenVeh.getCode())
                    .registrationNo(chosenVeh.getRegistrationNo())
                    .lessonOn(lessonOn)
                    .fromAt(fromAt)
                    .toAt(toAt)
                    .busyFromAt(busyFromAt)
                    .busyToAt(busyToAt)
                    .lessonMinutes(hold)
                    .pickupRequired(false)
                    .bookedVia(BookedVia.SYSTEM)
                    .confirmationStatus(ConfirmationStatus.PENDING)
                    .build();
            testLesson = lessonRepository.saveAndFlush(testLesson);
            changeLogRepository.save(LessonChangeLog.builder()
                    .lessonId(testLesson.getId())
                    .lessonNo(testLesson.getLessonNo())
                    .action(LessonChangeAction.BOOKED)
                    .newValue("TEST_DAY car " + chosenVeh.getCode()
                            + (cmd.rtoOffice() != null ? " @ " + cmd.rtoOffice() : ""))
                    .doneAt(Instant.now())
                    .build());

            return new ReservedTestCarResult(chosenVeh.getVehicleId(), chosenVeh.getCode(), testLesson.getId(), true, null);
        } catch (Exception ex) {
            log.warn("Could not reserve test-day car for rtoTestId={}: {}", cmd.rtoTestId(), ex.getMessage());
            return new ReservedTestCarResult(null, null, null, false, "Could not reserve a test-day car right now.");
        }
    }

    /**
     * Step 2 of rule 63: moves overlapping normal (PACKAGE/EXTRA) lessons off the usual car ONLY if
     * every single one of them can move to another free car at the same time.
     * Flushes updates BEFORE caller inserts TEST_DAY lesson (trap 3 of section 7.3!).
     */
    private boolean tryDisplaceNormalLessonsOffCar(BookableVehicle usual, Instant busyFrom, Instant busyTo,
                                                   List<BookableVehicle> allVehicles) {
        List<Lesson> overlapping = lessonRepository.findBookedForVehicleOverlapping(usual.getVehicleId(), busyFrom, busyTo);
        if (overlapping.isEmpty()) {
            return true;
        }
        // Only displace normal lessons (never another TEST_DAY or TRIAL)
        for (Lesson l : overlapping) {
            if (l.getKind() != LessonKind.PACKAGE && l.getKind() != LessonKind.EXTRA) {
                return false;
            }
        }
        Map<UUID, BookableVehicle> assignments = new HashMap<>();
        List<Lesson> plannedMoves = new ArrayList<>();
        for (Lesson l : overlapping) {
            BookableVehicle replacement = null;
            for (BookableVehicle candidate : allVehicles) {
                if (candidate.getVehicleId().equals(usual.getVehicleId())) {
                    continue;
                }
                if (blockRepository.existsActiveOverlap(candidate.getVehicleId(), l.getBusyFromAt(), l.getBusyToAt())) {
                    continue;
                }
                if (lessonRepository.existsVehicleClash(candidate.getVehicleId(), l.getBusyFromAt(), l.getBusyToAt(), l.getId())) {
                    continue;
                }
                boolean conflictsWithPlanned = false;
                for (Lesson pm : plannedMoves) {
                    BookableVehicle pv = assignments.get(pm.getId());
                    if (pv.getVehicleId().equals(candidate.getVehicleId())
                            && pm.getBusyFromAt().isBefore(l.getBusyToAt())
                            && pm.getBusyToAt().isAfter(l.getBusyFromAt())) {
                        conflictsWithPlanned = true;
                        break;
                    }
                }
                if (!conflictsWithPlanned) {
                    replacement = candidate;
                    break;
                }
            }
            if (replacement == null) {
                return false; // Can't move ALL of them — abort without modifying anything!
            }
            assignments.put(l.getId(), replacement);
            plannedMoves.add(l);
        }

        Instant now = Instant.now();
        for (Lesson l : plannedMoves) {
            BookableVehicle target = assignments.get(l.getId());
            String oldCode = l.getVehicleCode();
            l.setVehicleId(target.getVehicleId());
            l.setVehicleCode(target.getCode());
            l.setRegistrationNo(target.getRegistrationNo());
            lessonRepository.save(l);

            LessonChangeLog logEntry = changeLogRepository.save(LessonChangeLog.builder()
                    .lessonId(l.getId())
                    .lessonNo(l.getLessonNo())
                    .action(LessonChangeAction.VEHICLE_CHANGED)
                    .oldValue(oldCode)
                    .newValue(target.getCode())
                    .reason("Car reserved for RTO test day")
                    .doneAt(now)
                    .build());
            notifier.notifyLearner(
                    l.getLearnerName(), l.getLearnerPhone(), l.getLearnerEmail(),
                    "LESSON_CHANGED", "Car updated",
                    "Your car for lesson " + l.getLessonNo() + " on " + notifier.formatIst(l.getFromAt())
                            + " has changed from " + oldCode + " to " + target.getCode() + ".",
                    "LESSON", l.getId(), "LESSON_CHANGED:" + logEntry.getId() + ":L", false
            );
        }
        // CRITICAL trap 3: flush UPDATEs before caller INSERTs the TEST_DAY lesson!
        lessonRepository.flush();
        return true;
    }

    private boolean isInstructorFreeForTestDay(Instructor i, LocalDate lessonOn, Instant busyFrom, Instant busyTo) {
        if (leaveRepository.existsActiveOverlap(i.getId(), busyFrom, busyTo)) {
            return false;
        }
        if (holdRepository.existsOverlap(HoldPersonType.INSTRUCTOR, i.getId(), busyFrom, busyTo, null)) {
            return false;
        }
        if (lessonRepository.existsInstructorClash(i.getId(), busyFrom, busyTo, null)) {
            return false;
        }
        List<InstructorShift> shifts = shiftRepository.findForInstructorsInDateRange(List.of(i.getId()), lessonOn, lessonOn);
        return InstructorService.fitsInShifts(shifts, lessonOn, busyFrom, busyTo);
    }

    @Override
    @Transactional
    public void releaseTestCar(UUID testLessonId, String reason) {
        if (testLessonId == null) {
            return; // Rule 62: never throw
        }
        Lesson lesson = lessonRepository.findByIdForUpdate(testLessonId).orElse(null);
        if (lesson == null || lesson.getKind() != LessonKind.TEST_DAY || lesson.isClosed()) {
            return;
        }
        Instant now = Instant.now();
        lesson.setStatus(LessonStatus.CANCELLED);
        lesson.setCancelledAt(now);
        lesson.setCancelledBy(CancelledBy.SCHOOL);
        lesson.setCancelReason(reason);
        lesson.setClosedAt(now);
        lessonRepository.saveAndFlush(lesson);
        bookingTx.closeOpenCallTask(lesson.getId(), CallTaskClosedReason.LESSON_CANCELLED, now, null);
    }

    @Override
    @Transactional(readOnly = true)
    public boolean hasFutureLessons(UUID vehicleId) {
        if (vehicleId == null) {
            return false;
        }
        return lessonRepository.hasFutureLessonsForVehicle(vehicleId, Instant.now());
    }

    /**
     * Ready to expose on TrainingApi once the coordinator adds findActiveInstructor(email) (section 2 #3).
     */
    @Transactional(readOnly = true)
    public Optional<InstructorContact> findActiveInstructor(String email) {
        if (email == null || email.isBlank()) {
            return Optional.empty();
        }
        return instructorRepository.findByEmailIgnoreCase(email)
                .filter(Instructor::isActive)
                .map(i -> new InstructorContact(i.getId(), i.getFullName(), i.getPhone(), i.getEmail()));
    }

    public record InstructorContact(UUID id, String fullName, String phone, String email) {
    }
}
