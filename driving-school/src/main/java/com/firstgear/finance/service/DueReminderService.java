package com.firstgear.finance.service;

import com.firstgear.finance.entity.Instalment;
import com.firstgear.finance.entity.InstalmentStatus;
import com.firstgear.finance.entity.LearnerAccount;
import com.firstgear.finance.repository.InstalmentRepository;
import com.firstgear.finance.repository.LearnerAccountRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

/**
 * Sends due payment reminders into common.notification with unique dedupe_key:
 *  - 3 days before due_on
 *  - on due_on
 *  - weekly after due_on
 *  - 7 days before a booked driving test if money is still due (remind only, never block)
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class DueReminderService {

    private static final List<InstalmentStatus> OPEN_STATUSES =
            List.of(InstalmentStatus.PENDING, InstalmentStatus.PART_PAID);

    private final InstalmentRepository instalmentRepository;
    private final LearnerAccountRepository learnerAccountRepository;
    private final CommonIntegrationService commonIntegrationService;

    @Transactional
    public int sendDailyDueReminders(LocalDate today) {
        List<Instalment> open = instalmentRepository.findByStatusInAndDueOnIsNotNull(OPEN_STATUSES);
        int sent = 0;

        for (Instalment inst : open) {
            BigDecimal remaining = inst.getAmount().subtract(inst.getPaidAmount());
            if (remaining.signum() <= 0) {
                continue;
            }
            long daysUntilDue = ChronoUnit.DAYS.between(today, inst.getDueOn());
            String stage = null;
            String title = null;
            String body = null;

            if (daysUntilDue == 3) {
                stage = "MINUS3";
                title = "Upcoming Fee Due in 3 Days";
                body = String.format(
                        "Hi %s, Rs. %s for invoice %s (%s) is due on %s.",
                        inst.getLearnerName(), remaining.toPlainString(), inst.getInvoiceNo(), inst.getLabel(), inst.getDueOn()
                );
            } else if (daysUntilDue == 0) {
                stage = "DAY0";
                title = "Fee Due Today";
                body = String.format(
                        "Hi %s, Rs. %s for invoice %s (%s) is due today (%s).",
                        inst.getLearnerName(), remaining.toPlainString(), inst.getInvoiceNo(), inst.getLabel(), inst.getDueOn()
                );
            } else if (daysUntilDue < 0) {
                long daysOverdue = Math.abs(daysUntilDue);
                if (daysOverdue % 7 == 0) {
                    stage = "OVERDUE:" + today;
                    title = "Overdue Fee Reminder";
                    body = String.format(
                            "Hi %s, Rs. %s for invoice %s (%s) has been overdue by %d days (due %s). Please pay at your convenience.",
                            inst.getLearnerName(), remaining.toPlainString(), inst.getInvoiceNo(),
                            inst.getLabel(), daysOverdue, inst.getDueOn()
                    );
                }
            }

            if (stage != null) {
                String email = learnerAccountRepository.findByLearnerId(inst.getLearnerId())
                        .map(LearnerAccount::getLearnerEmail)
                        .orElse(null);

                String dedupeKey = "DUE_REMINDER:" + inst.getId() + ":" + stage;
                commonIntegrationService.enqueueNotification(
                        "WHATSAPP",
                        "LEARNER",
                        inst.getLearnerName(),
                        inst.getLearnerPhone(),
                        email,
                        "FEE_DUE_REMINDER",
                        title,
                        body,
                        "NORMAL",
                        "INSTALMENT",
                        inst.getId(),
                        dedupeKey,
                        Instant.now()
                );
                sent++;
            }
        }
        log.info("Queued {} due payment reminders for {}", sent, today);
        return sent;
    }

    /**
     * Schedules a reminder 7 days before a booked driving test if the learner still has a balance due.
     * Reminder only — never blocks the test.
     */
    @Transactional
    public void scheduleTestDueReminder(UUID learnerId, LocalDate testDate) {
        learnerAccountRepository.findByLearnerId(learnerId).ifPresent(account -> {
            if (account.getTotalDue().signum() <= 0) {
                return;
            }
            LocalDate remindOn = testDate.minusDays(7);
            Instant scheduledFor = remindOn.isAfter(FinanceConstants.todayIst())
                    ? remindOn.atTime(9, 0).atZone(FinanceConstants.BUSINESS_ZONE).toInstant()
                    : Instant.now();

            String dedupeKey = "TEST_FEE_DUE:" + learnerId + ":" + testDate;
            String body = String.format(
                    "Hi %s, your driving test is on %s and you have a pending fee balance of Rs. %s. Please clear your dues before the test.",
                    account.getLearnerName(), testDate, account.getTotalDue().toPlainString()
            );
            commonIntegrationService.enqueueNotification(
                    "WHATSAPP",
                    "LEARNER",
                    account.getLearnerName(),
                    account.getLearnerPhone(),
                    account.getLearnerEmail(),
                    "TEST_FEE_DUE_REMINDER",
                    "Pending Fee Before Driving Test",
                    body,
                    "NORMAL",
                    "LEARNER_ACCOUNT",
                    account.getId(),
                    dedupeKey,
                    scheduledFor
            );
        });
    }
}
