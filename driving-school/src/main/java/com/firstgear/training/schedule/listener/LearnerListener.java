package com.firstgear.training.schedule.listener;

import com.firstgear.shared.event.LearnerContactChanged;
import com.firstgear.shared.event.LearnerLicenceChanged;
import com.firstgear.training.schedule.service.PackageService;
import lombok.RequiredArgsConstructor;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class LearnerListener {

    private final PackageService packageService;

    @EventListener
    public void onLearnerContactChanged(LearnerContactChanged event) {
        packageService.onLearnerContactChanged(event);
    }

    @EventListener
    public void onLearnerLicenceChanged(LearnerLicenceChanged event) {
        packageService.onLearnerLicenceChanged(event);
    }
}
