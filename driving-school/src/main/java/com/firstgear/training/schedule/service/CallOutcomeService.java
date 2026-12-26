package com.firstgear.training.schedule.service;

import com.firstgear.shared.exception.BadRequestException;
import com.firstgear.shared.exception.ConflictException;
import com.firstgear.shared.exception.ResourceNotFoundException;
import com.firstgear.shared.security.CurrentUserProvider;
import com.firstgear.training.schedule.dto.request.RecordCallRequest;
import com.firstgear.training.schedule.dto.response.CallResultResponse;
import com.firstgear.training.schedule.dto.response.CallTaskSummaryResponse;
import com.firstgear.training.schedule.entity.BookedVia;
import com.firstgear.training.schedule.entity.CallLog;
import com.firstgear.training.schedule.entity.CallOutcome;
import com.firstgear.training.schedule.entity.CallTask;
import com.firstgear.training.schedule.entity.CallTaskClosedReason;
import com.firstgear.training.schedule.entity.CallTaskStatus;
import com.firstgear.training.schedule.entity.CallTaskType;
import com.firstgear.training.schedule.entity.CancelledBy;
import com.firstgear.training.schedule.entity.ConfirmationStatus;
import com.firstgear.training.schedule.entity.ConfirmationVia;
import com.firstgear.training.schedule.entity.Lesson;
import com.firstgear.training.schedule.entity.LessonChangeAction;
import com.firstgear.training.schedule.entity.LessonChangeLog;
import com.firstgear.training.schedule.entity.LessonPackage;
import com.firstgear.training.schedule.entity.LessonStatus;
import com.firstgear.training.schedule.mapper.TrainingMapper;
import com.firstgear.training.schedule.repository.CallLogRepository;
import com.firstgear.training.schedule.repository.CallTaskRepository;
import com.firstgear.training.schedule.repository.LessonChangeLogRepository;
import com.firstgear.training.schedule.repository.LessonPackageRepository;
import com.firstgear.training.schedule.repository.LessonRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Handles saving an operator call outcome and applying the linked lesson change atomically (section 10.4).
 */
@Service
@RequiredArgsConstructor
public class CallOutcomeService {

    private final CallTaskRepository callTaskRepository;
    private final CallLogRepository callLogRepository;
    private final LessonRepository lessonRepository;
    private final LessonPackageRepository packageRepository;
    private final LessonChangeLogRepository changeLogRepository;
    private final BookingTx bookingTx;
    private final SlotFinder slotFinder;
    private final TrainingSettings settings;
    private final TrainingNotifier notifier;
    private final TrainingMapper mapper;
    private final CurrentUserProvider currentUserProvider;
    private final TransactionTemplate txTemplate;

    /**
     * Intentionally handles RESCHEDULED and CANCELLED cleanly so a SLOT_TAKEN clash saves NO call log (rule C11).
     */
    public CallResultResponse recordCall(UUID taskId, RecordCallRequest req) {
        // Idempotency check by requestKey (test 41)
        Optional<CallLog> existingLog = callLogRepository.findByRequestKey(req.requestKey());
        if (existingLog.isPresent()) {
            return buildExistingResult(existingLog.get());
        }

        // Validate outcome-specific required fields (section 12)
        validateRequest(req);

        String rawCaller = currentUserProvider.currentEmailOrNull();
        final String caller = (rawCaller == null || rawCaller.isBlank()) ? "staff@firstgear.local" : rawCaller;
        Instant now = Instant.now();

        if (req.outcome() == CallOutcome.RESCHEDULED) {
            return handleRescheduled(taskId, req, caller, now);
        }
        if (req.outcome() == CallOutcome.CANCELLED) {
            return handleCancelled(taskId, req, caller, now);
        }
        return txTemplate.execute(status -> handleNonRescheduledInTx(taskId, req, caller, now));
    }

