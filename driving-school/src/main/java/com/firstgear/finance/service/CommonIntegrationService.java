package com.firstgear.finance.service;

import com.firstgear.shared.entity.NotificationChannel;
import com.firstgear.shared.entity.NotificationPriority;
import com.firstgear.shared.service.NotificationService;
import com.firstgear.shared.service.SettingService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/**
 * Adapter to shared/Foundation services (`SettingService` and `NotificationService`) (M28).
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class CommonIntegrationService {

    private final SettingService settingService;
    private final NotificationService notificationService;

    public record SchoolDetails(String name, String address, String gstin) {}

    public record GstSettings(BigDecimal ratePercent, boolean priceIncludesGst) {}

    public String getSetting(String key, String defaultValue) {
        String value = settingService.getString(key, defaultValue);
        if (value == null || value.isBlank()) {
            return defaultValue;
        }
        return value.trim();
    }

    public GstSettings getGstSettings() {
        BigDecimal rate;
        try {
            rate = settingService.getBigDecimal("gst_rate_percent", new BigDecimal("18"));
            if (rate == null) {
                rate = new BigDecimal("18");
            }
        } catch (NumberFormatException ex) {
            log.warn("Invalid gst_rate_percent setting; defaulting to 18");
            rate = new BigDecimal("18");
        }
        boolean includesGst = settingService.getBoolean("price_includes_gst", true);
        return new GstSettings(rate, includesGst);
    }

    public SchoolDetails getSchoolDetails() {
        String name = getSetting("school_name", "FirstGear Driving School");
        String address = getSetting("school_address", "Pune, Maharashtra");
        String gstin = getSetting("school_gstin", "");
        return new SchoolDetails(name, address.isBlank() ? null : address, gstin.isBlank() ? null : gstin);
    }

    public boolean enqueueNotification(
            String channel,
            String recipientRole,
            String recipientName,
            String recipientPhone,
            String recipientEmail,
            String templateCode,
            String title,
            String body,
            String priority,
            String refType,
            UUID refId,
            String dedupeKey,
            Instant scheduledFor
    ) {
        NotificationChannel ch = parseChannel(channel);
        NotificationPriority pr = parsePriority(priority);
        NotificationService.EnqueueCommand cmd = new NotificationService.EnqueueCommand(
                ch,
                recipientRole,
                recipientName,
                recipientPhone,
                recipientEmail,
                templateCode,
                title,
                body,
                pr,
                refType,
                refId,
                dedupeKey,
                scheduledFor
        );
        return notificationService.enqueue(cmd).isPresent();
    }

    private NotificationChannel parseChannel(String raw) {
        if (raw == null || raw.isBlank()) {
            return NotificationChannel.WHATSAPP;
        }
        try {
            return NotificationChannel.valueOf(raw.trim().toUpperCase());
        } catch (IllegalArgumentException ex) {
            return NotificationChannel.WHATSAPP;
        }
    }

    private NotificationPriority parsePriority(String raw) {
        if (raw == null || raw.isBlank()) {
            return NotificationPriority.NORMAL;
        }
        try {
            return NotificationPriority.valueOf(raw.trim().toUpperCase());
        } catch (IllegalArgumentException ex) {
            return NotificationPriority.NORMAL;
        }
    }
}
