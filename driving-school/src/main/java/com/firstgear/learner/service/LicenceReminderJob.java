package com.firstgear.learner.service;

import com.firstgear.learner.entity.Learner;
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
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Daily job for learner's licence reminders (60, 30, 15, 7, 1 days before expiry),
 * driving-test eligibility notifications, fee reminders before a test, and marking expired licences.
 * - L13: sends the latest due expiry step even if an earlier run was missed.
 * - L32: processes each licence case in its own small transaction so one bad row cannot stop the job.
 * - L33: notifies both learner and staff when a learner's licence expires.
 */
@Component
public class LicenceReminderJob {

    private static final Logger log = LoggerFactory.getLogger(LicenceReminderJob.class);

    // Sorted ascending so the first step >= daysLeft is the latest due milestone.
    private static final List<Integer> EXPIRY_REMINDER_STEPS = List.of(1, 7, 15, 30, 60);
    private static final int FEE_REMINDER_DAYS_BEFORE_TEST = 7;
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
    private final TransactionTemplate txTemplate;

    public LicenceReminderJob(LicenceCaseRepository licenceCaseRepository,
                              LicenceStageLogRepository stageLogRepository,
                              LearnerRepository learnerRepository,
                              NotificationService notificationService,
                              ApplicationEventPublisher eventPublisher,
                              PlatformTransactionManager transactionManager) {
        this.licenceCaseRepository = licenceCaseRepository;
        this.stageLogRepository = stageLogRepository;
        this.learnerRepository = learnerRepository;
        this.notificationService = notificationService;
        this.eventPublisher = eventPublisher;
        this.txTemplate = new TransactionTemplate(transactionManager);
        this.txTemplate.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    @Scheduled(cron = "${app.learner.licence-reminder-cron:0 0 8 * * *}", zone = "Asia/Kolkata")
    public void runDaily() {
        runForDate(BusinessTime.today());
    }

    public void runForDate(LocalDate today) {
        Instant now = Instant.now();

        // 1. Expiry reminders & automatic LL_EXPIRED transition (L32: isolated tx per case)
        List<UUID> activeIds = licenceCaseRepository.findActiveWithExpiry(TERMINAL_STAGES).stream()
                .map(LicenceCase::getId)
                .toList();
        for (UUID caseId : activeIds) {
            try {
                txTemplate.executeWithoutResult(status -> processExpiryCase(caseId, today, now));
            } catch (Exception ex) {
                log.error("Failed to process expiry reminder for licence case {}: {}", caseId, ex.getMessage(), ex);
            }
        }

        // 2. Driving test eligible reminders (isolated tx per case)
        List<UUID> eligibleIds = licenceCaseRepository.findEligibleForDlTest(today).stream()
                .map(LicenceCase::getId)
                .toList();
        for (UUID caseId : eligibleIds) {
            try {
                txTemplate.executeWithoutResult(status -> processEligibilityCase(caseId, now));
            } catch (Exception ex) {
                log.error("Failed to process eligibility reminder for licence case {}: {}", caseId, ex.getMessage(), ex);
            }
        }

        // 3. Fee reminders before driving tests
        remindAboutFeesBeforeTest(today, now);
    }

    private void processExpiryCase(UUID caseId, LocalDate today, Instant now) {
        LicenceCase lc = licenceCaseRepository.findById(caseId).orElse(null);
        if (lc == null || lc.getLlExpiresOn() == null || TERMINAL_STAGES.contains(lc.getStage())) {
            return;
        }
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
            // L33: notify both learner and staff on LL expiry.
            String expiredBaseKey = "LL_EXPIRED:" + saved.getId() + ":" + saved.getLlExpiresOn();
            notificationService.enqueue(new NotificationService.EnqueueCommand(
                    NotificationChannel.SMS,
                    "LEARNER",
                    saved.getLearnerName(),
                    saved.getLearnerPhone(),
                    saved.getLearnerEmail(),
                    "LL_EXPIRED",
                    "Your learner's licence has expired",
                    "Your learner's licence expired on " + saved.getLlExpiresOn()
                            + ". Please contact FirstGear to apply for a new learner's licence.",
                    NotificationPriority.URGENT,
                    "LICENCE_CASE",
                    saved.getId(),
                    expiredBaseKey + ":LEARNER",
                    now
            ));
            notificationService.enqueue(new NotificationService.EnqueueCommand(
                    NotificationChannel.IN_APP,
                    "STAFF",
                    "Staff",
                    null,
                    null,
                    "LL_EXPIRED_STAFF",
                    "LL expired: " + saved.getLearnerName(),
                    saved.getLearnerName() + "'s learner licence (" + saved.getVehicleType()
                            + ") expired on " + saved.getLlExpiresOn() + ".",
                    NotificationPriority.URGENT,
                    "LICENCE_CASE",
                    saved.getId(),
                    expiredBaseKey + ":STAFF",
                    now
            ));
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
        } else {
            // L13: pick the latest due milestone step so missed job days are caught up once.
            Integer dueStep = null;
            for (Integer step : EXPIRY_REMINDER_STEPS) {
                if (daysLeft <= step) {
                    dueStep = step;
                    break;
                }
            }
            if (dueStep != null) {
                String baseKey = "LL_EXPIRY:" + lc.getId() + ":" + lc.getLlExpiresOn() + ":" + dueStep + "D";
                NotificationPriority priority = dueStep <= 7 ? NotificationPriority.URGENT : NotificationPriority.NORMAL;
                notificationService.enqueue(new NotificationService.EnqueueCommand(
                        NotificationChannel.SMS,
                        "LEARNER",
                        lc.getLearnerName(),
                        lc.getLearnerPhone(),
                        lc.getLearnerEmail(),
                        "LL_EXPIRY_REMINDER",
                        "Learner licence expiring in " + daysLeft + " day(s)",
                        "Your learner licence expires on " + lc.getLlExpiresOn() + ". Please complete your driving test before expiry.",
                        priority,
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
                        priority,
                        "LICENCE_CASE",
                        lc.getId(),
                        baseKey + ":STAFF",
                        now
                ));
            }
        }
    }

