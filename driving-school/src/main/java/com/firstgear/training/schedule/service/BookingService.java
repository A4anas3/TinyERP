package com.firstgear.training.schedule.service;

import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.shared.exception.ConflictException;
import com.firstgear.shared.exception.ForbiddenException;
import com.firstgear.shared.exception.ResourceNotFoundException;
import com.firstgear.shared.security.CurrentUser;
import com.firstgear.shared.security.CurrentUserProvider;
import com.firstgear.shared.util.BusinessTime;
import com.firstgear.training.schedule.dto.request.BookLessonRequest;
import com.firstgear.training.schedule.dto.request.BookMyLessonRequest;
import com.firstgear.training.schedule.dto.request.CancelLessonRequest;
import com.firstgear.training.schedule.dto.request.CancelMyLessonRequest;
import com.firstgear.training.schedule.dto.request.ConfirmLessonRequest;
import com.firstgear.training.schedule.dto.request.GiveBackLessonRequest;
import com.firstgear.training.schedule.dto.request.MoveLessonRequest;
import com.firstgear.training.schedule.dto.request.MoveMyLessonRequest;
import com.firstgear.training.schedule.dto.request.ReassignLessonRequest;
import com.firstgear.training.schedule.dto.response.BookingResultResponse;
import com.firstgear.training.schedule.dto.response.ChildLessonResponse;
import com.firstgear.training.schedule.dto.response.FreeSlotResponse;
import com.firstgear.training.schedule.dto.response.InstructorLessonResponse;
import com.firstgear.training.schedule.dto.response.LessonDetailResponse;
import com.firstgear.training.schedule.dto.response.LessonSummaryResponse;
import com.firstgear.training.schedule.dto.response.MyFreeSlotResponse;
import com.firstgear.training.schedule.dto.response.MyLessonResponse;
import com.firstgear.training.schedule.dto.response.TimetableResponse;
import com.firstgear.training.schedule.entity.BookedVia;
import com.firstgear.training.schedule.entity.CalendarHold;
import com.firstgear.training.schedule.entity.CancelledBy;
import com.firstgear.training.schedule.entity.ConfirmationStatus;
import com.firstgear.training.schedule.entity.ConfirmationVia;
import com.firstgear.training.schedule.entity.Instructor;
import com.firstgear.training.schedule.entity.InstructorLeave;
import com.firstgear.training.schedule.entity.Lesson;
import com.firstgear.training.schedule.entity.LessonKind;
import com.firstgear.training.schedule.entity.LessonPackage;
import com.firstgear.training.schedule.entity.LessonStatus;
import com.firstgear.training.schedule.entity.TrainingVehicleType;
import com.firstgear.training.schedule.entity.VehicleBlock;
import com.firstgear.training.schedule.mapper.TrainingMapper;
import com.firstgear.training.schedule.repository.CalendarHoldRepository;
import com.firstgear.training.schedule.repository.CallLogRepository;
import com.firstgear.training.schedule.repository.InstructorLeaveRepository;
import com.firstgear.training.schedule.repository.LessonChangeLogRepository;
import com.firstgear.training.schedule.repository.LessonPackageRepository;
import com.firstgear.training.schedule.repository.LessonRepository;
import com.firstgear.training.schedule.repository.VehicleBlockRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Orchestrates booking operations OUTSIDE a database transaction so clashes from BookingTx
 * can cleanly fetch alternative free slots in a fresh transaction (section 7.3 trap 1).
 */
@Service
@RequiredArgsConstructor
public class BookingService {

    private static final Set<String> ALLOWED_SORT_FIELDS = Set.of("lessonOn", "fromAt", "status", "kind", "lessonNo");

    private final BookingTx bookingTx;
    private final SlotFinder slotFinder;
    private final TrainingSettings settings;
    private final InstructorService instructorService;
    private final LessonPackageRepository packageRepository;
    private final LessonRepository lessonRepository;
    private final LessonChangeLogRepository changeLogRepository;
    private final CallLogRepository callLogRepository;
    private final CalendarHoldRepository holdRepository;
    private final InstructorLeaveRepository leaveRepository;
    private final VehicleBlockRepository blockRepository;
    private final TrainingMapper mapper;
    private final CurrentUserProvider currentUserProvider;

