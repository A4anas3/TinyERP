package com.firstgear.learner.service;

import com.firstgear.learner.entity.LicenceCase;
import com.firstgear.learner.entity.LicenceStage;
import com.firstgear.learner.entity.LicenceStageLog;
import com.firstgear.learner.repository.LearnerRepository;
import com.firstgear.learner.repository.LicenceCaseRepository;
import com.firstgear.learner.repository.LicenceStageLogRepository;
import com.firstgear.shared.entity.NotificationChannel;
import com.firstgear.shared.entity.NotificationPriority;
import com.firstgear.shared.event.LearnerLicenceChanged;
import com.firstgear.shared.service.NotificationService;
import com.firstgear.shared.util.BusinessTime;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Set;

/**
 * Daily job for learner's licence reminders (60, 30, 15, 7, 1 days before expiry),
 * driving-test eligibility notifications (on dl_eligible_on), and marking expired licences.
 * Uses deterministic dedupe_key values so running twice on the same day never duplicates reminders.
 */
@Component
public class LicenceReminderJob {

    private static final Set<Integer> EXPIRY_REMINDER_DAYS = Set.of(60, 30, 15, 7, 1);
    private static final List<LicenceStage> TERMINAL_STAGES = List.of(
            LicenceStage.PASSED,
            LicenceStage.DL_ISSUED,
            LicenceStage.CLOSED,
            LicenceStage.LL_EXPIRED
    );

    private final LicenceCaseRepository licenceCaseRepository;
    private final LicenceStageLogRepository stageLogRepository;
    private final LearnerRepository learnerRepository;
    private final NotificationService notificationService;
    private final ApplicationEventPublisher eventPublisher;

    public LicenceReminderJob(LicenceCaseRepository licenceCaseRepository,
                              LicenceStageLogRepository stageLogRepository,
                              LearnerRepository learnerRepository,
                              NotificationService notificationService,
                              ApplicationEventPublisher eventPublisher) {
        this.licenceCaseRepository = licenceCaseRepository;
        this.stageLogRepository = stageLogRepository;
        this.learnerRepository = learnerRepository;
        this.notificationService = notificationService;
        this.eventPublisher = eventPublisher;
    }

    @Scheduled(cron = "${app.learner.licence-reminder-cron:0 0 8 * * *}", zone = "Asia/Kolkata")
    @Transactional
    public void runDaily() {
        runForDate(BusinessTime.today());
    }

    @Transactional
    public void runForDate(LocalDate today) {
        Instant now = Instant.now();

        // 1. Expiry reminders & automatic LL_EXPIRED transition
        List<LicenceCase> activeCases = licenceCaseRepository.findActiveWithExpiry(TERMINAL_STAGES);
        for (LicenceCase lc : activeCases) {
            long daysLeft = ChronoUnit.DAYS.between(today, lc.getLlExpiresOn());
            if (daysLeft < 0) {
                LicenceStage from = lc.getStage();
                lc.setStage(LicenceStage.LL_EXPIRED);
                LicenceCase saved = licenceCaseRepository.save(lc);
                stageLogRepository.save(LicenceStageLog.builder()
                        .licenceCaseId(saved.getId())
                        .learnerId(saved.getLearnerId())
                        .fromStage(from.name())
                        .toStage(LicenceStage.LL_EXPIRED.name())
                        .note("Learner licence expired on " + saved.getLlExpiresOn())
                        .changedByEmail("system")
                        .build());
                learnerRepository.findById(saved.getLearnerId()).ifPresent(l -> {
                    l.setLicenceStage(LicenceStage.LL_EXPIRED.name());
                    learnerRepository.save(l);
                });
                eventPublisher.publishEvent(new LearnerLicenceChanged(
                        saved.getLearnerId(),
                        saved.getId(),
                        saved.getVehicleType().name(),
                        saved.getStage().name(),
                        saved.getLlNumber(),
                        saved.getLlIssuedOn(),
                        saved.getDlEligibleOn(),
                        saved.getLlExpiresOn(),
                        saved.getDlNumber(),
                        saved.getDlIssuedOn(),
                        now
                ));
            } else if (EXPIRY_REMINDER_DAYS.contains((int) daysLeft)) {
                String baseKey = "LL_EXPIRY:" + lc.getId() + ":" + daysLeft + "D:" + today;
                notificationService.enqueue(new NotificationService.EnqueueCommand(
                        NotificationChannel.SMS,
                        "LEARNER",
                        lc.getLearnerName(),
                        lc.getLearnerPhone(),
                        lc.getLearnerEmail(),
                        "LL_EXPIRY_REMINDER",
                        "Learner licence expiring in " + daysLeft + " day(s)",
                        "Your learner licence expires on " + lc.getLlExpiresOn() + ". Please complete your driving test before expiry.",
                        daysLeft <= 7 ? NotificationPriority.URGENT : NotificationPriority.NORMAL,
                        "LICENCE_CASE",
                        lc.getId(),
                        baseKey + ":LEARNER",
                        now
                ));
                notificationService.enqueue(new NotificationService.EnqueueCommand(
                        NotificationChannel.IN_APP,
                        "STAFF",
                        "Staff",
                        null,
                        null,
                        "LL_EXPIRY_REMINDER_STAFF",
                        "LL expiring in " + daysLeft + " day(s): " + lc.getLearnerName(),
                        lc.getLearnerName() + "'s learner licence (" + lc.getVehicleType() + ") expires on " + lc.getLlExpiresOn() + ".",
                        daysLeft <= 7 ? NotificationPriority.URGENT : NotificationPriority.NORMAL,
                        "LICENCE_CASE",
                        lc.getId(),
                        baseKey + ":STAFF",
                        now
                ));
            }
        }

        // 2. Driving test eligible reminders (on dl_eligible_on)
        List<LicenceCase> eligibleToday = licenceCaseRepository.findNewlyEligibleForDlTest(today);
        for (LicenceCase lc : eligibleToday) {
            notificationService.enqueue(new NotificationService.EnqueueCommand(
                    NotificationChannel.IN_APP,
                    "STAFF",
                    "Staff",
                    null,
                    null,
                    "DL_ELIGIBLE_TODAY",
                    "Ready for driving test: " + lc.getLearnerName(),
                    lc.getLearnerName() + " (" + lc.getVehicleType() + ") is eligible to book the RTO driving test from " + today + ".",
                    NotificationPriority.NORMAL,
                    "LICENCE_CASE",
                    lc.getId(),
                    "DL_ELIGIBLE:" + lc.getId() + ":" + today,
                    now
            ));
        }
    }
}
