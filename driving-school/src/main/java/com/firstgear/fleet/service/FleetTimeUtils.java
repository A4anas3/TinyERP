package com.firstgear.fleet.service;

import com.firstgear.shared.util.BusinessTime;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.util.Locale;

public final class FleetTimeUtils {

    public static final ZoneId BUSINESS_ZONE = BusinessTime.ZONE_ID;
    public static final LocalTime DEFAULT_CLOSE_TIME = LocalTime.of(20, 0);

    private FleetTimeUtils() {
    }

    public static LocalDate today() {
        return BusinessTime.today();
    }

    public static LocalDate toBusinessDate(Instant instant) {
        return BusinessTime.toBusinessDate(instant);
    }

    public static LocalDate monthStart(Instant instant) {
        return toBusinessDate(instant).withDayOfMonth(1);
    }

    public static LocalDate monthStart(LocalDate date) {
        return date.withDayOfMonth(1);
    }

    public static Instant closingTimeOn(LocalDate date, LocalTime closeTime) {
        return BusinessTime.toInstant(date, closeTime);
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

    /**
     * Escapes LIKE wildcard characters so user input is matched literally.
     */
    public static String escapeLike(String value) {
        String trimmed = blankToNull(value);
        if (trimmed == null) {
            return null;
        }
        return trimmed
            .replace("\\", "\\\\")
            .replace("%", "\\%")
            .replace("_", "\\_");
    }
}
