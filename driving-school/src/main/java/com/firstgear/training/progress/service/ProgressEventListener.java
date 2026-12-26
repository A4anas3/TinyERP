package com.firstgear.training.progress.service;

import com.firstgear.shared.event.EnrolmentActivated;
import com.firstgear.shared.event.EnrolmentCancelled;
import com.firstgear.shared.event.LearnerContactChanged;
import com.firstgear.shared.event.LessonClosed;
import com.firstgear.shared.util.BusinessTime;
import com.firstgear.training.api.LessonQuery;
import com.firstgear.training.progress.entity.ClassBooking;
import com.firstgear.training.progress.entity.ClassBookingStatus;
import com.firstgear.training.progress.entity.ClassSession;
import com.firstgear.training.progress.entity.LessonNote;
import com.firstgear.training.progress.entity.LessonNoteStatus;
import com.firstgear.training.progress.entity.ProgressPackageCopy;
import com.firstgear.training.progress.entity.ProgressVehicleType;
import com.firstgear.training.progress.entity.Readiness;
import com.firstgear.training.progress.repository.ClassBookingRepository;
import com.firstgear.training.progress.repository.ClassSessionRepository;
import com.firstgear.training.progress.repository.LessonNoteRepository;
import com.firstgear.training.progress.repository.ProgressPackageCopyRepository;
import com.firstgear.training.progress.repository.ReadinessRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;

/**
 * Same-transaction event listeners for the training progress module (WP6).
 */
@Component
public class ProgressEventListener {

    private static final Logger log = LoggerFactory.getLogger(ProgressEventListener.class);

    private final LessonQuery lessonQuery;
    private final LessonNoteRepository lessonNoteRepository;
    private final ProgressPackageCopyRepository packageCopyRepository;
    private final ReadinessRepository readinessRepository;
    private final ClassBookingRepository classBookingRepository;
    private final ClassSessionRepository classSessionRepository;

    public ProgressEventListener(LessonQuery lessonQuery,
                                 LessonNoteRepository lessonNoteRepository,
                                 ProgressPackageCopyRepository packageCopyRepository,
                                 ReadinessRepository readinessRepository,
                                 ClassBookingRepository classBookingRepository,
                                 ClassSessionRepository classSessionRepository) {
        this.lessonQuery = lessonQuery;
        this.lessonNoteRepository = lessonNoteRepository;
        this.packageCopyRepository = packageCopyRepository;
        this.readinessRepository = readinessRepository;
        this.classBookingRepository = classBookingRepository;
        this.classSessionRepository = classSessionRepository;
    }

    @EventListener
    public void onLessonClosed(LessonClosed event) {
        if (event.lessonId() == null || event.learnerId() == null || event.instructorId() == null) {
            return;
        }
        if (!"COMPLETED".equalsIgnoreCase(event.outcome())) {
            return;
        }
        if ("TEST_DAY".equalsIgnoreCase(event.purpose())) {
            return;
        }
        if (lessonNoteRepository.findByLessonId(event.lessonId()).isPresent()) {
            return;
        }

        ProgressVehicleType vehicleType = resolveVehicleTypeForLesson(event);
        Instant closedAt = event.closedAt() != null ? event.closedAt() : Instant.now();
        LocalDate lessonOn = event.taughtOn() != null ? event.taughtOn() : BusinessTime.toBusinessDate(closedAt);

        LessonNote note = new LessonNote();
        note.setLessonId(event.lessonId());
        note.setLessonNo(event.lessonNo() != null ? event.lessonNo() : event.lessonId().toString());
        note.setLessonOn(lessonOn);
        note.setPackageLessonNo(event.lessonsUsed() > 0 ? event.lessonsUsed() : null);
        note.setLearnerId(event.learnerId());
        note.setLearnerName(event.learnerName() != null ? event.learnerName() : "Learner");
        note.setVehicleType(vehicleType);
        note.setInstructorId(event.instructorId());
        note.setInstructorName(event.instructorName() != null ? event.instructorName() : "Instructor");
        note.setInstructorEmail(ProgressSupport.normalizeEmail(event.instructorEmail()));
        note.setStatus(LessonNoteStatus.PENDING);
        note.setLessonClosedAt(closedAt);
        lessonNoteRepository.save(note);
        log.debug("Created pending lesson note for lessonId={}", event.lessonId());
    }

    @EventListener
    public void onEnrolmentActivated(EnrolmentActivated event) {
        if (event.enrolmentId() == null || event.learnerId() == null) {
            return;
        }
        ProgressVehicleType vehicleType = parseVehicleTypeOrDefault(event.vehicleType());
        Instant activatedAt = event.activatedAt() != null ? event.activatedAt() : Instant.now();

        ProgressPackageCopy copy = packageCopyRepository.findByEnrolmentId(event.enrolmentId())
                .orElseGet(ProgressPackageCopy::new);
        copy.setEnrolmentId(event.enrolmentId());
        copy.setLearnerId(event.learnerId());
        copy.setLearnerName(event.learnerName() != null ? event.learnerName() : "Learner");
        copy.setLearnerPhone(event.learnerPhone());
        copy.setLearnerEmail(ProgressSupport.normalizeEmail(event.learnerEmail()));
        copy.setParentEmail(ProgressSupport.normalizeEmail(event.parentEmail()));
        copy.setParentCanView(event.parentCanView());
        copy.setCourseCode(event.courseCode());
        copy.setVehicleType(vehicleType);
        copy.setIncludesTheory(event.includesTheory());
        copy.setIncludesRoadSigns(event.includesRoadSigns());
        copy.setSimulatorSessions(Math.max(0, event.simulatorSessions()));
        copy.setStatus("ACTIVE");
        copy.setActivatedAt(activatedAt);
        packageCopyRepository.save(copy);

        // Rule 85: create readiness row for every course except REFRESHER.
        if (event.courseCode() == null || !"REFRESHER".equalsIgnoreCase(event.courseCode().trim())) {
            if (readinessRepository.findByLearnerIdAndVehicleType(event.learnerId(), vehicleType).isEmpty()) {
                Readiness readiness = new Readiness();
                readiness.setLearnerId(event.learnerId());
                readiness.setLearnerName(copy.getLearnerName());
                readiness.setLearnerPhone(event.learnerPhone());
                readiness.setVehicleType(vehicleType);
                readiness.setMockReady(false);
                readiness.setGoodInARow(0);
                readiness.setTestsTaken(0);
                readinessRepository.save(readiness);
            }
        }
    }

