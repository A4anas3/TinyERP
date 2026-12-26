package com.firstgear.training.schedule.job;

import com.firstgear.shared.util.BusinessTime;
import com.firstgear.training.schedule.entity.ConfirmationStatus;
import com.firstgear.training.schedule.entity.Lesson;
import com.firstgear.training.schedule.repository.LessonRepository;
import com.firstgear.training.schedule.service.TrainingNotifier;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

/**
 * Day-before reminder job (section 15 & rule C4):
 * Every hour 08:00-20:00 IST, resets stale confirmations (confirmed before today) back to PENDING
 * and enqueues LESSON_REMINDER (deduped by lessonId + fromAt so a moved lesson gets a new reminder).
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class DayBeforeJob {

    private final LessonRepository lessonRepository;
    private final TrainingNotifier notifier;

    @Scheduled(cron = "0 0 8-20 * * *", zone = "Asia/Kolkata")
    public void scheduledRun() {
        int sent = runForDate(BusinessTime.today().plusDays(1));
        if (sent > 0) {
            log.info("DayBeforeJob processed {} lesson(s) for tomorrow", sent);
        }
    }

    @Transactional
    public int runForDate(LocalDate tomorrow) {
        Instant startOfToday = BusinessTime.toInstant(BusinessTime.today(), LocalTime.MIN);
        List<Lesson> lessons = lessonRepository.findBookedOnDate(tomorrow);
        for (Lesson l : lessons) {
            // Rule C4: a confirmation from before today gets old — reset to PENDING
            if (l.getConfirmationStatus() == ConfirmationStatus.CONFIRMED
                    && (l.getConfirmedAt() == null || l.getConfirmedAt().isBefore(startOfToday))) {
                l.setConfirmationStatus(ConfirmationStatus.PENDING);
                l.setConfirmedAt(null);
                l.setConfirmedVia(null);
                l.setConfirmedByEmail(null);
                lessonRepository.save(l);
            }
            notifier.notifyLearner(
                    l.getLearnerName(), l.getLearnerPhone(), l.getLearnerEmail(),
                    "LESSON_REMINDER", "Lesson reminder",
                    "Reminder: lesson " + l.getLessonNo() + " tomorrow at " + notifier.formatIst(l.getFromAt())
                            + " with " + l.getInstructorName() + ". Please confirm in the app.",
                    "LESSON", l.getId(),
                    "LESSON_REMINDER:" + l.getId() + ":" + l.getFromAt().getEpochSecond(),
                    false
            );
        }
        return lessons.size();
    }
}
