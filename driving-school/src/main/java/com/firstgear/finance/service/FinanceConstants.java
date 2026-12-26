package com.firstgear.finance.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.ZoneId;

public final class FinanceConstants {

    public static final ZoneId BUSINESS_ZONE = ZoneId.of("Asia/Kolkata");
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
        return LocalDate.now(BUSINESS_ZONE);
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
}