    private CallResultResponse handleCancelled(UUID taskId, RecordCallRequest req, String caller, Instant now) {
        return txTemplate.execute(status -> {
            Optional<CallLog> again = callLogRepository.findByRequestKey(req.requestKey());
            if (again.isPresent()) {
                return buildExistingResult(again.get());
            }

            CallTask taskSnapshot = callTaskRepository.findById(taskId)
                    .orElseThrow(() -> new ResourceNotFoundException("CALL_TASK_NOT_FOUND", "Call task not found."));
            if (!taskSnapshot.isOpen()) {
                throw new ConflictException("CALL_TASK_CLOSED", "This call task is already closed.");
            }
            if (taskSnapshot.isClaimedByAnother(caller, now)) {
                throw new ConflictException("CALL_TASK_TAKEN",
                        "This call task is reserved by " + taskSnapshot.getClaimedByEmail() + ".");
            }
            boolean schoolInitiated = taskSnapshot.getTaskType() == CallTaskType.NEW_TIME_NEEDED
                    || taskSnapshot.getTaskType() == CallTaskType.CHANGE_NOTICE;

            // Cancel lesson and finalize call log/task in ONE transaction.
            // Strict lock order matches BookingTx: package -> lesson -> call_task.
            Lesson cancelled = bookingTx.cancelLessonInCurrentTx(
                    taskSnapshot.getLessonId(),
                    schoolInitiated ? CancelledBy.SCHOOL : CancelledBy.LEARNER,
                    req.cancelReason(),
                    req.acceptLateCount(),
                    req.waiveLate(),
                    req.lessonVersion(),
                    caller,
                    true,
                    schoolInitiated,
                    false
            );
            boolean counted = cancelled.getStatus() == LessonStatus.LATE_CANCELLED;
            return finalizeCancelledTask(taskId, taskSnapshot.getLessonId(), req, caller, now, cancelled, counted);
        });
    }

    private CallResultResponse finalizeCancelledTask(UUID taskId, UUID expectedLessonId, RecordCallRequest req,
                                                     String caller, Instant now, Lesson cancelled, boolean counted) {
        CallTask task = callTaskRepository.findByIdForUpdate(taskId)
                .orElseThrow(() -> new ResourceNotFoundException("CALL_TASK_NOT_FOUND", "Call task not found."));
        if (!task.isOpen()) {
            throw new ConflictException("CALL_TASK_CLOSED", "This call task is already closed.");
        }
        if (task.isClaimedByAnother(caller, now)) {
            throw new ConflictException("CALL_TASK_TAKEN",
                    "This call task is reserved by " + task.getClaimedByEmail() + ".");
        }
        if (!task.getLessonId().equals(expectedLessonId)) {
            throw new ConflictException("CALL_TASK_CHANGED", "This call task changed while recording the call. Refresh and retry.");
        }
        int attemptNo = task.getAttempts() + 1;
        task.setStatus(CallTaskStatus.CANCELLED);
        task.setClosedAt(now);
        task.setClosedByEmail(caller);
        task.setClosedReason(CallTaskClosedReason.LESSON_CANCELLED);
        task.setClaimedByEmail(null);
        task.setClaimedUntil(null);
        task.setNextCallAt(null);
        task.setLastCalledAt(now);
        task.setLastCalledByEmail(caller);
        task.setLastOutcome(req.outcome().name());
        task.setLastNote(req.note());
        task = callTaskRepository.saveAndFlush(task);

        Lesson lesson = lessonRepository.findByIdForUpdate(cancelled.getId())
                .orElseThrow(() -> new ResourceNotFoundException("LESSON_NOT_FOUND", "Lesson not found."));
        lesson.setLastCallAt(now);
        lesson.setLastCallOutcome(req.outcome().name());
        lesson = lessonRepository.saveAndFlush(lesson);

        CallLog log = callLogRepository.saveAndFlush(CallLog.builder()
                .callTaskId(task.getId())
                .lessonId(lesson.getId())
                .lessonNo(lesson.getLessonNo())
                .contactName(task.getContactName())
                .phoneCalled(task.getContactPhone())
                .attemptNo(attemptNo)
                .calledByEmail(caller)
                .calledAt(now)
                .spokeTo(req.spokeTo())
                .outcome(req.outcome())
                .note(req.note())
                .countedAsUsed(counted)
                .requestKey(req.requestKey())
                .build());

        List<CallTaskSummaryResponse> otherOpen = callTaskRepository
                .findOtherOpenByPhone(task.getContactPhone(), task.getId())
                .stream().map(t -> mapper.toCallTaskSummary(t, now)).toList();
        return new CallResultResponse(
                mapper.toCallTaskSummary(task, now),
                mapper.toLessonSummary(lesson),
                mapper.toCallLogResponse(log),
                otherOpen
        );
    }

