package com.firstgear.training.progress.service;

import com.firstgear.shared.dto.response.PageResponse;
import com.firstgear.shared.entity.AppRole;
import com.firstgear.shared.entity.NotificationChannel;
import com.firstgear.shared.entity.NotificationPriority;
import com.firstgear.shared.exception.BadRequestException;
import com.firstgear.shared.exception.ConflictException;
import com.firstgear.shared.exception.ForbiddenException;
import com.firstgear.shared.exception.ResourceNotFoundException;
import com.firstgear.shared.security.CurrentUser;
import com.firstgear.shared.security.CurrentUserProvider;
import com.firstgear.shared.service.NotificationService;
import com.firstgear.shared.service.SettingService;
import com.firstgear.shared.util.BusinessTime;
import com.firstgear.training.api.LessonQuery;
import com.firstgear.training.progress.dto.request.BookPlaceRequest;
import com.firstgear.training.progress.dto.request.CancelClassRequest;
import com.firstgear.training.progress.dto.request.CreateClassRequest;
import com.firstgear.training.progress.dto.request.MarkAttendanceRequest;
import com.firstgear.training.progress.dto.request.UpdateClassRequest;
import com.firstgear.training.progress.dto.response.ClassBookingResponse;
import com.firstgear.training.progress.dto.response.ClassSummaryResponse;
import com.firstgear.training.progress.dto.response.MyClassResponse;
import com.firstgear.training.progress.entity.ClassBooking;
import com.firstgear.training.progress.entity.ClassBookingStatus;
import com.firstgear.training.progress.entity.ClassSession;
import com.firstgear.training.progress.entity.ClassSessionStatus;
import com.firstgear.training.progress.entity.ClassSessionType;
import com.firstgear.training.progress.entity.ProgressVehicleType;
import com.firstgear.training.progress.repository.ClassBookingRepository;
import com.firstgear.training.progress.repository.ClassSessionRepository;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
public class ClassService {

    private static final int MAX_REPEAT_SESSIONS = 100;
    private static final Set<String> ALLOWED_CLASS_SORTS = Set.of("startsAt", "endsAt", "sessionType", "status", "room");
    private static final Sort DEFAULT_CLASS_SORT = Sort.by(Sort.Order.asc("startsAt"));
    private static final Set<String> ALLOWED_BOOKING_SORTS = Set.of("learnerName", "status", "createdAt");
    private static final Sort DEFAULT_BOOKING_SORT = Sort.by(Sort.Order.asc("learnerName"));
    private static final List<ClassBookingStatus> COUNTED_SIM_STATUSES =
            List.of(ClassBookingStatus.BOOKED, ClassBookingStatus.ATTENDED, ClassBookingStatus.MISSED);

    private final ClassSessionRepository sessionRepository;
    private final ClassBookingRepository bookingRepository;
    private final ProgressSupport support;
    private final CurrentUserProvider currentUserProvider;
    private final SettingService settingService;
    private final NotificationService notificationService;

    public ClassService(ClassSessionRepository sessionRepository,
                        ClassBookingRepository bookingRepository,
                        ProgressSupport support,
                        CurrentUserProvider currentUserProvider,
                        SettingService settingService,
                        NotificationService notificationService) {
        this.sessionRepository = sessionRepository;
        this.bookingRepository = bookingRepository;
        this.support = support;
        this.currentUserProvider = currentUserProvider;
        this.settingService = settingService;
        this.notificationService = notificationService;
    }

