package com.firstgear.training.schedule.listener;

import com.firstgear.shared.event.EnrolmentActivated;
import com.firstgear.shared.event.EnrolmentCancelled;
import com.firstgear.training.schedule.service.PackageService;
import lombok.RequiredArgsConstructor;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class EnrolmentListener {

    private final PackageService packageService;

    @EventListener
    public void onEnrolmentActivated(EnrolmentActivated event) {
        packageService.onEnrolmentActivated(event);
    }

    @EventListener
    public void onEnrolmentCancelled(EnrolmentCancelled event) {
        packageService.onEnrolmentCancelled(event);
    }
}
