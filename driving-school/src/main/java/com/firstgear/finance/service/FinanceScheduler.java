package com.firstgear.finance.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Scheduled jobs for the finance module (IST / Asia/Kolkata):
 *  - Nightly overdue amount recalculation at 00:10 IST (M8)
 *  - Nightly 35-day summary reconciliation job at 02:00 IST
 *  - Daily dues reminder job at 08:30 IST
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class FinanceScheduler {

    private final LearnerAccountService learnerAccountService;
    private final DueReminderService dueReminderService;
    private final SummaryReconciliationService reconciliationService;

    @Scheduled(cron = "0 10 0 * * *", zone = "Asia/Kolkata")
    public void runNightlyOverdueRecalculation() {
        try {
            learnerAccountService.recalculateOverdueAmounts(FinanceConstants.todayIst());
        } catch (Exception ex) {
            log.error("Nightly overdue recalculation job failed", ex);
        }
    }

    @Scheduled(cron = "0 30 8 * * *", zone = "Asia/Kolkata")
    public void runDailyDueReminders() {
        try {
            dueReminderService.sendDailyDueReminders(FinanceConstants.todayIst());
        } catch (Exception ex) {
            log.error("Daily due reminder job failed", ex);
        }
    }

    @Scheduled(cron = "0 0 2 * * *", zone = "Asia/Kolkata")
    public void runNightlySummaryReconciliation() {
        try {
            reconciliationService.reconcileLastNDays(35);
        } catch (Exception ex) {
            log.error("Nightly finance summary reconciliation job failed", ex);
        }
    }
}