    @Transactional
    public List<ClassSummaryResponse> create(CreateClassRequest request) {
        if (!request.endsAt().isAfter(request.startsAt())) {
            throw new BadRequestException("INVALID_TIME_RANGE", "End time must be after start time.");
        }
        int capacity = request.capacity() != null
                ? request.capacity()
                : (request.sessionType() == ClassSessionType.SIMULATOR ? 1 : 20);
        String room = request.room().trim();
        Duration duration = Duration.between(request.startsAt(), request.endsAt());

        List<Instant> startInstants = expandStarts(request.startsAt(), request.repeatDays(), request.repeatUntil());
        List<ClassSession> toSave = new ArrayList<>();
        for (Instant start : startInstants) {
            Instant end = start.plus(duration);
            if (sessionRepository.existsRoomOverlap(ClassSessionStatus.SCHEDULED, room, start, end)) {
                throw new ConflictException("TIME_NOT_FREE",
                        "Room " + room + " already has a scheduled class at " + ProgressSupport.formatIst(start) + ".");
            }
            if (request.teacherInstructorId() != null && sessionRepository.existsTeacherOverlap(
                    ClassSessionStatus.SCHEDULED, request.teacherInstructorId(), start, end)) {
                throw new ConflictException("TIME_NOT_FREE",
                        "Teacher already has a scheduled class at " + ProgressSupport.formatIst(start) + ".");
            }
            ClassSession session = new ClassSession();
            session.setSessionType(request.sessionType());
            session.setTitle(request.title().trim());
            session.setRoom(room);
            session.setVehicleType(request.vehicleType());
            session.setStartsAt(start);
            session.setEndsAt(end);
            session.setTeacherInstructorId(request.teacherInstructorId());
            session.setTeacherName(request.teacherName().trim());
            session.setCapacity(capacity);
            session.setBookedCount(0);
            session.setStatus(ClassSessionStatus.SCHEDULED);
            toSave.add(session);
        }

        return sessionRepository.saveAllAndFlush(toSave).stream()
                .map(ClassService::toSummary)
                .toList();
    }