    private CallResultResponse handleRescheduled(UUID taskId, RecordCallRequest req, String caller, Instant now) {
        AtomicReference<Lesson> lessonHintRef = new AtomicReference<>();
        try {
            return txTemplate.execute(status -> {
                Optional<CallLog> again = callLogRepository.findByRequestKey(req.requestKey());
                if (again.isPresent()) {
                    return buildExistingResult(again.get());
                }

                CallTask taskSnapshot = callTaskRepository.findById(taskId)
                        .orElseThrow(() -> new ResourceNotFoundException("CALL_TASK_NOT_FOUND", "Call task not found."));
                if (!taskSnapshot.isOpen()) {
                    throw new ConflictException("CALL_TASK_CLOSED", "This call task is already closed.");
                }
                if (taskSnapshot.isClaimedByAnother(caller, now)) {
                    throw new ConflictException("CALL_TASK_TAKEN",
                            "This call task is reserved by " + taskSnapshot.getClaimedByEmail() + ".");
                }
                Lesson lessonHint = lessonRepository.findById(taskSnapshot.getLessonId())
                        .orElseThrow(() -> new ResourceNotFoundException("LESSON_NOT_FOUND", "Lesson not found."));
                lessonHintRef.set(lessonHint);
                Instant oldFrom = lessonHint.getFromAt();
                boolean schoolInitiated = taskSnapshot.getTaskType() == CallTaskType.NEW_TIME_NEEDED
                        || taskSnapshot.getTaskType() == CallTaskType.CHANGE_NOTICE;

                // Move lesson and finalize call log/task in ONE transaction.
                // Strict lock order matches BookingTx: instructors -> vehicles -> packages -> lesson -> call_task.
                BookingTx.TxBookingResult moveResult = bookingTx.moveLessonInCurrentTx(
                        lessonHint.getId(), req.newFromAt(), req.instructorId(), null,
                        req.acceptLateCount(), req.waiveLate() || schoolInitiated,
                        req.note() != null ? req.note() : "Rescheduled during call",
                        true, req.lessonVersion(),
                        BookedVia.STAFF, caller, true, true,
                        false
                );
                boolean counted = !moveResult.lesson().getId().equals(lessonHint.getId());
                return finalizeRescheduledTask(taskId, taskSnapshot.getLessonId(), req, caller, now, moveResult.lesson(), oldFrom, counted);
            });
        } catch (DataIntegrityViolationException ex) {
            Lesson lessonHint = lessonHintRef.get();
            if (lessonHint != null && !isCallLogRequestKeyConflict(ex)) {
                throw slotTakenFor(lessonHint, req.newFromAt());
            }
            throw ex;
        } catch (ConflictException ex) {
            Lesson lessonHint = lessonHintRef.get();
            if (lessonHint != null && "SLOT_TAKEN".equals(ex.getCode()) && ex.getAlternativeSlots().isEmpty()) {
                throw slotTakenFor(lessonHint, req.newFromAt());
            }
            throw ex;
        }
    }

