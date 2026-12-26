package com.firstgear.fleet.service;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.util.Locale;

public final class FleetTimeUtils {

    public static final ZoneId BUSINESS_ZONE = ZoneId.of("Asia/Kolkata");
    public static final LocalTime DEFAULT_CLOSE_TIME = LocalTime.of(20, 0);

    private FleetTimeUtils() {
    }

    public static LocalDate today() {
        return LocalDate.now(BUSINESS_ZONE);
    }

    public static LocalDate toBusinessDate(Instant instant) {
        return instant.atZone(BUSINESS_ZONE).toLocalDate();
    }

    public static LocalDate monthStart(Instant instant) {
        return toBusinessDate(instant).withDayOfMonth(1);
    }

    public static LocalDate monthStart(LocalDate date) {
        return date.withDayOfMonth(1);
    }

    public static Instant closingTimeOn(LocalDate date, LocalTime closeTime) {
        return date.atTime(closeTime).atZone(BUSINESS_ZONE).toInstant();
    }

    public static LocalTime parseTime(String value, LocalTime fallback) {
        if (value == null || value.isBlank()) {
            return fallback;
        }
        try {
            return LocalTime.parse(value.trim());
        } catch (DateTimeParseException ex) {
            return fallback;
        }
    }

    public static String normalizeRegistrationNo(String registrationNo) {
        if (registrationNo == null) {
            return null;
        }
        return registrationNo.replaceAll("\\s+", "").toUpperCase(Locale.ROOT);
    }

    public static String normalizeCode(String code) {
        if (code == null) {
            return null;
        }
        return code.trim().toUpperCase(Locale.ROOT);
    }

    public static String blankToNull(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.trim();
    }
}
