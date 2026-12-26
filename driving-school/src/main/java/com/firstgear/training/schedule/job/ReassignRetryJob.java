package com.firstgear.training.schedule.job;

import com.firstgear.training.schedule.service.ReassignmentService;
import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Every 5 minutes: retries NEEDS_REASSIGNMENT lessons within the next 48 hours (up to 12 tries).
 */
@Component
@RequiredArgsConstructor
public class ReassignRetryJob {

    private final ReassignmentService reassignmentService;

    @Scheduled(cron = "0 */5 * * * *", zone = "Asia/Kolkata")
    public void run() {
        reassignmentService.retryPending();
    }
}