    private CallResultResponse finalizeRescheduledTask(UUID taskId, UUID expectedLessonId, RecordCallRequest req,
                                                         String caller, Instant now, Lesson movedLesson,
                                                         Instant oldFrom, boolean counted) {
        CallTask task = callTaskRepository.findByIdForUpdate(taskId)
                .orElseThrow(() -> new ResourceNotFoundException("CALL_TASK_NOT_FOUND", "Call task not found."));
        if (!task.isOpen()) {
            throw new ConflictException("CALL_TASK_CLOSED", "This call task is already closed.");
        }
        if (task.isClaimedByAnother(caller, now)) {
            throw new ConflictException("CALL_TASK_TAKEN",
                    "This call task is reserved by " + task.getClaimedByEmail() + ".");
        }
        if (!task.getLessonId().equals(expectedLessonId)) {
            throw new ConflictException("CALL_TASK_CHANGED", "This call task changed while recording the call. Refresh and retry.");
        }
        int attemptNo = task.getAttempts() + 1;
        task.setStatus(CallTaskStatus.RESCHEDULED);
        task.setClosedAt(now);
        task.setClosedByEmail(caller);
        task.setClosedReason(CallTaskClosedReason.LESSON_MOVED);
        task.setClaimedByEmail(null);
        task.setClaimedUntil(null);
        task.setNextCallAt(null);
        task.setLastCalledAt(now);
        task.setLastCalledByEmail(caller);
        task.setLastOutcome(req.outcome().name());
        task.setLastNote(req.note());
        task = callTaskRepository.saveAndFlush(task);

        CallLog log = callLogRepository.saveAndFlush(CallLog.builder()
                .callTaskId(task.getId())
                .lessonId(movedLesson.getId())
                .lessonNo(movedLesson.getLessonNo())
                .contactName(task.getContactName())
                .phoneCalled(task.getContactPhone())
                .attemptNo(attemptNo)
                .calledByEmail(caller)
                .calledAt(now)
                .spokeTo(req.spokeTo())
                .outcome(req.outcome())
                .note(req.note())
                .oldFromAt(oldFrom)
                .newFromAt(movedLesson.getFromAt())
                .countedAsUsed(counted)
                .requestKey(req.requestKey())
                .build());

        movedLesson.setLastCallAt(now);
        movedLesson.setLastCallOutcome(req.outcome().name());
        movedLesson = lessonRepository.saveAndFlush(movedLesson);

        List<CallTaskSummaryResponse> otherOpen = callTaskRepository
                .findOtherOpenByPhone(task.getContactPhone(), task.getId())
                .stream().map(t -> mapper.toCallTaskSummary(t, now)).toList();
        return new CallResultResponse(
                mapper.toCallTaskSummary(task, now),
                mapper.toLessonSummary(movedLesson),
                mapper.toCallLogResponse(log),
                otherOpen
        );
    }

    private static boolean isCallLogRequestKeyConflict(DataIntegrityViolationException ex) {
        String msg = ex.getMostSpecificCause() != null ? ex.getMostSpecificCause().getMessage() : ex.getMessage();
        return msg != null && (msg.contains("request_key") || msg.contains("call_log"));
    }

