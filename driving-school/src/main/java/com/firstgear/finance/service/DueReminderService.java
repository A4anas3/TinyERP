package com.firstgear.finance.service;

import com.firstgear.finance.repository.InstalmentRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;

/**
 * Sends due payment reminders via NotificationService with unique dedupe_key:
 *  - 3 days before due_on (catches up if a day was missed, M9)
 *  - on due_on (catches up during days 1..6 overdue if missed)
 *  - weekly after due_on (OVERDUE_W1, OVERDUE_W2, ... so missed day still sends once per week)
 *
 * Skips accounts with needs_settlement = true (M24) and reads in pages with one joined query (M29).
 * Unused scheduleTestDueReminder was removed (M10 / M31): Learner module handles test-due reminders.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class DueReminderService {

    private static final int PAGE_SIZE = 200;

    private final InstalmentRepository instalmentRepository;
    private final CommonIntegrationService commonIntegrationService;

    @Transactional
    public int sendDailyDueReminders(LocalDate today) {
        LocalDate maxDueOn = today.plusDays(3);
        int sent = 0;
        int pageIndex = 0;
        Page<InstalmentRepository.DueReminderRow> page;

        do {
            page = instalmentRepository.findDueForReminder(maxDueOn, PageRequest.of(pageIndex, PAGE_SIZE));
            for (InstalmentRepository.DueReminderRow row : page.getContent()) {
                BigDecimal remaining = FinanceConstants.money(row.getRemaining_amount());
                if (remaining.signum() <= 0) {
                    continue;
                }
                long daysUntilDue = ChronoUnit.DAYS.between(today, row.getDue_on());
                String stage;
                String title;
                String body;

                if (daysUntilDue >= 1 && daysUntilDue <= 3) {
                    stage = "MINUS3";
                    title = "Upcoming Fee Due";
                    body = String.format(
                            "Hi %s, Rs. %s for invoice %s (%s) is due on %s.",
                            row.getLearner_name(), remaining.toPlainString(),
                            row.getInvoice_no(), row.getLabel(), row.getDue_on()
                    );
                } else if (daysUntilDue == 0) {
                    stage = "DAY0";
                    title = "Fee Due Today";
                    body = String.format(
                            "Hi %s, Rs. %s for invoice %s (%s) is due today (%s).",
                            row.getLearner_name(), remaining.toPlainString(),
                            row.getInvoice_no(), row.getLabel(), row.getDue_on()
                    );
                } else if (daysUntilDue < 0) {
                    long daysOverdue = Math.abs(daysUntilDue);
                    if (daysOverdue < 7) {
                        stage = "DAY0";
                        title = "Fee Due Reminder";
                        body = String.format(
                                "Hi %s, Rs. %s for invoice %s (%s) was due on %s (%d day(s) overdue). Please pay at your convenience.",
                                row.getLearner_name(), remaining.toPlainString(),
                                row.getInvoice_no(), row.getLabel(), row.getDue_on(), daysOverdue
                        );
                    } else {
                        long weekNumber = daysOverdue / 7;
                        stage = "OVERDUE_W" + weekNumber;
                        title = "Overdue Fee Reminder";
                        body = String.format(
                                "Hi %s, Rs. %s for invoice %s (%s) has been overdue by %d days (due %s). Please pay at your convenience.",
                                row.getLearner_name(), remaining.toPlainString(),
                                row.getInvoice_no(), row.getLabel(), daysOverdue, row.getDue_on()
                        );
                    }
                } else {
                    continue;
                }

                String dedupeKey = "DUE_REMINDER:" + row.getId() + ":" + stage;
                boolean created = commonIntegrationService.enqueueNotification(
                        "WHATSAPP",
                        "LEARNER",
                        row.getLearner_name(),
                        row.getLearner_phone(),
                        row.getLearner_email(),
                        "FEE_DUE_REMINDER",
                        title,
                        body,
                        "NORMAL",
                        "INSTALMENT",
                        row.getId(),
                        dedupeKey,
                        Instant.now()
                );
                if (created) {
                    sent++;
                }
            }
            pageIndex++;
        } while (page.hasNext());

        log.info("Queued {} new due payment reminders for {}", sent, today);
        return sent;
    }
}
