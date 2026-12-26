package com.firstgear.fleet.service;

import com.firstgear.fleet.dto.response.FleetReminderResponse;
import com.firstgear.fleet.entity.Breakdown;
import com.firstgear.fleet.entity.BreakdownStatus;
import com.firstgear.fleet.entity.Vehicle;
import com.firstgear.fleet.entity.VehicleStatus;
import com.firstgear.fleet.repository.BreakdownRepository;
import com.firstgear.fleet.repository.VehicleRepository;
import com.firstgear.shared.entity.NotificationChannel;
import com.firstgear.shared.entity.NotificationPriority;
import com.firstgear.shared.event.VehicleUnavailable;
import com.firstgear.shared.service.NotificationService;
import com.firstgear.shared.service.SettingService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

@Component
@RequiredArgsConstructor
@Slf4j
public class FleetScheduler {

    private final BreakdownRepository breakdownRepository;
    private final VehicleRepository vehicleRepository;
    private final FleetReminderService reminderService;
    private final VehicleDocumentService vehicleDocumentService;
    private final SettingService settingService;
    private final NotificationService notificationService;
    private final ApplicationEventPublisher eventPublisher;

    /**
     * Rule 7 / Test 5: Every evening at 7 PM IST, extend blocked_until to the end of the next day
     * for each unresolved breakdown whose blocked_until is earlier than next day's closing time.
     * Idempotent: running twice on the same evening extends each breakdown once only.
     */
    @Scheduled(cron = "0 0 19 * * *", zone = "Asia/Kolkata")
    @Transactional
    public int extendUnresolvedBreakdowns() {
        return extendUnresolvedBreakdowns(FleetTimeUtils.today());
    }

    @Transactional
    public int extendUnresolvedBreakdowns(LocalDate today) {
        LocalTime closeTime = FleetTimeUtils.parseTime(
            settingService.getString("close_time", "20:00"),
            FleetTimeUtils.DEFAULT_CLOSE_TIME
        );
        Instant nextDayClose = FleetTimeUtils.closingTimeOn(today.plusDays(1), closeTime);

        List<Breakdown> toExtend = breakdownRepository
            .findByStatusNotAndBlockedUntilBefore(BreakdownStatus.RESOLVED, nextDayClose);

        for (Breakdown breakdown : toExtend) {
            breakdown.setBlockedUntil(nextDayClose);
            breakdownRepository.save(breakdown);

            eventPublisher.publishEvent(new VehicleUnavailable(
                breakdown.getVehicleId(),
                breakdown.getVehicleCode(),
                BreakdownService.BREAKDOWN_SOURCE_PREFIX + breakdown.getId(),
                "Breakdown " + breakdown.getBreakdownNo() + " still unresolved; extended to " + nextDayClose,
                breakdown.getReportedAt(),
                nextDayClose
            ));
            log.info("Extended unresolved breakdown no={} vehicle={} until={}",
                breakdown.getBreakdownNo(), breakdown.getVehicleCode(), nextDayClose);
        }
        return toExtend.size();
    }

    /**
     * Rules 3 & 4 (F3): Daily check at 00:05 IST (before 06:00 school open) and once at startup for:
     * 1) Missing or expired insurance -> publish VehicleUnavailable with no end time (sourceRef INSURANCE:{vehicleId})
     * 2) Paper reminders at 30, 15, 7, 1, 0 days (latest due step, F29) and daily after expiry; keyed by paper id (F28)
     * 3) Service reminders at 7 days or 300 km before due
     */
    @Scheduled(cron = "0 5 0 * * *", zone = "Asia/Kolkata")
    @Transactional
    public void runDailyComplianceAndReminderCheck() {
        runDailyComplianceAndReminderCheck(FleetTimeUtils.today());
    }

