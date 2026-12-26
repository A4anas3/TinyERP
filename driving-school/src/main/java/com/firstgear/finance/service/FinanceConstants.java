package com.firstgear.finance.service;

import com.firstgear.shared.util.BusinessTime;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Locale;

public final class FinanceConstants {

    public static final ZoneId BUSINESS_ZONE = BusinessTime.ZONE_ID;
    public static final String DEFAULT_TRAINING_SAC = "999293";
    public static final BigDecimal ZERO = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
    public static final BigDecimal HUNDRED = new BigDecimal("100");
    public static final BigDecimal TWO = new BigDecimal("2");
    public static final BigDecimal SIXTY = new BigDecimal("60");

    private FinanceConstants() {}

    public static BigDecimal money(BigDecimal value) {
        if (value == null) {
            return ZERO;
        }
        return value.setScale(2, RoundingMode.HALF_UP);
    }

    public static LocalDate todayIst() {
        return BusinessTime.today();
    }

    /**
     * Indian financial year runs April 1 to March 31.
     * E.g. 2026-12-26 -> "2026-27", 2027-02-15 -> "2026-27", 2027-04-01 -> "2027-28".
     */
    public static String financialYear(LocalDate date) {
        int year = date.getYear();
        int startYear = date.getMonthValue() >= 4 ? year : year - 1;
        int endYearTwoDigit = (startYear + 1) % 100;
        return startYear + "-" + String.format("%02d", endYearTwoDigit);
    }

    public static LocalDate firstDayOfMonth(LocalDate date) {
        return date.withDayOfMonth(1);
    }

    /**
     * Normalizes an email to lower-case or null if blank (M23).
     */
    public static String normalizeEmailOrNull(String raw) {
        if (raw == null) {
            return null;
        }
        String trimmed = raw.trim().toLowerCase(Locale.ROOT);
        return trimmed.isEmpty() ? null : trimmed;
    }

    /**
     * Builds a safe case-insensitive LIKE pattern escaping \, % and _ (L38).
     * Must be paired with `ESCAPE '\'` in JPQL/SQL.
     */
    public static String likePattern(String query) {
        if (query == null || query.isBlank()) {
            return "%";
        }
        String escaped = query.trim().toLowerCase(Locale.ROOT)
                .replace("\\", "\\\\")
                .replace("%", "\\%")
                .replace("_", "\\_");
        return "%" + escaped + "%";
    }
}
