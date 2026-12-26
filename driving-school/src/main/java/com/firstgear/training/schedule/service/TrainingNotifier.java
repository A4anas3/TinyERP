package com.firstgear.training.schedule.service;

import com.firstgear.shared.entity.AppRole;
import com.firstgear.shared.entity.NotificationChannel;
import com.firstgear.shared.entity.NotificationPriority;
import com.firstgear.shared.service.NotificationService;
import com.firstgear.shared.util.BusinessTime;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import java.util.UUID;

/**
 * Helper for enqueueing training notifications with IST formatting and dedupe keys.
 * Never logs phone numbers, addresses, or notes (privacy rule 89).
 */
@Component
@RequiredArgsConstructor
public class TrainingNotifier {

    public static final DateTimeFormatter IST_FMT =
            DateTimeFormatter.ofPattern("EEE dd MMM, h:mm a", Locale.ENGLISH).withZone(BusinessTime.ZONE_ID);

    private final NotificationService notificationService;
    private final TrainingSettings settings;

    public String formatIst(Instant instant) {
        return instant == null ? "" : IST_FMT.format(instant);
    }

    public void notifyLearner(String name, String phone, String email,
                              String templateCode, String title, String body,
                              String refType, UUID refId, String baseDedupeKey, boolean urgent) {
        Instant scheduled = urgent ? Instant.now() : settings.clampToMessageHours(Instant.now());
        NotificationPriority priority = urgent ? NotificationPriority.URGENT : NotificationPriority.NORMAL;

        if (phone != null && !phone.isBlank()) {
            notificationService.enqueue(new NotificationService.EnqueueCommand(
                    NotificationChannel.SMS,
                    AppRole.LEARNER.name(),
                    name,
                    phone,
                    email,
                    templateCode,
                    title,
                    body,
                    priority,
                    refType,
                    refId,
                    baseDedupeKey + ":SMS",
                    scheduled
            ));
        }
        if (email != null && !email.isBlank()) {
            notificationService.enqueue(new NotificationService.EnqueueCommand(
                    NotificationChannel.IN_APP,
                    AppRole.LEARNER.name(),
                    name,
                    phone,
                    email,
                    templateCode,
                    title,
                    body,
                    priority,
                    refType,
                    refId,
                    baseDedupeKey + ":APP",
                    scheduled
            ));
        }
    }

    public void notifyInstructor(String name, String phone, String email,
                                 String templateCode, String title, String body,
                                 String refType, UUID refId, String baseDedupeKey, boolean urgent) {
        if (email == null || email.isBlank()) {
            return;
        }
        Instant scheduled = urgent ? Instant.now() : settings.clampToMessageHours(Instant.now());
        NotificationPriority priority = urgent ? NotificationPriority.URGENT : NotificationPriority.NORMAL;
        notificationService.enqueue(new NotificationService.EnqueueCommand(
                NotificationChannel.IN_APP,
                AppRole.INSTRUCTOR.name(),
                name,
                phone,
                email,
                templateCode,
                title,
                body,
                priority,
                refType,
                refId,
                baseDedupeKey + ":APP",
                scheduled
        ));
    }

    public void notifyStaff(String templateCode, String title, String body,
                            String refType, UUID refId, String dedupeKey, boolean urgent) {
        Instant scheduled = urgent ? Instant.now() : settings.clampToMessageHours(Instant.now());
        notificationService.enqueue(new NotificationService.EnqueueCommand(
                NotificationChannel.IN_APP,
                AppRole.STAFF.name(),
                "Staff",
                null,
                null,
                templateCode,
                title,
                body,
                urgent ? NotificationPriority.URGENT : NotificationPriority.NORMAL,
                refType,
                refId,
                dedupeKey,
                scheduled
        ));
    }
}