    private CallResultResponse handleNonRescheduledInTx(UUID taskId, RecordCallRequest req, String caller, Instant now) {
        Optional<CallLog> again = callLogRepository.findByRequestKey(req.requestKey());
        if (again.isPresent()) {
            return buildExistingResult(again.get());
        }

        CallTask task = callTaskRepository.findByIdForUpdate(taskId)
                .orElseThrow(() -> new ResourceNotFoundException("CALL_TASK_NOT_FOUND", "Call task not found."));
        if (!task.isOpen()) {
            throw new ConflictException("CALL_TASK_CLOSED", "This call task is already closed.");
        }
        if (task.isClaimedByAnother(caller, now)) {
            throw new ConflictException("CALL_TASK_TAKEN",
                    "This call task is reserved by " + task.getClaimedByEmail() + ".");
        }
        Lesson lesson = lessonRepository.findByIdForUpdate(task.getLessonId())
                .orElseThrow(() -> new ResourceNotFoundException("LESSON_NOT_FOUND", "Lesson not found."));

        boolean urgent = task.getPriority() == 1;
        boolean countedAsUsed = false;
        int attemptNo = task.getAttempts() + 1;

        switch (req.outcome()) {
            case CONFIRMED -> {
                task.setStatus(CallTaskStatus.CONFIRMED);
                task.setClosedAt(now);
                task.setClosedByEmail(caller);
                task.setNextCallAt(null);
                lesson.setConfirmationStatus(ConfirmationStatus.CONFIRMED);
                lesson.setConfirmedAt(now);
                lesson.setConfirmedVia(ConfirmationVia.CALL);
                lesson.setConfirmedByEmail(caller);
                changeLogRepository.save(LessonChangeLog.builder()
                        .lessonId(lesson.getId())
                        .lessonNo(lesson.getLessonNo())
                        .action(LessonChangeAction.CONFIRMED)
                        .newValue("CALL")
                        .reason(req.note())
                        .doneByEmail(caller)
                        .doneAt(now)
                        .build());
            }
            case NO_ANSWER, BUSY, SWITCHED_OFF -> {
                task.setAttempts(task.getAttempts() + 1);
                task.setStatus(CallTaskStatus.NO_ANSWER);
                lesson.setCallAttempts(lesson.getCallAttempts() + 1);
                if (task.getAttempts() >= settings.callMaxAttempts()) {
                    task.setNextCallAt(null);
                    lesson.setConfirmationStatus(ConfirmationStatus.NOT_REACHED);
                } else {
                    Instant retry = now.plus(Duration.ofMinutes(settings.callRetryMinutes()));
                    Instant clamped = settings.clampToCallingHours(retry, urgent);
                    // Rule C15: if next try falls past the lesson start, mark NOT_REACHED
                    if (!clamped.isBefore(lesson.getFromAt())) {
                        task.setNextCallAt(null);
                        lesson.setConfirmationStatus(ConfirmationStatus.NOT_REACHED);
                    } else {
                        task.setNextCallAt(clamped);
                    }
                }
            }
            case WRONG_NUMBER -> {
                task.setAttempts(task.getAttempts() + 1);
                task.setStatus(CallTaskStatus.NO_ANSWER);
                task.setWrongNumber(true);
                task.setNextCallAt(null);
                lesson.setCallAttempts(lesson.getCallAttempts() + 1);
                lesson.setConfirmationStatus(ConfirmationStatus.NOT_REACHED);
            }
            case CALLBACK -> {
                if (!req.callbackAt().isBefore(lesson.getFromAt())) {
                    throw new BadRequestException("CALLBACK_AFTER_LESSON", "Callback time must be before the lesson starts.");
                }
                task.setStatus(CallTaskStatus.CALLBACK);
                task.setNextCallAt(req.callbackAt());
            }
            case UNDECIDED -> {
                task.setStatus(CallTaskStatus.CALLED);
                Instant retry = now.plus(Duration.ofMinutes(settings.callRetryMinutes()));
                task.setNextCallAt(settings.clampToCallingHours(retry, urgent));
            }
            default -> throw new BadRequestException("UNSUPPORTED_OUTCOME", "Unsupported outcome: " + req.outcome());
        }

        task.setClaimedByEmail(null);
        task.setClaimedUntil(null);
        task.setLastCalledAt(now);
        task.setLastCalledByEmail(caller);
        task.setLastOutcome(req.outcome().name());
        task.setLastNote(req.note());
        task = callTaskRepository.saveAndFlush(task);

        lesson.setLastCallAt(now);
        lesson.setLastCallOutcome(req.outcome().name());
        if (req.outcome() != CallOutcome.CANCELLED) {
            lesson = lessonRepository.saveAndFlush(lesson);
        }

        CallLog log = callLogRepository.saveAndFlush(CallLog.builder()
                .callTaskId(task.getId())
                .lessonId(lesson.getId())
                .lessonNo(lesson.getLessonNo())
                .contactName(task.getContactName())
                .phoneCalled(task.getContactPhone())
                .attemptNo(attemptNo)
                .calledByEmail(caller)
                .calledAt(now)
                .spokeTo(req.spokeTo())
                .outcome(req.outcome())
                .note(req.note())
                .callbackAt(req.callbackAt())
                .countedAsUsed(countedAsUsed)
                .requestKey(req.requestKey())
                .build());

        // Notifications for unanswered / wrong number
        if (req.outcome() == CallOutcome.NO_ANSWER || req.outcome() == CallOutcome.BUSY
                || req.outcome() == CallOutcome.SWITCHED_OFF) {
            notifier.notifyLearner(
                    lesson.getLearnerName(), lesson.getLearnerPhone(), lesson.getLearnerEmail(),
                    "CALL_MISSED", "Please confirm your lesson",
                    "We tried to call you about lesson " + lesson.getLessonNo() + " on "
                            + notifier.formatIst(lesson.getFromAt()) + ". Please confirm in the app.",
                    "LESSON", lesson.getId(), "CALL_MISSED:" + log.getId(), false
            );
        } else if (req.outcome() == CallOutcome.WRONG_NUMBER) {
            notifier.notifyStaff(
                    "WRONG_PHONE_NUMBER", "Wrong phone number",
                    "Phone number for " + task.getContactName() + " (" + lesson.getLessonNo()
                            + ") was marked wrong during a call. Please update contact details.",
                    "LESSON", lesson.getId(), "WRONG_NUMBER:" + log.getId(), true
            );
        }

        List<CallTaskSummaryResponse> otherOpen = callTaskRepository
                .findOtherOpenByPhone(task.getContactPhone(), task.getId())
                .stream().map(t -> mapper.toCallTaskSummary(t, now)).toList();

        return new CallResultResponse(
                mapper.toCallTaskSummary(task, now),
                mapper.toLessonSummary(lesson),
                mapper.toCallLogResponse(log),
                otherOpen
        );
    }

