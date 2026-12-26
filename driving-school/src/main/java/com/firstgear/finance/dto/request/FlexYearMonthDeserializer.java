package com.firstgear.finance.dto.request;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.JsonDeserializer;

import java.io.IOException;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;

/**
 * Accepts both YYYY-MM (e.g. "2026-12") and YYYY-MM-DD (e.g. "2026-12-01")
 * and normalizes to the first day of that month (M18).
 */
public class FlexYearMonthDeserializer extends JsonDeserializer<LocalDate> {

    @Override
    public LocalDate deserialize(JsonParser p, DeserializationContext ctxt) throws IOException {
        String raw = p.getText();
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String trimmed = raw.trim();
        try {
            if (trimmed.length() == 7) {
                return YearMonth.parse(trimmed).atDay(1);
            }
            return LocalDate.parse(trimmed).withDayOfMonth(1);
        } catch (DateTimeParseException ex) {
            throw ctxt.weirdStringException(trimmed, LocalDate.class,
                    "Invalid month format. Use YYYY-MM (e.g. 2026-12) or YYYY-MM-DD.");
        }
    }
}
