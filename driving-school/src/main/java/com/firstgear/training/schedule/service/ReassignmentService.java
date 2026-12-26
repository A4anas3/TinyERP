package com.firstgear.training.schedule.service;

import com.firstgear.shared.event.LessonsReassigned;
import com.firstgear.training.schedule.entity.BookableVehicle;
import com.firstgear.training.schedule.entity.CallTaskType;
import com.firstgear.training.schedule.entity.ConfirmationStatus;
import com.firstgear.training.schedule.entity.HoldPersonType;
import com.firstgear.training.schedule.entity.Instructor;
import com.firstgear.training.schedule.entity.InstructorGender;
import com.firstgear.training.schedule.entity.InstructorLeave;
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
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Moves displaced lessons to another free instructor or vehicle at the EXACT same time (rules 41-50).
 * Each lesson runs in its own REQUIRES_NEW transaction so one clash never undoes a leave or breakdown.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class ReassignmentService {

    public static final int MAX_REASSIGN_TRIES = 12;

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
    private final CallTaskService callTaskService;
    private final TrainingNotifier notifier;
    private final ApplicationEventPublisher eventPublisher;
    private final PlatformTransactionManager txManager;

    private TransactionTemplate requiresNewTx() {
        TransactionTemplate tt = new TransactionTemplate(txManager);
        tt.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        return tt;
    }

    public void processEvent(ReassignmentRequestedEvent event) {
        if (event.lessonIds() != null) {
            for (UUID lessonId : event.lessonIds()) {
                try {
                    boolean isVehLost = ReassignmentRequestedEvent.MODE_VEHICLE_LOST.equals(event.mode());
                    Boolean moved = requiresNewTx().execute(status ->
                            reassignOne(lessonId, isVehLost, event.sourceRef(), event.reason()));
                    log.debug("Reassign attempt lessonId={} sourceRef={} moved={}", lessonId, event.sourceRef(), moved);
                } catch (Exception ex) {
                    log.warn("Failed to reassign lessonId={} for sourceRef={}: {}",
                            lessonId, event.sourceRef(), ex.getMessage());
                }
            }
        }
        if (event.leaveId() != null) {
            requiresNewTx().executeWithoutResult(status -> updateLeaveCounts(event.leaveId(), event.sourceRef()));
        }
        if (event.breakdownId() != null) {
            requiresNewTx().executeWithoutResult(status ->
                    publishBreakdownTotals(event.breakdownId(), event.vehicleId(), event.sourceRef()));
        }
    }

    public boolean reassignOne(UUID lessonId, boolean vehicleLost, String sourceRef, String reason) {
        Lesson hint = lessonRepository.findById(lessonId).orElse(null);
        if (hint == null || hint.getStatus() != LessonStatus.NEEDS_REASSIGNMENT) {
            return false;
        }
        boolean isCar = hint.getVehicleType() == TrainingVehicleType.CAR;
        List<Instructor> lockedInstructors = instructorRepository.findActiveForVehicleTypeForUpdate(isCar);
        List<BookableVehicle> lockedVehicles = vehicleRepository.findBookableByTypeForUpdate(hint.getVehicleType());
        Lesson lesson = lessonRepository.findByIdForUpdate(lessonId).orElse(null);
        if (lesson == null || lesson.getStatus() != LessonStatus.NEEDS_REASSIGNMENT) {
            return false;
        }
        LessonPackage pkg = lesson.getPackageId() == null ? null : packageRepository.findById(lesson.getPackageId()).orElse(null);
        Instant now = Instant.now();
        lesson.setReassignTries(lesson.getReassignTries() + 1);

        boolean needsInstr = lesson.getInstructorId() == null && lesson.getKind() != LessonKind.TEST_DAY;
        boolean needsVeh = lesson.getVehicleId() == null;
        int busyMinutes = (int) Duration.between(lesson.getBusyFromAt(), lesson.getBusyToAt()).toMinutes();

        Instructor chosenInstr = null;
        if (needsInstr) {
            boolean womanOnly = pkg != null && pkg.isWantsWomanInstructor();
            for (Instructor i : lockedInstructors) {
                if (womanOnly && i.getGender() != InstructorGender.FEMALE) {
                    continue;
                }
                if (rateRepository.findEffectiveRate(i.getId(), lesson.getLessonOn()).isEmpty()) {
                    continue;
                }
                List<InstructorShift> shifts = shiftRepository.findForInstructorsInDateRange(
                        List.of(i.getId()), lesson.getLessonOn(), lesson.getLessonOn());
                if (!InstructorService.fitsInShifts(shifts, lesson.getLessonOn(), lesson.getBusyFromAt(), lesson.getBusyToAt())) {
                    continue;
                }
                if (leaveRepository.existsActiveOverlap(i.getId(), lesson.getBusyFromAt(), lesson.getBusyToAt())) {
                    continue;
                }
                if (holdRepository.existsOverlap(HoldPersonType.INSTRUCTOR, i.getId(), lesson.getBusyFromAt(), lesson.getBusyToAt(), null)) {
                    continue;
                }
                if (lessonRepository.existsInstructorClash(i.getId(), lesson.getBusyFromAt(), lesson.getBusyToAt(), lesson.getId())) {
                    continue;
                }
                int usedMin = lessonRepository.sumInstructorBusyMinutesOnDate(i.getId(), lesson.getLessonOn(), lesson.getId());
                if (usedMin + busyMinutes > i.getMaxMinutesPerDay()) {
                    continue;
                }
                chosenInstr = i;
                break;
            }
        }

        BookableVehicle chosenVeh = null;
        if (needsVeh) {
            // Keep lock acquisition in ID order. Rank only after locks are held.
            var loads = new java.util.HashMap<java.util.UUID, Long>();
            lessonRepository.vehicleLoads(lesson.getLessonOn().minusDays(29), lesson.getLessonOn())
                    .forEach(row -> loads.put(row.getVehicleId(), row.getLessons()));
            var ranked = lockedVehicles.stream().sorted(java.util.Comparator.comparingLong(
                    v -> loads.getOrDefault(v.getVehicleId(), 0L))).toList();
            for (BookableVehicle v : ranked) {
                if (blockRepository.existsActiveOverlap(v.getVehicleId(), lesson.getBusyFromAt(), lesson.getBusyToAt())) {
                    continue;
                }
                if (lessonRepository.existsVehicleClash(v.getVehicleId(), lesson.getBusyFromAt(), lesson.getBusyToAt(), lesson.getId())) {
                    continue;
                }
                chosenVeh = v;
                break;
            }
        }

        boolean instrSatisfied = !needsInstr || chosenInstr != null;
        boolean vehSatisfied = !needsVeh || chosenVeh != null;

        if (!instrSatisfied || !vehSatisfied) {
            lessonRepository.saveAndFlush(lesson);
            // Rule 44: never change time automatically. Alert staff URGENT & create NEW_TIME_NEEDED task.
            notifier.notifyStaff(
                    "LESSON_NEEDS_ATTENTION",
                    "Lesson needs attention",
                    "No replacement found for " + lesson.getLessonNo() + " at "
                            + notifier.formatIst(lesson.getFromAt()) + " (" + lesson.getAttentionReason() + ").",
                    "LESSON", lesson.getId(),
                    "LESSON_ATTENTION:" + lesson.getId() + ":" + (sourceRef != null ? sourceRef : "RETRY"),
                    true
            );
            callTaskService.upsertCallTask(
                    lesson, pkg, CallTaskType.NEW_TIME_NEEDED,
                    (lesson.getAttentionReason() != null ? lesson.getAttentionReason() : "Replacement unavailable")
                            + ". Call learner to pick a new time.",
                    1, now, now
            );
            return false;
        }

        StringBuilder changeDesc = new StringBuilder();
        if (chosenInstr != null) {
            lesson.setInstructorId(chosenInstr.getId());
            lesson.setInstructorName(chosenInstr.getFullName());
            lesson.setInstructorPhone(chosenInstr.getPhone());
            lesson.setInstructorEmail(chosenInstr.getEmail());
            changeDesc.append("New instructor: ").append(chosenInstr.getFullName());
        }
        if (chosenVeh != null) {
            if (!changeDesc.isEmpty()) changeDesc.append(". ");
            lesson.setVehicleId(chosenVeh.getVehicleId());
            lesson.setVehicleCode(chosenVeh.getCode());
            lesson.setRegistrationNo(chosenVeh.getRegistrationNo());
            changeDesc.append("New vehicle: ").append(chosenVeh.getCode());
        }
        lesson.setStatus(LessonStatus.BOOKED);
        String prevReason = lesson.getAttentionReason();
        lesson.setAttentionReason(null);
        lesson.setAttentionRef(null);

        boolean nearStart = chosenInstr != null
                ? lesson.getFromAt().isBefore(now.plus(Duration.ofHours(12)))
                : lesson.getFromAt().isBefore(now.plus(Duration.ofMinutes(60)));
        lesson.setConfirmationStatus(ConfirmationStatus.PENDING);
        lesson.setConfirmedAt(null);
        lesson.setConfirmedVia(null);
        lesson.setConfirmedByEmail(null);
        lesson = lessonRepository.saveAndFlush(lesson);

        LessonChangeLog logEntry = changeLogRepository.save(LessonChangeLog.builder()
                .lessonId(lesson.getId())
                .lessonNo(lesson.getLessonNo())
                .action(chosenInstr != null ? LessonChangeAction.INSTRUCTOR_CHANGED : LessonChangeAction.VEHICLE_CHANGED)
                .newValue(changeDesc.toString())
                .reason(reason)
                .sourceRef(sourceRef)
                .doneAt(now)
                .build());

        if (nearStart || chosenVeh != null) {
            callTaskService.upsertCallTask(
                    lesson, pkg, CallTaskType.CHANGE_NOTICE,
                    (prevReason != null ? prevReason + ". " : "") + changeDesc,
                    nearStart ? 1 : 2, now, now
            );
        }

        notifier.notifyLearner(
                lesson.getLearnerName(), lesson.getLearnerPhone(), lesson.getLearnerEmail(),
                "LESSON_CHANGED", "Lesson updated",
                "Update for " + lesson.getLessonNo() + " on " + notifier.formatIst(lesson.getFromAt())
                        + ": " + changeDesc + ". Please confirm whether this works for you.",
                "LESSON", lesson.getId(), "LESSON_CHANGED:" + logEntry.getId() + ":L", nearStart
        );
        if (lesson.getInstructorEmail() != null) {
            notifier.notifyInstructor(
                    lesson.getInstructorName(), lesson.getInstructorPhone(), lesson.getInstructorEmail(),
                    "LESSON_CHANGED", "Lesson assignment updated",
                    lesson.getLessonNo() + " on " + notifier.formatIst(lesson.getFromAt()) + ": " + changeDesc,
                    "LESSON", lesson.getId(), "LESSON_CHANGED:" + logEntry.getId() + ":NI", nearStart
            );
        }

        // Note (section 2 #5): when TestCarChanged event is added to shared.event by coordinator,
        // publish TestCarChanged here for lesson.getKind() == LessonKind.TEST_DAY.
        return true;
    }

    public void updateLeaveCounts(UUID leaveId, String sourceRef) {
        InstructorLeave leave = leaveRepository.findById(leaveId).orElse(null);
        if (leave == null) {
            return;
        }
        long affected = changeLogRepository.countDistinctLessonsBySourceRef(sourceRef);
        long pending = changeLogRepository.countPendingByAttentionRef(sourceRef);
        leave.setLessonsAffected((int) affected);
        leave.setLessonsPending((int) pending);
        leave.setLessonsMoved((int) Math.max(0, affected - pending));
        leaveRepository.save(leave);
    }

    /**
     * Rule 49 & test 24: always publishes TOTALS for the breakdown, never deltas.
     */
    public void publishBreakdownTotals(UUID breakdownId, UUID vehicleId, String sourceRef) {
        long affected = changeLogRepository.countDistinctLessonsBySourceRef(sourceRef);
        long pending = changeLogRepository.countPendingByAttentionRef(sourceRef);
        long moved = Math.max(0, affected - pending);
        eventPublisher.publishEvent(new LessonsReassigned(
                breakdownId,
                vehicleId,
                (int) affected,
                (int) moved,
                (int) pending,
                Instant.now()
        ));
    }

    public int retryPending() {
        Instant now = Instant.now();
        Instant until = now.plus(Duration.ofHours(48));
        List<Lesson> waiting = lessonRepository.findRetryableNeedsReassignment(now, until, MAX_REASSIGN_TRIES);
        int moved = 0;
        for (Lesson l : waiting) {
            boolean vehLost = l.getVehicleId() == null;
            Boolean ok = requiresNewTx().execute(status ->
                    reassignOne(l.getId(), vehLost, l.getAttentionRef(), "Retry"));
            if (Boolean.TRUE.equals(ok)) {
                moved++;
                if (l.getAttentionRef() != null && l.getAttentionRef().startsWith("BREAKDOWN:")) {
                    UUID breakdownId = VehicleCopyService.parseBreakdownId(l.getAttentionRef());
                    if (breakdownId != null) {
                        requiresNewTx().executeWithoutResult(status ->
                                publishBreakdownTotals(breakdownId, null, l.getAttentionRef()));
                    }
                } else if (l.getAttentionRef() != null && l.getAttentionRef().startsWith("LEAVE:")) {
                    try {
                        UUID leaveId = UUID.fromString(l.getAttentionRef().substring("LEAVE:".length()).trim());
                        requiresNewTx().executeWithoutResult(status ->
                                updateLeaveCounts(leaveId, l.getAttentionRef()));
                    } catch (IllegalArgumentException ignored) {
                    }
                }
            }
        }
        return moved;
    }
}
