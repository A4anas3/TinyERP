package com.firstgear.finance.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Adapter to the `common` schema (owned by shared/Foundation).
 * Reads runtime settings from `common.setting` and inserts outbox notifications
 * into `common.notification` inside the caller's transaction with dedupe protection.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class CommonIntegrationService {

    private final JdbcTemplate jdbcTemplate;

    public record SchoolDetails(String name, String address, String gstin) {}

    public record GstSettings(BigDecimal ratePercent, boolean priceIncludesGst) {}

    public String getSetting(String key, String defaultValue) {
        List<String> values = jdbcTemplate.query(
                "SELECT setting_value FROM common.setting WHERE setting_key = ?",
                (rs, rowNum) -> rs.getString("setting_value"),
                key
        );
        if (values.isEmpty() || values.getFirst() == null || values.getFirst().isBlank()) {
            return defaultValue;
        }
        return values.getFirst().trim();
    }

    public GstSettings getGstSettings() {
        BigDecimal rate;
        try {
            rate = new BigDecimal(getSetting("gst_rate_percent", "18"));
        } catch (NumberFormatException ex) {
            log.warn("Invalid gst_rate_percent setting; defaulting to 18");
            rate = new BigDecimal("18");
        }
        boolean includesGst = Boolean.parseBoolean(getSetting("price_includes_gst", "true"));
        return new GstSettings(rate, includesGst);
    }

    public SchoolDetails getSchoolDetails() {
        String name = getSetting("school_name", "FirstGear Driving School");
        String address = getSetting("school_address", "Pune, Maharashtra");
        String gstin = getSetting("school_gstin", "");
        return new SchoolDetails(name, address.isBlank() ? null : address, gstin.isBlank() ? null : gstin);
    }

    public void enqueueNotification(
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
        jdbcTemplate.update(
                """
                INSERT INTO common.notification (
                    id, created_at, updated_at, created_by_email, version,
                    channel, recipient_role, recipient_name, recipient_phone, recipient_email,
                    template_code, title, body, priority,
                    ref_type, ref_id, dedupe_key, scheduled_for, status, attempts
                )
                VALUES (
                    gen_random_uuid(), now(), now(), 'system', 0,
                    ?, ?, ?, ?, ?,
                    ?, ?, ?, ?,
                    ?, ?, ?, ?, 'PENDING', 0
                )
                ON CONFLICT (dedupe_key) DO NOTHING
                """,
                channel,
                recipientRole,
                recipientName,
                recipientPhone,
                recipientEmail,
                templateCode,
                title,
                body,
                priority,
                refType,
                refId,
                dedupeKey,
                Timestamp.from(scheduledFor)
        );
    }
}
