package com.firstgear.training.progress.job;

import com.firstgear.shared.entity.AppRole;
import com.firstgear.shared.entity.NotificationChannel;
import com.firstgear.shared.entity.NotificationPriority;
import com.firstgear.shared.service.NotificationService;
import com.firstgear.shared.util.BusinessTime;
import com.firstgear.training.progress.entity.ClassBooking;
import com.firstgear.training.progress.entity.LessonNote;
import com.firstgear.training.progress.entity.LessonNoteStatus;
import com.firstgear.training.progress.entity.MockTest;
import com.firstgear.training.progress.entity.MockTestStatus;
import com.firstgear.training.progress.repository.ClassBookingRepository;
import com.firstgear.training.progress.repository.LessonNoteRepository;
import com.firstgear.training.progress.repository.MockTestRepository;
import com.firstgear.training.progress.service.ProgressSupport;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Scheduled jobs for the training progress module (IST).
 * All jobs are idempotent via notification dedupe keys or status checks.
 */
@Component
public class ProgressScheduler {

    private static final Logger log = LoggerFactory.getLogger(ProgressScheduler.class);
    private static final Duration SUBMIT_GRACE = Duration.ofSeconds(30);

    private final LessonNoteRepository lessonNoteRepository;
    private final ClassBookingRepository classBookingRepository;
    private final MockTestRepository mockTestRepository;
    private final NotificationService notificationService;

    public ProgressScheduler(LessonNoteRepository lessonNoteRepository,
                             ClassBookingRepository classBookingRepository,
                             MockTestRepository mockTestRepository,
                             NotificationService notificationService) {
        this.lessonNoteRepository = lessonNoteRepository;
        this.classBookingRepository = classBookingRepository;
        this.mockTestRepository = mockTestRepository;
        this.notificationService = notificationService;
    }

    /**
     * 20:30 IST daily: remind instructors about pending lesson notes.
     */
    @Scheduled(cron = "0 30 20 * * *", zone = "Asia/Kolkata")
    @Transactional
    public int remindMissingNotes() {
        LocalDate today = BusinessTime.today();
        List<LessonNote> pending = lessonNoteRepository.findByStatus(LessonNoteStatus.PENDING);
        if (pending.isEmpty()) {
            return 0;
        }
        Map<UUID, List<LessonNote>> byInstructor = pending.stream()
                .collect(Collectors.groupingBy(LessonNote::getInstructorId));
        int queued = 0;
        for (Map.Entry<UUID, List<LessonNote>> entry : byInstructor.entrySet()) {
            List<LessonNote> notes = entry.getValue();
            LessonNote sample = notes.get(0);
            if (sample.getInstructorEmail() == null || sample.getInstructorEmail().isBlank()) {
                continue;
            }
            var result = notificationService.enqueue(new NotificationService.EnqueueCommand(
                    NotificationChannel.IN_APP,
                    AppRole.INSTRUCTOR.name(),
                    sample.getInstructorName(),
                    null,
                    sample.getInstructorEmail(),
                    "NOTE_MISSING",
                    "Pending lesson notes (" + notes.size() + ")",
                    "You have " + notes.size() + " lesson note(s) waiting to be written.",
                    NotificationPriority.NORMAL,
                    "LESSON_NOTE",
                    sample.getId(),
                    "NOTE_MISSING:" + entry.getKey() + ":" + today,
                    Instant.now()
            ));
            if (result.isPresent()) {
                queued++;
            }
        }
        log.debug("Queued {} missing-note reminder(s)", queued);
        return queued;
    }

    /**
     * Every hour 08:00 to 20:00 IST: remind learners about tomorrow's classes.
     */
    @Scheduled(cron = "0 0 8-20 * * *", zone = "Asia/Kolkata")
    @Transactional
    public int remindTomorrowClasses() {
        LocalDate tomorrow = BusinessTime.today().plusDays(1);
        Instant from = BusinessTime.atStartOfDay(tomorrow).toInstant();
        Instant to = BusinessTime.atStartOfDay(tomorrow.plusDays(1)).toInstant();
        List<ClassBooking> bookings = classBookingRepository.findBookedBetween(from, to);
        int queued = 0;
        for (ClassBooking booking : bookings) {
            String message = "Reminder: your class \"" + booking.getTitle() + "\" is scheduled for "
                    + ProgressSupport.formatIst(booking.getStartsAt()) + " in " + booking.getRoom() + ".";
            if (booking.getLearnerPhone() != null && !booking.getLearnerPhone().isBlank()) {
                if (notificationService.enqueue(new NotificationService.EnqueueCommand(
                        NotificationChannel.SMS,
                        AppRole.LEARNER.name(),
                        booking.getLearnerName(),
                        booking.getLearnerPhone(),
                        booking.getLearnerEmail(),
                        "CLASS_REMINDER",
                        "Class reminder",
                        message,
                        NotificationPriority.NORMAL,
                        "CLASS_BOOKING",
                        booking.getId(),
                        "CLASS_REMINDER:" + booking.getId() + ":SMS",
                        Instant.now()
                )).isPresent()) {
                    queued++;
                }
            }
            if (booking.getLearnerEmail() != null && !booking.getLearnerEmail().isBlank()) {
                if (notificationService.enqueue(new NotificationService.EnqueueCommand(
                        NotificationChannel.IN_APP,
                        AppRole.LEARNER.name(),
                        booking.getLearnerName(),
                        booking.getLearnerPhone(),
                        booking.getLearnerEmail(),
                        "CLASS_REMINDER",
                        "Class reminder",
                        message,
                        NotificationPriority.NORMAL,
                        "CLASS_BOOKING",
                        booking.getId(),
                        "CLASS_REMINDER:" + booking.getId() + ":APP",
                        Instant.now()
                )).isPresent()) {
                    queued++;
                }
            }
        }
        return queued;
    }

    /**
     * Every 15 minutes: expire overdue STARTED mock tests.
     */
    @Scheduled(cron = "0 */15 * * * *", zone = "Asia/Kolkata")
    @Transactional
    public int expireOverdueMockTests() {
        Instant cutoff = Instant.now().minus(SUBMIT_GRACE);
        List<MockTest> overdue = mockTestRepository.findByStatusAndExpiresAtBefore(MockTestStatus.STARTED, cutoff);
        if (overdue.isEmpty()) {
            return 0;
        }
        for (MockTest test : overdue) {
            test.setStatus(MockTestStatus.EXPIRED);
        }
        mockTestRepository.saveAllAndFlush(overdue);
        log.debug("Expired {} overdue mock test(s)", overdue.size());
        return overdue.size();
    }
}
