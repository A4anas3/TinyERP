package com.firstgear.fleet.service;

import com.firstgear.fleet.dto.response.FleetReminderResponse;
import com.firstgear.fleet.entity.Vehicle;
import com.firstgear.fleet.entity.VehicleDocument;
import com.firstgear.fleet.entity.VehicleStatus;
import com.firstgear.fleet.repository.VehicleDocumentRepository;
import com.firstgear.fleet.repository.VehicleRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class FleetReminderService {

    public static final int PAPER_REMINDER_WINDOW_DAYS = 30;
    public static final int SERVICE_REMINDER_DAYS = 7;
    public static final int SERVICE_REMINDER_KM = 300;
    public static final Set<Long> PAPER_ALERT_DAYS = Set.of(30L, 15L, 7L, 1L, 0L);

    private final VehicleRepository vehicleRepository;
    private final VehicleDocumentRepository documentRepository;

    @Transactional(readOnly = true)
    public List<FleetReminderResponse> getActiveReminders() {
        LocalDate today = FleetTimeUtils.today();
        return getActiveReminders(today);
    }

    @Transactional(readOnly = true)
    public List<FleetReminderResponse> getActiveReminders(LocalDate today) {
        LocalDate paperThreshold = today.plusDays(PAPER_REMINDER_WINDOW_DAYS);
        LocalDate serviceThreshold = today.plusDays(SERVICE_REMINDER_DAYS);

        List<VehicleDocument> expiringDocs = documentRepository.findCurrentExpiringOnOrBefore(paperThreshold);
        List<Vehicle> activeVehicles = vehicleRepository.findByStatusNot(VehicleStatus.RETIRED);
        Map<UUID, Vehicle> activeVehicleMap = activeVehicles.stream()
            .collect(Collectors.toMap(Vehicle::getId, Function.identity()));

        List<FleetReminderResponse> reminders = new ArrayList<>();

        for (VehicleDocument doc : expiringDocs) {
            Vehicle vehicle = activeVehicleMap.get(doc.getVehicleId());
            if (vehicle == null) {
                continue;
            }
            long daysRemaining = ChronoUnit.DAYS.between(today, doc.getExpiresOn());
            String severity = resolvePaperSeverity(daysRemaining);
            String message = daysRemaining < 0
                ? String.format("%s %s expired %d day(s) ago on %s",
                    vehicle.getCode(), doc.getDocType(), Math.abs(daysRemaining), doc.getExpiresOn())
                : String.format("%s %s expires in %d day(s) on %s",
                    vehicle.getCode(), doc.getDocType(), daysRemaining, doc.getExpiresOn());

            reminders.add(new FleetReminderResponse(
                vehicle.getId(),
                vehicle.getCode(),
                vehicle.getRegistrationNo(),
                "PAPER",
                doc.getDocType().name(),
                doc.getId(),
                severity,
                doc.getExpiresOn(),
                null,
                vehicle.getOdometerKm(),
                daysRemaining,
                null,
                message
            ));
        }

        List<Vehicle> serviceDueVehicles = vehicleRepository.findVehiclesDueForService(
            VehicleStatus.RETIRED,
            serviceThreshold,
            SERVICE_REMINDER_KM
        );
        for (Vehicle vehicle : serviceDueVehicles) {
            Long daysRemaining = vehicle.getNextServiceOn() == null
                ? null
                : ChronoUnit.DAYS.between(today, vehicle.getNextServiceOn());
            Integer kmRemaining = vehicle.getNextServiceKm() == null
                ? null
                : vehicle.getNextServiceKm() - vehicle.getOdometerKm();

            boolean overdue = (daysRemaining != null && daysRemaining < 0)
                || (kmRemaining != null && kmRemaining <= 0);
            String severity = overdue ? "CRITICAL" : "HIGH";
            String message = buildServiceMessage(vehicle, daysRemaining, kmRemaining);

            reminders.add(new FleetReminderResponse(
                vehicle.getId(),
                vehicle.getCode(),
                vehicle.getRegistrationNo(),
                "SERVICE",
                "SCHEDULED_SERVICE",
                null,
                severity,
                vehicle.getNextServiceOn(),
                vehicle.getNextServiceKm(),
                vehicle.getOdometerKm(),
                daysRemaining,
                kmRemaining,
                message
            ));
        }

        reminders.sort(Comparator
            .comparing((FleetReminderResponse r) -> severityRank(r.severity()))
            .thenComparing(r -> r.daysRemaining() == null ? Long.MAX_VALUE : r.daysRemaining())
            .thenComparing(FleetReminderResponse::vehicleCode));

        return reminders;
    }

    private String resolvePaperSeverity(long daysRemaining) {
        if (daysRemaining <= 0) {
            return "CRITICAL";
        }
        if (daysRemaining <= 7) {
            return "HIGH";
        }
        if (daysRemaining <= 15) {
            return "MEDIUM";
        }
        return "LOW";
    }

    private int severityRank(String severity) {
        return switch (severity) {
            case "CRITICAL" -> 0;
            case "HIGH" -> 1;
            case "MEDIUM" -> 2;
            default -> 3;
        };
    }

    private String buildServiceMessage(Vehicle vehicle, Long daysRemaining, Integer kmRemaining) {
        StringBuilder sb = new StringBuilder(vehicle.getCode()).append(" service due");
        if (daysRemaining != null) {
            if (daysRemaining < 0) {
                sb.append(" (overdue by ").append(Math.abs(daysRemaining)).append(" day(s))");
            } else {
                sb.append(" in ").append(daysRemaining).append(" day(s)");
            }
        }
        if (kmRemaining != null) {
            if (kmRemaining <= 0) {
                sb.append(" (overdue by ").append(Math.abs(kmRemaining)).append(" km)");
            } else {
                sb.append(" / ").append(kmRemaining).append(" km left");
            }
        }
        return sb.toString();
    }
}
