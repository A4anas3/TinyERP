package com.firstgear.training.schedule.service;

import com.firstgear.shared.exception.BadRequestException;
import com.firstgear.shared.exception.ConflictException;
import com.firstgear.shared.exception.ForbiddenException;
import com.firstgear.shared.exception.ResourceNotFoundException;
import com.firstgear.shared.security.CurrentUser;
import com.firstgear.shared.security.CurrentUserProvider;
import com.firstgear.shared.util.BusinessTime;
import com.firstgear.training.schedule.dto.request.CreateInstructorRequest;
import com.firstgear.training.schedule.dto.request.SetRateRequest;
import com.firstgear.training.schedule.dto.request.SetShiftsRequest;
import com.firstgear.training.schedule.dto.request.UpdateInstructorRequest;
import com.firstgear.training.schedule.dto.response.InstructorDetailResponse;
import com.firstgear.training.schedule.dto.response.InstructorRateResponse;
import com.firstgear.training.schedule.dto.response.InstructorSummaryResponse;
import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.training.schedule.entity.Instructor;
import com.firstgear.training.schedule.entity.InstructorRate;
import com.firstgear.training.schedule.entity.InstructorShift;
import com.firstgear.training.schedule.entity.Lesson;
import com.firstgear.training.schedule.entity.LessonChangeAction;
import com.firstgear.training.schedule.entity.LessonChangeLog;
import com.firstgear.training.schedule.entity.LessonStatus;
import com.firstgear.training.schedule.mapper.TrainingMapper;
import com.firstgear.training.schedule.repository.InstructorRateRepository;
import com.firstgear.training.schedule.repository.InstructorRepository;
import com.firstgear.training.schedule.repository.InstructorShiftRepository;
import com.firstgear.training.schedule.repository.LessonChangeLogRepository;
import com.firstgear.training.schedule.repository.LessonRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class InstructorService {

    private static final Set<String> ALLOWED_SORT_FIELDS = Set.of("code", "fullName", "createdAt", "active", "joinedOn");

    private final InstructorRepository instructorRepository;
    private final InstructorRateRepository rateRepository;
    private final InstructorShiftRepository shiftRepository;
    private final LessonRepository lessonRepository;
    private final LessonChangeLogRepository changeLogRepository;
    private final TrainingMapper mapper;
    private final CurrentUserProvider currentUserProvider;
    private final ApplicationEventPublisher eventPublisher;

    @Transactional
    public InstructorDetailResponse create(CreateInstructorRequest req) {
        if (!req.canTeachCar() && !req.canTeachScooter()) {
            throw new BadRequestException("INVALID_CAPABILITY", "Instructor must teach at least car or scooter.");
        }
        String code = req.code().trim().toUpperCase(Locale.ROOT);
        String email = req.email().trim().toLowerCase(Locale.ROOT);
        if (instructorRepository.existsByCode(code)) {
            throw new ConflictException("INSTRUCTOR_CODE_EXISTS", "Instructor code already exists: " + code);
        }
        if (instructorRepository.existsByEmailIgnoreCase(email)) {
            throw new ConflictException("INSTRUCTOR_EMAIL_EXISTS", "Instructor email already exists.");
        }
        Instructor instructor = Instructor.builder()
                .code(code)
                .fullName(req.fullName().trim())
                .phone(req.phone().trim())
                .email(email)
                .gender(req.gender())
                .canTeachCar(req.canTeachCar())
                .canTeachScooter(req.canTeachScooter())
                .maxMinutesPerDay(req.maxMinutesPerDay() == null ? 480 : req.maxMinutesPerDay())
                .hasRate(false)
                .joinedOn(req.joinedOn())
                .active(true)
                .build();
        Instructor saved = instructorRepository.saveAndFlush(instructor);
        return mapper.toInstructorDetail(saved, List.of());
    }

    @Transactional(readOnly = true)
    public PageResponse<InstructorSummaryResponse> list(Boolean active, String q, Pageable pageable) {
        Pageable sanitized = SortSupport.sanitize(pageable, ALLOWED_SORT_FIELDS, Sort.by("code").ascending());
        String query = (q == null || q.isBlank()) ? null : escapeLike(q.trim());
        Page<InstructorSummaryResponse> page = instructorRepository
                .search(active != null, Boolean.TRUE.equals(active), query, sanitized)
                .map(mapper::toInstructorSummary);
        return PageResponse.from(page);
    }

    @Transactional(readOnly = true)
    public InstructorDetailResponse get(UUID id) {
        Instructor i = instructorRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("INSTRUCTOR_NOT_FOUND", "Instructor not found."));
        List<InstructorShift> shifts = shiftRepository.findByInstructorIdOrderByDayOfWeekAscFromTimeAsc(id);
        return mapper.toInstructorDetail(i, shifts);
    }

    @Transactional
    public InstructorDetailResponse update(UUID id, UpdateInstructorRequest req) {
        Instructor i = instructorRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new ResourceNotFoundException("INSTRUCTOR_NOT_FOUND", "Instructor not found."));
        if (!i.getVersion().equals(req.version())) {
            throw new ConflictException("VERSION_CONFLICT", "Instructor was updated by someone else. Refresh and retry.");
        }
        if (req.fullName() != null && !req.fullName().isBlank()) {
            i.setFullName(req.fullName().trim());
        }
        if (req.phone() != null && !req.phone().isBlank()) {
            i.setPhone(req.phone().trim());
        }
        if (req.email() != null && !req.email().isBlank()) {
            String newEmail = req.email().trim().toLowerCase(Locale.ROOT);
            if (instructorRepository.existsByEmailIgnoreCaseAndIdNot(newEmail, id)) {
                throw new ConflictException("INSTRUCTOR_EMAIL_EXISTS", "Instructor email already exists.");
            }
            i.setEmail(newEmail);
        }
        if (req.gender() != null) {
            i.setGender(req.gender());
        }
        if (req.canTeachCar() != null) {
            i.setCanTeachCar(req.canTeachCar());
        }
        if (req.canTeachScooter() != null) {
            i.setCanTeachScooter(req.canTeachScooter());
        }
        if (!i.isCanTeachCar() && !i.isCanTeachScooter()) {
            throw new BadRequestException("INVALID_CAPABILITY", "Instructor must teach at least car or scooter.");
        }
        if (req.maxMinutesPerDay() != null) {
            i.setMaxMinutesPerDay(req.maxMinutesPerDay());
        }
        if (req.joinedOn() != null) {
            i.setJoinedOn(req.joinedOn());
        }
        if (req.active() != null && !req.active() && i.isActive()) {
            if (lessonRepository.hasFutureLessonsForInstructor(id, Instant.now())) {
                throw new ConflictException("INSTRUCTOR_HAS_FUTURE_LESSONS",
                        "Cannot deactivate an instructor with future lessons. Save leave first so lessons are moved.");
            }
            i.setActive(false);
        } else if (req.active() != null && req.active()) {
            i.setActive(true);
        }
        Instructor saved = instructorRepository.saveAndFlush(i);
        List<InstructorShift> shifts = shiftRepository.findByInstructorIdOrderByDayOfWeekAscFromTimeAsc(id);
        return mapper.toInstructorDetail(saved, shifts);
    }

    @Transactional
    public InstructorRateResponse setRate(UUID instructorId, SetRateRequest req) {
        CurrentUser user = currentUserProvider.require();
        if (!user.isOwner()) {
            throw new ForbiddenException("FORBIDDEN", "Only the owner can set instructor pay rates.");
        }
        if (req.fromDate().isBefore(BusinessTime.today())) {
            throw new BadRequestException("RATE_DATE_IN_PAST", "A new hourly rate must start today or later.");
        }
        Instructor instructor = instructorRepository.findByIdForUpdate(instructorId)
                .orElseThrow(() -> new ResourceNotFoundException("INSTRUCTOR_NOT_FOUND", "Instructor not found."));
        InstructorRate rate = rateRepository.findByInstructorIdAndFromDate(instructorId, req.fromDate())
                .orElseGet(() -> InstructorRate.builder()
                        .instructorId(instructorId)
                        .instructorName(instructor.getFullName())
                        .fromDate(req.fromDate())
                        .build());
        rate.setInstructorName(instructor.getFullName());
        rate.setHourlyRate(req.hourlyRate());
        InstructorRate saved = rateRepository.saveAndFlush(rate);
        if (!instructor.isHasRate()) {
            instructor.setHasRate(true);
            instructorRepository.save(instructor);
        }
        return mapper.toRateResponse(saved);
    }

    @Transactional(readOnly = true)
    public List<InstructorRateResponse> listRates(UUID instructorId) {
        CurrentUser user = currentUserProvider.require();
        if (!user.isOwner()) {
            throw new ForbiddenException("FORBIDDEN", "Only the owner can view instructor pay rates.");
        }
        if (!instructorRepository.existsById(instructorId)) {
            throw new ResourceNotFoundException("INSTRUCTOR_NOT_FOUND", "Instructor not found.");
        }
        return rateRepository.findByInstructorIdOrderByFromDateDesc(instructorId).stream()
                .map(mapper::toRateResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public Optional<BigDecimal> findEffectiveRate(UUID instructorId, LocalDate onDate) {
        if (instructorId == null || onDate == null) {
            return Optional.empty();
        }
        return rateRepository.findEffectiveRate(instructorId, onDate)
                .map(InstructorRate::getHourlyRate);
    }

    @Transactional
    public InstructorDetailResponse setShifts(UUID instructorId, SetShiftsRequest req) {
        Instructor instructor = instructorRepository.findByIdForUpdate(instructorId)
                .orElseThrow(() -> new ResourceNotFoundException("INSTRUCTOR_NOT_FOUND", "Instructor not found."));
        for (SetShiftsRequest.ShiftItem item : req.shifts()) {
            if (!item.toTime().isAfter(item.fromTime())) {
                throw new BadRequestException("INVALID_SHIFT_TIME", "Shift end time must be after start time.");
            }
            if (item.validTo() != null && item.validTo().isBefore(item.validFrom())) {
                throw new BadRequestException("INVALID_SHIFT_DATES", "Shift validTo cannot be before validFrom.");
            }
        }
        shiftRepository.deleteByInstructorId(instructorId);
        shiftRepository.flush();

        List<InstructorShift> savedShifts = new ArrayList<>();
        for (SetShiftsRequest.ShiftItem item : req.shifts()) {
            savedShifts.add(shiftRepository.save(InstructorShift.builder()
                    .instructorId(instructorId)
                    .dayOfWeek(item.dayOfWeek())
                    .shiftName(item.shiftName())
                    .fromTime(item.fromTime())
                    .toTime(item.toTime())
                    .validFrom(item.validFrom())
                    .validTo(item.validTo())
                    .build()));
        }

        // Rule 5: check future booked lessons that no longer fit in the new shifts.
        Instant now = Instant.now();
        Instant horizon = now.plusSeconds(90L * 86400L);
        List<Lesson> booked = lessonRepository.findBookedForInstructorOverlapping(instructorId, now, horizon);
        List<UUID> displacedIds = new ArrayList<>();
        String doneBy = currentUserProvider.currentEmailOrNull();
        for (Lesson lesson : booked) {
            if (!fitsInShifts(savedShifts, lesson.getLessonOn(), lesson.getBusyFromAt(), lesson.getBusyToAt())) {
                String oldInstr = instructor.getFullName();
                lesson.setStatus(LessonStatus.NEEDS_REASSIGNMENT);
                lesson.setInstructorId(null);
                lesson.setInstructorName(null);
                lesson.setInstructorPhone(null);
                lesson.setInstructorEmail(null);
                lesson.setAttentionReason("Shift changed for " + oldInstr);
                lesson.setAttentionRef("SHIFT:" + instructorId);
                lessonRepository.save(lesson);
                changeLogRepository.save(LessonChangeLog.builder()
                        .lessonId(lesson.getId())
                        .lessonNo(lesson.getLessonNo())
                        .action(LessonChangeAction.NEEDS_REASSIGNMENT)
                        .oldValue(oldInstr)
                        .newValue(null)
                        .reason("Instructor shift changed")
                        .sourceRef("SHIFT:" + instructorId)
                        .doneByEmail(doneBy)
                        .doneAt(now)
                        .build());
                displacedIds.add(lesson.getId());
            }
        }
        lessonRepository.flush();
        if (!displacedIds.isEmpty()) {
            eventPublisher.publishEvent(new ReassignmentRequestedEvent(
                    displacedIds,
                    ReassignmentRequestedEvent.MODE_INSTRUCTOR_LOST,
                    "SHIFT:" + instructorId,
                    null,
                    null,
                    null,
                    "Instructor shift changed",
                    doneBy
            ));
        }

        return mapper.toInstructorDetail(instructor, savedShifts);
    }

    /**
     * Resolves the currently logged-in INSTRUCTOR by email (ignoring case).
     * Rule 1: missing or inactive instructor login gets 403.
     */
    @Transactional(readOnly = true)
    public Instructor requireCurrentInstructor() {
        CurrentUser user = currentUserProvider.require();
        if (user.email() == null || user.email().isBlank()) {
            throw new ForbiddenException("INSTRUCTOR_NOT_FOUND", "No email on authenticated token.");
        }
        Instructor instructor = instructorRepository.findByEmailIgnoreCase(user.email())
                .orElseThrow(() -> new ForbiddenException("INSTRUCTOR_NOT_FOUND",
                        "No instructor profile matches your login."));
        if (!instructor.isActive()) {
            throw new ForbiddenException("INSTRUCTOR_INACTIVE", "Instructor account is inactive.");
        }
        return instructor;
    }

    @Transactional(readOnly = true)
    public Optional<Instructor> findActiveByEmail(String email) {
        if (email == null || email.isBlank()) {
            return Optional.empty();
        }
        return instructorRepository.findByEmailIgnoreCase(email.trim().toLowerCase(Locale.ROOT))
                .filter(Instructor::isActive);
    }

    public static boolean fitsInShifts(List<InstructorShift> shifts, LocalDate date, Instant busyFrom, Instant busyTo) {
        LocalTime start = busyFrom.atZone(BusinessTime.ZONE_ID).toLocalTime();
        LocalDate endDate = busyTo.atZone(BusinessTime.ZONE_ID).toLocalDate();
        LocalTime end = busyTo.atZone(BusinessTime.ZONE_ID).toLocalTime();
        if (!endDate.equals(date)) {
            return false;
        }
        for (InstructorShift s : shifts) {
            if (s.appliesOn(date) && !start.isBefore(s.getFromTime()) && !end.isAfter(s.getToTime())) {
                return true;
            }
        }
        return false;
    }

    private static String escapeLike(String input) {
        return input.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }
}
