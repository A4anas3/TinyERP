package com.firstgear.training.schedule.job;

import com.firstgear.shared.util.BusinessTime;
import com.firstgear.training.schedule.entity.CallTaskType;
import com.firstgear.training.schedule.entity.ConfirmationStatus;
import com.firstgear.training.schedule.entity.Lesson;
import com.firstgear.training.schedule.entity.LessonPackage;
import com.firstgear.training.schedule.repository.CallTaskRepository;
import com.firstgear.training.schedule.repository.LessonPackageRepository;
import com.firstgear.training.schedule.repository.LessonRepository;
import com.firstgear.training.schedule.service.BookingTx;
import com.firstgear.training.schedule.service.CallTaskService;
import com.firstgear.training.schedule.service.TrainingNotifier;
import com.firstgear.training.schedule.service.TrainingSettings;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZonedDateTime;
import java.util.List;

/**
 * Operator call scheduling jobs (section 15):
 * 1. Next-day confirmation call task creation (from next_day_call_time to call_to_time)
 * 2. Unconfirmed 18:00 reminder (from unconfirmed_reminder_time to 21:00)
 * 3. Overdue calls alert to staff (hourly during calling hours)
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class CallTaskJob {

    private final LessonRepository lessonRepository;
    private final LessonPackageRepository packageRepository;
    private final CallTaskRepository callTaskRepository;
    private final CallTaskService callTaskService;
    private final BookingTx bookingTx;
    private final TrainingSettings settings;
    private final TrainingNotifier notifier;

    @Scheduled(cron = "0 */15 * * * *", zone = "Asia/Kolkata")
    public void scheduledQuarterHourly() {
        LocalTime nowTime = LocalTime.now(BusinessTime.ZONE_ID);
        LocalDate tomorrow = BusinessTime.today().plusDays(1);
        if (!nowTime.isBefore(settings.nextDayCallTime()) && !nowTime.isAfter(settings.callToTime())) {
            createNextDayTasks(tomorrow);
        }
        if (!nowTime.isBefore(settings.unconfirmedReminderTime()) && nowTime.isBefore(LocalTime.of(21, 0))) {
            sendUnconfirmedReminders(tomorrow);
        }
    }

    @Scheduled(cron = "0 0 * * * *", zone = "Asia/Kolkata")
    public void scheduledOverdueAlert() {
        LocalTime nowTime = LocalTime.now(BusinessTime.ZONE_ID);
        if (!nowTime.isBefore(settings.callFromTime()) && !nowTime.isAfter(settings.callToTime())) {
            alertOverdueCalls();
        }
    }

    @Transactional
    public int createNextDayTasks(LocalDate tomorrow) {
        String mode = settings.nextDayCallMode();
        if ("OFF".equals(mode)) {
            return 0;
        }
        Instant now = Instant.now();
        Instant startOfToday = BusinessTime.toInstant(BusinessTime.today(), LocalTime.MIN);
        Instant dueAt = BusinessTime.toInstant(BusinessTime.today(), settings.callToTime());
        List<Lesson> lessons = lessonRepository.findBookedOnDate(tomorrow);
        int created = 0;

        for (Lesson l : lessons) {
            if (l.getLearnerPhone() == null || l.getLearnerPhone().isBlank()) {
                continue;
            }
            // Rule C4: confirmation from before today is stale -> reset to PENDING
            if (l.getConfirmationStatus() == ConfirmationStatus.CONFIRMED
                    && (l.getConfirmedAt() == null || l.getConfirmedAt().isBefore(startOfToday))) {
                l.setConfirmationStatus(ConfirmationStatus.PENDING);
                l.setConfirmedAt(null);
                l.setConfirmedVia(null);
                l.setConfirmedByEmail(null);
                lessonRepository.save(l);
            }
            boolean needsCall = "ALL".equals(mode) || l.getConfirmationStatus() == ConfirmationStatus.PENDING;
            if (!needsCall) {
                continue;
            }
            if (callTaskRepository.findOpenByLessonId(l.getId()).isPresent()) {
                continue;
            }
            LessonPackage pkg = l.getPackageId() == null ? null : packageRepository.findById(l.getPackageId()).orElse(null);
            int priority = bookingTx.computePriority(l, pkg, CallTaskType.NEXT_DAY_CONFIRM, now);
            callTaskService.upsertCallTask(
                    l, pkg, CallTaskType.NEXT_DAY_CONFIRM,
                    "Confirm tomorrow's lesson at " + notifier.formatIst(l.getFromAt()) + ".",
                    priority, dueAt, now
            );
            created++;
        }
        return created;
    }

    @Transactional
    public int sendUnconfirmedReminders(LocalDate tomorrow) {
        List<Lesson> unconfirmed = lessonRepository.findUnconfirmedOnDate(tomorrow);
        for (Lesson l : unconfirmed) {
            notifier.notifyLearner(
                    l.getLearnerName(), l.getLearnerPhone(), l.getLearnerEmail(),
                    "LESSON_UNCONFIRMED", "Please confirm tomorrow's lesson",
                    "Your lesson " + l.getLessonNo() + " tomorrow at " + notifier.formatIst(l.getFromAt())
                            + " is still not confirmed. Please confirm in the app.",
                    "LESSON", l.getId(),
                    "LESSON_UNCONFIRMED:" + l.getId() + ":" + l.getFromAt().getEpochSecond(),
                    false
            );
        }
        return unconfirmed.size();
    }

    @Transactional
    public void alertOverdueCalls() {
        Instant now = Instant.now();
        long overdue = callTaskRepository.countOverdue(now);
        if (overdue > 0) {
            ZonedDateTime zdt = now.atZone(BusinessTime.ZONE_ID);
            String key = "CALLS_OVERDUE:" + zdt.toLocalDate() + ":" + zdt.getHour();
            notifier.notifyStaff(
                    "CALLS_OVERDUE",
                    "Overdue operator calls",
                    overdue + " call task(s) are past their due time.",
                    "CALL_TASK", null, key, true
            );
        }
    }
}
