package com.firstgear.training.schedule.service;

import com.firstgear.shared.service.SettingService;
import com.firstgear.shared.util.BusinessTime;
import com.firstgear.training.schedule.entity.TrainingVehicleType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZonedDateTime;
import java.util.Arrays;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Central reader for training/schedule settings stored in common.setting.
 */
@Component
@RequiredArgsConstructor
public class TrainingSettings {

    private final SettingService settingService;

    public LocalTime openTime() {
        return settingService.getLocalTime("open_time", LocalTime.of(6, 0));
    }

    public LocalTime closeTime() {
        return settingService.getLocalTime("close_time", LocalTime.of(20, 0));
    }

    public int lateCancelHours() {
        return settingService.getInt("late_cancel_hours", 3);
    }

    public int slotStepMinutes() {
        return Math.max(5, settingService.getInt("slot_step_minutes", 15));
    }

    public int pickupBufferBeforeMin() {
        return Math.max(0, settingService.getInt("pickup_buffer_before_min", 15));
    }

    public int pickupBufferAfterMin() {
        return Math.max(0, settingService.getInt("pickup_buffer_after_min", 0));
    }

    public BigDecimal extraLessonPrice() {
        return settingService.getBigDecimal("extra_lesson_price", new BigDecimal("450.00"));
    }

    public BigDecimal trialFee() {
        return settingService.getBigDecimal("trial_fee", BigDecimal.ZERO);
    }

    public String llCheckMode() {
        return settingService.getString("ll_check_mode", "WARN").trim().toUpperCase();
    }

    public int defaultLessonMinutes(TrainingVehicleType type) {
        return type == TrainingVehicleType.SCOOTER
                ? settingService.getInt("scooter_lesson_minutes", 30)
                : settingService.getInt("car_lesson_minutes", 45);
    }

    public int bookingDaysAhead() {
        return Math.max(1, settingService.getInt("booking_days_ahead", 14));
    }

    public int bookingMinNoticeMinutes() {
        return Math.max(0, settingService.getInt("booking_min_notice_minutes", 60));
    }

    public int maxLessonsPerDay() {
        return Math.max(1, settingService.getInt("max_lessons_per_day", 1));
    }

    public int maxOpenBookings() {
        return Math.max(1, settingService.getInt("max_open_bookings", 6));
    }

    public Set<LocalDate> closedDates() {
        String raw = settingService.getString("closed_dates", "");
        if (raw == null || raw.isBlank()) {
            return Set.of();
        }
        return Arrays.stream(raw.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .map(LocalDate::parse)
                .collect(Collectors.toSet());
    }

    public int testCarHoldMinutes() {
        return Math.max(15, settingService.getInt("test_car_hold_minutes", 60));
    }

    public int testCarTravelMinutes() {
        return Math.max(0, settingService.getInt("test_car_travel_minutes", 30));
    }

    public int noShowWaitMinutes() {
        return Math.max(0, settingService.getInt("no_show_wait_minutes", 10));
    }

    public String bookingCallMode() {
        return settingService.getString("booking_call_mode", "ONLINE_ONLY").trim().toUpperCase();
    }

    public String nextDayCallMode() {
        return settingService.getString("next_day_call_mode", "NOT_CONFIRMED").trim().toUpperCase();
    }

    public int bookingCallDueMinutes() {
        return Math.max(15, settingService.getInt("booking_call_due_minutes", 120));
    }

    public LocalTime nextDayCallTime() {
        return settingService.getLocalTime("next_day_call_time", LocalTime.of(11, 0));
    }

    public LocalTime callFromTime() {
        return settingService.getLocalTime("call_from_time", LocalTime.of(9, 0));
    }

    public LocalTime callToTime() {
        return settingService.getLocalTime("call_to_time", LocalTime.of(19, 30));
    }

    public int callMaxAttempts() {
        return Math.max(1, settingService.getInt("call_max_attempts", 3));
    }

    public int callRetryMinutes() {
        return Math.max(5, settingService.getInt("call_retry_minutes", 60));
    }

    public LocalTime unconfirmedReminderTime() {
        return settingService.getLocalTime("unconfirmed_reminder_time", LocalTime.of(18, 0));
    }

    /**
     * Adjusts a proposed normal-call timestamp to stay inside calling hours (call_from_time..call_to_time IST).
     */
    public Instant clampToCallingHours(Instant candidate, boolean urgent) {
        if (urgent) {
            return candidate;
        }
        LocalTime from = callFromTime();
        LocalTime to = callToTime();
        ZonedDateTime zdt = candidate.atZone(BusinessTime.ZONE_ID);
        LocalTime t = zdt.toLocalTime();
        if (t.isBefore(from)) {
            return BusinessTime.toInstant(zdt.toLocalDate(), from);
        }
        if (!t.isBefore(to)) {
            return BusinessTime.toInstant(zdt.toLocalDate().plusDays(1), from);
        }
        return candidate;
    }

    /**
     * Computes when a normal notification should be scheduled (never between 21:00 and 07:00 IST).
     */
    public Instant clampToMessageHours(Instant now) {
        ZonedDateTime zdt = now.atZone(BusinessTime.ZONE_ID);
        LocalTime t = zdt.toLocalTime();
        if (t.isBefore(LocalTime.of(7, 0))) {
            return BusinessTime.toInstant(zdt.toLocalDate(), LocalTime.of(7, 0));
        }
        if (!t.isBefore(LocalTime.of(21, 0))) {
            return BusinessTime.toInstant(zdt.toLocalDate().plusDays(1), LocalTime.of(7, 0));
        }
        return now;
    }
}