    private void processEligibilityCase(UUID caseId, Instant now) {
        LicenceCase lc = licenceCaseRepository.findById(caseId).orElse(null);
        if (lc == null || lc.getDlEligibleOn() == null) {
            return;
        }
        notificationService.enqueue(new NotificationService.EnqueueCommand(
                NotificationChannel.IN_APP,
                "STAFF",
                "Staff",
                null,
                null,
                "DL_ELIGIBLE_TODAY",
                "Ready for driving test: " + lc.getLearnerName(),
                lc.getLearnerName() + " (" + lc.getVehicleType() + ") is eligible to book the RTO driving test from " + lc.getDlEligibleOn() + ".",
                NotificationPriority.NORMAL,
                "LICENCE_CASE",
                lc.getId(),
                "DL_ELIGIBLE:" + lc.getId() + ":" + lc.getDlEligibleOn(),
                now
        ));
    }

    private void remindAboutFeesBeforeTest(LocalDate today, Instant now) {
        List<LicenceCase> upcoming = licenceCaseRepository.findDrivingTestsBetween(
                BusinessTime.atStartOfDay(today).toInstant(),
                BusinessTime.atStartOfDay(today.plusDays(FEE_REMINDER_DAYS_BEFORE_TEST + 1)).toInstant());
        if (upcoming.isEmpty()) {
            return;
        }
        Map<UUID, Learner> learners = learnerRepository
                .findAllById(upcoming.stream().map(LicenceCase::getLearnerId).distinct().toList()).stream()
                .collect(Collectors.toMap(Learner::getId, Function.identity()));

        for (LicenceCase lc : upcoming) {
            try {
                Learner learner = learners.get(lc.getLearnerId());
                if (learner == null || learner.getFeeDue() == null || learner.getFeeDue().signum() <= 0) {
                    continue;
                }
                txTemplate.executeWithoutResult(status -> {
                    LocalDate testDate = BusinessTime.toBusinessDate(lc.getDlTestAt());
                    notificationService.enqueue(new NotificationService.EnqueueCommand(
                            NotificationChannel.WHATSAPP,
                            "LEARNER",
                            learner.getFullName(),
                            learner.getPhone(),
                            learner.getEmail(),
                            "TEST_FEE_DUE_REMINDER",
                            "Fee due before your driving test",
                            "Hi " + learner.getFullName() + ", your driving test is on " + testDate + " and Rs. "
                                    + learner.getFeeDue().toPlainString() + " is still due. Please pay before the test.",
                            NotificationPriority.NORMAL,
                            "LICENCE_CASE",
                            lc.getId(),
                            "TEST_FEE_DUE:" + lc.getId() + ":" + testDate,
                            now
                    ));
                });
            } catch (Exception ex) {
                log.error("Failed to send fee reminder for licence case {}: {}", lc.getId(), ex.getMessage(), ex);
            }
        }
    }
}