    /** NO @Transactional here intentionally! */
    public BookingResultResponse<LessonSummaryResponse> bookByStaff(BookLessonRequest req) {
        String email = currentUserProvider.currentEmailOrNull();
        try {
            BookingTx.TxBookingResult res = bookingTx.bookLesson(
                    req.packageId(), req.fromAt(), req.instructorId(), req.vehicleId(),
                    req.acceptExtraCharge(), req.confirmedWithLearner(), req.overrideReason(),
                    BookedVia.STAFF, email, true
            );
            return new BookingResultResponse<>(mapper.toLessonSummary(res.lesson()), res.warnings());
        } catch (DataIntegrityViolationException ex) {
            throw slotTakenWithAlternatives(req.packageId(), req.fromAt(), "This slot was just taken.");
        } catch (ConflictException ex) {
            if ("SLOT_TAKEN".equals(ex.getCode()) && ex.getAlternativeSlots().isEmpty()) {
                throw slotTakenWithAlternatives(req.packageId(), req.fromAt(), ex.getMessage());
            }
            throw ex;
        }
    }

    /** NO @Transactional here intentionally! */
    public BookingResultResponse<MyLessonResponse> bookByLearner(BookMyLessonRequest req) {
        CurrentUser user = currentUserProvider.require();
        try {
            BookingTx.TxBookingResult res = bookingTx.bookLesson(
                    req.packageId(), req.fromAt(), req.instructorId(), null,
                    req.acceptExtraCharge(), false, null,
                    BookedVia.APP, user.email(), false
            );
            return new BookingResultResponse<>(
                    mapper.toMyLesson(res.lesson(), settings.lateCancelHours(), Instant.now()),
                    res.warnings()
            );
        } catch (DataIntegrityViolationException ex) {
            throw slotTakenWithAlternatives(req.packageId(), req.fromAt(), "This slot was just taken.");
        } catch (ConflictException ex) {
            if ("SLOT_TAKEN".equals(ex.getCode()) && ex.getAlternativeSlots().isEmpty()) {
                throw slotTakenWithAlternatives(req.packageId(), req.fromAt(), ex.getMessage());
            }
            throw ex;
        }
    }

    /** NO @Transactional here intentionally! */
    public BookingResultResponse<LessonSummaryResponse> moveByStaff(UUID lessonId, MoveLessonRequest req) {
        String email = currentUserProvider.currentEmailOrNull();
        try {
            BookingTx.TxBookingResult res = bookingTx.moveLesson(
                    lessonId, req.newFromAt(), req.instructorId(), req.vehicleId(),
                    req.acceptLateCount(), req.waiveLate(), req.reason(),
                    req.confirmedWithLearner(), req.version(),
                    BookedVia.STAFF, email, true, false
            );
            return new BookingResultResponse<>(mapper.toLessonSummary(res.lesson()), res.warnings());
        } catch (DataIntegrityViolationException ex) {
            throw slotTakenForLesson(lessonId, req.newFromAt(), "This slot was just taken.");
        } catch (ConflictException ex) {
            if ("SLOT_TAKEN".equals(ex.getCode()) && ex.getAlternativeSlots().isEmpty()) {
                throw slotTakenForLesson(lessonId, req.newFromAt(), ex.getMessage());
            }
            throw ex;
        }
    }

