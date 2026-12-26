package com.firstgear.training.schedule.service;

import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.shared.exception.ConflictException;
import com.firstgear.shared.exception.ResourceNotFoundException;
import com.firstgear.shared.security.CurrentUserProvider;
import com.firstgear.shared.util.BusinessTime;
import com.firstgear.training.schedule.dto.request.CloseCallTaskRequest;
import com.firstgear.training.schedule.dto.request.CreateCallTaskRequest;
import com.firstgear.training.schedule.dto.response.CallLogResponse;
import com.firstgear.training.schedule.dto.response.CallTaskCountsResponse;
import com.firstgear.training.schedule.dto.response.CallTaskDetailResponse;
import com.firstgear.training.schedule.dto.response.CallTaskSummaryResponse;
import com.firstgear.training.schedule.dto.response.FreeSlotResponse;
import com.firstgear.training.schedule.entity.CallTask;
import com.firstgear.training.schedule.entity.CallTaskClosedReason;
import com.firstgear.training.schedule.entity.CallTaskStatus;
import com.firstgear.training.schedule.entity.CallTaskType;
import com.firstgear.training.schedule.entity.Lesson;
import com.firstgear.training.schedule.entity.LessonPackage;
import com.firstgear.training.schedule.mapper.TrainingMapper;
import com.firstgear.training.schedule.repository.CallLogRepository;
import com.firstgear.training.schedule.repository.CallTaskRepository;
import com.firstgear.training.schedule.repository.LessonPackageRepository;
import com.firstgear.training.schedule.repository.LessonRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class CallTaskService {

    private static final int CLAIM_MINUTES = 10;
    private static final Set<String> TASK_SORT_FIELDS = Set.of("priority", "nextCallAt", "lessonFromAt", "dueAt", "status");
    private static final Set<String> LOG_SORT_FIELDS = Set.of("calledAt", "outcome", "calledByEmail");

    private final CallTaskRepository callTaskRepository;
    private final CallLogRepository callLogRepository;
    private final LessonRepository lessonRepository;
    private final LessonPackageRepository packageRepository;
    private final SlotFinder slotFinder;
    private final BookingTx bookingTx;
    private final TrainingSettings settings;
    private final TrainingMapper mapper;
    private final CurrentUserProvider currentUserProvider;

    @Transactional(readOnly = true)
    public PageResponse<CallTaskSummaryResponse> list(String view, LocalDate date,
                                                      CallTaskStatus status, CallTaskType type, Pageable pageable) {
        Instant now = Instant.now();
        String caller = currentUserProvider.currentEmailOrNull();
        Sort defaultSort = Sort.by(
                Sort.Order.asc("priority"),
                Sort.Order.asc("nextCallAt"),
                Sort.Order.asc("lessonFromAt")
        );
        Pageable sanitized = SortSupport.sanitize(pageable, TASK_SORT_FIELDS, defaultSort);
        boolean dueOnly = view == null || view.isBlank() || "DUE".equalsIgnoreCase(view);
        Page<CallTask> page = dueOnly
                ? callTaskRepository.findDue(now, caller == null ? "" : caller,
                date != null, date != null ? date : LocalDate.EPOCH,
                status != null, status, type != null, type, sanitized)
                : callTaskRepository.findAllFiltered(
                date != null, date != null ? date : LocalDate.EPOCH,
                status != null, status, type != null, type, sanitized);
        return PageResponse.from(page.map(t -> mapper.toCallTaskSummary(t, now)));
    }

    @Transactional(readOnly = true)
    public CallTaskCountsResponse summary(LocalDate date) {
        Instant now = Instant.now();
        List<CallTask> tasks = callTaskRepository.findForSummary(date != null, date != null ? date : LocalDate.EPOCH);
        long pending = 0, noAnswer = 0, callback = 0, called = 0, confirmed = 0, rescheduled = 0, cancelled = 0, closed = 0, overdue = 0;
        for (CallTask t : tasks) {
            switch (t.getStatus()) {
                case PENDING -> pending++;
                case NO_ANSWER -> noAnswer++;
                case CALLBACK -> callback++;
                case CALLED -> called++;
                case CONFIRMED -> confirmed++;
                case RESCHEDULED -> rescheduled++;
                case CANCELLED -> cancelled++;
                case CLOSED -> closed++;
            }
            if (t.isOpen() && t.getDueAt().isBefore(now)) {
                overdue++;
            }
        }
        return new CallTaskCountsResponse(pending, noAnswer, callback, called, confirmed, rescheduled, cancelled, closed, overdue);
    }

    /**
     * Rule C7: FOR UPDATE SKIP LOCKED claims the most urgent due task for 10 minutes.
     */
    @Transactional
    public Optional<CallTaskDetailResponse> claimNext() {
        Instant now = Instant.now();
        String caller = currentUserProvider.currentEmailOrNull();
        if (caller == null || caller.isBlank()) {
            caller = "staff@firstgear.local";
        }
        Optional<CallTask> opt = callTaskRepository.claimNextDueTask(now, caller);
        if (opt.isEmpty()) {
            return Optional.empty();
        }
        CallTask task = opt.get();
        task.setClaimedByEmail(caller);
        task.setClaimedUntil(now.plus(Duration.ofMinutes(CLAIM_MINUTES)));
        task = callTaskRepository.saveAndFlush(task);
        return Optional.of(buildDetail(task, now));
    }

    @Transactional(readOnly = true)
    public CallTaskDetailResponse getDetail(UUID id) {
        CallTask task = callTaskRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("CALL_TASK_NOT_FOUND", "Call task not found."));
        return buildDetail(task, Instant.now());
    }

    @Transactional
    public CallTaskDetailResponse claim(UUID id) {
        Instant now = Instant.now();
        String caller = currentUserProvider.currentEmailOrNull();
        CallTask task = callTaskRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new ResourceNotFoundException("CALL_TASK_NOT_FOUND", "Call task not found."));
        if (!task.isOpen()) {
            throw new ConflictException("CALL_TASK_CLOSED", "This call task is already closed.");
        }
        if (task.isClaimedByAnother(caller, now)) {
            throw new ConflictException("CALL_TASK_TAKEN",
                    "This call task is currently reserved by " + task.getClaimedByEmail() + ".");
        }
        task.setClaimedByEmail(caller);
        task.setClaimedUntil(now.plus(Duration.ofMinutes(CLAIM_MINUTES)));
        task = callTaskRepository.saveAndFlush(task);
        return buildDetail(task, now);
    }

    @Transactional
    public CallTaskSummaryResponse release(UUID id) {
        Instant now = Instant.now();
        String caller = currentUserProvider.currentEmailOrNull();
        CallTask task = callTaskRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new ResourceNotFoundException("CALL_TASK_NOT_FOUND", "Call task not found."));
        if (task.isClaimedByAnother(caller, now)) {
            throw new ConflictException("CALL_TASK_TAKEN",
                    "This call task is reserved by " + task.getClaimedByEmail() + ".");
        }
        task.setClaimedByEmail(null);
        task.setClaimedUntil(null);
        return mapper.toCallTaskSummary(callTaskRepository.saveAndFlush(task), now);
    }

    @Transactional
    public CallTaskSummaryResponse createManual(CreateCallTaskRequest req) {
        Lesson lesson = lessonRepository.findById(req.lessonId())
                .orElseThrow(() -> new ResourceNotFoundException("LESSON_NOT_FOUND", "Lesson not found."));
        LessonPackage pkg = lesson.getPackageId() == null ? null : packageRepository.findById(lesson.getPackageId()).orElse(null);
        Instant now = Instant.now();
        Instant dueAt = req.dueAt() != null ? req.dueAt() : now.plus(Duration.ofMinutes(settings.bookingCallDueMinutes()));
        CallTask task = upsertCallTask(lesson, pkg, CallTaskType.MANUAL, req.reasonText(), 2, dueAt, now);
        return mapper.toCallTaskSummary(task, now);
    }

    @Transactional
    public CallTaskSummaryResponse closeTask(UUID id, CloseCallTaskRequest req) {
        Instant now = Instant.now();
        String caller = currentUserProvider.currentEmailOrNull();
        CallTask task = callTaskRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new ResourceNotFoundException("CALL_TASK_NOT_FOUND", "Call task not found."));
        if (!task.isOpen()) {
            throw new ConflictException("CALL_TASK_CLOSED", "This call task is already closed.");
        }
        if (task.isClaimedByAnother(caller, now)) {
            throw new ConflictException("CALL_TASK_TAKEN",
                    "This call task is reserved by " + task.getClaimedByEmail() + ".");
        }
        task.setStatus(CallTaskStatus.CLOSED);
        task.setClosedAt(now);
        task.setClosedByEmail(caller);
        task.setClosedReason(CallTaskClosedReason.NOT_NEEDED);
        task.setLastNote(req.reason());
        task.setClaimedByEmail(null);
        task.setClaimedUntil(null);
        task.setNextCallAt(null);
        return mapper.toCallTaskSummary(callTaskRepository.saveAndFlush(task), now);
    }

    @Transactional(readOnly = true)
    public PageResponse<CallLogResponse> listLogs(Instant fromAt, Instant toAt, String calledBy, UUID lessonId, Pageable pageable) {
        Pageable sanitized = SortSupport.sanitize(pageable, LOG_SORT_FIELDS, Sort.by("calledAt").descending());
        Page<CallLogResponse> page = callLogRepository.search(
                fromAt != null, fromAt != null ? fromAt : Instant.EPOCH,
                toAt != null, toAt != null ? toAt : Instant.EPOCH,
                (calledBy == null || calledBy.isBlank()) ? null : calledBy.trim(),
                lessonId != null, lessonId,
                sanitized
        ).map(mapper::toCallLogResponse);
        return PageResponse.from(page);
    }

    /**
     * Rule C2: one open task per lesson. If an open task already exists, upgrades it in place.
     */
    @Transactional
    public CallTask upsertCallTask(Lesson lesson, LessonPackage pkg, CallTaskType type,
                                   String reasonText, int priority, Instant dueAt, Instant now) {
        boolean urgent = priority == 1;
        Instant nextCallAt = settings.clampToCallingHours(now, urgent);
        Optional<CallTask> existingOpt = callTaskRepository.findOpenByLessonIdForUpdate(lesson.getId());
        if (existingOpt.isPresent()) {
            CallTask t = existingOpt.get();
            if (priority <= t.getPriority()) {
                t.setTaskType(type);
                t.setPriority(priority);
                t.setReasonText(reasonText);
                t.setDueAt(dueAt);
                if (urgent || t.getNextCallAt() == null) {
                    t.setNextCallAt(nextCallAt);
                }
            }
            t.setInstructorName(lesson.getInstructorName());
            t.setVehicleCode(lesson.getVehicleCode());
            t.setPickupAddress(lesson.getPickupAddress());
            t.setLessonOn(lesson.getLessonOn());
            t.setLessonFromAt(lesson.getFromAt());
            return callTaskRepository.saveAndFlush(t);
        }
        String phone = lesson.getLearnerPhone() != null && !lesson.getLearnerPhone().isBlank()
                ? lesson.getLearnerPhone() : "UNKNOWN";
        CallTask task = CallTask.builder()
                .lessonId(lesson.getId())
                .lessonNo(lesson.getLessonNo())
                .lessonKind(lesson.getKind().name())
                .lessonOn(lesson.getLessonOn())
                .lessonFromAt(lesson.getFromAt())
                .learnerId(lesson.getLearnerId())
                .enquiryId(lesson.getEnquiryId())
                .contactName(lesson.getLearnerName())
                .contactPhone(phone)
                .otherContactName(pkg != null && pkg.isParentCanView() ? pkg.getParentName() : null)
                .otherContactPhone(pkg != null && pkg.isParentCanView() ? pkg.getParentPhone() : null)
                .instructorName(lesson.getInstructorName())
                .vehicleCode(lesson.getVehicleCode())
                .pickupAddress(lesson.getPickupAddress())
                .taskType(type)
                .reasonText(reasonText)
                .priority(priority)
                .status(CallTaskStatus.PENDING)
                .dueAt(dueAt)
                .nextCallAt(nextCallAt)
                .build();
        return callTaskRepository.saveAndFlush(task);
    }

    private CallTaskDetailResponse buildDetail(CallTask task, Instant now) {
        Lesson lesson = lessonRepository.findById(task.getLessonId()).orElse(null);
        LessonPackage pkg = (lesson != null && lesson.getPackageId() != null)
                ? packageRepository.findById(lesson.getPackageId()).orElse(null) : null;
        Integer lessonsLeft = pkg != null ? pkg.lessonsLeftToBook() : null;
        String licenceWarning = null;
        if (pkg != null && !pkg.isRefresher() && !pkg.isHasDrivingLicence()) {
            boolean valid = pkg.isHasLearnerLicence()
                    && (pkg.getLlExpiresOn() == null || !pkg.getLlExpiresOn().isBefore(task.getLessonOn()));
            if (!valid) {
                licenceWarning = pkg.isHasLearnerLicence()
                        ? "Learner's licence expires before this lesson."
                        : "Learner does not have a learner's licence yet.";
            }
        }
        boolean countsIfCancelled = lesson != null
                && task.getTaskType() != CallTaskType.NEW_TIME_NEEDED
                && task.getTaskType() != CallTaskType.CHANGE_NOTICE
                && bookingTx.isLateChange(lesson.getFromAt(), now);

        List<CallLogResponse> earlierCalls = callLogRepository.findByLessonIdOrderByCalledAtDesc(task.getLessonId())
                .stream().map(mapper::toCallLogResponse).toList();
        List<CallTaskSummaryResponse> otherOpen = callTaskRepository
                .findOtherOpenByPhone(task.getContactPhone(), task.getId())
                .stream().map(t -> mapper.toCallTaskSummary(t, now)).toList();
        List<FreeSlotResponse> altSlots = pkg != null
                ? slotFinder.findAlternativeSlotDetails(pkg, task.getLessonFromAt(), 5)
                : List.of();
        boolean overdue = task.isOpen() && task.getDueAt().isBefore(now);

        return new CallTaskDetailResponse(
                task.getId(), task.getLessonId(), task.getLessonNo(), task.getLessonKind(),
                task.getLessonOn(), task.getLessonFromAt(), lesson != null ? lesson.getToAt() : null,
                task.getLearnerId(), task.getEnquiryId(),
                task.getContactName(), task.getContactPhone(),
                task.getOtherContactName(), task.getOtherContactPhone(),
                task.getInstructorName(), task.getVehicleCode(), task.getPickupAddress(),
                task.getTaskType(), task.getReasonText(), task.getPriority(), task.getStatus(),
                task.getDueAt(), task.getNextCallAt(), overdue,
                task.getAttempts(), task.isWrongNumber(),
                task.getClaimedByEmail(), task.getClaimedUntil(),
                task.getClosedAt(), task.getClosedByEmail(), task.getClosedReason(),
                lessonsLeft, licenceWarning, countsIfCancelled,
                lesson != null && lesson.getVersion() != null ? lesson.getVersion() : 0L,
                earlierCalls, otherOpen, altSlots,
                task.getVersion() == null ? 0L : task.getVersion()
        );
    }
}
