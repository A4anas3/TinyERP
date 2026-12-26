package com.firstgear.shared.util;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;

/**
 * Central business time helper anchored to Asia/Kolkata.
 */
public final class BusinessTime {

    public static final ZoneId ZONE_ID = ZoneId.of("Asia/Kolkata");

    private BusinessTime() {
    }

    public static LocalDate today() {
        return LocalDate.now(ZONE_ID);
    }

    public static LocalDate toBusinessDate(Instant instant) {
        return instant.atZone(ZONE_ID).toLocalDate();
    }

    public static ZonedDateTime atStartOfDay(LocalDate date) {
        return date.atStartOfDay(ZONE_ID);
    }

    public static Instant toInstant(LocalDate date, LocalTime time) {
        return ZonedDateTime.of(date, time, ZONE_ID).toInstant();
    }

    public static int currentYear() {
        return today().getYear();
    }
}
