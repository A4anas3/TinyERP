package com.firstgear.training.schedule.service;

import com.firstgear.training.schedule.entity.CalendarHold;
import com.firstgear.training.schedule.entity.HoldPersonType;
import com.firstgear.training.schedule.repository.CalendarHoldRepository;
import com.firstgear.training.schedule.repository.InstructorLeaveRepository;
import com.firstgear.training.schedule.repository.InstructorRepository;
import com.firstgear.training.schedule.repository.LessonPackageRepository;
import com.firstgear.training.schedule.repository.LessonRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.UUID;

/**
 * Manages non-lesson calendar holds (theory classes, road signs, simulator sessions).
 * Ready to implement {@code com.firstgear.training.api.CalendarHolds} once the coordinator adds it.
 */
@Service
@RequiredArgsConstructor
public class CalendarHoldService {

    private final CalendarHoldRepository holdRepository;
    private final InstructorRepository instructorRepository;
    private final InstructorLeaveRepository leaveRepository;
    private final LessonPackageRepository packageRepository;
    private final LessonRepository lessonRepository;

    /**
     * Tries to hold a person's time slot. Returns false if they have a lesson, leave, or another hold.
     * Never throws on clash.
     */
    @Transactional
    public boolean tryHold(HoldPersonType personType, UUID personId, Instant fromAt, Instant toAt,
                           String sourceRef, String reason) {
        if (personType == null || personId == null || fromAt == null || toAt == null || !toAt.isAfter(fromAt)) {
            return false;
        }
        // Strict lock hierarchy (section 7.2)
        if (personType == HoldPersonType.INSTRUCTOR) {
            if (instructorRepository.findByIdForUpdate(personId).isEmpty()) {
                return false;
            }
            if (leaveRepository.existsActiveOverlap(personId, fromAt, toAt)) {
                return false;
            }
            if (lessonRepository.existsInstructorClash(personId, fromAt, toAt, null)) {
                return false;
            }
        } else {
            packageRepository.findByLearnerIdForUpdate(personId);
            if (lessonRepository.existsLearnerClash(personId, fromAt, toAt, null)) {
                return false;
            }
        }
        if (holdRepository.existsOverlap(personType, personId, fromAt, toAt, sourceRef)) {
            return false;
        }
        // Idempotent for same sourceRef+person
        holdRepository.deleteByPersonAndSourceRef(personType, personId, sourceRef);
        holdRepository.flush();
        try {
            holdRepository.saveAndFlush(CalendarHold.builder()
                    .personType(personType)
                    .personId(personId)
                    .fromAt(fromAt)
                    .toAt(toAt)
                    .sourceRef(sourceRef)
                    .reason(reason)
                    .build());
            return true;
        } catch (DataIntegrityViolationException ex) {
            return false;
        }
    }

    @Transactional
    public void release(HoldPersonType personType, UUID personId, String sourceRef) {
        if (personType == null || personId == null || sourceRef == null) {
            return;
        }
        holdRepository.deleteByPersonAndSourceRef(personType, personId, sourceRef);
    }

    @Transactional
    public void releaseAll(String sourceRef) {
        if (sourceRef == null) {
            return;
        }
        holdRepository.deleteAllBySourceRef(sourceRef);
    }
}