    /** NO @Transactional here intentionally! */
    public BookingResultResponse<MyLessonResponse> moveByLearner(UUID lessonId, MoveMyLessonRequest req) {
        CurrentUser user = currentUserProvider.require();
        try {
            BookingTx.TxBookingResult res = bookingTx.moveLesson(
                    lessonId, req.newFromAt(), req.instructorId(), null,
                    req.acceptLateCount(), false, "Moved by learner",
                    false, req.version(),
                    BookedVia.APP, user.email(), false, false
            );
            return new BookingResultResponse<>(
                    mapper.toMyLesson(res.lesson(), settings.lateCancelHours(), Instant.now()),
                    res.warnings()
            );
        } catch (DataIntegrityViolationException ex) {
            throw slotTakenForLesson(lessonId, req.newFromAt(), "This slot was just taken.");
        } catch (ConflictException ex) {
            if ("SLOT_TAKEN".equals(ex.getCode()) && ex.getAlternativeSlots().isEmpty()) {
                throw slotTakenForLesson(lessonId, req.newFromAt(), ex.getMessage());
            }
            throw ex;
        }
    }

    public LessonSummaryResponse cancelByStaff(UUID lessonId, CancelLessonRequest req) {
        Lesson cancelled = bookingTx.cancelLesson(
                lessonId, req.cancelledBy(), req.reason(),
                req.acceptLateCount(), req.waiveLate(), req.version(),
                currentUserProvider.currentEmailOrNull(), true, false
        );
        return mapper.toLessonSummary(cancelled);
    }

    public MyLessonResponse cancelByLearner(UUID lessonId, CancelMyLessonRequest req) {
        CurrentUser user = currentUserProvider.require();
        Lesson cancelled = bookingTx.cancelLesson(
                lessonId, CancelledBy.LEARNER, req.reason(),
                req.acceptLateCount(), false, req.version(),
                user.email(), false, false
        );
        return mapper.toMyLesson(cancelled, settings.lateCancelHours(), Instant.now());
    }

    public LessonSummaryResponse giveBack(UUID lessonId, GiveBackLessonRequest req) {
        return mapper.toLessonSummary(bookingTx.giveBackLesson(lessonId, req.reason(), currentUserProvider.currentEmailOrNull()));
    }

    public LessonSummaryResponse reassign(UUID lessonId, ReassignLessonRequest req) {
        Lesson updated = bookingTx.reassignLesson(
                lessonId, req.instructorId(), req.vehicleId(),
                req.allowOffShift(), req.agreedVia(), req.reason(), req.version(),
                currentUserProvider.currentEmailOrNull()
        );
        return mapper.toLessonSummary(updated);
    }

    public LessonSummaryResponse confirmByStaff(UUID lessonId, ConfirmLessonRequest req) {
        return mapper.toLessonSummary(bookingTx.confirmLesson(lessonId, req.via(), currentUserProvider.currentEmailOrNull(), false));
    }

    public MyLessonResponse confirmByLearner(UUID lessonId) {
        CurrentUser user = currentUserProvider.require();
        Lesson l = bookingTx.confirmLesson(lessonId, ConfirmationVia.APP, user.email(), true);
        return mapper.toMyLesson(l, settings.lateCancelHours(), Instant.now());
    }

    @Transactional(readOnly = true)
    public List<FreeSlotResponse> findStaffSlots(UUID learnerId, TrainingVehicleType vehicleType,
                                                 LocalDate fromDate, LocalDate toDate,
                                                 UUID instructorId, Boolean womanOnly, Boolean pickup) {
        LessonPackage pkg = null;
        if (learnerId != null) {
            TrainingVehicleType type = vehicleType != null ? vehicleType : TrainingVehicleType.CAR;
            pkg = packageRepository.findActiveOrCompletedByLearnerAndType(learnerId, type).stream()
                    .findFirst()
                    .orElse(null);
        }
        return slotFinder.findSlots(pkg, vehicleType, fromDate, toDate, instructorId, womanOnly, pickup, true, false);
    }

    @Transactional(readOnly = true)
    public List<MyFreeSlotResponse> findMySlots(TrainingVehicleType vehicleType,
                                                LocalDate fromDate, LocalDate toDate,
                                                UUID instructorId) {
        CurrentUser user = currentUserProvider.require();
        if (user.email() == null) {
            throw new ForbiddenException("LEARNER_NOT_FOUND", "No email on token.");
        }
        List<LessonPackage> mine = packageRepository.findByLearnerEmailIgnoreCase(user.email());
        if (mine.isEmpty()) {
            throw new ForbiddenException("LEARNER_NOT_FOUND", "No learner package matches your login.");
        }
        LessonPackage pkg = mine.stream()
                .filter(p -> vehicleType == null || p.getVehicleType() == vehicleType)
                .findFirst()
                .orElseThrow(() -> new ConflictException("NO_ACTIVE_PACKAGE", "No course package found for this vehicle type."));
        return slotFinder.findMySlots(pkg, fromDate, toDate, instructorId);
    }

