package com.firstgear.training.schedule.job;

import com.firstgear.training.schedule.service.PackageService;
import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * 01:00 IST nightly: marks ACTIVE packages with all lessons used and none booked as COMPLETED (rule 18).
 */
@Component
@RequiredArgsConstructor
public class NightlyJob {

    private final PackageService packageService;

    @Scheduled(cron = "0 0 1 * * *", zone = "Asia/Kolkata")
    public void run() {
        packageService.closeFinishedPackages();
    }
}
