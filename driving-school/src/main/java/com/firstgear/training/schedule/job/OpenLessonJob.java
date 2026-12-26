package com.firstgear.training.schedule.job;

import com.firstgear.training.schedule.entity.CallTask;
import com.firstgear.training.schedule.entity.CallTaskClosedReason;
import com.firstgear.training.schedule.entity.CallTaskStatus;
import com.firstgear.training.schedule.entity.Lesson;
import com.firstgear.training.schedule.repository.CallTaskRepository;
import com.firstgear.training.schedule.repository.LessonRepository;
import com.firstgear.training.schedule.service.TrainingNotifier;
import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.List;

/**
 * Every 15 minutes: notifies instructor and staff about unclosed lessons (ended 30+ min ago)
 * and closes call tasks whose lesson time has passed (section 15 & rule C12).
 */
@Component
@RequiredArgsConstructor
public class OpenLessonJob {

    private final LessonRepository lessonRepository;
    private final CallTaskRepository callTaskRepository;
    private final TrainingNotifier notifier;

    @Scheduled(cron = "0 */15 * * * *", zone = "Asia/Kolkata")
    @Transactional
    public void run() {
        Instant now = Instant.now();
        List<Lesson> unclosed = lessonRepository.findUnclosedEndedBefore(now.minus(Duration.ofMinutes(30)));
        for (Lesson l : unclosed) {
            String key = "LESSON_NOT_CLOSED:" + l.getId();
            if (l.getInstructorEmail() != null) {
                notifier.notifyInstructor(
                        l.getInstructorName(), l.getInstructorPhone(), l.getInstructorEmail(),
                        "LESSON_NOT_CLOSED", "Lesson not closed",
                        "Please close lesson " + l.getLessonNo() + " (" + notifier.formatIst(l.getFromAt()) + ").",
                        "LESSON", l.getId(), key + ":I", false
                );
            }
            notifier.notifyStaff(
                    "LESSON_NOT_CLOSED", "Lesson not closed",
                    "Lesson " + l.getLessonNo() + " ended over 30 minutes ago and is still open.",
                    "LESSON", l.getId(), key + ":S", false
            );
        }

        List<CallTask> staleTasks = callTaskRepository.findOpenForLessonsBefore(now);
        for (CallTask t : staleTasks) {
            t.setStatus(CallTaskStatus.CLOSED);
            t.setClosedAt(now);
            t.setClosedReason(CallTaskClosedReason.TIME_PASSED);
            t.setClaimedByEmail(null);
            t.setClaimedUntil(null);
            t.setNextCallAt(null);
            callTaskRepository.save(t);
        }
    }
}
