package com.firstgear.training.schedule.service;

import com.firstgear.shared.exception.BadRequestException;
import com.firstgear.shared.exception.ConflictException;
import com.firstgear.shared.exception.ResourceNotFoundException;
import com.firstgear.shared.security.CurrentUserProvider;
import com.firstgear.training.schedule.dto.request.AddLeaveRequest;
import com.firstgear.training.schedule.dto.response.LeaveResponse;
import com.firstgear.training.schedule.entity.CalendarHold;
import com.firstgear.training.schedule.entity.Instructor;
import com.firstgear.training.schedule.entity.InstructorLeave;
import com.firstgear.training.schedule.entity.Lesson;
import com.firstgear.training.schedule.entity.LessonChangeAction;
import com.firstgear.training.schedule.entity.LessonChangeLog;
import com.firstgear.training.schedule.entity.LessonStatus;
import com.firstgear.training.schedule.mapper.TrainingMapper;
import com.firstgear.training.schedule.repository.CalendarHoldRepository;
import com.firstgear.training.schedule.repository.InstructorLeaveRepository;
import com.firstgear.training.schedule.repository.InstructorRepository;
import com.firstgear.training.schedule.repository.LessonChangeLogRepository;
import com.firstgear.training.schedule.repository.LessonRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class LeaveService {

    private final InstructorRepository instructorRepository;
    private final InstructorLeaveRepository leaveRepository;
    private final LessonRepository lessonRepository;
    private final LessonChangeLogRepository changeLogRepository;
    private final CalendarHoldRepository holdRepository;
    private final TrainingMapper mapper;
    private final CurrentUserProvider currentUserProvider;
    private final ApplicationEventPublisher eventPublisher;

    /**
     * Rules 41 and 45: locks instructor, saves leave, detaches overlapping BOOKED lessons to NEEDS_REASSIGNMENT,
     * and fires ReassignmentRequestedEvent so AFTER_COMMIT moves each lesson in its own REQUIRES_NEW transaction.
     */
    @Transactional
    public LeaveResponse addLeave(UUID instructorId, AddLeaveRequest req) {
        if (!req.toAt().isAfter(req.fromAt())) {
            throw new BadRequestException("INVALID_LEAVE_TIME", "Leave end time must be after start time.");
        }
        // Strict lock order: instructor (level 1), then lessons (level 4)
        Instructor instructor = instructorRepository.findByIdForUpdate(instructorId)
                .orElseThrow(() -> new ResourceNotFoundException("INSTRUCTOR_NOT_FOUND", "Instructor not found."));

        String doneBy = currentUserProvider.currentEmailOrNull();
        InstructorLeave leave = leaveRepository.saveAndFlush(InstructorLeave.builder()
                .instructorId(instructorId)
                .instructorName(instructor.getFullName())
                .leaveType(req.leaveType())
                .fromAt(req.fromAt())
                .toAt(req.toAt())
                .note(req.note())
                .build());

        String sourceRef = "LEAVE:" + leave.getId();
        List<Lesson> booked = lessonRepository.findBookedForInstructorOverlapping(instructorId, req.fromAt(), req.toAt());
        List<UUID> lessonIds = new ArrayList<>();
        Instant now = Instant.now();

        for (Lesson lesson : booked) {
            String oldInstr = instructor.getFullName();
            lesson.setStatus(LessonStatus.NEEDS_REASSIGNMENT);
            lesson.setInstructorId(null);
            lesson.setInstructorName(null);
            lesson.setInstructorPhone(null);
            lesson.setInstructorEmail(null);
            lesson.setAttentionReason(oldInstr + " on " + req.leaveType().name().toLowerCase());
            lesson.setAttentionRef(sourceRef);
            lessonRepository.save(lesson);

            changeLogRepository.save(LessonChangeLog.builder()
                    .lessonId(lesson.getId())
                    .lessonNo(lesson.getLessonNo())
                    .action(LessonChangeAction.NEEDS_REASSIGNMENT)
                    .oldValue(oldInstr)
                    .newValue(null)
                    .reason("Instructor " + req.leaveType().name().toLowerCase())
                    .sourceRef(sourceRef)
                    .doneByEmail(doneBy)
                    .doneAt(now)
                    .build());
            lessonIds.add(lesson.getId());
        }

        leave.setLessonsAffected(lessonIds.size());
        leave.setLessonsMoved(0);
        leave.setLessonsPending(lessonIds.size());
        leave = leaveRepository.saveAndFlush(leave);
        lessonRepository.flush();

        // Check affected class holds (rule 45)
        List<CalendarHold> holds = holdRepository.findInstructorHoldsOverlapping(instructorId, req.fromAt(), req.toAt());
        List<LeaveResponse.AffectedClassHold> affectedClasses = holds.stream()
                .map(h -> new LeaveResponse.AffectedClassHold(h.getSourceRef(), h.getFromAt(), h.getToAt(), h.getReason()))
                .toList();

        if (!lessonIds.isEmpty()) {
            eventPublisher.publishEvent(new ReassignmentRequestedEvent(
                    lessonIds,
                    ReassignmentRequestedEvent.MODE_INSTRUCTOR_LOST,
                    sourceRef,
                    leave.getId(),
                    null,
                    null,
                    req.leaveType().name().toLowerCase(),
                    doneBy
            ));
        }
        return mapper.toLeaveResponse(leave, affectedClasses);
    }

    @Transactional(readOnly = true)
    public List<LeaveResponse> listLeave(UUID instructorId) {
        if (!instructorRepository.existsById(instructorId)) {
            throw new ResourceNotFoundException("INSTRUCTOR_NOT_FOUND", "Instructor not found.");
        }
        return leaveRepository.findByInstructorIdOrderByFromAtDesc(instructorId).stream()
                .map(l -> mapper.toLeaveResponse(l, List.of()))
                .toList();
    }

    /**
     * Rule 45: cancelling leave does NOT bring moved lessons back.
     */
    @Transactional
    public LeaveResponse cancelLeave(UUID leaveId) {
        InstructorLeave leave = leaveRepository.findById(leaveId)
                .orElseThrow(() -> new ResourceNotFoundException("LEAVE_NOT_FOUND", "Leave not found."));
        if (leave.getCancelledAt() != null) {
            throw new ConflictException("LEAVE_ALREADY_CANCELLED", "This leave is already cancelled.");
        }
        leave.setCancelledAt(Instant.now());
        leave.setCancelledByEmail(currentUserProvider.currentEmailOrNull());
        return mapper.toLeaveResponse(leaveRepository.saveAndFlush(leave), List.of());
    }
}