    @Transactional
    public int runInsuranceExpiryCheck(LocalDate today) {
        List<Vehicle> expiredInsuranceVehicles = vehicleRepository
            .findVehiclesWithExpiredInsurance(VehicleStatus.RETIRED, today);
        for (Vehicle vehicle : expiredInsuranceVehicles) {
            vehicleDocumentService.publishInsuranceExpired(vehicle, today);

            String note = vehicle.getInsuranceExpiresOn() == null
                ? "Insurance missing"
                : "Insurance expired on " + vehicle.getInsuranceExpiresOn();
            if (vehicle.getStatus() == VehicleStatus.AVAILABLE
                && (vehicle.getStatusNote() == null
                    || (!vehicle.getStatusNote().contains("Insurance expired")
                        && !vehicle.getStatusNote().contains("Insurance missing")))) {
                vehicle.setStatusNote(note);
                vehicleRepository.save(vehicle);
            }
            log.warn("Published expired/missing-insurance block for vehicle={} expiredOn={}",
                vehicle.getCode(), vehicle.getInsuranceExpiresOn());
        }
        return expiredInsuranceVehicles.size();
    }

    @Transactional
    public void runDailyComplianceAndReminderCheck(LocalDate today) {
        runInsuranceExpiryCheck(today);

        // Paper & service reminders with deduplication keys
        List<FleetReminderResponse> reminders = reminderService.getActiveReminders(today);

        for (FleetReminderResponse reminder : reminders) {
            String dedupeKey;
            if ("PAPER".equals(reminder.category())) {
                Long days = reminder.daysRemaining();
                if (days == null) {
                    continue;
                }
                // F28: include documentId so two OTHER papers on one vehicle never share a reminder key
                String refKey = reminder.documentId() != null
                    ? reminder.documentId().toString()
                    : reminder.referenceType();
                String period = paperReminderPeriod(days, reminder.dueOn(), today);
                if (period == null) {
                    continue;
                }
                dedupeKey = String.format("FLEET_REMINDER:PAPER:%s:%s:%s",
                    refKey, reminder.vehicleId(), period);
            } else if ("SERVICE".equals(reminder.category())) {
                dedupeKey = String.format("FLEET_REMINDER:%s:%s:%s:%s",
                    reminder.category(), reminder.referenceType(), reminder.vehicleId(), reminderPeriod(reminder, today));
            } else {
                continue;
            }
            String title = reminder.category() + " reminder: " + reminder.vehicleCode();

            if ("CRITICAL".equals(reminder.severity())) {
                notificationService.enqueue(new NotificationService.EnqueueCommand(
                    NotificationChannel.IN_APP,
                    "STAFF",
                    "Fleet Desk",
                    null,
                    null,
                    "FLEET_" + reminder.category() + "_DUE",
                    title,
                    reminder.message(),
                    NotificationPriority.URGENT,
                    "VEHICLE",
                    reminder.vehicleId(),
                    dedupeKey,
                    null
                ));
            } else {
                notificationService.enqueue(new NotificationService.EnqueueCommand(
                    NotificationChannel.IN_APP,
                    "STAFF",
                    "Fleet Desk",
                    null,
                    null,
                    "FLEET_" + reminder.category() + "_DUE",
                    title,
                    reminder.message(),
                    NotificationPriority.NORMAL,
                    "VEHICLE",
                    reminder.vehicleId(),
                    dedupeKey,
                    null
                ));
            }
        }
    }

    /**
     * F29: Returns the latest due reminder step (30, 15, 7, 1, 0) so missed days are caught up once.
     * Overdue papers use today's date so they alert once per day until renewed.
     */
    private static String paperReminderPeriod(long daysRemaining, LocalDate dueOn, LocalDate today) {
        if (daysRemaining < 0) {
            return today.toString();
        }
        Long dueStep = FleetReminderService.PAPER_ALERT_DAYS.stream()
            .filter(step -> step >= daysRemaining)
            .min(Long::compareTo)
            .orElse(null);
        return dueStep == null ? null : dueOn + ":STEP_" + dueStep;
    }

    /**
     * An upcoming service is announced once per due date or due km. Everything else is announced at most once a day,
     * so expired papers and overdue services come back daily until they are dealt with.
     */
    private static String reminderPeriod(FleetReminderResponse reminder, LocalDate today) {
        boolean upcomingService = "SERVICE".equals(reminder.category()) && !"CRITICAL".equals(reminder.severity());
        return upcomingService ? reminder.dueOn() + "/" + reminder.dueKm() : today.toString();
    }
}