    private void validateRequest(RecordCallRequest req) {
        if (req.outcome() == CallOutcome.CALLBACK && req.callbackAt() == null) {
            throw new BadRequestException("VALIDATION_ERROR", "callbackAt is required for CALLBACK outcome.");
        }
        if (req.outcome() == CallOutcome.RESCHEDULED && req.newFromAt() == null) {
            throw new BadRequestException("VALIDATION_ERROR", "newFromAt is required for RESCHEDULED outcome.");
        }
        if (req.outcome() == CallOutcome.CANCELLED && (req.cancelReason() == null || req.cancelReason().isBlank())) {
            throw new BadRequestException("VALIDATION_ERROR", "cancelReason is required for CANCELLED outcome.");
        }
        if (req.outcome() == CallOutcome.UNDECIDED && (req.note() == null || req.note().isBlank())) {
            throw new BadRequestException("VALIDATION_ERROR", "note is required for UNDECIDED outcome.");
        }
        if (req.waiveLate() && (req.waiveReason() == null || req.waiveReason().isBlank()) && req.note() == null) {
            throw new BadRequestException("VALIDATION_ERROR", "A reason is required when waiving a late change.");
        }
    }

    private ConflictException slotTakenFor(Lesson lesson, Instant desired) {
        LessonPackage pkg = lesson.getPackageId() == null ? null : packageRepository.findById(lesson.getPackageId()).orElse(null);
        List<String> alts = slotFinder.findAlternativeStartTimes(pkg, lesson.getVehicleType(), desired, 5);
        return new ConflictException("SLOT_TAKEN", "That slot was just taken. Please offer another time.", alts);
    }

    private CallResultResponse buildExistingResult(CallLog log) {
        Instant now = Instant.now();
        CallTask task = callTaskRepository.findById(log.getCallTaskId())
                .orElseThrow(() -> new ResourceNotFoundException("CALL_TASK_NOT_FOUND", "Call task not found."));
        Lesson lesson = lessonRepository.findById(log.getLessonId())
                .orElseThrow(() -> new ResourceNotFoundException("LESSON_NOT_FOUND", "Lesson not found."));
        List<CallTaskSummaryResponse> otherOpen = callTaskRepository
                .findOtherOpenByPhone(task.getContactPhone(), task.getId())
                .stream().map(t -> mapper.toCallTaskSummary(t, now)).toList();
        return new CallResultResponse(
                mapper.toCallTaskSummary(task, now),
                mapper.toLessonSummary(lesson),
                mapper.toCallLogResponse(log),
                otherOpen
        );
    }
}