    @Transactional(readOnly = true)
    public PageResponse<LessonSummaryResponse> list(LocalDate fromDate, LocalDate toDate,
                                                    LessonStatus status, LessonKind kind,
                                                    UUID learnerId, UUID instructorId, UUID vehicleId,
                                                    ConfirmationStatus confirmationStatus, Pageable pageable) {
        Pageable sanitized = SortSupport.sanitize(pageable, ALLOWED_SORT_FIELDS, Sort.by("fromAt").ascending());
        Page<LessonSummaryResponse> page = lessonRepository.search(
                fromDate != null, fromDate != null ? fromDate : LocalDate.EPOCH,
                toDate != null, toDate != null ? toDate : LocalDate.EPOCH,
                status != null, status,
                kind != null, kind,
                learnerId != null, learnerId,
                instructorId != null, instructorId,
                vehicleId != null, vehicleId,
                confirmationStatus != null, confirmationStatus,
                sanitized
        ).map(mapper::toLessonSummary);
        return PageResponse.from(page);
    }

    @Transactional(readOnly = true)
    public LessonDetailResponse getDetail(UUID id) {
        Lesson l = lessonRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("LESSON_NOT_FOUND", "Lesson not found."));
        return mapper.toLessonDetail(
                l,
                changeLogRepository.findByLessonIdOrderByDoneAtDesc(id),
                callLogRepository.findByLessonIdOrderByCalledAtDesc(id)
        );
    }

    @Transactional(readOnly = true)
    public List<LessonSummaryResponse> needsAttention() {
        return lessonRepository.findAllNeedsAttention().stream().map(mapper::toLessonSummary).toList();
    }

    @Transactional(readOnly = true)
    public List<LessonSummaryResponse> unconfirmed(LocalDate date) {
        LocalDate target = date != null ? date : BusinessTime.today().plusDays(1);
        return lessonRepository.findUnconfirmedOnDate(target).stream().map(mapper::toLessonSummary).toList();
    }

    @Transactional(readOnly = true)
    public TimetableResponse timetable(LocalDate date) {
        LocalDate target = date != null ? date : BusinessTime.today();
        Instant dayStart = BusinessTime.toInstant(target, LocalTime.MIN);
        Instant dayEnd = BusinessTime.toInstant(target.plusDays(1), LocalTime.MIN);

        List<LessonSummaryResponse> lessons = lessonRepository.findAllInDateRange(target, target).stream()
                .map(mapper::toLessonSummary).toList();
        List<TimetableResponse.HoldItem> holds = holdRepository.findOverlapping(dayStart, dayEnd).stream()
                .map(h -> new TimetableResponse.HoldItem(
                        h.getId(), h.getPersonType(), h.getPersonId(),
                        h.getFromAt(), h.getToAt(), h.getSourceRef(), h.getReason()))
                .toList();
        List<TimetableResponse.LeaveItem> leaves = leaveRepository.findAllActiveOverlapping(dayStart, dayEnd).stream()
                .map(l -> new TimetableResponse.LeaveItem(
                        l.getId(), l.getInstructorId(), l.getInstructorName(),
                        l.getLeaveType(), l.getFromAt(), l.getToAt(), l.getNote()))
                .toList();
        List<TimetableResponse.BlockItem> blocks = blockRepository.findAllActiveOverlapping(dayStart, dayEnd).stream()
                .map(b -> new TimetableResponse.BlockItem(
                        b.getId(), b.getVehicleId(), b.getVehicleCode(),
                        b.getSourceRef(), b.getReason(), b.getFromAt(), b.getUntilAt()))
                .toList();
        return new TimetableResponse(target, lessons, holds, leaves, blocks);
    }

    @Transactional(readOnly = true)
    public PageResponse<MyLessonResponse> myLessons(Pageable pageable) {
        CurrentUser user = currentUserProvider.require();
        if (user.email() == null) {
            throw new ForbiddenException("LEARNER_NOT_FOUND", "No email on token.");
        }
        List<LessonPackage> mine = packageRepository.findByLearnerEmailIgnoreCase(user.email());
        if (mine.isEmpty()) {
            throw new ForbiddenException("LEARNER_NOT_FOUND", "No learner package matches your login.");
        }
        UUID learnerId = mine.get(0).getLearnerId();
        int lateHours = settings.lateCancelHours();
        Instant now = Instant.now();
        Pageable sanitized = SortSupport.sanitize(pageable, Set.of("fromAt", "lessonOn"), Sort.by("fromAt").descending());
        return PageResponse.from(lessonRepository.findByLearnerId(learnerId, sanitized)
                .map(l -> mapper.toMyLesson(l, lateHours, now)));
    }

    @Transactional(readOnly = true)
    public List<InstructorLessonResponse> myTimetable(LocalDate fromDate, LocalDate toDate) {
        Instructor instr = instructorService.requireCurrentInstructor();
        LocalDate from = fromDate != null ? fromDate : BusinessTime.today();
        LocalDate to = toDate != null ? toDate : from;
        List<Lesson> lessons = lessonRepository.findForInstructorInDateRange(instr.getId(), from, to);
        Map<UUID, Integer> totals = new HashMap<>();
        for (Lesson l : lessons) {
            if (l.getPackageId() != null && !totals.containsKey(l.getPackageId())) {
                packageRepository.findById(l.getPackageId())
                        .ifPresent(p -> totals.put(p.getId(), p.getLessonsTotal()));
            }
        }
        return lessons.stream()
                .map(l -> mapper.toInstructorLesson(l, l.getPackageId() == null ? null : totals.get(l.getPackageId())))
                .toList();
    }

    @Transactional(readOnly = true)
    public PageResponse<ChildLessonResponse> childLessons(UUID learnerId, Pageable pageable) {
        CurrentUser user = currentUserProvider.require();
        if (user.email() == null) {
            throw new ForbiddenException("FORBIDDEN", "No email on token.");
        }
        List<LessonPackage> children = packageRepository.findByParentEmailIgnoreCase(user.email());
        boolean allowed = children.stream()
                .anyMatch(p -> learnerId.equals(p.getLearnerId()) && p.isParentCanView());
        if (!allowed) {
            throw new ForbiddenException("FORBIDDEN", "You do not have permission to view this learner's lessons.");
        }
        Pageable sanitized = SortSupport.sanitize(pageable, Set.of("fromAt", "lessonOn"), Sort.by("fromAt").descending());
        return PageResponse.from(lessonRepository.findForParentView(learnerId, sanitized).map(mapper::toChildLesson));
    }

    private ConflictException slotTakenWithAlternatives(UUID packageId, Instant fromAt, String message) {
        LessonPackage pkg = packageRepository.findById(packageId).orElse(null);
        List<String> alts = slotFinder.findAlternativeStartTimes(
                pkg, pkg != null ? pkg.getVehicleType() : TrainingVehicleType.CAR, fromAt, 5);
        return new ConflictException("SLOT_TAKEN", message, alts);
    }

    private ConflictException slotTakenForLesson(UUID lessonId, Instant newFromAt, String message) {
        Lesson l = lessonRepository.findById(lessonId).orElse(null);
        LessonPackage pkg = (l != null && l.getPackageId() != null)
                ? packageRepository.findById(l.getPackageId()).orElse(null) : null;
        List<String> alts = slotFinder.findAlternativeStartTimes(
                pkg, l != null ? l.getVehicleType() : TrainingVehicleType.CAR, newFromAt, 5);
        return new ConflictException("SLOT_TAKEN", message, alts);
    }
}