    @Transactional(readOnly = true)
    public PageResponse<ClassSummaryResponse> list(ClassSessionType sessionType,
                                                   ClassSessionStatus status,
                                                   ProgressVehicleType vehicleType,
                                                   Instant from,
                                                   Instant to,
                                                   Pageable pageable) {
        Pageable safe = ProgressSupport.sanitizePageable(pageable, ALLOWED_CLASS_SORTS, DEFAULT_CLASS_SORT);
        Specification<ClassSession> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (sessionType != null) {
                predicates.add(cb.equal(root.get("sessionType"), sessionType));
            }
            if (status != null) {
                predicates.add(cb.equal(root.get("status"), status));
            }
            if (vehicleType != null) {
                predicates.add(cb.or(
                        cb.isNull(root.get("vehicleType")),
                        cb.equal(root.get("vehicleType"), vehicleType)
                ));
            }
            if (from != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("startsAt"), from));
            }
            if (to != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("startsAt"), to));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };
        Page<ClassSummaryResponse> page = sessionRepository.findAll(spec, safe).map(ClassService::toSummary);
        return PageResponse.from(page);
    }

    @Transactional(readOnly = true)
    public ClassSummaryResponse get(UUID id) {
        ClassSession session = sessionRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("CLASS_NOT_FOUND", "Class session not found."));
        CurrentUser user = currentUserProvider.require();
        if (!user.isStaffOrOwner()) {
            requireTeacherOwnership(session);
        }
        return toSummary(session);
    }

    @Transactional
    public ClassSummaryResponse update(UUID id, UpdateClassRequest request) {
        ClassSession session = sessionRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new ResourceNotFoundException("CLASS_NOT_FOUND", "Class session not found."));
        if (!session.getVersion().equals(request.version())) {
            throw new ConflictException("VERSION_CONFLICT", "Class session was modified by someone else. Refresh and retry.");
        }
        if (session.getStatus() != ClassSessionStatus.SCHEDULED) {
            throw new ConflictException("CLASS_NOT_SCHEDULED", "Only scheduled classes can be updated.");
        }
        Instant newStart = request.startsAt() != null ? request.startsAt() : session.getStartsAt();
        Instant newEnd = request.endsAt() != null ? request.endsAt() : session.getEndsAt();
        if (!newEnd.isAfter(newStart)) {
            throw new BadRequestException("INVALID_TIME_RANGE", "End time must be after start time.");
        }
        int newCapacity = request.capacity() != null ? request.capacity() : session.getCapacity();
        if (newCapacity < session.getBookedCount()) {
            throw new ConflictException("CAPACITY_TOO_SMALL",
                    "Capacity cannot be less than currently booked seats (" + session.getBookedCount() + ").");
        }
        if (request.title() != null && !request.title().isBlank()) {
            session.setTitle(request.title().trim());
        }
        if (request.room() != null && !request.room().isBlank()) {
            session.setRoom(request.room().trim());
        }
        if (request.vehicleType() != null) {
            session.setVehicleType(request.vehicleType());
        }
        session.setStartsAt(newStart);
        session.setEndsAt(newEnd);
        if (request.teacherInstructorId() != null) {
            session.setTeacherInstructorId(request.teacherInstructorId());
        }
        if (request.teacherName() != null && !request.teacherName().isBlank()) {
            session.setTeacherName(request.teacherName().trim());
        }
        session.setCapacity(newCapacity);
        ClassSession saved = sessionRepository.saveAndFlush(session);

        // Keep denormalized copies on active bookings in sync.
        List<ClassBooking> bookings = bookingRepository.findBySessionIdAndStatusNot(
                saved.getId(), ClassBookingStatus.CANCELLED);
        for (ClassBooking b : bookings) {
            b.setTitle(saved.getTitle());
            b.setRoom(saved.getRoom());
            b.setStartsAt(saved.getStartsAt());
            b.setEndsAt(saved.getEndsAt());
        }
        if (!bookings.isEmpty()) {
            bookingRepository.saveAll(bookings);
        }
        return toSummary(saved);
    }

    @Transactional
    public ClassSummaryResponse cancelClass(UUID id, CancelClassRequest request) {
        ClassSession session = sessionRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new ResourceNotFoundException("CLASS_NOT_FOUND", "Class session not found."));
        if (session.getStatus() == ClassSessionStatus.CANCELLED) {
            throw new ConflictException("CLASS_ALREADY_CANCELLED", "Class session is already cancelled.");
        }
        if (session.getStatus() == ClassSessionStatus.DONE) {
            throw new ConflictException("CLASS_ALREADY_DONE", "A completed class session cannot be cancelled.");
        }
        session.setStatus(ClassSessionStatus.CANCELLED);
        session.setCancelReason(request.reason().trim());
        session.setBookedCount(0);
        ClassSession saved = sessionRepository.saveAndFlush(session);

        List<ClassBooking> activeBookings = bookingRepository.findBySessionIdAndStatusNot(
                saved.getId(), ClassBookingStatus.CANCELLED);
        for (ClassBooking booking : activeBookings) {
            booking.setStatus(ClassBookingStatus.CANCELLED);
            enqueueClassCancelled(booking, saved.getCancelReason());
        }
        if (!activeBookings.isEmpty()) {
            bookingRepository.saveAll(activeBookings);
        }
        return toSummary(saved);
    }

    @Transactional
    public ClassBookingResponse bookByStaff(UUID sessionId, BookPlaceRequest request) {
        if (request == null || request.learnerId() == null) {
            throw new BadRequestException("LEARNER_REQUIRED", "learnerId is required.");
        }
        ClassBooking booking = bookInternal(sessionId, request.learnerId(), request.vehicleType(), "STAFF");
        return toBookingResponse(booking);
    }

    @Transactional
    public MyClassResponse bookForMe(UUID sessionId, BookPlaceRequest request) {
        CurrentUser user = currentUserProvider.require();
        UUID learnerId = support.requireCurrentLearnerId(user);
        ProgressVehicleType vehicleType = request == null ? null : request.vehicleType();
        ClassBooking booking = bookInternal(sessionId, learnerId, vehicleType, "APP");
        ClassSession session = sessionRepository.findById(booking.getSessionId())
                .orElseThrow(() -> new ResourceNotFoundException("CLASS_NOT_FOUND", "Class session not found."));
        int lateHours = settingService.getInt("late_cancel_hours", 3);
        return toMyClass(session, booking, lateHours);
    }

    private ClassBooking bookInternal(UUID sessionId,
                                      UUID learnerId,
                                      ProgressVehicleType requestedVehicleType,
                                      String bookedVia) {
        // Always lock the session row first so concurrent requests serialize cleanly (Test 49).
        ClassSession session = sessionRepository.findByIdForUpdate(sessionId)
                .orElseThrow(() -> new ResourceNotFoundException("CLASS_NOT_FOUND", "Class session not found."));
        if (session.getStatus() != ClassSessionStatus.SCHEDULED) {
            throw new ConflictException("CLASS_NOT_SCHEDULED", "This class session is no longer open for booking.");
        }
        if (session.getBookedCount() >= session.getCapacity()) {
            throw new ConflictException("CLASS_FULL", "This class session is full.");
        }
        if (bookingRepository.findBySessionIdAndLearnerIdAndStatusNot(
                sessionId, learnerId, ClassBookingStatus.CANCELLED).isPresent()) {
            throw new ConflictException("ALREADY_BOOKED", "Learner already has a place in this class session.");
        }
        if (bookingRepository.existsLearnerTimeOverlap(learnerId, session.getStartsAt(), session.getEndsAt())) {
            throw new ConflictException("TIME_NOT_FREE", "Learner already has another class booked at this time.");
        }

        LessonQuery.PackageRef pkg = resolveEligiblePackage(session, learnerId, requestedVehicleType);

        if (session.getSessionType() == ClassSessionType.THEORY && !pkg.includesTheory()) {
            throw new ConflictException("NOT_ELIGIBLE", "Learner's package does not include theory classes.");
        }
        if (session.getSessionType() == ClassSessionType.ROAD_SIGNS && !pkg.includesRoadSigns()) {
            throw new ConflictException("NOT_ELIGIBLE", "Learner's package does not include road signs classes.");
        }
        if (session.getSessionType() == ClassSessionType.SIMULATOR) {
            long used = bookingRepository.countByPackageIdAndSessionTypeAndStatusIn(
                    pkg.id(), ClassSessionType.SIMULATOR, COUNTED_SIM_STATUSES);
            if (used >= pkg.simulatorSessions()) {
                throw new ConflictException("NO_SESSION_LEFT",
                        "No simulator sessions left in this package (" + used + "/" + pkg.simulatorSessions() + ").");
            }
        }

        ClassBooking booking = new ClassBooking();
        booking.setSessionId(session.getId());
        booking.setSessionType(session.getSessionType());
        booking.setTitle(session.getTitle());
        booking.setRoom(session.getRoom());
        booking.setStartsAt(session.getStartsAt());
        booking.setEndsAt(session.getEndsAt());
        booking.setPackageId(pkg.id());
        booking.setLearnerId(pkg.learnerId());
        booking.setLearnerName(pkg.learnerName());
        booking.setLearnerEmail(ProgressSupport.normalizeEmail(pkg.learnerEmail()));
        booking.setStatus(ClassBookingStatus.BOOKED);
        booking.setBookedVia(bookedVia);
        ClassBooking saved = bookingRepository.saveAndFlush(booking);

        session.setBookedCount(session.getBookedCount() + 1);
        sessionRepository.saveAndFlush(session);
        return saved;
    }

    @Transactional
    public ClassBookingResponse cancelBookingByStaff(UUID bookingId) {
        ClassBooking booking = bookingRepository.findById(bookingId)
                .orElseThrow(() -> new ResourceNotFoundException("BOOKING_NOT_FOUND", "Class booking not found."));
        if (booking.getStatus() != ClassBookingStatus.BOOKED) {
            throw new ConflictException("BOOKING_NOT_OPEN", "Only booked places can be cancelled.");
        }
        ClassSession session = sessionRepository.findByIdForUpdate(booking.getSessionId())
                .orElseThrow(() -> new ResourceNotFoundException("CLASS_NOT_FOUND", "Class session not found."));
        booking.setStatus(ClassBookingStatus.CANCELLED);
        booking = bookingRepository.saveAndFlush(booking);
        if (session.getBookedCount() > 0) {
            session.setBookedCount(session.getBookedCount() - 1);
            sessionRepository.saveAndFlush(session);
        }
        return toBookingResponse(booking);
    }

    @Transactional
    public MyClassResponse cancelMyBooking(UUID bookingId) {
        CurrentUser user = currentUserProvider.require();
        UUID learnerId = support.requireCurrentLearnerId(user);
        ClassBooking booking = bookingRepository.findById(bookingId)
                .orElseThrow(() -> new ResourceNotFoundException("BOOKING_NOT_FOUND", "Class booking not found."));
        if (!booking.getLearnerId().equals(learnerId)) {
            throw new ForbiddenException("FORBIDDEN", "You can cancel only your own class booking.");
        }
        if (booking.getStatus() != ClassBookingStatus.BOOKED) {
            throw new ConflictException("BOOKING_NOT_OPEN", "Only booked places can be cancelled.");
        }
        ClassSession session = sessionRepository.findByIdForUpdate(booking.getSessionId())
                .orElseThrow(() -> new ResourceNotFoundException("CLASS_NOT_FOUND", "Class session not found."));
        int lateHours = settingService.getInt("late_cancel_hours", 3);
        Instant freeCutoff = session.getStartsAt().minus(Duration.ofHours(lateHours));
        // Exactly late_cancel_hours before start is still in time.
        boolean isLate = Instant.now().isAfter(freeCutoff);
        booking.setStatus(isLate ? ClassBookingStatus.MISSED : ClassBookingStatus.CANCELLED);
        booking = bookingRepository.saveAndFlush(booking);
        if (session.getBookedCount() > 0) {
            session.setBookedCount(session.getBookedCount() - 1);
            sessionRepository.saveAndFlush(session);
        }
        return toMyClass(session, booking, lateHours);
    }

    @Transactional(readOnly = true)
    public PageResponse<ClassBookingResponse> listBookings(UUID sessionId, Pageable pageable) {
        ClassSession session = sessionRepository.findById(sessionId)
                .orElseThrow(() -> new ResourceNotFoundException("CLASS_NOT_FOUND", "Class session not found."));
        CurrentUser user = currentUserProvider.require();
        if (!user.isStaffOrOwner()) {
            requireTeacherOwnership(session);
        }
        Pageable safe = ProgressSupport.sanitizePageable(pageable, ALLOWED_BOOKING_SORTS, DEFAULT_BOOKING_SORT);
        Page<ClassBookingResponse> page = bookingRepository.findBySessionId(sessionId, safe)
                .map(ClassService::toBookingResponse);
        return PageResponse.from(page);
    }

    @Transactional
    public List<ClassBookingResponse> markAttendance(UUID sessionId, MarkAttendanceRequest request) {
        ClassSession session = sessionRepository.findByIdForUpdate(sessionId)
                .orElseThrow(() -> new ResourceNotFoundException("CLASS_NOT_FOUND", "Class session not found."));
        CurrentUser user = currentUserProvider.require();
        if (!user.isStaffOrOwner()) {
            requireTeacherOwnership(session);
        }
        if (session.getStatus() == ClassSessionStatus.CANCELLED) {
            throw new ConflictException("CLASS_CANCELLED", "Cannot mark attendance on a cancelled class.");
        }
        if (Instant.now().isBefore(session.getStartsAt())) {
            throw new ConflictException("CLASS_NOT_STARTED", "Attendance can be marked only from the class start time.");
        }

        List<ClassBooking> sessionBookings = bookingRepository.findBySessionId(sessionId);
        Map<UUID, ClassBooking> byId = sessionBookings.stream()
                .collect(Collectors.toMap(ClassBooking::getId, b -> b));
        Instant now = Instant.now();
        List<ClassBooking> updated = new ArrayList<>();

        for (MarkAttendanceRequest.AttendanceItem item : request.items()) {
            if (item.status() != ClassBookingStatus.ATTENDED && item.status() != ClassBookingStatus.MISSED) {
                throw new BadRequestException("INVALID_ATTENDANCE_STATUS",
                        "Attendance status must be ATTENDED or MISSED.");
            }
            ClassBooking booking = byId.get(item.bookingId());
            if (booking == null) {
                throw new ResourceNotFoundException("BOOKING_NOT_FOUND",
                        "Booking does not belong to this class session.");
            }
            if (booking.getStatus() == ClassBookingStatus.CANCELLED) {
                throw new ConflictException("BOOKING_CANCELLED", "Cannot mark attendance for a cancelled booking.");
            }
            booking.setStatus(item.status());
            booking.setMarkedByEmail(user.email());
            booking.setMarkedAt(now);
            updated.add(booking);
        }
        bookingRepository.saveAllAndFlush(updated);

        long remainingOpen = bookingRepository.countBySessionIdAndStatus(sessionId, ClassBookingStatus.BOOKED);
        if (remainingOpen == 0 && session.getStatus() == ClassSessionStatus.SCHEDULED) {
            session.setStatus(ClassSessionStatus.DONE);
            sessionRepository.saveAndFlush(session);
        }
        return updated.stream().map(ClassService::toBookingResponse).toList();
    }

    @Transactional(readOnly = true)
    public PageResponse<MyClassResponse> listMyClasses(ClassSessionType sessionType,
                                                       Instant from,
                                                       Instant to,
                                                       Pageable pageable) {
        CurrentUser user = currentUserProvider.require();
        UUID learnerId = support.requireCurrentLearnerId(user);
        Pageable safe = ProgressSupport.sanitizePageable(pageable, ALLOWED_CLASS_SORTS, DEFAULT_CLASS_SORT);
        Specification<ClassSession> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("status"), ClassSessionStatus.SCHEDULED));
            if (sessionType != null) {
                predicates.add(cb.equal(root.get("sessionType"), sessionType));
            }
            if (from != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("startsAt"), from));
            }
            if (to != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("startsAt"), to));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };
        Page<ClassSession> sessionPage = sessionRepository.findAll(spec, safe);
        List<UUID> sessionIds = sessionPage.getContent().stream().map(ClassSession::getId).toList();
        Map<UUID, ClassBooking> myBookings = sessionIds.isEmpty()
                ? Map.of()
                : bookingRepository.findBySessionIdInAndLearnerIdAndStatusNot(
                                sessionIds, learnerId, ClassBookingStatus.CANCELLED).stream()
                        .collect(Collectors.toMap(ClassBooking::getSessionId, b -> b, (a, b) -> a));
        int lateHours = settingService.getInt("late_cancel_hours", 3);
        List<MyClassResponse> items = sessionPage.getContent().stream()
                .map(s -> toMyClass(s, myBookings.get(s.getId()), lateHours))
                .toList();
        return PageResponse.of(items, sessionPage.getNumber(), sessionPage.getSize(), sessionPage.getTotalElements());
    }

    private LessonQuery.PackageRef resolveEligiblePackage(ClassSession session,
                                                          UUID learnerId,
                                                          ProgressVehicleType requestedVehicleType) {
        if (session.getVehicleType() != null) {
            return support.findActivePackage(learnerId, session.getVehicleType())
                    .orElseThrow(() -> new ConflictException("NO_ACTIVE_PACKAGE",
                            "No active package for vehicle type " + session.getVehicleType() + "."));
        }
        if (requestedVehicleType != null) {
            return support.findActivePackage(learnerId, requestedVehicleType)
                    .orElseThrow(() -> new ConflictException("NO_ACTIVE_PACKAGE",
                            "No active package for vehicle type " + requestedVehicleType + "."));
        }
        return support.findActivePackage(learnerId, ProgressVehicleType.CAR)
                .or(() -> support.findActivePackage(learnerId, ProgressVehicleType.SCOOTER))
                .orElseThrow(() -> new ConflictException("NO_ACTIVE_PACKAGE",
                        "No active package found for this learner."));
    }

    private void requireTeacherOwnership(ClassSession session) {
        LessonQuery.InstructorRef instructor = support.requireCurrentInstructor();
        if (session.getTeacherInstructorId() == null || !session.getTeacherInstructorId().equals(instructor.id())) {
            throw new ForbiddenException("FORBIDDEN", "You can access only classes assigned to you.");
        }
    }

    private void enqueueClassCancelled(ClassBooking booking, String reason) {
        String message = "Your class \"" + booking.getTitle() + "\" on "
                + ProgressSupport.formatIst(booking.getStartsAt())
                + " has been cancelled. Reason: " + reason;
        if (booking.getLearnerPhone() != null && !booking.getLearnerPhone().isBlank()) {
            notificationService.enqueue(new NotificationService.EnqueueCommand(
                    NotificationChannel.SMS,
                    AppRole.LEARNER.name(),
                    booking.getLearnerName(),
                    booking.getLearnerPhone(),
                    booking.getLearnerEmail(),
                    "CLASS_CANCELLED",
                    "Class cancelled",
                    message,
                    NotificationPriority.URGENT,
                    "CLASS_BOOKING",
                    booking.getId(),
                    "CLASS_CANCELLED:" + booking.getId() + ":SMS",
                    Instant.now()
            ));
        }
        if (booking.getLearnerEmail() != null && !booking.getLearnerEmail().isBlank()) {
            notificationService.enqueue(new NotificationService.EnqueueCommand(
                    NotificationChannel.IN_APP,
                    AppRole.LEARNER.name(),
                    booking.getLearnerName(),
                    booking.getLearnerPhone(),
                    booking.getLearnerEmail(),
                    "CLASS_CANCELLED",
                    "Class cancelled",
                    message,
                    NotificationPriority.URGENT,
                    "CLASS_BOOKING",
                    booking.getId(),
                    "CLASS_CANCELLED:" + booking.getId() + ":APP",
                    Instant.now()
            ));
        }
    }

    private static List<Instant> expandStarts(Instant firstStart, List<Integer> repeatDays, LocalDate repeatUntil) {
        if (repeatDays == null || repeatDays.isEmpty() || repeatUntil == null) {
            return List.of(firstStart);
        }
        Set<Integer> allowedDays = new HashSet<>();
        for (Integer day : repeatDays) {
            if (day == null || day < 1 || day > 7) {
                throw new BadRequestException("INVALID_REPEAT_DAY", "repeatDays values must be 1 (Mon) to 7 (Sun).");
            }
            allowedDays.add(day);
        }
        LocalDate startDate = BusinessTime.toBusinessDate(firstStart);
        if (repeatUntil.isBefore(startDate)) {
            throw new BadRequestException("INVALID_REPEAT_UNTIL", "repeatUntil cannot be before the first session date.");
        }
        LocalTime startTime = firstStart.atZone(BusinessTime.ZONE_ID).toLocalTime();
        List<Instant> result = new ArrayList<>();
        for (LocalDate d = startDate; !d.isAfter(repeatUntil); d = d.plusDays(1)) {
            if (allowedDays.contains(d.getDayOfWeek().getValue())) {
                result.add(BusinessTime.toInstant(d, startTime));
                if (result.size() > MAX_REPEAT_SESSIONS) {
                    throw new BadRequestException("TOO_MANY_SESSIONS",
                            "A single repeat rule can create at most " + MAX_REPEAT_SESSIONS + " sessions.");
                }
            }
        }
        if (result.isEmpty()) {
            throw new BadRequestException("NO_MATCHING_DATES", "No dates match the chosen repeatDays and repeatUntil.");
        }
        return result;
    }

    private static ClassSummaryResponse toSummary(ClassSession s) {
        return new ClassSummaryResponse(
                s.getId(), s.getSessionType(), s.getTitle(), s.getRoom(), s.getVehicleType(),
                s.getStartsAt(), s.getEndsAt(), s.getTeacherInstructorId(), s.getTeacherName(),
                s.getCapacity(), s.getBookedCount(), Math.max(0, s.getCapacity() - s.getBookedCount()),
                s.getStatus(), s.getCancelReason(), s.getVersion()
        );
    }

    private static ClassBookingResponse toBookingResponse(ClassBooking b) {
        return new ClassBookingResponse(
                b.getId(), b.getSessionId(), b.getPackageId(), b.getLearnerId(), b.getLearnerName(),
                b.getLearnerPhone(), b.getLearnerEmail(), b.getStatus(), b.getBookedVia(),
                b.getMarkedByEmail(), b.getMarkedAt()
        );
    }

    private static MyClassResponse toMyClass(ClassSession s, ClassBooking myBooking, int lateHours) {
        boolean canCancelFree = myBooking != null
                && myBooking.getStatus() == ClassBookingStatus.BOOKED
                && !Instant.now().isAfter(s.getStartsAt().minus(Duration.ofHours(lateHours)));
        return new MyClassResponse(
                s.getId(), s.getSessionType(), s.getTitle(), s.getRoom(), s.getVehicleType(),
                s.getStartsAt(), s.getEndsAt(), s.getTeacherName(),
                s.getCapacity(), Math.max(0, s.getCapacity() - s.getBookedCount()), s.getStatus(),
                myBooking != null ? myBooking.getId() : null,
                myBooking != null ? myBooking.getStatus() : null,
                canCancelFree
        );
    }
}