    @EventListener
    public void onEnrolmentCancelled(EnrolmentCancelled event) {
        if (event.enrolmentId() == null) {
            return;
        }
        Instant cutoff = event.cancelledAt() != null ? event.cancelledAt() : Instant.now();

        packageCopyRepository.findByEnrolmentId(event.enrolmentId()).ifPresent(copy -> {
            copy.setStatus("CANCELLED");
            packageCopyRepository.save(copy);
        });

        // Cancel future class bookings tied to this enrolment/package (either id may be stored depending on source).
        List<ClassBooking> bookings = classBookingRepository.findByPackageIdAndStatusAndStartsAtAfter(
                event.enrolmentId(), ClassBookingStatus.BOOKED, cutoff);
        if (event.learnerId() != null) {
            List<ClassBooking> learnerFuture = classBookingRepository
                    .findByLearnerIdAndStatusIn(event.learnerId(), List.of(ClassBookingStatus.BOOKED)).stream()
                    .filter(b -> b.getStartsAt().isAfter(cutoff))
                    .filter(b -> b.getPackageId().equals(event.enrolmentId()))
                    .toList();
            if (bookings.isEmpty()) {
                bookings = learnerFuture;
            }
        }

        for (ClassBooking booking : bookings) {
            booking.setStatus(ClassBookingStatus.CANCELLED);
            classBookingRepository.save(booking);
            classSessionRepository.findByIdForUpdate(booking.getSessionId()).ifPresent(session -> {
                if (session.getBookedCount() > 0) {
                    session.setBookedCount(session.getBookedCount() - 1);
                    classSessionRepository.save(session);
                }
            });
        }
    }

    @EventListener
    public void onLearnerContactChanged(LearnerContactChanged event) {
        if (event.learnerId() == null) {
            return;
        }
        String normalizedEmail = ProgressSupport.normalizeEmail(event.email());
        String normalizedParentEmail = ProgressSupport.normalizeEmail(event.parentEmail());

        List<ProgressPackageCopy> copies = packageCopyRepository.findByLearnerId(event.learnerId());
        for (ProgressPackageCopy copy : copies) {
            if (event.fullName() != null) {
                copy.setLearnerName(event.fullName());
            }
            copy.setLearnerPhone(event.phone());
            copy.setLearnerEmail(normalizedEmail);
            copy.setParentEmail(normalizedParentEmail);
            copy.setParentCanView(event.parentCanView());
            packageCopyRepository.save(copy);
        }

        if (event.fullName() != null) {
            List<LessonNote> notes = lessonNoteRepository.findByLearnerId(event.learnerId());
            for (LessonNote note : notes) {
                if (note.getStatus() == LessonNoteStatus.PENDING) {
                    note.setLearnerName(event.fullName());
                    lessonNoteRepository.save(note);
                }
            }
        }

        List<ClassBooking> openBookings = classBookingRepository.findByLearnerIdAndStatusIn(
                event.learnerId(), List.of(ClassBookingStatus.BOOKED));
        for (ClassBooking booking : openBookings) {
            if (event.fullName() != null) {
                booking.setLearnerName(event.fullName());
            }
            booking.setLearnerPhone(event.phone());
            booking.setLearnerEmail(normalizedEmail);
            classBookingRepository.save(booking);
        }

        List<Readiness> readinessRows = readinessRepository.findByLearnerId(event.learnerId());
        for (Readiness r : readinessRows) {
            if (event.fullName() != null) {
                r.setLearnerName(event.fullName());
            }
            r.setLearnerPhone(event.phone());
            readinessRepository.save(r);
        }
    }

    private ProgressVehicleType resolveVehicleTypeForLesson(LessonClosed event) {
        Optional<LessonQuery.LessonRef> lessonRef = lessonQuery.findLesson(event.lessonId());
        if (lessonRef.isPresent() && lessonRef.get().vehicleType() != null) {
            return parseVehicleTypeOrDefault(lessonRef.get().vehicleType());
        }
        if (event.enrolmentId() != null) {
            Optional<ProgressPackageCopy> copy = packageCopyRepository.findByEnrolmentId(event.enrolmentId());
            if (copy.isPresent()) {
                return copy.get().getVehicleType();
            }
        }
        UUID learnerId = event.learnerId();
        List<ProgressPackageCopy> learnerCopies = packageCopyRepository.findByLearnerId(learnerId);
        if (!learnerCopies.isEmpty()) {
            return learnerCopies.get(0).getVehicleType();
        }
        return ProgressVehicleType.CAR;
    }

    private static ProgressVehicleType parseVehicleTypeOrDefault(String raw) {
        if (raw == null || raw.isBlank()) {
            return ProgressVehicleType.CAR;
        }
        try {
            return ProgressVehicleType.valueOf(raw.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            return ProgressVehicleType.CAR;
        }
    }
}
